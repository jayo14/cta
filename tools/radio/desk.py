"""The mixing desk: tone, levelling, echo, room and the final loudness. Everything works on arrays shaped (samples, 2)."""
import numpy as np
import scipy.signal as sig

SR = 44100
def gain(db): return 10 ** (db / 20)
def stereo(a): return np.stack([a, a], 1) if a.ndim == 1 else a


def _rbj(kind, f, q=.71, db=0.0):
    w = 2 * np.pi * min(f, SR * .47) / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q); A = 10 ** (db / 40)
    if kind == 'low': b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'high': b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'bell': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'lowshelf':
        r = 2 * np.sqrt(A) * al; b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]; a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    else:
        r = 2 * np.sqrt(A) * al; b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]; a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    return np.array(b) / a[0], np.array(a) / a[0]


def eq(a, spec):
    """spec: 'hp120 lp9000 b2500+3/1.2 ls150-4 hs7000+2' (cut below, cut above, bell with width, low shelf, high shelf)."""
    for w in spec.split():
        if w[:2] in ('hp', 'lp'): b, c = _rbj('high' if w[0] == 'h' else 'low', float(w[2:]))
        else:
            k = 'bell' if w[0] == 'b' else 'lowshelf' if w[:2] == 'ls' else 'highshelf'; r = w[1:] if k == 'bell' else w[2:]
            i = max(r.find('+'), r.find('-')); g, _, q = r[i:].partition('/'); b, c = _rbj(k, float(r[:i]), float(q or .8), float(g))
        a = np.stack([sig.lfilter(b, c, np.ascontiguousarray(a[:, i])) for i in range(a.shape[1])], 1) if a.ndim > 1 else sig.lfilter(b, c, a)
    return a


def envelope(a, up=.004, down=.12, hop=64):
    """How loud a track is over time, rising and falling like a level meter; one value per `hop` samples."""
    m = np.abs(a).max(1) if a.ndim > 1 else np.abs(a); n = len(m) // hop + 1; m = np.pad(m, (0, n * hop - len(m))).reshape(n, hop).max(1)
    u, d = np.exp(-hop / SR / up), np.exp(-hop / SR / down); out = np.empty(n); y = 0.0
    for i, x in enumerate(m): y = x + (y - x) * (u if x > y else d); out[i] = y
    return out


def _spread(g, n, hop=64): return np.interp(np.arange(n), np.arange(len(g)) * hop, g)


def squeeze(a, over=-18.0, ratio=3.0, up=.006, down=.12, makeup=0.0):
    """Compressor: what is louder than `over` dB is turned down by `ratio`."""
    e = 20 * np.log10(envelope(a, up, down) + 1e-6); cut = np.minimum(0, (over - e) * (1 - 1 / ratio)); g = _spread(gain(cut + makeup), len(a))
    return a * (g[:, None] if a.ndim > 1 else g)


def duck(a, key, depth=.5, down=.14):
    """Make room for the kick: the track dips each time `key` strikes."""
    e = envelope(key, .002, down); e = e / (e.max() or 1); return a * _spread(1 - depth * np.minimum(1, e * 1.2), len(a))[:, None]


def warm(a, drive=1.5): return np.tanh(a * drive) / np.tanh(drive)


def chorus(a, depth=.0022, rate=.7, mix=.35, base=.012):
    """A second, slightly wandering copy left and right: a clean guitar becomes wide."""
    a = stereo(a); n = len(a); t = np.arange(n) / SR; k = np.arange(n); out = a * (1 - mix * .4)
    for c, ph in ((0, 0), (1, 1.7)): out[:, c] += mix * np.interp(k - SR * (base + depth * np.sin(2 * np.pi * rate * t + ph)), k, a[:, c])
    return out


def rotor(a, slow=.8, fast=6.4, speed=None):
    """An organ's turning speaker. `speed`: 0..1 per sample, slow to fast (None: slow)."""
    a = stereo(a).mean(1); n = len(a); s = np.zeros(n) if speed is None else sig.lfilter([1 / (.9 * SR)], [1, -(1 - 1 / (.9 * SR))], speed); f = slow + (fast - slow) * s
    p = 2 * np.pi * np.cumsum(f) / SR; k = np.arange(n); d = .5 + .5 * s
    return np.stack([np.interp(k - SR * (.003 + .00045 * d * np.sin(p + o)), k, a) * (1 - .32 * d * (.5 + .5 * np.sin(p + o + 1.2))) for o in (0, 2.2)], 1)


def tremolo(a, rate=5, depth=.3): return a * (1 - depth * (.5 + .5 * np.sin(2 * np.pi * rate * np.arange(len(a)) / SR)))[:, None]


def echo(a, sec, back=.35, tone=3200, cross=True):
    """A repeating echo that jumps from side to side and gets darker each time. Returns only the echo."""
    a = stereo(a); n = len(a); d = int(sec * SR); out = np.zeros_like(a); s = eq(a, f'hp220 lp{tone}'); g = 1.0
    for i in range(1, 9):
        if i * d >= n or g < .02: break
        s = s[:, ::-1] if cross else s; out[i * d:] += s[:n - i * d] * g; g *= back; s = eq(s, f'lp{tone}')
    return out


_rooms = {}
def room(a, size=1.2, tone=5200, pre=.012, seed=3):
    """The sound of a room: noise that dies away in `size` seconds, high notes first. Returns only the room."""
    key = (size, tone, pre)
    if key not in _rooms:
        r = np.random.default_rng(seed); n = int(SR * size * 1.15); t = np.arange(n) / SR; ir = np.zeros((n, 2))
        for lo, hi, k in ((90, 500, 1.0), (500, 2000, .92), (2000, tone, .62), (tone, 14000, .3)):
            ir += sig.sosfilt(sig.butter(1, [lo, min(hi, 20000)], 'band', fs=SR, output='sos'), r.standard_normal((n, 2)), axis=0) * np.exp(-6.9 * t / (size * k))[:, None]
        for i in range(9): j = int(SR * r.uniform(.004, .045)); ir[j, i % 2] += r.uniform(-9, 9) * np.exp(-i * .15)
        ir = np.concatenate([np.zeros((int(pre * SR), 2)), ir]); _rooms[key] = ir / np.sqrt((ir ** 2).sum(0).mean())
    ir = _rooms[key]; a = eq(stereo(a), 'hp180'); return np.stack([sig.fftconvolve(a[:, c], ir[:, c])[:len(a)] for c in (0, 1)], 1)


def pan(a, p):
    """-1 left … 1 right, equal loudness on the way."""
    a = stereo(a); x = (p + 1) * np.pi / 4; return a * np.array([np.cos(x), np.sin(x)]) * 1.414


def _ears(n):
    """How much an ear counts each frequency (ITU-R BS.1770 K-weighting), for blocks of n samples."""
    w = np.exp(-2j * np.pi * np.fft.rfftfreq(n)); h = 1.0
    for kind, f, q, db in (('highshelf', 1500.0, .7071, 4.0), ('high', 38.0, .5, 0.0)):
        b, a = _rbj(kind, f, q, db); h = h * (b[0] + b[1] * w + b[2] * w * w) / (a[0] + a[1] * w + a[2] * w * w)
    return np.abs(h) ** 2


def loudness(a, block=.4):
    """How loud it is to an ear, in LUFS, silence left out (BS.1770, blocks of 0.4 s)."""
    a = stereo(a); n = int(SR * block); m = len(a) // n
    if not m: return -99.0
    k = _ears(n); p = np.zeros(m)
    for c in (0, 1):
        x = a[:m * n, c].reshape(m, n); on = np.abs(x).max(1) > 1e-6
        if on.any(): f = np.abs(np.fft.rfft(x[on], axis=1)) ** 2 * k; p[on] += (2 * f.sum(1) - f[:, 0] - f[:, -1]) / n ** 2
    p = p[p > 10 ** ((-70 + .691) / 10)]
    if not len(p): return -99.0
    p = p[p > p.mean() * .1]; return float(-.691 + 10 * np.log10(p.mean()))


RECORD = {31: -7, 62: 0, 125: -1, 250: -3.5, 500: -5.5, 1000: -7.5, 2000: -9.5, 4000: -12, 8000: -16.5, 16000: -26}  # tone of an average pop record, octave by octave, in dB


def octaves(a):
    """How strong each octave is, in dB."""
    m = stereo(a).mean(1); n = 1 << 14; k = len(m) // n; P = (np.abs(np.fft.rfft(m[:k * n].reshape(k, n) * np.hanning(n), axis=1)) ** 2).mean(0); f = np.fft.rfftfreq(n, 1 / SR)
    return {o: 10 * np.log10(P[(f >= o / 2 ** .5) & (f < o * 2 ** .5)].sum() + 1e-12) for o in RECORD}


def tone(a, amount=.6, limit=4.0, low=0.0):
    """Lean the whole mix towards the tone of an average record. low: how many dB more (or less) weight the style wants at the bottom."""
    b = octaves(a); want = {o: RECORD[o] + (low if o < 100 else 0) for o in RECORD}; ref = np.mean([b[o] - want[o] for o in (125, 250, 500, 1000, 2000)])
    for o in RECORD:
        g = float(np.clip((want[o] + ref - b[o]) * amount, -limit, limit))
        if abs(g) > .3: a = eq(a, f"{'ls45' if o == 31 else 'hs11000' if o == 16000 else f'b{o}'}{g:+.1f}/1.1")
    return a


def master(a, target=-14.0, ceiling=-1.2, low=0.0):
    """Tone, glue, a touch of warmth, then the same loudness for every song without letting a peak through."""
    a = tone(eq(a, 'hp28'), low=low); a = squeeze(a, -16 + 20 * np.log10(np.sqrt((a ** 2).mean()) * 5 + 1e-9), 1.8, .02, .2)
    for _ in range(3):
        a = a * gain(target - loudness(a)); a = np.where(np.abs(a) > .6, np.sign(a) * (.6 + .5 * np.tanh((np.abs(a) - .6) / .5)), a)
        c = gain(ceiling); m = np.abs(a).max(1); hop = 32; n = len(m) // hop + 1; k = np.pad(m, (0, n * hop - len(m))).reshape(n, hop).max(1)
        w = 9; k = np.max(np.stack([np.roll(k, i) for i in range(-w, w + 1)]), 0); g = np.minimum(1, c / np.maximum(k, 1e-9)); g = np.convolve(np.pad(g, w, 'edge'), np.hanning(2 * w + 3)[1:-1] / np.hanning(2 * w + 3).sum(), 'valid')
        a = np.clip(a * _spread(g, len(a), hop)[:, None], -c, c)
    return a
