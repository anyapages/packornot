#!/usr/bin/env python3
"""Turn the words in tools/picture-words.json into numbers for the picture helper.

The page compares a picture with these numbers on the visitor's own device. Run this again after
changing a word. It needs numpy, onnxruntime, the whole model and its tokenizer.json (TinyCLIP
ViT-8M/16 Text-3M, MIT licence), which are not kept here because the page needs only the half
that looks at pictures.

    python3 -I tools/picture-words.py <model.onnx> <tokenizer.json>
"""
import base64
import json
import re
import sys
from pathlib import Path

import numpy as np
import onnxruntime

ROOT = Path(__file__).resolve().parent.parent
SENTENCES = ("a photo of {}.", "a photo of {} on a table.")


def letters():
    """How this tokenizer writes each byte as one visible character."""
    kept = [*range(33, 127), *range(161, 173), *range(174, 256)]
    others = [byte for byte in range(256) if byte not in kept]
    return {**{byte: chr(byte) for byte in kept}, **{byte: chr(256 + i) for i, byte in enumerate(others)}}


def tokens(text, vocab, merges, table):
    """The numbers the model reads for one sentence."""
    out = [vocab["<|startoftext|>"]]
    for word in re.findall(r"[a-z]+|[0-9]|[^\sa-z0-9]+", text.lower()):
        parts = [table[byte] for byte in word.encode()]
        parts[-1] += "</w>"
        while len(parts) > 1:
            rank, at = min((merges.get(pair, 10**9), i) for i, pair in enumerate(zip(parts, parts[1:])))
            if rank == 10**9:
                break
            parts[at:at + 2] = [parts[at] + parts[at + 1]]
        out += [vocab[part] for part in parts]
    return [*out, vocab["<|endoftext|>"]]


def main():
    """Write vendor/look/words.json: what each line stands for, and its 512 numbers as signed bytes."""
    model, tokenizer = sys.argv[1:3]
    book = json.loads(Path(tokenizer).read_text(encoding="utf8"))["model"]
    merges = {tuple(pair.split(" ") if isinstance(pair, str) else pair): i for i, pair in enumerate(book["merges"])}
    words = json.loads((ROOT / "tools/picture-words.json").read_text(encoding="utf8"))
    lines = [(item, word) for item, several in words.items() for word in several]
    session = onnxruntime.InferenceSession(model, providers=["CPUExecutionProvider"])
    blank = np.zeros((1, 3, 224, 224), np.float32)
    table, total = letters(), []
    for sentence in SENTENCES:
        rows = []
        for _, word in lines:
            ids = np.array([tokens(sentence.format(word), book["vocab"], merges, table)], np.int64)
            row = session.run(["text_embeds"], {"input_ids": ids, "attention_mask": np.ones_like(ids), "pixel_values": blank})[0][0]
            rows.append(row / np.linalg.norm(row))
        total.append(rows)
    mean = np.mean(total, axis=0)
    mean /= np.linalg.norm(mean, axis=1, keepdims=True)
    scale = 127 / np.abs(mean).max()
    numbers = base64.b64encode(np.round(mean * scale).astype(np.int8).tobytes()).decode()
    out = ROOT / "vendor/look/words.json"
    out.write_text(json.dumps({"items": [item for item, _ in lines], "length": mean.shape[1], "scale": float(scale), "numbers": numbers}) + "\n", encoding="utf8")
    print(f"{len(lines)} lines, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
