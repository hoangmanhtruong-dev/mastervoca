"""
Tạo âm thanh Kokoro cho trang Kỹ năng.

    node tools/tts/skill-texts.mjs
    tools/tts/.venv/Scripts/python.exe tools/tts/skills_tts.py [--check]

Ghi public/audio/skills/*.ogg, bảng tra src/data/skillAudio.json và phiên âm Kokoro đã dùng cho từng mục
phát âm vào tools/tts/skill-phonemes.txt (để soát từ đồng dạng như "live", "record").
--check: chỉ in phiên âm, không tạo âm thanh.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
os.environ.setdefault("HF_HOME", str(HERE / ".cache" / "huggingface"))

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from kokoro import KPipeline  # noqa: E402

RATE = 24_000
REPO = "hexgrad/Kokoro-82M"
SENTENCE_VOICES = [("a", "af_heart"), ("a", "am_michael"), ("b", "bf_emma"), ("b", "bm_george")]
LESSON_VOICE = ("a", "af_heart")

# Mục phát âm cần đọc khác với chữ hiển thị. [từ](/phiên âm/) ép Kokoro đọc đúng âm.
OVERRIDES: dict[str, str] = {
    # "live" trong cặp tối thiểu là động từ /lɪv/, không phải tính từ /laɪv/
    "live": "[live](/lˈɪv/).",
    # Từ đổi trọng âm theo từ loại: đọc cả danh từ và động từ
    "record": "A [record](/ɹˈɛkəɹd/). To [record](/ɹəkˈɔɹd/).",
    "present": "A [present](/pɹˈɛzᵊnt/). To [present](/pɹəzˈɛnt/).",
    # Đọc dạng mạnh, nếu không Kokoro đọc lướt khó phân biệt trong cặp tối thiểu
    "she": "[she](/ʃˈi/).",
    "they": "[they](/ðˈA/).",
    # Bài nối âm dạy nuốt /t/ /d/ giữa hai phụ âm: Kokoro mặc định vẫn đọc rõ nên phải bỏ âm đó
    "next day": "[next](/nˈɛks/) day.",
    "last night": "[last](/lˈæs/) night.",
    "must be": "[must](/mˈʌs/) be.",
    "next week": "[next](/nˈɛks/) week.",
    "old man": "[old](/ˈOl/) man.",
    "last chance": "[last](/lˈæs/) chance.",
}


def spoken(text: str) -> str:
    if text in OVERRIDES:
        return OVERRIDES[text]
    # Từ đơn lẻ: thêm dấu chấm để giọng xuống tự nhiên, không bị cụt
    return text if text[-1] in ".?!" else f"{text}."


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    texts = json.loads((HERE / ".cache" / "skill-texts.json").read_text(encoding="utf-8"))
    jobs: list[tuple[str, tuple[str, str], bool]] = []
    seen: set[str] = set()
    for t in texts["lesson"]:
        seen.add(t)
        jobs.append((t, LESSON_VOICE, True))
    for i, t in enumerate(texts["sentences"]):
        if t not in seen:
            seen.add(t)
            jobs.append((t, SENTENCE_VOICES[i % len(SENTENCE_VOICES)], False))

    pipes = {lang: KPipeline(lang_code=lang, repo_id=REPO) for lang in ("a", "b")}
    out_dir = ROOT / "public" / "audio" / "skills"
    if not args.check:
        out_dir.mkdir(parents=True, exist_ok=True)

    manifest: dict[str, str] = {}
    phonemes: list[str] = []
    started = time.time()
    total_bytes = 0
    for n, (text, (lang, voice), is_lesson) in enumerate(jobs, 1):
        chunks, ph = [], []
        for _, p, audio in pipes[lang](spoken(text), voice=voice, split_pattern=None):
            ph.append(p)
            if audio is not None:
                chunks.append(np.asarray(audio, dtype=np.float32))
        if is_lesson:
            phonemes.append(f"{text}\t{' '.join(ph)}")
        if args.check:
            continue
        if not chunks:
            raise RuntimeError(f"Kokoro không đọc được: {text!r}")
        wave = np.concatenate(chunks)
        peak = float(np.max(np.abs(wave))) or 1.0
        pad = np.zeros(int(0.15 * RATE), dtype=np.float32)
        wave = np.concatenate([pad, (wave / peak * 0.89).astype(np.float32), pad])
        name = hashlib.sha1(f"{voice}|{spoken(text)}".encode("utf-8")).hexdigest()[:12] + ".ogg"
        sf.write(out_dir / name, wave, RATE, format="OGG", subtype="OPUS")
        total_bytes += (out_dir / name).stat().st_size
        manifest[text] = name
        if n % 50 == 0:
            print(f"  {n}/{len(jobs)}", flush=True)

    (HERE / "skill-phonemes.txt").write_text("\n".join(phonemes) + "\n", encoding="utf-8")
    if args.check:
        return 0
    # Xoá tệp cũ không còn dùng
    for f in out_dir.glob("*.ogg"):
        if f.name not in manifest.values():
            f.unlink()
    target = ROOT / "src" / "data" / "skillAudio.json"
    target.write_text(json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Xong: {len(manifest)} tệp, {total_bytes / 1024 / 1024:.1f} MB, mất {time.time() - started:.0f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
