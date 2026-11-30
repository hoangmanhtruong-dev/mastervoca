"""
Chép lại âm thanh của đề bằng Whisper (chạy trên máy) rồi so với lời thoại trong paper.json.

    tools/exam-check/.venv/Scripts/python.exe tools/exam-check/check_audio.py vstep/mini-01

Bắt được: thiếu hoặc thừa câu, đọc sai rõ, tệp âm thanh cũ so với lời thoại đã sửa.
KHÔNG đánh giá được giọng có tự nhiên không, ngữ điệu, hay trọng âm. Chỗ lệch cũng có thể do Whisper nghe nhầm.
Kết quả: tools/exam-check/results/<kỳ thi>-<đề>.audio.json
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(HERE / ".cache" / "huggingface"))

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from faster_whisper import WhisperModel  # noqa: E402

PAPERS = HERE.parent.parent / "public" / "exams"
# Từ ngữ khác cách viết nhưng đọc giống nhau
SAME = {"okay": "ok", "mr": "mister", "mrs": "missus", "dr": "doctor", "percent": "per cent", "center": "centre", "program": "programme",
    # Chính tả Anh và Mỹ đọc giống nhau (Whisper viết kiểu Mỹ)
    "practise": "practice", "practising": "practicing", "organisation": "organization", "organisations": "organizations",
    "labour": "labor", "realise": "realize", "realised": "realized", "colour": "color", "neighbour": "neighbor"}
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()
ORDINAL = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth", "twelve": "twelfth"}


def load_16k(path: Path) -> np.ndarray:
    """Đọc bằng soundfile rồi đổi về 16 kHz: bộ đọc của faster-whisper không hợp với bản PyAV hiện có"""
    audio, rate = sf.read(str(path), dtype="float32", always_2d=True)
    mono = audio.mean(axis=1)
    at = np.arange(0, len(mono), rate / 16_000)
    return np.interp(at, np.arange(len(mono)), mono).astype(np.float32)


def number(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])
    if n < 1000:
        return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " " + number(n % 100))
    if n < 1_000_000:
        return number(n // 1000) + " thousand" + ("" if n % 1000 == 0 else " " + number(n % 1000))
    return str(n)


def ordinal(n: int) -> str:
    words = number(n).split()
    last = words[-1]
    words[-1] = ORDINAL.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th")
    return " ".join(words)


def spoken(m: re.Match) -> str:
    n, suffix = int(m.group(1)), m.group(2)
    if suffix in ("st", "nd", "rd", "th"):
        return f" {ordinal(n)} "
    if 1900 <= n <= 2099:  # năm đọc thành hai nửa
        return f" {number(n // 100)} {number(n % 100) if n % 100 else 'hundred'} " if n % 100 >= 10 or n % 100 == 0 else f" {number(n)} "
    return f" {number(n)}{'s' if suffix == 's' else ''} "


def tokens(text: str) -> list[str]:
    s = text.lower().replace("’", "'")
    s = re.sub(r"(?<=\d),(?=\d{3})", "", s)
    s = re.sub(r"\$\s?(\d+)", r"\1 dollars", s)
    s = re.sub(r"(\d+)\s?%", r"\1 percent", s)
    s = re.sub(r"\b(\d{1,2}):00\b", r"\1", s)
    s = re.sub(r"\b(\d{1,2}):0(\d)\b", r"\1 oh \2", s)
    s = re.sub(r"\b([ap])\.\s?m\.", r"\1m", s)
    s = re.sub(r"(\d+)(st|nd|rd|th|s)?\b", spoken, s)
    s = re.sub(r"[^a-z' ]+", " ", s)
    out: list[str] = []
    for w in s.split():
        w = w.strip("'")
        if w:
            out.extend(SAME.get(w, w).split())
    return out


def compare(want: list[str], heard: list[str]) -> tuple[list[dict], int]:
    diffs, wrong = [], 0
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=want, b=heard, autojunk=False).get_opcodes():
        if op == "equal" or "".join(want[i1:i2]) == "".join(heard[j1:j2]):
            continue
        # Lỗi quen của Whisper, đã đối chiếu: chữ "you" ở đoạn im lặng cuối tệp; "four to seven" viết thành "4-7"
        if op == "insert" and i1 == len(want) and heard[j1:j2] == ["you"]:
            continue
        if op == "delete" and want[i1:i2] == ["to"] and i1 > 0 and i2 < len(want) and want[i1 - 1] in ONES + TENS and want[i2] in ONES + TENS:
            continue
        wrong += max(i2 - i1, j2 - j1)
        diffs.append({"script": " ".join(want[i1:i2]), "heard": " ".join(heard[j1:j2]), "context": " ".join(want[max(0, i1 - 4) : i2 + 4]), "words": max(i2 - i1, j2 - j1)})
    return diffs, wrong


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("paper", help="ví dụ vstep/mini-01")
    ap.add_argument("--model", default="small.en")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    folder = PAPERS / args.paper
    paper = json.loads((folder / "paper.json").read_text(encoding="utf-8"))
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    groups = []
    for section in paper["sections"]:
        for part in section["parts"]:
            for group in part["groups"]:
                if not group.get("script"):
                    continue
                gid = group["id"]
                if not group.get("audio"):
                    groups.append({"id": gid, "error": "chưa có âm thanh", "diffs": [], "wordErrorRate": 1})
                    continue
                audio = load_16k(folder / group["audio"]["file"])
                want = tokens(" ".join(line["text"] for line in group["script"]))
                best = None
                # Có lúc Whisper dừng sau câu dẫn ngắn và bỏ cả đoạn sau: lệch nhiều thì chép lại kiểu khác
                for options in ({}, {"without_timestamps": True}, {"vad_filter": True}):
                    segments, _ = model.transcribe(audio, language="en", beam_size=5, condition_on_previous_text=False, **options)
                    text = " ".join(x.text.strip() for x in segments)
                    found = compare(want, tokens(text))
                    if best is None or found[1] < best[1][1]:
                        best = (text, found)
                    if best[1][1] <= 0.1 * len(want):
                        break
                heard_text, (diffs, wrong) = best
                rate = round(wrong / max(1, len(want)), 4)
                groups.append({"id": gid, "seconds": round(len(audio) / 16_000, 1), "scriptWords": len(want), "wordErrorRate": rate, "diffs": diffs, "heard": heard_text})
                print(f"{gid}: {len(want)} từ, lệch {rate:.1%}, {len(diffs)} chỗ", flush=True)

    out = HERE / "results" / f"{args.paper.replace('/', '-')}.audio.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps({"paper": args.paper, "version": paper["version"], "model": args.model, "groups": groups}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("ghi", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
