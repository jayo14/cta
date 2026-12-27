"""Last Bus Stop 107.1: amapiano and street pop."""
from band import Song
import desk as D


def floor(s, drop, soft='', hats=True):
    """Amapiano drums: a soft kick on every beat, swinging shakers with holes in them, rim shots off the beat, open hats between the beats."""
    a = (drop + ' ' + soft).strip()
    s.beat('kick', 'kicks', 'x...x...x...x...', a); s.beat('shaker', 'shd', '4.45.34.4.45.34.', a, pan=-.3, late=.004); s.beat('shaker', 'shu', '.2..2..2.2..2..3', a, pan=-.3, late=.004); s.beat('shaker', 'cabasa', '..o...o...o...o.', drop, pan=.35, db=-6)
    s.beat('rim', 'rim8', '...x..x...x...x. ...x..x...x..x..', drop, pan=.12); s.beat('clap', 'clap808', '....x.......x...', drop); s.beat('conga', 'quintom', 'o..o..o.o..o..oo', drop, pan=-.2); s.beat('conga', 'conga', '.......x......x. .......x..x...x.', drop, pan=-.3)
    if hats: s.beat('hat', 'hat8o', '..x...x...x...x.', drop, pan=.2, cut=.11)
    s.send('rim', .2, .12); s.send('clap', .15); s.send('conga', .1)


def no_change():
    s = Song('No Change', 'Conductor & Sons', 112, 'F#', 'intro4 groove8 build4 drop16 break8 dropb16 out4', 'minor', swing=.16, seed=21, low=2.5)
    s.prog('F#m9 Dmaj7 Amaj7 E69'); s.prog('Bm9 C#m7 Dmaj7 E', 'break')
    floor(s, 'drop dropb groove:4-7', 'intro groove:0-3 out'); s.beat('kick', 'kicks', 'x.......x.......', 'break:4-7'); s.beat('build', 'snare2', '1...1...1...1... 1.1.1.1.1.1.1.1. 2.2.2.2.2.2.3.3. 3333444444......', 'build break:4-7', pan=.05); s.beat('whistle', 'whistle', '........x..x..x. ................', 'build:2-3 drop:7-8 drop:15 dropb:7-8', pan=.4)
    s.beat('crash', 'crash', 'X...............', 'drop:0 dropb:0 break:0 drop:8 dropb:8', cut=3)
    # the log drum: two bars of question, two bars of answer, never on the first beat
    s.play('log', 'log', '''.:3 1:2 .:1 1:2 .:2 1:1 .:2 1:3 | .:2 1:2 .:1 1:1 .:1 5,:2 .:1 1:2 7,:2 1:2 | .:3 1:2 .:1 1:2 .:2 1:1 .:2 1:3 | .:1 1:1 1:1 .:1 1:2 .:1 8,:1 5,:2 .:1 1:2 .:1 5,:2''', 'drop', base=48, follow=True)
    s.play('log', 'log', '''.:3 1:2 .:1 1:2 .:2 1:1 .:2 1:3 | .:2 1:2 .:1 1:1 .:1 5,:2 .:1 1:2 7,:2 1:2 | 1:1 .:1 1:1 1:2 .:1 5:2 .:1 3:2 .:1 1:2 5,:2 | .:1 1:1 1:1 .:1 1:2 .:1 1\\:4 .:1 5,:1 1:1 5,:2''', 'dropb', base=48, follow=True)
    s.play('sub', 'sub', '1:7 .:1 1:6 .:2', 'drop dropb', base=36, follow=True); s.play('sub', 'sub', '1:14 .:2', 'groove break', base=36, follow=True)
    s.comp('keys', 4, '..x-..x-...x-.o. ...x-.x-..o...x-', 'groove drop dropb', 57, 78); s.comp('keys', 4, 'x-----x---------', 'intro build break out', 57, 78); s.comp('stab', 17, '......x....x.... ..............x.', 'drop:8-15 dropb', 60, 79)
    s.pad('pad', 'intro build break drop:8-15 dropb out', 57, 78, dark=1700)
    call = '''.:2 5:1 5:1 .:1 5:2 .:1 5:2 4:2 3:2 .:2 | .:16 | .:2 5:1 5:1 .:1 5:2 .:1 7:2 5:2 4:2 .:2 | .:16'''
    s.sing('caller', call, 'o e o a e o e o', 'groove:4-7 drop dropb', base=48, who='m', vib=.12)
    s.sing('crowd', '.:16 | .:2 3+5:1 3+5:1 .:1 3+5:2 .:1 1+3:4 .:4 | .:16 | .:2 3+5:1 3+5:1 .:1 3+5:2 .:1 4+7:4 .:4', 'e e e o', 'drop dropb', base=60, voices=7, who='mmf', spread=.75, vib=.1)
    s.play('lead', 'fm', '''.:4 8:2 7:1 5:1 7:2 5:2 4:2 5:2 | 3:4 .:4 1:2 3:2 4:2 3:2 | 5:6 .:2 4:1 5:1 7:2 5:4 | 4:2 3:2 2:4 .:8 |
        .:4 8:2 9:1 8:1 7:2 5:2 7:2 8:2 | 10:4 8:2 7:2 5:4 .:4 | 7:2 5:1 4:1 5:2 3:2 4:2 5:4 .:2 | 2:3 3:1 4:4 .:8''', 'drop:8-15 dropb:8-15', base=60)
    s.play('lead', 'fm', '4:4 5:2 7:2 8:4 .:4 | 7:4 5:2 4:2 5:4 .:4 | 8:4 7:2 5:2 3:6 .:2 | 4:4 2:4 7,:4 .:4 | 4:4 5:2 7:2 9:4 .:4 | 10:4 9:2 7:2 5:4 .:4 | 8:6 10:2 12:6 .:2 | 11:4 9:4 7:4 .:4', 'break', base=60)
    s.fx('sub', lambda a: D.duck(a, s.tracks['kick'], .6, .12)); s.fx('log', lambda a: D.duck(a, s.tracks['kick'], .2, .08)); s.fx('pad', lambda a: D.duck(a, s.tracks['kick'], .55, .2)); s.fx('keys', lambda a: D.chorus(D.tremolo(D.eq(a, 'hp170'), 3.7, .25))); s.fx('stab', lambda a: D.eq(a, 'hp250 b1200+2')); s.fx('caller', lambda a: D.squeeze(D.eq(a, 'hp140 b2500+4/1'), -24, 3)); s.fx('lead', lambda a: D.chorus(a))
    s.send('caller', .15, .25); s.send('crowd', .3, .12); s.send('lead', .25, .25); s.send('keys', .18, .08); s.send('stab whistle', .25, .3); s.send('build', .2)
    return s, s.mix({'log': 0, 'kick': -5, 'sub': -5, 'keys': -8, 'stab': -13, 'pad': -13, 'caller': -3, 'crowd': -4, 'lead': -4, 'rim': -11, 'clap': -11, 'shaker': -14, 'hat': -18, 'conga': -13, 'build': -13, 'whistle': -16, 'crash': -16}, room=1.4)


def hold_your_change():
    s = Song('Hold Your Change', 'Yellow Bus Boys', 118, 'D', 'intro4 hook8 verse8 roll4 hookb8 verseb8 rollb4 hookc12 out4', 'minor', swing=.05, seed=22, low=1.5)
    s.prog('Dm Dm Bb C'); s.prog('Gm Gm Bb A', 'roll rollb')
    full = 'hook verse hookb verseb hookc'; s.beat('kick', 'kickl', 'X..x..x.X..x..x. X..x..x.X.x.x.x.', full); s.beat('kick', 'kickl', 'X...X...X...X... X...X...X...X... X.X.X.X.X.X.X.X. X.X.X.X.xxxxxxxx', 'roll rollb')
    s.beat('snare', 'snare2', '....X.......X... ....X.......X.xx', full); s.beat('snare', 'rimshot', '...x..x....x..x.', full, db=-5); s.beat('snare', 'snare', '....X.......X... ....X.......X... 3.3.3.3.4.4.4.4. 4444455555......', 'roll rollb')
    s.beat('shaker', 'bigd', 'x...x...x...x...', full, pan=-.35, cut=.3); s.beat('hat', 'hat8', 'x.xxx.xxx.xxx.xx', full, pan=.3); s.beat('bell', 'agogoh', 'x..x..x.....x...', 'hook hookb hookc', pan=.4); s.beat('bell', 'agogol', '..........x...x.', 'hook hookb hookc', pan=.4)
    s.beat('conga', 'quinto', '..x..x.x..x..x.x', 'verse verseb hookb hookc', pan=-.3); s.beat('conga', 'tumba', 'x.......x...x...', 'verse verseb hookb hookc', pan=-.2); s.beat('whistle', 'whistle', 'x..x..x.........', 'hook:3 hook:7 hookb:3 hookb:7 hookc:3 hookc:7 hookc:11 roll:1', pan=.45); s.beat('crash', 'crash', 'X...............', 'hook:0 hookb:0 hookc:0', cut=2.5)
    s.talk('talk', 'L . . H . . LH . . . M . . L . . | H . M . L . . L . M . HL - - . .', 'intro verse verseb out', pan=.2)
    s.play('bass', 'sub', '1:2 .:1 1:2 .:1 1:2 1:2 .:1 1:2 .:1 5,:2 | 1:2 .:1 1:2 .:1 1:2 3:2 .:1 3:2 .:1 5:2', full, base=36, follow=True); s.play('bass', 'sub', '1:4 1:4 1:4 1:4', 'roll rollb', base=36, follow=True, hold=.7)
    hook = '1:2 1:1 1:2 3:1 4:2 5:4 .:4 | 5:2 5:1 7:2 5:1 4:2 3:4 .:4 | 4:2 4:1 4:2 3:1 4:2 6:4 .:4 | 5:2 4:1 3:2 2:1 7,:2 1:4 .:4'
    s.sing('caller', hook, 'e o e a o a e o e a o a', 'hook hookb hookc', base=60, who='m', voices=2, spread=.15, vib=.08); s.play('synth', 81, hook, 'hook hookb hookc', base=60, hold=.7); s.play('flute', 78, hook, 'hookb hookc', base=72, hold=.6)
    s.sing('crowd', '.:12 5+8:2 5+8:2 | .:12 5+8:2 5+8:2 | .:12 4+6:2 4+6:2 | .:12 3+5:2 5+8:2', 'e e', 'hook hookb hookc', base=60, voices=8, who='mmf', spread=.8, vib=.06)
    s.sing('caller', '''.:4 1:1 1:1 1:1 3:1 1:2 7,:2 .:4 | .:4 1:1 1:1 3:1 4:1 5:4 .:4 | .:2 6:1 6:1 5:1 4:1 5:2 4:2 3:2 .:4 | 2:1 2:1 3:2 4:2 5:4 .:6 |
        .:4 8:1 8:1 7:1 5:1 7:2 5:2 .:4 | .:4 5:1 4:1 3:1 4:1 5:4 .:4 | .:2 6:1 8:1 6:1 5:1 6:2 5:2 4:2 .:4 | 5:2 4:2 3:2 2:4 .:6''', 'o e a o e a o a', 'verse verseb', base=60, who='m', vib=.1)
    s.comp('organ', 17, '..x...x...x...x.', full, 57, 74); s.comp('brass', 61, 'X..X..X.........', 'hook hookc', 55, 74); s.comp('brass', 61, 'x-------X..X..X.', 'roll rollb', 55, 74); s.play('pluck', 45, '1:1 .:1 5:1 .:1 8:1 .:1 5:1 .:1 3:1 .:1 5:1 .:1 8:1 .:1 7:1 .:1', 'verse verseb', base=60, follow=True, bank=20, pan=.35)
    s.fx('bass', lambda a: D.duck(D.warm(a, 1.5), s.tracks['kick'], .35, .08)); s.fx('caller', lambda a: D.squeeze(D.eq(a, 'hp150 b2600+4/1'), -24, 3.5)); s.fx('synth', lambda a: D.chorus(D.eq(a, 'hp200 lp5000'))); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp220')))
    s.send('caller', .14, .18); s.send('crowd', .25, .1); s.send('synth flute', .2, .2); s.send('whistle talk', .2, .15); s.send('brass snare', .18); s.send('pluck', .2, .12)
    return s, s.mix({'caller': 0, 'synth': -8, 'flute': -11, 'crowd': -3, 'kick': -3, 'bass': -3, 'snare': -7, 'shaker': -18, 'hat': -18, 'bell': -14, 'conga': -11, 'whistle': -13, 'crash': -15, 'talk': -7, 'organ': -11, 'brass': -7, 'pluck': -11}, room=1.0)


def last_seat_home():
    s = Song('Last Seat Home', 'Third Row', 110, 'C', 'intro4 groove8 drop16 break8 dropb16 out4', 'major', swing=.18, seed=23, low=2)
    s.prog('Dm9 G13 Cmaj9 Am9'); s.prog('Fmaj9 Em7 Dm9 G7sus', 'break')
    floor(s, 'drop dropb groove:4-7', 'intro groove:0-3 out', hats=False); s.beat('hat', 'hat', '..x...x...x...x.', 'drop dropb', pan=.25); s.beat('crash', 'swell', 'X...............', 'groove:6 break:6', pan=.1, db=-3)
    s.play('log', 'log', '.:6 1:2 .:2 1:1 .:3 5,:2 | 1:2 .:4 5,:2 .:3 1:1 .:1 1:3 | .:6 1:2 .:2 1:1 .:3 5,:2 | 1:2 .:1 1:1 .:2 8,:2 5,:2 .:1 1:1 .:1 1:3', 'drop dropb', base=48, follow=True)
    s.play('bass', 35, '1:8 .:2 5,:2 1:4', 'groove drop dropb', base=36, follow=True, vib=.08); s.play('bass', 35, '1:16', 'break intro out', base=36, follow=True)
    s.comp('keys', 4, 'x--..x-...x-..o. ..x-..o..x--....', 'intro groove drop dropb out', 57, 79, rootless=False); s.comp('keys', 4, 'x-------x---o---', 'break', 57, 79); s.pad('pad', '*', 57, 77, dark=1300)
    s.play('sax', 'sax', '''.:4 6:2 5:2 3:4 .:4 | 2:3 3:1 5:2 6:6 .:4 | .:2 5:2 7:2 8:2 7:4 5:4 | 3:8 .:8 | .:4 6:2 8:2 9:4 8:4 | 7:3 6:1 5:2 6:6 .:4 | 5:2 3:2 2:2 3:2 5:6 .:2 | 6:4 5:4 3:4 .:4''', 'drop:0-7', base=60)
    s.play('sax', 'sax', '''10:6 9:2 8:4 .:4 | 7:4 9:2 7:2 6:4 .:4 | .:2 5:1 6:1 7:2 9:2 8:4 7:4 | 5:10 .:6 | 9:2 10:2 12:4 10:4 .:4 | 11:3 9:1 7:4 6:4 .:4 | 7:2 5:2 3:2 5:2 7:4 .:4 | 8:3 7:1 5:4 3:4 .:4''', 'dropb:0-7', base=60)
    s.play('vibes', 11, '''.:2 5:2 8:2 9:2 12:4 .:4 | .:2 7:2 9:2 11:2 9:4 .:4 | .:2 5:2 7:2 9:2 10:4 .:4 | .:2 3:2 5:2 8:2 7:4 .:4''', 'groove drop:8-15 dropb:8-15', base=72, hold=1.6)
    s.sing('choir', '8:6 .:2 7:6 .:2 | 9:6 .:2 7:6 .:2 | 7:10 .:6 | 8:4 7:4 5:6 .:2', 'o a o u', 'drop:8-15 dropb', base=60, voices=6, who='fm', spread=.7, under=0)
    s.play('sax', 'sax', '6:6 5:2 6:2 8:4 .:2 | 7:6 5:2 3:6 .:2 | 4:4 6:4 8:6 .:2 | 9:12 .:4 | 10:6 9:2 8:2 6:4 .:2 | 7:3 9:3 12:8 .:2 | 11:4 9:4 8:4 6:4 | 5:12 .:4', 'break', base=60)
    s.fx('pad', lambda a: D.duck(a, s.tracks['kick'], .5, .2)); s.fx('bass', lambda a: D.duck(D.eq(a, 'lp2500'), s.tracks['kick'], .35)); s.fx('keys', lambda a: D.chorus(D.tremolo(D.eq(a, 'hp160'), 3.2, .3))); s.fx('sax', lambda a: D.squeeze(D.eq(a, 'hp110 b900-2 hs6000+2'), -24, 2.5))
    s.send('sax', .3, .25); s.send('vibes', .3, .2); s.send('choir', .4, .1); s.send('keys', .2, .06)
    return s, s.mix({'sax': 0, 'log': -2, 'kick': -7, 'bass': -5, 'keys': -7, 'pad': -13, 'vibes': -8, 'choir': -8, 'rim': -13, 'clap': -14, 'shaker': -15, 'hat': -19, 'conga': -13, 'crash': -15}, room=1.8)
