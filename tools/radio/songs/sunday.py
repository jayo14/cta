"""Sunday Best 95.3: gospel: praise medleys, a twelve-eight testimony and a quiet one for after the sermon."""
from band import Song
import desk as D


def choir(s, text, vowels, where, base=48, n=8, db=0.0):
    """Sopranos and tenors on the tune, altos and baritones under it."""
    for u in (0, 1, 2): s.sing('choir', text, vowels, where, base=base, who='mf', voices=n - 2 * u, spread=.75, under=u, db=db - 1.5 * u, vib=.18)


def this_morning_too():
    s = Song('This Morning Too', 'Brother Praise & the Front Row Choir', 124, 'G', 'intro4 A8 B8 A8 B8 break4 C16 out4', swing=.05, seed=61)
    s.prog('G C D C'); s.prog('Em7 D C D', 'B'); s.prog('G', 'break'); s.prog('A D E D', 'C'); s.prog('A D E A', 'out'); s.shift('C out', 'A'); w = 'intro A B C out'
    s.kit('kick', 36, 'x...x...x...x...', w, 8); s.kit('snare', 38, '....x..1....x.1.', w, 8); s.kit('hat', 42, '4.2.4.2.4.2.4.2.', w, 8, pan=.25); s.kit('hat', 46, '..3...3...3...3.', 'B C', 8, pan=.25); s.kit('crash', 49, 'x...............', 'A:0 B:0 C:0 C:8 out:3', 8); s.kit('snare', 38, '2.2.2.2.33334455', 'break:3', 8); s.kit('toms', 47, '............x.x.', 'A:7 B:7', 8)
    s.beat('claps', 'claps', '....x.......x...', w, pan=-.1); s.beat('claps', 'clap1', '..x...x...x...x.', 'break C', pan=.2); s.beat('tamb', 'tamb', '..x...x...x...x.', w, pan=.4); s.beat('conga', 'conga', '..x..x....x.x.x.', w, pan=-.3); s.beat('conga', 'tumba', 'x.......x.......', w, pan=-.3)
    s.play('bass', 33, '1:2 .:1 1:1 .:2 5,:2 1:2 .:2 3:2 5:2', w, base=36, follow='bass'); s.comp('piano', 1, 'x..x..x.x..x..x.', w, 57, 77, pan=.2, hold=.7); s.comp('organ', 16, 'x-----x-x-----x-', 'A B C out', 55, 76, pan=-.2); s.play('g', 27, '5:1 .:1 8:1 5:1 .:1 9:1 8:1 .:1 5:1 .:1 8:1 5:1 .:1 3:1 5:1 .:1', w, base=60, follow=True, pan=-.5)
    lead = '3:2 3:2 5:2 5:2 6:4 5:4 | 6:2 5:2 4:2 3:6 .:4 | 2:2 2:2 5:2 5:2 7:4 6:4 | 6:2 5:2 4:2 5:6 .:4 | 8:2 8:2 9:2 10:2 8:4 5:4 | 6:2 6:2 8:2 6:6 .:4 | 7:2 7:2 9:2 7:2 5:4 2:4 | 4:2 4:2 6:2 5:6 .:4'
    s.sing('voice', lead, 'e a o e a o e', 'A', base=60, who='f', vib=.25); choir(s, '.:16 | .:8 8:2 8:2 6:4 | .:16 | .:8 8:2 6:2 5:4', 'a e o a', 'A', db=-2)
    choir(s, '10:3 10:1 9:2 8:2 7:4 .:4 | 9:3 9:1 9:2 7:2 5:4 .:4 | 8:3 8:1 6:2 8:2 6:4 .:4 | 7:2 6:2 7:2 9:6 .:4', 'e a o e a', 'B'); choir(s, '8:2 .:2 8:2 .:2 5:4 .:4 | 8:2 .:2 9:2 .:2 10:4 .:4', 'e a o', 'break', db=-1)
    choir(s, '10:2 10:2 9:2 8:2 10:4 8:4 | 11:2 11:2 10:2 8:2 11:4 .:4 | 9:2 9:2 9:2 9:2 11:4 9:4 | 8:2 8:2 9:2 10:6 .:4', 'e a o e a o', 'C'); s.sing('voice', '.:12 12:4 | 13:6 12:2 10:4 .:4 | .:12 11:4 | 12:2 10:2 8:6 .:6', 'a e o a', 'C', base=60, who='f', vib=.3, db=1)
    for n, i, u in (('trumpet', 56, 0), ('trombone', 57, 1)): s.play(n, i, '5^:1 .:1 5^:1 .:1 8:4 .:8 | .:16 | 7^:1 .:1 7^:1 .:1 9:4 .:8 | 8^:1 .:1 6^:1 .:1 4:4 .:8', 'B C', base=60, under=u); s.play(n, i, '5:2 6:2 8:4 8:2 9:2 10:4 | 8:2 6:2 4:4 .:8 | 5:2 7:2 9:4 9:2 7:2 5:4 | 6:2 8:2 6:4 .:8', 'intro', base=60, under=u); s.play(n, i, '8:4 5:4 10:4 8:4 | 8:4 6:4 11:4 8:4 | 9:4 7:4 5:4 7:4 | 8:16', 'out', base=60, under=u)
    s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp200'), speed=None)); s.fx('g', lambda a: D.chorus(D.eq(a, 'hp180 b2500+3/1'), mix=.3)); s.fx('bass', lambda a: D.squeeze(a, -22, 3)); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp180 hs5000+2'), -24, 3)); s.send('voice', .24, .08); s.send('choir', .34); s.send('claps tamb snare', .16); s.send('trumpet trombone', .24)
    return s, s.mix({'voice': 0, 'choir': 0, 'trumpet': -4, 'trombone': -7, 'piano': -8, 'organ': -10, 'g': -11, 'bass': -4, 'kick': -5, 'snare': -8, 'toms': -10, 'hat': -17, 'claps': -9, 'tamb': -15, 'conga': -12, 'crash': -17}, room=1.6)


def count_them_again():
    s = Song('Count Them Again', 'Sister Morenike', 84, 'F', 'intro4 A8 B8 A8 B8 out4', seed=62, grid=12)
    s.prog('F Bb F C'); s.prog('Dm7 Bb F_C F', 'B out'); w = 'A B out'
    s.kit('kick', 36, 'x....ox....o', w, 8); s.kit('snare', 37, '...x.....x..', 'A', 8); s.kit('snare', 38, '...x.....x.1', 'B out', 8); s.kit('hat', 42, '412412412412', w, 8, pan=.25); s.kit('crash', 49, 'x...........', 'B:0 out:0', 8); s.beat('tamb', 'tamb', '...x.....x..', 'B out', pan=.35); s.beat('claps', 'claps', '...x.....x..', 'B', pan=-.1)
    s.comp('piano', 0, 'x.xx.xx.xx.x', 'intro A', 55, 76, hold=.8, pan=.15); s.comp('piano', 0, 'x.xx.xxxxx.x', 'B out', 57, 79, hold=.8, pan=.15); s.comp('organ', 16, 'x-----------', '*', 53, 72, pan=-.2)
    s.play('bass', 33, '1:5 .:1 5,:3 1:3 | 1:3 3:3 5:3 3:3', w, base=36, follow='bass')
    s.sing('voice', '''5:3 5:3 6:2 5:4 | 4:3 4:2 5:1 6:6 | 5:3 3:3 2:2 1:4 | 2:6 .:6 | 8:3 8:3 9:2 8:4 | 6:3 6:2 8:1 6:6 | 5:3 6:3 5:2 3:4 | 2:3 1:3 2:4 .:2''', 'o a e o a o e a', 'A', base=60, who='f', vib=.34, glide=.07)
    choir(s, '8:3 8:3 7:2 6:4 | 8:3 8:2 6:1 6:6 | 5:3 8:3 7:3 9:3 | 8:10 .:2', 'a e o a e', 'B'); s.sing('voice', '.:6 10:2 9:1 8:3 | .:6 11:3 10:3 | .:6 9:2 8:1 7:3 | 8:4 6:2 5:4 .:2', 'a o e a', 'B', base=60, who='f', vib=.34, db=1); choir(s, '8:12 | 8:12 | 8:6 7:6 | 8:12', 'a', 'out')
    s.play('lead', 'sax', '.:3 5:1 6:1 8:1 10:6 | 8:2 6:1 5:3 6:6 | .:3 5:1 6:1 5:1 3:6 | 2:2 3:1 5:9', 'intro', base=48); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp180'))); s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp180 hs5000+2'), -24, 3)); s.fx('bass', lambda a: D.squeeze(a, -22, 3)); s.send('voice', .3, .06); s.send('choir', .36); s.send('piano', .14); s.send('lead', .3); s.send('snare claps tamb', .16)
    return s, s.mix({'voice': 0, 'choir': -1, 'lead': -2, 'piano': -6, 'organ': -9, 'bass': -5, 'kick': -7, 'snare': -10, 'hat': -18, 'tamb': -15, 'claps': -12, 'crash': -18}, room=1.8)


def quiet_waters():
    s = Song('Quiet Waters', 'The Vestry Singers', 68, 'D', 'intro4 A8 B8 sop8 B8 out2', seed=63, low=-2)
    s.prog('Dadd9 Gmaj7 Bm7 A7sus'); s.prog('Gmaj7 A Bm7 G Dadd9 Em7 G_A Dadd9', 'B')
    s.play('piano', 0, '1,:2 5:2 8:2 9:2 10:2 9:2 8:2 5:2', 'intro A sop', base=60, follow=True, pan=.1); s.comp('piano2', 0, 'x-------x-------', 'B out', 53, 74, pan=.1); s.play('piano2', 0, '.:4 10:2 9:2 8:4 5:4', 'B', base=60, follow=True, pan=.15, db=-5); s.pad('pad', '*', 50, 72, dark=1300); s.play('bass', 32, '1:12 5,:4', 'A B sop out', base=36, follow='bass')
    s.beat('brush', 'shd', '....o.......o...', 'B sop', pan=.3); s.beat('brush', 'shu', '..1...1...1...1.', 'B sop', pan=.3); s.kit('kick', 36, 'o.......o.......', 'B sop', 40); s.kit('snare', 37, '....3.......3...', 'B sop', 40)
    s.sing('voice', '.:4 5:4 6:4 8:4 | 7:8 5:4 .:4 | .:4 8:4 9:4 10:4 | 9:12 .:4 | .:4 10:4 9:4 8:4 | 6:8 5:4 .:4 | .:4 5:4 6:4 8:4 | 9:8 8:4 .:4', 'o u a o e o a o', 'A', base=48, who='m', vib=.28, glide=.08)
    choir(s, '10:6 9:2 8:4 6:4 | 9:6 8:2 7:4 5:4 | 8:6 7:2 6:4 5:4 | 6:8 8:8 | 10:6 9:2 8:4 5:4 | 9:6 8:2 6:4 5:4 | 6:4 8:4 9:4 7:4 | 8:12 .:4', 'a o e a o', 'B', db=-1); choir(s, '5:16', 'u', 'sop', n=6, db=-5)
    s.play('sop', 'soprano', '.:2 5:2 8:4 9:2 10:6 | 11:2 10:2 9:2 7:2 10:6 .:2 | .:2 8:2 10:4 12:2 10:6 | 9:4 11:4 9:6 .:2 | 12/:6 13:2 12:2 10:2 8:4 | 10:3 9:1 7:4 6:6 .:2 | 8:2 9:2 10:4 8:2 6:2 5:4 | 7:4 9:4 8:6 .:2', 'sop', base=60)
    s.fx('voice', lambda a: D.squeeze(D.eq(a, 'hp130 hs5000+2'), -24, 3)); s.fx('sop', lambda a: D.eq(a, 'hp250 b3000-3 lp9000')); s.send('voice sop', .4, .1); s.send('choir', .45); s.send('piano piano2', .25)
    return s, s.mix({'voice': 0, 'choir': -1, 'sop': -1, 'piano': -5, 'piano2': -5, 'pad': -14, 'bass': -8, 'kick': -13, 'snare': -17, 'brush': -19}, room=2.4, tone=4200)
