"""The sounds the radio songs are made of.

Three sources, all free to ship in a game:
  - VCSL, real recordings of drums, bells, shakers and saxophones (CC0): https://github.com/sgossner/VCSL
  - MuseScore General, a bank with guitars, basses, organs and horns (MIT): Debian/Ubuntu package musescore-general-soundfont-lossless
  - a few drums built from scratch below (dance kicks, the log drum, the gliding voice of the talking drum)
"""
import glob, os, re
import numpy as np
import scipy.signal as sig
import soundfile as sf
import fluidsynth
from ctypes import c_void_p, c_int, c_float, POINTER

SR = 44100
VCSL = os.environ.get('VCSL', os.path.expanduser('~/vcsl'))
BANK = os.environ.get('SOUNDFONT', '/usr/share/sounds/sf2/MuseScore_General_Full.sf2')
RNG = np.random.default_rng(7)


def read(path):
    """A recording as mono at 44.1 kHz, cut to start at its first sound and with its loudest point at 1."""
    a, sr = sf.read(path, dtype='float64')
    if a.ndim > 1: a = a.mean(1)
    a = a - a.mean()
    if sr != SR: a = sig.resample_poly(a, 147, 160) if sr == 48000 else sig.resample(a, int(len(a) * SR / sr))
    top = np.abs(a).max() or 1
    first = int(np.argmax(np.abs(a) > top * .03))
    a = a[max(0, first - 40):] / top
    a[:20] *= np.linspace(0, 1, 20)
    return a


def varispeed(a, rate):
    """Play `a` with a speed that changes from sample to sample (rate: one value per output sample)."""
    pos = np.cumsum(rate) - rate[0]
    pos = pos[pos < len(a) - 1]
    return np.interp(pos, np.arange(len(a)), a)


def shift(a, semis):
    if abs(semis) < 1e-3: return a
    r = 2 ** (semis / 12)
    return np.interp(np.arange(0, len(a) - 1, r), np.arange(len(a)), a)


# ---- struck things: name -> list of (how hard, [takes]) -------------------------------------------------------------
M, I = 'Membranophones/Struck Membranophones/', 'Idiophones/Struck Idiophones/'
HITS = {
    'tumba': M + 'Conga/Tumba_HitN_v{1,2,3,4}_rr*', 'conga': M + 'Conga/Conga_HitN_v{1,2,3}_rr*', 'quinto': M + 'Conga/Quinto_HitN_v{1,2,3}_rr*',
    'congam': M + 'Conga/Conga_HitFM_v{1,2}_rr*', 'quintom': M + 'Conga/Quinto_HitFM1_v{1,2}_rr*', 'tumbam': M + 'Conga/Tumba_HitFM_v{2,3,4}_rr*',
    'bongoh': M + 'Bongos/BongoH_Hit1_v{1,2,3}_rr*', 'bongol': M + 'Bongos/BongoL_Hit1_v{1,2,3}_rr*', 'bongom': M + 'Bongos/BongoH_HitMuted1_v{1,2,3}_rr*',
    'frame': M + 'Frame Drum/HDrumL_Hit_v{2,3}_rr*', 'frames': M + 'Frame Drum/HDrumS_Hit_v{2,3}_rr*',
    'tomh': M + 'Tom 1/Mallet/TomH_HitM_v{2,3,4}_rr*', 'toml': M + 'Tom 2/Mallet/TomL_HitM_v{2,3,4}_rr*',
    'tomhs': M + 'Tom 1/Stick/TomH_HitS_v{2,3,4}_rr*', 'tomls': M + 'Tom 2/Stick/TomL_HitS_v{2,3,4}_rr*',
    'snare': M + 'Snare Drum, Modern 2/Snare3M_HitSN_v{2,3,4,5}_rr*', 'snare2': M + 'Snare Drum, Modern 1/Snare2_HitSN_v{3,5,6,7,9}_rr*',
    'rim': M + 'Snare Drum, Modern 2/Snare3M_Xstick_v{2}_rr*', 'rim2': M + 'Snare Drum, Modern 3/Snare4_Xstick_v{2}_rr*', 'rimshot': M + 'Snare Drum, Modern 3/Snare4_rimshot_v{2,4}_rr*',
    'darbd': M + 'Darbuka/Darbuka_1_hit_vl{1,2}_rr*', 'darbk': M + 'Darbuka/Darbuka_3_hit_vl{1,2}_rr*', 'darbs': M + 'Darbuka/Darbuka_5_hit_vl{1,2}_rr*',
    'agogoh': I + 'Agogo Bells/Agogo_High_v{1,2,3}_rr*', 'agogol': I + 'Agogo Bells/Agogo_Low_v{1,2}_rr*',
    'bell': I + 'Cowbells/Cowbell1_Normal_v{2,3}_rr*', 'bellm': I + 'Cowbells/Cowbell2_Muted_v{2,3}_rr*', 'bell2': I + 'Cowbells/Cowbell2_Normal_v{2,3}_rr*',
    'clave': I + 'Claves/Claves1_Hit_v{1,2,3}_rr*', 'clave2': I + 'Claves/Claves2_Hit_v{1,2,3}_rr*',
    'cabasa': I + 'Cabasa/Cabasa1_Hit_rr*', 'rub': I + 'Cabasa/Cabasa1_Rub_v{1,2}_rr*',
    'shd': I + 'Shaker, Small/Mid_ShakerHighFaster_Down_rr*', 'shu': I + 'Shaker, Small/Mid_ShakerHighFaster_Up_rr*',
    'shld': I + 'Shaker, Small/Mid_ShakerLowFaster_Down_rr*', 'shlu': I + 'Shaker, Small/Mid_ShakerLowFaster_Up_rr*',
    'bigd': I + 'Shaker, Large/LShaker_Shake1D_rr*', 'bigu': I + 'Shaker, Large/LShaker_Shake1U_rr*', 'bighit': I + 'Shaker, Large/LShaker_Hit_rr*',
    'wood': I + 'Woodblock/wood_click_f_rr*', 'wood2': I + 'Woodblock/wood_click3_vl{1,2}*', 'tamb': I + 'Tambourine 1/Tamb1_Hit_v{1,2}_rr*', 'tambs': I + 'Tambourine 1/Tamb1_Shake_rr*',
    'slith': I + 'Slit Drum/LogDrumHi_MedM_v{1,2,3}_rr*', 'slitl': I + 'Slit Drum/LogDrumLo_MedM_v{1,2,3}_rr*',
    'hat': I + 'Hi-Hat Cymbal/HiHat_HitC_v{1,2,3,4}_rr*', 'hato': I + 'Hi-Hat Cymbal/HiHat_HitO_rr*', 'hatl': I + 'Hi-Hat Cymbal/HiHat_HitLoose_rr*', 'hatp': I + 'Hi-Hat Cymbal/HiHat_Close_rr*',
    'claps': I + 'Claps/Clap_rr*', 'clap1': I + 'Claps/SoloClap_vl{2,3,4}*', 'crash': I + 'Suspended Cymbal 1/susCymb1_hit_stick_f1*', 'ridebell': I + 'Suspended Cymbal 1/susCymb1_hit_bell_mf1*', 'swell': I + 'Suspended Cymbal 1/susCymb1_cresc_2s*',
    'cajonb': I + 'Cajon/Cajon_hit1_{mp,f,fff}_rr*', 'cajons': I + 'Cajon/Cajon_hit3_{p,mp,f}_rr*', 'guiro': I + 'Guiro/Guiro_Fast_rr*', 'guiroh': I + 'Guiro/Guiro_Hit_rr*',
}
_hits, _turn = {}, {}


def _expand(p):
    m = re.search(r'\{([^}]*)\}', p)
    return [p[:m.start()] + v + p[m.end():] for v in m.group(1).split(',')] if m else [p]


def attack(a):
    """How long after its start a recording is heard as struck (a shaker swells before its accent), in samples."""
    e = sig.lfilter([.02], [1, -.98], np.abs(a[:int(.2 * SR)])); return int(np.argmax(e > e.max() * .5)) if len(e) else 0


def hit(name, vel=.8):
    """One stroke: the take that fits how hard it is played, a different one each time."""
    if name in MADE:
        if name not in _hits: _hits[name] = [[MADE[name]() for _ in range(3)]]
    elif name not in _hits:
        layers = []
        for p in _expand(HITS[name]):
            fs = sorted(glob.glob(os.path.join(glob.escape(VCSL), p + '.wav')))
            if fs: layers.append([read(f) for f in fs])
        if not layers: raise FileNotFoundError(f'{name}: {HITS[name]} not found in {VCSL}')
        _hits[name] = layers
    L = _hits[name]
    takes = L[min(len(L) - 1, int(vel ** 1.3 * len(L)))]
    _turn[name] = k = _turn.get(name, -1) + 1
    return takes[k % len(takes)] * vel ** 1.5


# ---- drums built from scratch ---------------------------------------------------------------------------------------
def _t(sec): return np.arange(int(SR * sec)) / SR
def _noise(n): return RNG.standard_normal(n)
def _bp(a, lo, hi, order=2): return sig.sosfilt(sig.butter(order, [lo, hi], 'band', fs=SR, output='sos'), a)
def _hp(a, f, order=2): return sig.sosfilt(sig.butter(order, f, 'high', fs=SR, output='sos'), a)
def _lp(a, f, order=2): return sig.sosfilt(sig.butter(order, f, 'low', fs=SR, output='sos'), a)
def _norm(a): return a / (np.abs(a).max() or 1)


def kick(f0=48, f1=165, drop=.035, decay=.16, click=.25, drive=1.6, sec=.5):
    """A dance kick: a sine that falls quickly from f1 to f0, and a short click for the beater."""
    t = _t(sec); f = f0 + (f1 - f0) * np.exp(-t / drop)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)
    c = _bp(_noise(len(t)), 1800, 6500) * np.exp(-t / .004)
    a = np.tanh((body + click * _norm(c)) * drive) / np.tanh(drive)
    a[-600:] *= np.linspace(1, 0, 600)
    return _norm(a)


def clap808():
    t = _t(.4); n = _bp(_noise(len(t)), 900, 3200, 1); e = np.zeros_like(t)
    for d in (0, .011, .021): e += np.where(t >= d, np.exp(-np.maximum(0, t - d) / .004), 0)
    e += np.where(t >= .03, np.exp(-np.maximum(0, t - .03) / .07), 0) * .75
    return _norm(n * e)


def snap():
    t = _t(.2); return _norm(_bp(_noise(len(t)), 1500, 4200) * np.exp(-t / .012) + .4 * _bp(_noise(len(t)), 2400, 3000, 3) * np.exp(-t / .04))


def hat808(decay=.03):
    t = _t(max(.12, decay * 5)); s = sum(sig.square(2 * np.pi * f * t) for f in (3176, 4212, 5377, 6283, 7631, 8420))
    return _norm(_hp(s + 1.5 * _noise(len(t)), 7200, 3) * np.exp(-t / decay))


def rim808():
    t = _t(.12); return _norm((np.sin(2 * np.pi * 1720 * t) + .7 * np.sin(2 * np.pi * 485 * t)) * np.exp(-t / .012) + .25 * _hp(_noise(len(t)), 3000) * np.exp(-t / .004))


def whistle():
    t = _t(.34); f = 2350 + 90 * np.sin(2 * np.pi * 26 * t); e = np.minimum(1, t / .012) * np.minimum(1, (.34 - t) / .05)
    return _norm((np.sin(2 * np.pi * np.cumsum(f) / SR) + .18 * _bp(_noise(len(t)), 2000, 3200)) * e * (.75 + .25 * np.sin(2 * np.pi * 26 * t)))


def vinyl(n, seed=5):
    """An old record going round: a little hiss and small clicks, left and right different."""
    r = np.random.default_rng(seed); a = _bp(r.standard_normal((2, n)), 400, 7000, 1) * .02
    for c in (0, 1): k = r.integers(0, n, int(n / SR * 7)); a[c, k] += r.exponential(.5, len(k)) * r.choice((-1, 1), len(k))
    return _lp(_hp(a, 500, 1), 5200, 1).T


def fan(n, seed=6):
    """A ceiling fan: air that comes round three times a second and a low hum."""
    r = np.random.default_rng(seed); t = np.arange(n) / SR; a = _bp(r.standard_normal((2, n)), 120, 900, 1) * (.6 + .4 * np.sin(2 * np.pi * 2.9 * t) ** 2)
    return (a * .5 + .12 * np.sin(2 * np.pi * 98 * t)).T


MADE = {
    'kick': lambda: kick(), 'kicks': lambda: kick(54, 190, .022, .09, .35, 1.8, .3), 'kickd': lambda: kick(44, 120, .05, .24, .12, 1.4, .7), 'kickl': lambda: kick(58, 150, .03, .11, .5, 1.5, .35),
    'clap808': clap808, 'snap': snap, 'hat8': lambda: hat808(.022), 'hat8o': lambda: hat808(.13), 'rim8': rim808, 'whistle': whistle,
}


def logdrum(midi, dur=.42, vel=.9, drive=2.6, glide=0.0):
    """The amapiano log drum: a tuned drum between a kick and a bass. A sine whose own harmonics open for an instant and close, pushed until it is thick."""
    n = int(SR * (dur + .25)); t = np.arange(n) / SR; f0 = 440 * 2 ** ((midi - 69) / 12)
    f = f0 * (1 + 1.1 * np.exp(-t / .011) + .06 * np.exp(-t / .05)) * 2 ** (glide / 12 * np.clip((t - .05) / .12, 0, 1))
    p = 2 * np.pi * np.cumsum(f) / SR; ix = vel * (2.4 * np.exp(-t / .045) + .55)
    a = np.sin(p + ix * np.sin(p) + .35 * ix * np.sin(2.01 * p))
    k = _bp(_noise(n), 700, 2600) * np.exp(-t / .006)
    e = np.minimum(1, t / .0015) * np.exp(-t / (dur * .62)) * np.clip((dur + .22 - t) / .12, 0, 1)
    a = np.tanh((a * e + .3 * _norm(k) * vel) * drive) / np.tanh(drive)
    return _norm(a) * vel


def sub(midi, dur, vel=.8, slide=None):
    """A round sine bass with a little growl; `slide` = semitones it glides to over its length."""
    n = int(SR * (dur + .06)); t = np.arange(n) / SR; f = 440 * 2 ** ((midi - 69) / 12) * (1 + .5 * np.exp(-t / .008))
    if slide: f = f * 2 ** (slide / 12 * np.clip((t - dur * .35) / (dur * .5), 0, 1))
    p = 2 * np.pi * np.cumsum(f) / SR; e = np.minimum(1, t / .006) * np.clip((dur + .05 - t) / .05, 0, 1) * (.35 + .65 * np.exp(-t / .5))
    return np.tanh((np.sin(p) + .22 * np.sin(2 * p) + .08 * np.sin(3 * p)) * e * 1.5) * .8 * vel


def talk(path, dur, vel=.9, body='tomh'):
    """The talking drum: one stroke whose pitch the player bends by squeezing the strings. `path` = pitches in semitones it passes through, first at the stroke."""
    base = _talkbody(body); n = int(SR * min(1.1, dur + .28)); t = np.linspace(0, 1, n)
    where = np.linspace(0, min(1, dur / (n / SR)), len(path)); semis = np.interp(t, where, path) if len(path) > 1 else np.full(n, float(path[0]))
    semis = sig.lfilter([.004], [1, -.996], semis - semis[0]) + semis[0]
    a = varispeed(base, 2 ** (semis / 12)); m = len(a)
    e = np.clip((n - np.arange(m)) / (SR * .09), 0, 1)
    return a * e * vel ** 1.4


_body = {}
def _talkbody(kind):
    """The drum itself: two skins that ring at one clear pitch (here C3, 130.8 Hz), struck with a bent stick."""
    if kind in _body: return _body[kind]
    t = _t(2.2); f0 = 130.81; a = np.zeros_like(t)
    for r, g, d in ((1, 1, .34), (1.51, .42, .17), (2.0, .5, .2), (2.44, .2, .1), (3.02, .22, .09), (3.9, .1, .06), (4.95, .07, .045)):
        a += g * np.sin(2 * np.pi * f0 * r * t * (1 + .012 * np.exp(-t / .02)) + RNG.uniform(0, 6)) * np.exp(-t / d)
    stick = _bp(_noise(len(t)), 900, 5200) * np.exp(-t / .0045); skin = _bp(_noise(len(t)), 180, 900) * np.exp(-t / .022)
    _body[kind] = a = _norm(a / 1.6 + .5 * _norm(stick) + .28 * _norm(skin)); a[:12] *= np.linspace(0, 1, 12)
    return a


# ---- a wordless voice ------------------------------------------------------------------------------------------------
# Where the mouth resonates for each vowel (Hz, level in dB, width in Hz): the table in the Csound manual, tenor and soprano.
VOWELS = {
    'm': {'a': ((650, 0, 80), (1080, -6, 90), (2650, -7, 120), (2900, -8, 130), (3250, -22, 140)), 'e': ((400, 0, 70), (1700, -14, 80), (2600, -12, 100), (3200, -14, 120), (3580, -20, 120)),
          'i': ((290, 0, 40), (1870, -15, 90), (2800, -18, 100), (3250, -20, 120), (3540, -30, 120)), 'o': ((400, 0, 40), (800, -10, 80), (2600, -12, 100), (2800, -12, 120), (3000, -26, 120)), 'u': ((350, 0, 40), (600, -20, 60), (2700, -17, 100), (2900, -14, 120), (3300, -26, 120))},
    'f': {'a': ((800, 0, 80), (1150, -6, 90), (2900, -32, 120), (3900, -20, 130), (4950, -50, 140)), 'e': ((350, 0, 60), (2000, -20, 100), (2800, -15, 120), (3600, -40, 150), (4950, -56, 200)),
          'i': ((270, 0, 60), (2140, -12, 90), (2950, -26, 100), (3900, -26, 120), (4950, -44, 120)), 'o': ((450, 0, 70), (800, -11, 80), (2830, -22, 100), (3800, -22, 130), (4950, -50, 135)), 'u': ((325, 0, 50), (700, -16, 60), (2700, -35, 170), (3800, -40, 180), (4950, -60, 200))},
}


def sing(line, sec, *a, **k):
    """`_sing`, phrase by phrase, so the silence between phrases costs nothing."""
    out = np.zeros(int(sec * SR)); part = []
    for e in line + [None]:
        if part and (e is None or e[0] > part[-1][0] + part[-1][1] + .35):
            i = max(0, int((part[0][0] - .05) * SR)); x = _sing([(t - i / SR, *r) for t, *r in part], part[-1][0] + part[-1][1] + .25 - i / SR, *a, **k); x = x[:len(out) - i]; out[i:i + len(x)] += x; part = []
        part.append(e)
    return out


def _sing(line, sec, who='m', size=1.0, breath=.05, vib=.22, glide=.05, seed=0):
    """A voice that sings vowels, no words. line: [(start s, length s, midi, vowel or two to move between, how loud)] ; size: 1.06 a smaller head, .95 a bigger one."""
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; f = np.zeros(n); amp = np.zeros(n); since = np.zeros(n); W = {v: np.zeros(n) for v in 'aeiou'}; last = None
    for a, d, m, v, g in line:
        i, j = int(a * SR), min(n, int((a + d) * SR))
        if last is None: f[:i] = m
        elif i > last[0]: f[last[0]:i] = last[1]
        f[i:j] = m; since[i:j] = np.arange(j - i) / SR; k = np.arange(j - i) / SR; amp[i:j] = g * np.minimum(1, k / .025) * np.minimum(1, (d - k) / .05).clip(0) * (.82 + .18 * np.exp(-k / .12))
        x = np.clip(k / max(.05, d) * 1.6 - .3, 0, 1); W[v[0]][i:j] = 1 - x; W[v[-1]][i:j] += x; last = (j, m)
    if last is None: return np.zeros(n)
    f[last[0]:] = last[1]; c = 1 - np.exp(-1 / (glide * .4 * SR)); lag = lambda x, c: sig.lfilter([c], [1, c - 1], x, zi=[(1 - c) * x[0]])[0]
    f = lag(f, c); drift = lag(r.standard_normal(n), 1 - np.exp(-2 * np.pi * 3 / SR)); drift *= .06 / (drift.std() or 1)
    f = f + drift + vib * np.clip((since - .22) / .25, 0, 1) * np.sin(2 * np.pi * (5.3 + .2 * r.standard_normal()) * t + r.uniform(0, 6)); hz = 440 * 2 ** ((f - 69) / 12)
    p = np.cumsum(hz) / SR + r.uniform(); x = p % 1; o = .62; src = np.where(x < o, np.sin(np.pi * x / o) ** 2 * (1 - .55 * x), 0); src = np.diff(src, prepend=src[0]) * SR / hz / 6
    src = _lp(src, 6500, 1) + breath * _hp(r.standard_normal(n), 1500) * (.4 + .6 * (x < o)); k = 1 - np.exp(-2 * np.pi * 9 / SR); out = np.zeros(n)
    for v, w in W.items():
        if not w.any(): continue
        w = lag(w, k); y = np.zeros(n)
        for F, db, bw in VOWELS[who][v]:
            F *= size; R = np.exp(-np.pi * bw / SR); th = 2 * np.pi * F / SR; y += sig.lfilter([(1 - R) * np.sqrt(1 - 2 * R * np.cos(2 * th) + R * R)], [1, -2 * R * np.cos(th), R * R], src) * 10 ** (db / 20)
        out += y * w
    return out * lag(amp, 1 - np.exp(-1 / (.006 * SR)))


# ---- tuned recordings: saxophones, thumb piano, balafon, FM piano ----------------------------------------------------
TUNED = {
    'sax': ('Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato', 'Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato', 'Aerophones/Reed Aerophones/Tenor Saxophone/Staccato'),
    'soprano': ('Aerophones/Reed Aerophones/Saxello/Vibrato', 'Aerophones/Reed Aerophones/Saxello/Non-Vibrato', 'Aerophones/Reed Aerophones/Saxello/Staccato'),
    'thumb': ('Idiophones/Plucked Idiophones/Kalimba, Kenya',), 'balafon': (I + 'Balafon/Traditional Mallet',), 'fm': ('Electrophones/TX81Z/FM Piano',),
}
NAMES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
_tuned = {}


def pitch(a, guess):
    """The real pitch of a recording in MIDI notes: the best repeat length within a semitone of the note in its file name."""
    s = a[int(.12 * SR):int(.12 * SR) + 16384]
    if len(s) < 8192: s = a[:16384]
    if guess > 95 or len(s) < 2048: return float(guess)
    s = s - s.mean(); n = len(s); f = np.fft.rfft(s * np.hanning(n), 2 * n); ac = np.fft.irfft(np.abs(f) ** 2)[:n]
    k = np.arange(int(SR / (440 * 2 ** ((guess + .9 - 69) / 12))), int(SR / (440 * 2 ** ((guess - .9 - 69) / 12))) + 2)
    j = k[np.argmax(ac[k])]; y0, y1, y2 = ac[j - 1], ac[j], ac[j + 1]; d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) or 1)
    return float(69 + 12 * np.log2(SR / (j + np.clip(d, -1, 1)) / 440))


def tuned(name, kind=0):
    if (name, kind) in _tuned: return _tuned[name, kind]
    d = os.path.join(VCSL, TUNED[name][kind]); out = []
    for f in sorted(glob.glob(os.path.join(glob.escape(d), '*.wav'))):
        m = re.search(r'_([A-G]#?)(\d)_', os.path.basename(f))
        if not m: continue
        v = re.search(r'_vl(\d)', f); a = read(f); g = NAMES[m.group(1)] + 12 * (int(m.group(2)) + 2)
        out.append((pitch(a, g), int(v.group(1)) if v else 2, a))
    _tuned[name, kind] = out
    return out


def note(name, midi, dur, vel=.8, kind=0, scoop=0.0, fall=0.0, release=.07):
    """One note on a tuned recording: the nearest pitch, moved to the right one, cut to length. scoop/fall = semitones it slides in from or drops to."""
    S = tuned(name, kind); want = 1 + round(vel * (max(s[1] for s in S) - 1))
    p, _, a = min(S, key=lambda s: abs(s[0] - midi) + .6 * abs(s[1] - want))
    n = int(SR * (dur + release)); k = np.arange(n) / SR; bend = np.zeros(n)
    if scoop: bend -= scoop * np.exp(-k / .045)
    if fall: bend -= fall * np.clip((k - dur * .6) / (dur * .4 + release), 0, 1) ** 1.6
    out = varispeed(a, 2 ** ((midi - p + bend) / 12)); m = len(out); e = np.clip((dur + release - k[:m]) / release, 0, 1) ** 1.4
    return out * e * vel ** 1.2


# ---- the sound bank -------------------------------------------------------------------------------------------------
class Bank:
    """Plays notes through FluidSynth, one instrument at a time, straight into an array."""
    one = None

    def __init__(self):
        self.s = fluidsynth.Synth(samplerate=float(SR), gain=.6, **{'synth.reverb.active': 0, 'synth.chorus.active': 0, 'synth.polyphony': 256})
        self.sf = self.s.sfload(BANK)
        w = fluidsynth._fl.fluid_synth_write_float; w.restype = c_int
        w.argtypes = [c_void_p, c_int, POINTER(c_float), c_int, c_int, POINTER(c_float), c_int, c_int]; self.w = w

    @classmethod
    def get(cls):
        if not cls.one: cls.one = cls()
        return cls.one

    def _run(self, out, a, b):
        while a < b:
            n = min(4096, b - a); L, R = np.zeros(n, np.float32), np.zeros(n, np.float32)
            self.w(self.s.synth, n, L.ctypes.data_as(POINTER(c_float)), 0, 1, R.ctypes.data_as(POINTER(c_float)), 0, 1)
            out[a:a + n, 0] = L; out[a:a + n, 1] = R; a += n

    def play(self, program, notes, length, bank=0, drums=False):
        """notes: (start s, length s, midi, how hard 0..1, bend [(s after the start, semitones), …] or None). Returns (length, 2)."""
        ch = 9 if drums else 0; s = self.s; s.system_reset(); s.program_select(ch, self.sf, 128 if drums else bank, program)
        for c, v in ((101, 0), (100, 0), (6, 12), (7, 110), (10, 64), (11, 127), (2, 110)): s.cc(ch, c, v)  # bends reach 12 semitones
        ev = []
        for t, d, m, v, b in notes:
            i = int(t * SR)
            for dt, x in b or ():  ev.append((i + int(dt * SR), 1, x, 0))
            ev.append((i, 2, int(round(m)), int(np.clip(v * 127, 1, 127)))); ev.append((i + max(200, int(d * SR)), 0, int(round(m)), 0))
            if b: ev.append((i + int(d * SR) + 40, 1, 0, 0))
        ev.sort(key=lambda e: (e[0], e[1])); out = np.zeros((length, 2)); at = 0
        for i, what, x, v in ev:
            i = min(max(0, i), length); self._run(out, at, i); at = max(at, i)
            if what == 2: s.noteon(ch, x, v)
            elif what == 0: s.noteoff(ch, x)
            else: s.pitch_bend(ch, int(np.clip(x / 12 * 8191, -8192, 8191)))
        self._run(out, at, length)
        return out
