#!/usr/bin/env python3
"""Synthesizes the two chimes (stdlib only): python3 make.py [outdir]"""
import math
import struct
import sys
import wave
from pathlib import Path

RATE = 44100
PEAK = 0.5  # leaves headroom; the mod's `volume` option scales from here

# (frequency multiple, amplitude, how much faster it fades than the fundamental)
BELL = [(1.0, 1.0, 1.0), (2.0, 0.22, 1.7), (3.0, 0.08, 2.4), (4.2, 0.03, 3.2)]


def note(freq, seconds, fade):
    samples = []
    attack = int(RATE * 0.005)
    for i in range(int(RATE * seconds)):
        t = i / RATE
        value = sum(
            amp * math.sin(2 * math.pi * freq * mult * t) * math.exp(-t * speed / fade)
            for mult, amp, speed in BELL
        )
        if i < attack:  # raised-cosine attack, so the note starts without a click
            value *= 0.5 - 0.5 * math.cos(math.pi * i / attack)
        samples.append(value)
    return samples


def mix(notes, seconds):
    """notes: (start in seconds, samples)"""
    out = [0.0] * int(RATE * seconds)
    for start, samples in notes:
        offset = int(RATE * start)
        for i, value in enumerate(samples):
            if offset + i < len(out):
                out[offset + i] += value
    tail = int(RATE * 0.03)
    for i in range(tail):  # fade the last 30 ms to silence
        out[-1 - i] *= i / tail
    scale = PEAK / max(abs(v) for v in out)
    return [v * scale for v in out]


def write(path, samples):
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", round(v * 32767)) for v in samples))


out = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)

G5, C6, E6 = 783.99, 1046.50, 1318.51

# done: a rising fourth that resolves, left to ring
write(out / "done.wav", mix([(0.0, note(G5, 0.5, 0.16)), (0.13, note(C6, 0.62, 0.2))], 0.78))

# question: the same high note knocked twice, short
write(out / "question.wav", mix([(0.0, note(E6, 0.22, 0.07)), (0.15, note(E6, 0.3, 0.09))], 0.48))
