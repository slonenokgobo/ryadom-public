"""GigaAM input features: read what the browser uploads, and convert recordings saved for Whisper.

New clips carry GigaAM's own log-mel features. Clips saved before the switch carry Whisper's
input features. Both use a 160-sample hop at 16 kHz, so a Whisper clip converts frame by frame:
on one speaker's 60 recordings a model trained on converted clips and tested on real GigaAM
features picked the right phrase as often as one trained on real features. numpy only.
"""
import numpy as np

MAGIC = b'GA64'
MELS = 64
WHISPER = 80 * 3000
MAX_FRAMES = 3000
FLOOR, CEIL = np.log(1e-9), np.log(1e9)


def _triangles(fft_freqs, edges):
    diff = np.diff(edges)
    slopes = edges[None, :] - fft_freqs[:, None]
    return np.maximum(0, np.minimum(-slopes[:, :-2] / diff[:-1], slopes[:, 2:] / diff[1:]))


def gigaam_filters():
    """torchaudio MelSpectrogram filters for GigaAM: 161 bins, 64 HTK mels, 0-8000 Hz, no norm."""
    mel = lambda f: 2595.0 * np.log10(1.0 + f / 700.0)
    hz = lambda m: 700.0 * (10 ** (m / 2595.0) - 1.0)
    return _triangles(np.linspace(0, 8000, 161), hz(np.linspace(mel(0), mel(8000), MELS + 2)))


def whisper_filters():
    """Whisper's filters: 201 bins, 80 Slaney mels with Slaney area normalisation."""
    def mel(f):
        f = np.asarray(f, dtype=np.float64)
        return np.where(f < 1000, 3 * f / 200, 15 + 27 * np.log(np.maximum(f, 1e-9) / 1000) / np.log(6.4))
    def hz(m):
        m = np.asarray(m, dtype=np.float64)
        return np.where(m < 15, 200 * m / 3, 1000 * np.exp(np.log(6.4) * (m - 15) / 27))
    edges = hz(np.linspace(mel(0), mel(8000), 82))
    return _triangles(np.linspace(0, 8000, 201), edges) * (2.0 / (edges[2:] - edges[:-2]))


def _mapping():
    """log g = A @ log w + b: per-band power density, interpolated between band centres."""
    w, g = whisper_filters(), gigaam_filters()
    f400, f320 = np.linspace(0, 8000, 201), np.linspace(0, 8000, 161)
    centre_w = (w.T * f400).sum(1) / w.sum(0)
    centre_g = (g.T * f320).sum(1) / g.sum(0)
    A = np.stack([np.interp(centre_g, centre_w, np.eye(80)[j]) for j in range(80)], 1)
    window = (np.hanning(321)[:-1] ** 2).sum() / (np.hanning(401)[:-1] ** 2).sum()
    return A, np.log(g.sum(0) * window) - A @ np.log(w.sum(0))


_A, _B = _mapping()


def from_whisper(x):
    """Whisper input features [80, 3000] (log10, floored at max-8, (x+4)/4, zero-padded) -> [64, frames]."""
    x = np.asarray(x, dtype=np.float64).reshape(80, 3000)
    floor = x.min()
    active = np.flatnonzero((x > floor + 1e-6).any(0))
    end = int(active[-1]) + 1 if len(active) else 2
    # Whisper frames are centred on the hop, GigaAM's start on it: frame i+1 lines up with frame i.
    ln = (4.0 * x[:, 1:max(end, 2)] - 4.0) * np.log(10.0)
    return np.clip(_A @ ln + _B[:, None], FLOOR, CEIL).astype(np.float32)


def read(payload):
    """Decrypted clip payload after the 32-byte reply key -> GigaAM features [64, frames]."""
    if payload[:4] == MAGIC:
        x = np.frombuffer(payload[4:], dtype='<f4')
        if not x.size or x.size % MELS or x.size // MELS > MAX_FRAMES:
            raise ValueError('Invalid feature data')
        x = x.reshape(MELS, -1).copy()
        if not np.isfinite(x).all() or x.min() < FLOOR - 1e-3 or x.max() > CEIL + 1e-3:
            raise ValueError('Invalid feature data')
        return x
    x = np.frombuffer(payload, dtype='<f4')
    if x.size != WHISPER or not np.isfinite(x).all() or np.abs(x).max() > 100:
        raise ValueError('Invalid feature data')
    return from_whisper(x)
