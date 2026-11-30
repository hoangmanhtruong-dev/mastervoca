"""
Tạo âm thanh cho một đề thi từ kịch bản trong paper.json, bằng Kokoro-82M (Apache-2.0) chạy trên máy.

    tools/tts/.venv/Scripts/python.exe tools/tts/exam_tts.py public/exams/toeic/pilot-01/paper.json
    ... --only g-l2-01 g-l3-02      chỉ tạo lại vài nhóm câu (sau khi sửa kịch bản)

Mỗi nhóm câu thành một tệp audio/<group>.ogg (Opus, mono, 24 kHz). Script ghi lại vào paper.json:
group.audio, item.audio (đoạn của từng câu để nghe lại ở màn xem lại) và thời lượng phần nghe.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(HERE / ".cache" / "huggingface"))

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from kokoro import KPipeline  # noqa: E402

RATE = 24_000
REPO = "hexgrad/Kokoro-82M"
# Vai -> (mã ngôn ngữ của Kokoro, giọng). a = Anh-Mỹ, b = Anh-Anh
VOICES: dict[str, tuple[str, str]] = {
    "narrator": ("a", "am_michael"),
    "woman-us": ("a", "af_heart"),
    "woman2-us": ("a", "af_bella"),
    "man-us": ("a", "am_adam"),
    "woman-uk": ("b", "bf_emma"),
    "man-uk": ("b", "bm_george"),
}
LEAD_IN = 0.3


def silence(seconds: float) -> np.ndarray:
    return np.zeros(int(round(seconds * RATE)), dtype=np.float32)


def say(pipes: dict[str, KPipeline], voice: str, text: str, speed: float) -> np.ndarray:
    lang, name = VOICES[voice]
    chunks = [np.asarray(audio, dtype=np.float32) for _, _, audio in pipes[lang](text, voice=name, speed=speed, split_pattern=None) if audio is not None]
    if not chunks:
        raise RuntimeError(f"Kokoro không đọc được: {text!r}")
    return np.concatenate(chunks)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("paper", type=Path)
    ap.add_argument("--only", nargs="*", default=None, help="chỉ tạo các nhóm câu này")
    ap.add_argument("--speed", type=float, default=1.0)
    args = ap.parse_args()

    paper_path: Path = args.paper.resolve()
    paper = json.loads(paper_path.read_text(encoding="utf-8"))
    out_dir = paper_path.parent / "audio"
    out_dir.mkdir(exist_ok=True)

    pipes = {lang: KPipeline(lang_code=lang, repo_id=REPO) for lang in {v[0] for v in VOICES.values()}}
    started = time.time()
    words = 0
    speech_seconds = 0.0

    for section in paper["sections"]:
        if section["id"] != "listening":
            continue
        total = 0.0
        for part in section["parts"]:
            for group in part["groups"]:
                if not group.get("script"):
                    continue
                if args.only is not None and group["id"] not in args.only:
                    total += group.get("audio", {}).get("end", 0.0)
                    continue
                pieces = [silence(LEAD_IN)]
                cursor = LEAD_IN
                marks: dict[str, tuple[float, float]] = {}
                for line in group["script"]:
                    clip = say(pipes, line["voice"], line["text"], args.speed)
                    start = cursor
                    cursor += len(clip) / RATE
                    speech_seconds += len(clip) / RATE
                    words += len(re.findall(r"[A-Za-z']+", line["text"]))
                    pieces.append(clip)
                    if line.get("item"):
                        marks[line["item"]] = (start, cursor)
                    pause = float(line.get("pauseAfter", 0.5))
                    pieces.append(silence(pause))
                    cursor += pause
                audio = np.concatenate(pieces)
                peak = float(np.max(np.abs(audio))) or 1.0
                audio = (audio / peak * 0.89).astype(np.float32)  # chuẩn hoá về khoảng -1 dBFS
                name = f"{group['id']}.ogg"
                sf.write(out_dir / name, audio, RATE, format="OGG", subtype="OPUS")
                duration = round(len(audio) / RATE, 2)
                group["audio"] = {"file": f"audio/{name}", "start": 0, "end": duration}
                for item in group["items"]:
                    # Câu hỏi in ra: nghe lại từ đầu bài nghe đến hết lúc đọc câu hỏi; câu chỉ đọc: cả nhóm
                    end = marks.get(item["id"], (0, duration))[1]
                    item["audio"] = {"file": f"audio/{name}", "start": 0, "end": round(end, 2)}
                total += duration
                print(f"  {group['id']}: {duration:6.1f}s -> {name}", flush=True)
        section["seconds"] = int(round(total))

    paper_path.write_text(json.dumps(paper, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    took = time.time() - started
    wpm = words / (speech_seconds / 60) if speech_seconds else 0
    print(f"Xong: {speech_seconds:.0f}s lời nói, khoảng {wpm:.0f} từ/phút, tạo mất {took:.0f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
