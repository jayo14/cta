"""Link Road FM 106.1, the campus station: quiet music to read to, between whatever the students bring."""
from band import Song
import desk as D
import sounds as S


def soft_kit(s, w, kick='x......x..x.....', back='....x.......x...'):
    s.beat('kick', 'kickl', kick, w); s.beat('snare', 'rim2', back, w, late=.018); s.beat('hat', 'hat8', 'x.o.x.o.x.o.x.oo', w, pan=.2, late=.008, wobble=.25); s.fx('kick', lambda a: D.eq(a, 'lp3000')); s.fx('snare', lambda a: D.eq(a, 'lp5000')); s.fx('hat', lambda a: D.eq(a, 'lp8000'))


def reading_week():
    s = Song('Reading Week', 'Second Floor, Left', 80, 'C', 'intro4 A8 B8 A8 C8 out4', swing=.2, seed=81, low=1)
    s.prog('Fmaj7 Em7 Dm7 Cmaj7'); s.prog('Am7 Fmaj7 Dm7 G7sus', 'B C'); s.tracks['vinyl'] = S.vinyl(s.n); soft_kit(s, 'A B C'); s.beat('shaker', 'shu', '..o...o...o...o.', 'B C', pan=-.3)
    s.comp('keys', 4, 'x-----..x-------', '*', 52, 71, rootless=True, late=.01); s.play('bass', 32, '1:6 .:2 5,:3 .:1 1:4', 'A B C', base=36, follow='bass')
    s.play('thumb', 'thumb', '.:2 5:1 6:1 8:2 5:2 3:4 .:4 | .:2 5:1 6:1 5:2 3:2 2:4 .:4 | .:2 4:1 5:1 6:2 8:2 6:4 .:4 | 5:2 3:2 2:2 1:4 .:6', 'intro A out', base=60, pan=.15); s.play('thumb', 'thumb', '8:2 .:1 7:1 5:2 .:2 3:2 5:2 .:4 | 6:2 .:1 5:1 4:2 .:2 1:2 4:2 .:4 | 4:2 .:1 6:1 8:2 .:2 9:2 8:2 .:4 | 7:2 5:2 .:4 5:1 7:1 9:2 .:4', 'B', base=60, pan=.15)
    s.play('flute', 73, '.:4 8:4 10:4 9:2 8:2 | 6:8 .:8 | .:4 6:4 8:4 6:2 4:2 | 5:12 .:4 | .:4 10:4 12:4 10:2 8:2 | 9:6 8:2 6:4 .:4 | 8:2 6:2 4:4 6:4 8:4 | 7:8 9:4 .:4', 'C', base=60, vib=.12)
    s.fx('keys', lambda a: D.tremolo(D.chorus(D.eq(a, 'hp120 lp4200'), mix=.35), 2.6, .3)); s.fx('flute', lambda a: D.eq(a, 'lp5000')); s.send('thumb', .28, .2); s.send('flute', .34, .12); s.send('snare', .14)
    return s, s.mix({'thumb': 0, 'flute': -1, 'keys': -3, 'bass': -5, 'kick': -5, 'snare': -11, 'hat': -21, 'shaker': -22, 'vinyl': -26}, room=1.5, tone=3800)


def library_fan():
    s = Song('Library Fan', 'Quiet Please', 73, 'A', 'intro4 A8 B8 A8 B8 out4', scale='minor', swing=.18, seed=82, low=1)
    s.prog('Am9 Dm9 Fmaj7 E7'); s.prog('Fmaj7 G Em7 Am7', 'B'); s.tracks['fan'] = S.fan(s.n); soft_kit(s, 'A B', 'x.........x..x..'); s.beat('conga', 'congam', '......o...o...o.', 'B', pan=-.3)
    s.comp('nylon', 24, 'x..x..x...x.....', 'intro A out', 52, 70, pan=-.25, strum=.014); s.pad('pad', 'B', 53, 72, dark=1100); s.play('nylon', 24, '1:2 5:2 8:2 5:2 10:2 8:2 5:4', 'B', base=60, follow=True, pan=-.25); s.play('bass', 32, '1:7 .:1 1:2 5,:4 3:2', 'A B', base=36, follow='bass')
    s.play('bala', 'balafon', '.:4 5:1 7:1 8:2 7:2 5:2 .:4 | .:4 4:1 6:1 8:2 6:2 4:2 .:4 | .:4 3:1 5:1 6:2 8:2 6:2 .:4 | .:2 5:2 7:1 5:1 4:2 2:4 .:4', 'intro A', base=60, pan=.2); s.play('bala', 'balafon', '8:1 .:1 8:1 6:1 .:2 8:2 10:2 8:2 .:4 | 9:1 .:1 9:1 7:1 .:2 5:2 7:2 9:2 .:4 | 7:1 .:1 7:1 5:1 .:2 3:2 5:2 7:2 .:4 | 8:2 7:2 5:2 3:2 1:4 .:4', 'B out', base=60, pan=.2)
    s.play('cello', 42, '.:16 | .:16 | 6:8 5:8 | 5:8 #7,:8', 'A', base=48, vib=.1, pan=-.1); s.send('bala', .26, .18); s.send('nylon', .16); s.send('cello', .34); s.send('snare conga', .16)
    return s, s.mix({'bala': 0, 'nylon': -4, 'cello': -9, 'pad': -14, 'bass': -5, 'kick': -5, 'snare': -12, 'hat': -21, 'conga': -14, 'fan': -24}, room=1.6, tone=3800)


def borrowed_notes():
    s = Song('Borrowed Notes', 'Second Floor, Left', 87, 'Bb', 'intro4 A8 B8 vib8 A8 out4', swing=.24, seed=83, low=1)
    s.prog('Ebmaj7 Dm7 Cm7 F7'); s.prog('Gm7 Cm7 F7 Bbmaj7', 'B'); s.tracks['vinyl'] = S.vinyl(s.n, 9); w = 'A B vib'; s.kit('kick', 36, 'o.......o..o....', w, 40); s.kit('snare', 38, '....3..1....3.1.', w, 40); s.kit('hat', 51, '3...4.23....4.2.', w, 40, pan=.25)
    s.play('bass', 32, '1:4 3:4 5:4 6:2 5:2 | 1:4 5,:4 3:4 2:4', w, base=36, follow='bass'); s.comp('keys', 0, '......x-....x---', 'A B vib', 55, 73, rootless=True, pan=.25, hold=.8)
    s.play('guitar', 26, '.:2 3:2 5:1 6:1 8:2 7:4 5:4 | 6:3 5:1 3:4 .:8 | .:2 2:2 4:1 6:1 8:2 9:4 8:4 | 7:2 6:2 4:2 2:6 .:4 | .:2 10:2 8:1 7:1 5:2 6:4 5:4 | 3:3 5:1 4:4 .:8 | 6:2 8:2 6:2 4:2 5:4 3:4 | 2:2 4:2 6:8 .:4', 'A intro', base=60, pan=-.1)
    s.play('guitar', 26, '5+8:2 .:1 5+8:1 .:2 6+8:2 5+8:4 .:4 | 4+6:2 .:1 4+6:1 .:2 6+8:2 4+6:4 .:4 | 4+7:2 .:1 4+7:1 .:2 5+7:2 4+7:4 .:4 | 3+5:6 1+3:6 .:4', 'B out', base=60, pan=-.1)
    s.play('vibes', 11, '3:1 5:1 7:1 8:1 10:4 8:2 7:2 .:4 | 6:2 5:2 3:2 5:2 8:4 .:4 | 9:1 8:1 6:1 4:1 2:4 4:2 6:2 .:4 | 8:2 9:2 11:4 9:4 .:4 | 10:3 8:1 7:2 5:2 7:4 .:4 | 8:1 7:1 6:1 5:1 3:4 .:8 | 4:2 6:2 8:2 9:2 11:2 9:2 8:4 | 7:4 6:4 4:4 .:4', 'vib', base=60, pan=.15)
    s.fx('guitar', lambda a: D.eq(a, 'hp110 lp4200')); s.fx('keys', lambda a: D.eq(a, 'lp5000')); s.fx('vibes', lambda a: D.tremolo(a, 4.6, .25)); s.send('guitar', .2, .08); s.send('vibes', .3, .1); s.send('snare hat', .16)
    return s, s.mix({'guitar': 0, 'vibes': 0, 'keys': -8, 'bass': -4, 'kick': -9, 'snare': -13, 'hat': -17, 'vinyl': -27}, room=1.3, tone=4000)
