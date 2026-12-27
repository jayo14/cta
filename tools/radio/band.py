"""A song: its tempo, form and chords, and the players who read a small notation.

Drums      one character per sixteenth:  X loud  x normal  o soft  . rest   ('x..x..x. ..x.x...')
Melodies   one word per sixteenth: a scale step 1-7 (8 = high 1), with ' or , for an octave up or down, b or # before it,
           - holds the note, . rests, 1+3+5 = together, after it: ! loud  ? soft  ^ short  / slides up into it  \\ falls off;
           5:4 is step 5 for four sixteenths, .:8 eight rests. A bar that does not add up to its sixteenths is an error.
Forms      'intro4 A8 B8 A8 out4': names and lengths in bars; a part says in which of them it plays
Patterns longer than a bar run on from the start of their section, so a two-bar phrase always begins on its first bar.
"""
import re
import numpy as np
import sounds as S
import desk as D

SR = 44100
SCALES = {'major': (0, 2, 4, 5, 7, 9, 11), 'minor': (0, 2, 3, 5, 7, 8, 10), 'dorian': (0, 2, 3, 5, 7, 9, 10), 'mixo': (0, 2, 4, 5, 7, 9, 10)}
ROOT = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
CHORD = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), 'm9': (0, 3, 7, 10, 14), 'maj9': (0, 4, 7, 11, 14), '9': (0, 4, 7, 10, 14), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9),
         'sus': (0, 5, 7), '7sus': (0, 5, 7, 10), 'm7b5': (0, 3, 6, 10), 'add9': (0, 4, 7, 14), 'm11': (0, 3, 7, 10, 17), '13': (0, 4, 10, 14, 21), '7b9': (0, 4, 7, 10, 13), '69': (0, 4, 7, 9, 14), 'dim': (0, 3, 6)}


def words(text, bar, title=''):
    """The words of a line, one per step: '5:3 .' -> 5 - - . ; checks that every bar is full."""
    out = []
    for i, part in enumerate(text.split('|')):
        n = 0
        for w in part.split():
            w, _, k = w.partition(':'); k = int(k or 1); out += [w] + ['.' if w == '.' else '-'] * (k - 1); n += k
        if n % bar: raise ValueError(f'{title}: bar {i + 1} of "{text.strip()[:40]}…" has {n} steps, not {bar}: "{part.strip()}"')
    return out


def key(n): return ROOT[n[0]] + n.count('#') - n[1:].count('b')
def fold(r): return r % 12 if r % 12 <= 6 else r % 12 - 12  # the nearest one to C, so no part jumps out of its range in another key


def chord(name):
    """'F#m7/C#' -> (root, its notes above the root, bass note)"""
    top, _, low = name.partition('/'); m = re.match(r'([A-G][#b]?)(.*)', top); r = key(m.group(1)); return r % 12, CHORD[m.group(2)], (key(low) if low else r) % 12


class Song:
    def __init__(s, title, artist, bpm, tonic, form, scale='major', swing=0.0, seed=1, grid=16, tail=2.2, loud=-14.0, low=0.0):
        s.title, s.artist, s.bpm, s.tonic, s.scale, s.swing, s.grid, s.tail, s.loud, s.low = title, artist, bpm, tonic, scale, swing, grid, tail, loud, low
        s.form = [(m.group(1), int(m.group(2))) for m in re.finditer(r'(\S+?)(\d+)(?:\s|$)', form)]; s.bars = sum(n for _, n in s.form)
        s.bar = 240 / bpm; s.step = s.bar / grid; s.n = int((s.bars * s.bar + tail) * SR); s.rng = np.random.default_rng(seed); s.tracks, s.sends, s.chords, s.score = {}, [], {}, []
        s.start, s.keys, at = [], {}, 0
        for name, n in s.form: s.start.append((name, at, n)); at += n

    # -- time --
    def at(s, bar, step): return bar * s.bar + (step + (s.swing if int(step) % 2 and step == int(step) else 0)) * s.step
    def where(s, names, first=0, last=None):
        """The (bar, how many bars into its section) a part plays; 'A B' or '*' for everywhere; 'A:4-7' for some bars of a section."""
        out = []
        for name, a, n in s.start:
            for w in names.split():
                q, _, r = w.partition(':'); lo, hi = (int(r.split('-')[0]), int(r.split('-')[-1])) if r else (0, n - 1)
                if q == '*' and not r or q == name: out += [(a + i, i) for i in range(lo, min(hi, n - 1) + 1)]; break
        return sorted(set(out))

    # -- harmony --
    def shift(s, where, tonic):
        """From here on in another key."""
        for bar, _ in s.where(where): s.keys[bar] = tonic
    def home(s, bar): return s.keys.get(bar, s.tonic)

    def prog(s, names, where='*'):
        """Chords, one per bar ('C F G7 C'), or two in a bar as 'C_F'."""
        L = names.split()
        for bar, i in s.where(where): s.chords[bar] = L[i % len(L)].split('_')

    def chord_at(s, bar, step=0): c = s.chords.get(min(bar, s.bars - 1)) or ['C']; return c[min(len(c) - 1, int(step * len(c) / s.grid))]

    # -- tracks --
    def track(s, name):
        if name not in s.tracks: s.tracks[name] = np.zeros((s.n, 2))
        return s.tracks[name]

    def put(s, name, a, t, g=1.0, pan=0.0):
        T = s.track(name); a = D.pan(a, pan) * g if pan or a.ndim == 1 else a * g; i = int(t * SR)
        if i < 0: a = a[-i:]; i = 0
        a = a[:max(0, s.n - i)]; T[i:i + len(a)] += a

    # -- drums --
    def beat(s, name, sound, pattern, where='*', db=0.0, pan=0.0, late=0.0, loose=.004, wobble=.1, tune=0.0, cut=None, track=None):
        """`sound` strikes where the pattern says. late = seconds behind the beat, loose = how far a hand strays, cut = seconds until it is stopped."""
        P = [p for p in re.sub(r'[\s|]', '', pattern)]; assert len(P) % s.grid == 0, f'{s.title}: {name} has {len(P)} steps'; V = {'X': 1.0, 'x': .78, 'o': .42, '1': .3, '2': .45, '3': .6, '4': .75, '5': .9}; per = s.grid
        for bar, i in s.where(where):
            for k in range(per):
                c = P[(i * per + k) % len(P)]
                if c not in V: continue
                v = float(np.clip(V[c] * (1 + s.rng.normal(0, wobble * .5)), .1, 1)); a = S.hit(sound, v); lead = S.attack(a) / SR
                if tune: a = S.shift(a, tune)
                if cut: m = int(cut * SR); a = a[:m] * np.linspace(1, 0, min(m, len(a[:m]))) ** .5 if len(a) > m else a
                s.put(track or name, a, s.at(bar, k) - lead + late + float(np.clip(s.rng.normal(0, loose), -.012, .012)), D.gain(db), pan)

    # -- notation --
    def read(s, text, where, base, scale=None, follow=False, per=1):
        """Notation -> [(start s, length s, [midi], vel, marks)]. follow: steps count from the chord of the moment instead of the key ('bass': and step 1 is the note after the slash). per: words per sixteenth."""
        assert base % 12 == 0, 'base is a C: 48, 60, 72'; W = words(text, s.grid * per, s.title); out = []; grid = s.grid * per; cur = None
        for bar, i in s.where(where):
            for k in range(grid):
                w = W[(i * grid + k) % len(W)]; st = k / per; t = s.at(bar, st) if per == 1 else bar * s.bar + st * s.step
                if w == '-':
                    if cur and cur[5] == (bar * grid + k - 1): cur[1] += s.step / per; cur[5] = bar * grid + k
                    continue
                if w == '.': cur = None; continue
                m = re.match(r"^((?:[b#]?\d+[',]*\+?)+)([!?^/\\]*)$", w)
                if not m: raise ValueError(f'{s.title}: cannot read "{w}"')
                mk = m.group(2); c = s.chord_at(bar, st); r, iv, low = chord(c); sc = SCALES[scale or s.scale]; lo = base + fold(key(s.home(bar)))
                if follow: sc = SCALES['minor' if iv[1] == 3 and s.scale == 'minor' else 'dorian' if iv[1] == 3 else 'mixo' if 10 in iv else 'major']; lo = base + fold(r)
                notes = []
                for q in m.group(1).split('+'):
                    z = re.match(r"([b#]?)(\d+)([',]*)", q); d = int(z.group(2)) - 1
                    if follow == 'bass' and d == 0 and low != r: notes.append(base + fold(low) + 12 * (z.group(3).count("'") - z.group(3).count(','))); continue
                    notes.append(lo + sc[d % 7] + 12 * (d // 7) + {'b': -1, '#': 1, '': 0}[z.group(1)] + 12 * (z.group(3).count("'") - z.group(3).count(',')))
                v = 1.0 if '!' in mk else .5 if '?' in mk else .78
                cur = [t, s.step / per * (.45 if '^' in mk else 1), notes, float(np.clip(v * (1 + s.rng.normal(0, .05)), .15, 1)), mk, bar * grid + k]; out.append(cur)
        return out

    def sing(s, name, text, vowels='a', where='*', base=60, db=0.0, pan=0.0, voices=1, who='m', spread=.35, late=0.0, under=0, over=0, breath=.05, vib=.22, glide=.05, hold=.9, scale=None):
        """Wordless singing. vowels: one word per note ('o', 'ea' moves from e to a), used in turn. voices > 1: a group of different people, some men, some women, spread left to right (who='mf')."""
        N = s.read(text, where, base, scale); V = vowels.split()
        for _ in range(under): N = s.second(N)
        for _ in range(over): N = s.second(N, False)
        s.score += [(name, t, d, m) for t, d, ms, *_ in N for m in ms]
        for i in range(voices):
            w = who[i % len(who)]; r = np.random.default_rng(100 + i * 7 + len(name)); off = 0 if voices == 1 else r.normal(0, .012); up = 12 if w == 'f' and len(who) > 1 else 0
            L = [(max(0, t + late + off + r.normal(0, .004)), max(.06, d * hold), ms[-1] + up + (0 if voices == 1 else r.normal(0, .07)), V[k % len(V)], v) for k, (t, d, ms, v, _, _) in enumerate(N)]
            a = S.sing(L, s.n / SR, w, 1 if voices == 1 else r.uniform(.94, 1.07), breath, vib, glide, seed=i + 11)[:s.n]
            s.put(name, a / np.sqrt(voices), 0, D.gain(db), pan if voices == 1 else float(np.clip(pan + spread * (2 * i / (voices - 1) - 1), -1, 1)))

    def second(s, N, below=True):
        """A second voice under (or over) a melody: the nearest note of the chord at least a third away, else the third of the scale."""
        out = []
        for t, d, ms, v, mk, k in N:
            bar = int((t + 1e-6) / s.bar); sc = {(key(s.home(bar)) + x) % 12 for x in SCALES[s.scale]}; r, iv, _ = chord(s.chord_at(bar, (t - bar * s.bar) / s.step)); pcs = {(r + x) % 12 for x in iv}; m = ms[-1]; w = -1 if below else 1
            c = next((m + w * i for i in range(3, 10) if (m + w * i) % 12 in pcs), None) if m % 12 in pcs else next((m + w * i for i in (3, 4, 5) if (m + w * i) % 12 in sc), None)
            out.append([t, d, [c if c is not None else m + w * 12], v * .9, mk, k])
        return out

    # -- players --
    def kit(s, name, note, pattern, where='*', program=8, db=0.0, pan=0.0, late=0.0, loose=.004, wobble=.1):
        """A stroke on the drum kit of the sound bank (36 kick, 38 snare, 37 side stick, 42 closed hat, 46 open hat, 49 crash, 41-50 toms)."""
        P = re.sub(r'[\s|]', '', pattern); V = {'X': 1.0, 'x': .78, 'o': .42, '1': .25, '2': .4, '3': .55, '4': .7, '5': .9}; L = []
        for bar, i in s.where(where):
            for k in range(s.grid):
                c = P[(i * s.grid + k) % len(P)]
                if c in V: L.append((max(0, s.at(bar, k) + late + float(np.clip(s.rng.normal(0, loose), -.01, .01))), .25, note, float(np.clip(V[c] * (1 + s.rng.normal(0, wobble * .5)), .1, 1)), None))
        if L: s.put(name, D.pan(S.Bank.get().play(program, L, s.n, drums=True), pan), 0, D.gain(db))

    def play(s, name, inst, text, where='*', base=60, db=0.0, pan=0.0, scale=None, follow=False, late=0.0, loose=.006, hold=.94, bank=0, kind=0, strum=.0, per=1, track=None, vel=1.0, vib=0.0, under=0, over=0):
        """A melody. inst: a program number of the sound bank, or 'sax', 'soprano', 'thumb', 'balafon', 'fm', 'log', 'sub'."""
        N = s.read(text, where, base, scale, follow, per); notes = []
        for _ in range(under): N = s.second(N)
        for _ in range(over): N = s.second(N, False)
        for t, d, ms, v, mk, _ in N:
            s.score += [(name, t, d, m) for m in ms]; t += late + float(np.clip(s.rng.normal(0, loose), -.014, .014)); v = min(1, v * vel); d = max(.05, d * hold)
            for j, m in enumerate(sorted(ms)):
                if isinstance(inst, int):
                    b = [(0, -1.6), (.03, -.9), (.06, -.3), (.09, 0)] if '/' in mk else None
                    if '\\' in mk: b = [(0, 0), (d * .55, 0), (d * .7, -.8), (d * .85, -2), (d, -4)]
                    if vib and d > .3: b = (b or [(0, 0)]) + [(x, vib * min(1, (x - .18) / .2) * float(np.sin(2 * np.pi * 5.2 * x))) for x in np.arange(.18, d, .02)]
                    notes.append((t + j * strum, d, m, v * (1 - .06 * j), b))
                elif inst == 'log': s.put(track or name, S.logdrum(m, max(.16, d), v, glide=-3 if '\\' in mk else 0), t, D.gain(db), pan)
                elif inst == 'sub': s.put(track or name, S.sub(m, d, v, slide={'/': 2, '\\': -5}.get(mk[-1:], None)), t, D.gain(db), pan)
                else:
                    a = S.note(inst, m, d, v, 2 if kind == 0 and inst in ('sax', 'soprano') and d < .16 else kind, scoop=1.2 if '/' in mk else 0, fall=5 if '\\' in mk else 0); s.put(track or name, a, t - S.attack(a) / SR * .6, D.gain(db), pan)
        if notes: s.put(track or name, D.pan(S.Bank.get().play(inst, notes, s.n, bank), pan), 0, D.gain(db))

    def comp(s, name, inst, rhythm, where='*', lo=52, hi=74, db=0.0, pan=0.0, bank=0, late=0.0, loose=.006, strum=.0, hold=.92, notes=4, vel=1.0, rootless=False, track=None, per=1):
        """Chords in a rhythm (X x o strike, - holds, . rests), each voiced close to the one before."""
        P = re.sub(r'[\s|]', '', rhythm); V = {'X': 1.0, 'x': .78, 'o': .45}; prev = None; out = []; cur = None; up = False; voiced = {}
        for bar, i in s.where(where):
            for k in range(s.grid):
                c = P[(i * s.grid + k) % len(P)]
                if c == '-':
                    if cur is not None:
                        for e in cur: e[1] += s.step
                    continue
                if c not in V: cur = None; continue
                name_ = s.chord_at(bar, k)
                if prev is None or prev[0] != name_: prev = (name_, s.voice(name_, prev and prev[1], lo, hi, notes, rootless))
                t = s.at(bar, k) + late + float(np.clip(s.rng.normal(0, loose), -.012, .012)); s.score += [(name, s.at(bar, k), s.step * (1 + len(re.match('-*', (P * 2)[(i * s.grid + k) % len(P) + 1:]).group())), m) for m in prev[1]]; v = V[c] * vel * (1 + s.rng.normal(0, .04)); ns = prev[1][::-1] if up and strum else prev[1]; up = not up
                cur = [[t + j * strum * (1 + s.rng.normal(0, .15)), s.step, m, float(np.clip(v * (1 - .05 * j), .1, 1)), None] for j, m in enumerate(ns)]; out += cur
        for e in out: e[1] = max(.04, e[1] * hold)
        if not out: return
        if isinstance(inst, int): s.put(track or name, D.pan(S.Bank.get().play(inst, [tuple(e) for e in out], s.n, bank), pan), 0, D.gain(db))
        else:
            for t, d, m, v, _ in out: s.put(track or name, S.note(inst, m, d, v), t, D.gain(db), pan)

    def voice(s, name, before, lo, hi, notes=4, rootless=False):
        """A voicing of the chord between lo and hi that moves as little as possible from the one before."""
        r, iv, _ = chord(name); pcs = [(r + x) % 12 for x in iv]
        if rootless and len(pcs) > 3: pcs = pcs[1:]
        while len(pcs) > notes: pcs.pop(2 if len(pcs) > 4 else 0)
        best = None
        for start in range(lo, lo + 12):
            for rot in range(len(pcs)):
                m, v = start, []
                for pc in pcs[rot:] + pcs[:rot]:
                    while m % 12 != pc: m += 1
                    v.append(m); m += 1
                if v[-1] > hi: continue
                cost = sum(min(abs(a - b) for b in before) for a in v) + .3 * abs(v[-1] - before[-1]) if before else abs(np.mean(v) - (lo + hi) / 2)
                if best is None or cost < best[0]: best = (cost, v)
        return best[1] if best else [lo + (pcs[0] - lo) % 12]

    def pad(s, name, where='*', lo=52, hi=72, db=0.0, dark=1500, notes=4, slow=.25, wide=.12):
        """A soft bed of detuned saws under the chords."""
        import scipy.signal as sig
        T = s.track(name); prev = None; W = s.where(where); i = 0
        while i < len(W):
            bar = W[i][0]; c = s.chords[bar]; j = i
            for q, ch in enumerate(c):
                n = 1
                if len(c) == 1:
                    while j + 1 < len(W) and W[j + 1][0] == W[j][0] + 1 and s.chords[W[j + 1][0]] == c and n < 4: j += 1; n += 1
                prev = s.voice(ch, prev, lo, hi, notes); t0 = bar * s.bar + q * s.bar / len(c); d = n * s.bar / len(c); m = int((d + .35) * SR); t = np.arange(m) / SR; a = np.zeros((m, 2))
                for x in prev:
                    f = 440 * 2 ** ((x - 69) / 12)
                    for k, det in enumerate((-wide, -.04, .05, wide)): a[:, k % 2] += sig.sawtooth(2 * np.pi * f * 2 ** (det / 12) * t + s.rng.uniform(0, 6)) * (.8 if k in (1, 2) else 1)
                e = np.clip(t / slow, 0, 1) * np.clip((d + .3 - t) / .3, 0, 1); k0 = int(t0 * SR); a = (a * e[:, None] / 9)[:max(0, s.n - k0)]; T[k0:k0 + len(a)] += a * D.gain(db)
            i = j + 1
        s.tracks[name] = D.eq(T, f'lp{dark} lp{dark * 1.6} hp140')

    def talk(s, name, phrases, where, db=0.0, pan=0.0, tune=0.0, late=0.0, track=None, body='dundun'):
        """The talking drum. phrases: words per sixteenth, each a path through L (low), M (middle), H (high): 'L' 'LH' 'HM' …, ! for loud, ? for soft; . rests, - holds."""
        W = words(phrases, s.grid, s.title); G = {'L': 0, 'M': 4, 'H': 8}; cur = None; out = []
        for bar, i in s.where(where):
            for k in range(s.grid):
                w = W[(i * s.grid + k) % len(W)]
                if w == '-':
                    if cur: cur[1] += s.step
                    continue
                if w == '.': cur = None; continue
                cur = [s.at(bar, k), s.step, [G[c] for c in w if c in G], 1.0 if '!' in w else .5 if '?' in w else .8]; out.append(cur)
        for t, d, p, v in out:
            p = [x + tune + s.rng.normal(0, .15) for x in p]; s.put(track or name, S.talk(p if len(p) > 1 else [p[0] + .5, p[0]], d, v), t + late + float(np.clip(s.rng.normal(0, .006), -.012, .012)), D.gain(db), pan)

    # -- mixing --
    def fx(s, name, f): s.tracks[name] = f(s.tracks[name])
    def send(s, names, rev=0.0, echo=0.0): s.sends += [(n, rev, echo) for n in names.split()]
    def level(s, name, where, db):
        """Turn a track up or down in some sections, with a short slide."""
        T = s.tracks[name]; g = np.ones(s.n)
        for bar, _ in s.where(where): g[int(bar * s.bar * SR):int((bar + 1) * s.bar * SR)] = D.gain(db)
        k = int(.03 * SR); g = np.convolve(np.pad(g, k, 'edge'), np.ones(k) / k, 'same')[k:-k]; s.tracks[name] = T * g[:, None]

    def mix(s, levels=None, room=1.1, tone=5200, beat_echo=3, back=.32, fade=0.0):
        """All tracks to one stereo song. levels: how loud each track is next to the leading voice (0), in dB as an ear hears it. beat_echo: echo time in sixteenths."""
        out = np.zeros((s.n, 2)); R, E = np.zeros_like(out), np.zeros_like(out); lv = {}
        for n in list(s.tracks):
            l = D.loudness(s.tracks[n]); lv[n] = l
            if levels is not None and l > -90: s.tracks[n] = s.tracks[n] * D.gain(-20 + levels.get(n, -10) - l)
        s.measured = lv
        for t in s.tracks.values(): out += t
        for n, r, e in s.sends:
            t = s.tracks.get(n)
            if t is not None: R += t * r; E += t * e
        if E.any(): w = D.echo(E, s.step * beat_echo, back); out += w; R += w * .25
        if R.any(): out += D.room(R, room, tone)
        end = np.ones(s.n); k = int(max(.6, fade or .6) * SR); end[-k:] = np.linspace(1, 0, k) ** 1.5; return D.master(out * end[:, None], s.loud, low=s.low)

    def clashes(s, skip=()):
        """Notes on a beat that rub against the chord by a semitone and stay there: [(track, bar, step, note, chord)]. For checking what was written."""
        out = []
        for n, t, d, m in s.score:
            bar = int((t + 1e-4) / s.bar); k = (t - bar * s.bar) / s.step
            if n in skip or d < s.step * 1.9: continue
            c = s.chord_at(bar, k); r, iv, _ = chord(c); pcs = {(r + x) % 12 for x in iv}
            if m % 12 not in pcs and ((m - 1) % 12 in pcs or (m + 1) % 12 in pcs) and (m - 1) % 12 in pcs: out.append((n, bar, round(k, 1), m, c))
        return out
