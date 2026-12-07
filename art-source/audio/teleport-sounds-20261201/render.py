"""Render the original teleport cues as 32 kHz mono PCM WAV files."""

import wave
from pathlib import Path

import numpy as np


RATE = 32_000
SOURCE = Path(__file__).resolve().parent


def sweep(t, base, bend):
    return np.sin(2 * np.pi * (base * t + bend * t**2 / 2))


def air(t, center_hz, width_hz, seed):
    noise = np.random.default_rng(seed).normal(size=len(t))
    frequencies = np.fft.rfftfreq(len(t), 1 / RATE)
    band = np.exp(-.5 * ((frequencies - center_hz) / width_hz) ** 2)
    filtered = np.fft.irfft(np.fft.rfft(noise) * band, n=len(t))
    return filtered / np.std(filtered)


def export(name, samples, peak):
    # Fade both edges to zero to avoid a click from the audio buffer itself.
    edge = RATE // 200
    fade = np.linspace(0, 1, edge)
    samples[:edge] *= fade
    samples[-edge:] *= fade[::-1]
    pcm = np.round(samples * (peak * 32767 / np.max(np.abs(samples)))).astype('<i2')
    with wave.open(str(SOURCE / f'teleport-{name}.wav'), 'wb') as file:
        file.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        file.writeframes(pcm.tobytes())


def departure():
    t = np.arange(round(.145 * RATE)) / RATE
    progress = t / t[-1]
    draw = (1 - np.exp(-t / .010)) * (1 - progress) ** 1.7
    airy = .10 * air(t, 950, 740, 97) + .047 * air(t, 2250, 570, 98)
    tone = .31 * sweep(t, 180, 3900) + .10 * sweep(t, 380, 7300)
    export('departure', draw * (tone + airy), .73)


def arrival():
    t = np.arange(round(.350 * RATE)) / RATE
    attack = 1 - np.exp(-t / .003)
    soft_burst = .16 * air(t, 760, 490, 105) * np.exp(-t / .037)
    body = .26 * sweep(t, 250, -420) * np.exp(-t / .039)
    bell = .23 * sweep(t, 659.25, 0) * np.exp(-t / .080)
    bell += .105 * sweep(t, 987.77, 0) * np.exp(-t / .112)
    bell += .068 * sweep(t, 1589, -28) * np.exp(-t / .047)
    export('arrival', attack * (soft_burst + body + bell), .70)


if __name__ == '__main__':
    departure()
    arrival()
