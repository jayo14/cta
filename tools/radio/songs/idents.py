"""A few seconds each: the sound by which you know a station."""
from band import Song
import desk as D


def ident(n, bpm, tonic, scale='major', form='a2', seed=9, grid=16, tail=1.6): return Song(n, 'ident', bpm, tonic, form, scale, seed=seed, grid=grid, tail=tail)


def lagoon():
    s = ident('High Tide FM', 112, 'D'); s.prog('Gmaj7 D'); s.play('bell', 'fm', '5:2 8:2 9:2 12:6 .:4 | 9:2 8:2 5:8 .:4', base=60); s.play('mar', 12, '1^:1 .:2 1^:1 .:2 5^:1 .:1 8^:2 .:6 | 5^:1 .:2 5^:1 .:2 8:10', base=60, pan=-.3); s.beat('shaker', 'shd', 'x.o.x.o.x.o.x.o.', pan=.3); s.beat('kick', 'kick', 'x..x..x......... x...............'); s.play('sub', 'sub', '4:6 .:10 | 1:14 .:2', base=36); s.pad('pad'); s.send('bell mar', .35, .3)
    return s, s.mix({'bell': 0, 'mar': -4, 'shaker': -16, 'kick': -6, 'sub': -5, 'pad': -12}, room=1.8)


def laststop():
    s = ident('Last Bus Stop', 112, 'F', 'minor'); s.prog('Fm7 Fm7'); s.play('log', 'log', '1:3 1:3 5,:2 1\\:4 .:4 | 1:2 3:2 4:2 1\\:8 .:2', base=36); s.beat('kick', 'kicks', 'x...x...x...x... x...............'); s.beat('snare', 'clap808', '....x.......x... ....x...........'); s.play('horn', 81, '8^:1 .:1 8^:1 .:5 7^:1 .:1 8:6 | .:4 8:8 .:4', base=60); s.beat('whistle', 'whistle', '................ ....x...........', db=-4); s.send('horn whistle', .3, .3)
    return s, s.mix({'log': 0, 'kick': -4, 'snare': -8, 'horn': -9, 'whistle': -13}, room=1.2)


def veranda():
    s = ident('Veranda Radio', 104, 'C'); s.prog('C G7_C'); s.play('lead', 24, '3+5:2 5+8:2 4+6:2 3+5:2 5+8:4 .:4 | 4+7:4 2+5:4 3+5:6 .:2', base=60, strum=.01); s.play('bass', 32, '1:4 5,:4 1:8 | 5,:8 1:6 .:2', base=36); s.beat('bell', 'agogoh', 'x...x.x.x.x..... x.x.x...........', pan=.4); s.beat('conga', 'conga', '..x...x...x.x.x. x...x...........', pan=-.3); s.fx('lead', lambda a: D.chorus(D.eq(a, 'hp150 b2500+3'), mix=.3)); s.send('lead', .22, .15)
    return s, s.mix({'lead': 0, 'bass': -6, 'bell': -14, 'conga': -9}, room=.9)


def party():
    s = ident('Party Rice FM', 116, 'G'); s.prog('G D7_G'); s.talk('talk', 'L! . H . M . LH - - . H H M M L . | HL! - - - . . . . . . . . . . . .', '*'); s.beat('shekere', 'bigd', 'x.x.x.x.x.x.x.x. x...............', cut=.16, pan=-.35); s.play('steel', 26, '.:16 | 5:4 7:4 8:8', base=60, bank=8); s.sing('choir', '.:16 | .:8 8:8', 'e', base=48, who='mf', voices=7, spread=.6); s.beat('claps', 'claps', '....x.......x... ....x...........'); s.send('talk', .15); s.send('steel choir claps', .3)
    return s, s.mix({'talk': 0, 'shekere': -12, 'steel': -5, 'choir': -2, 'claps': -9}, room=1.2)


def longsong():
    s = ident('Long Song Radio', 104, 'E', 'dorian'); s.prog('Em7 Em7'); t = '1^:1 .:1 1:2 3:2 4:2 5:4 7^:2 7^:2 | 8:10 .:6'
    for n, i, u in (('trumpet', 56, 0), ('sax', 66, 1), ('trombone', 57, 2)): s.play(n, i, t, base=60, under=u)
    s.play('bari', 67, t, base=48); s.kit('kick', 36, 'x..x....x..x..x. x...............', '*', 32); s.kit('snare', 38, '....4..2.2..4.44 5...............', '*', 32); s.beat('shekere', 'bigd', 'x.x.x.x.x.x.x.x. x...............', cut=.2, pan=-.4); s.send('trumpet sax trombone bari', .25, .1)
    return s, s.mix({'trumpet': 0, 'sax': -4, 'trombone': -4, 'bari': -4, 'kick': -7, 'snare': -10, 'shekere': -14}, room=1.0)


def sunday():
    s = ident('Sunday Best', 92, 'F'); s.prog('Bb_C F')
    for u in (0, 1, 2): s.sing('choir', '6:3 8:1 9:4 10:4 9:4 | 8:14 .:2', 'a e o a', base=48, who='mf', voices=8 - 2 * u, spread=.75, under=u)
    s.comp('organ', 16, 'x-------x-------', '*', 53, 74); s.play('bass', 33, '4:8 5:8 | 1,:14 .:2', base=36); s.fx('organ', lambda a: D.rotor(D.eq(a, 'hp180'))); s.kit('crash', 49, '................ x...............', '*', 8); s.send('choir', .45)
    return s, s.mix({'choir': 0, 'organ': -7, 'bass': -8, 'crash': -18}, room=2.2)


def nightclass():
    s = ident('Night Class', 76, 'Eb'); s.prog('Abmaj9 Bb13_Eb'); s.comp('keys', 'fm', 'x---------x----- x-------x-------', '*', 51, 72, rootless=True); s.play('sax', 'sax', '.:4 5:2 8:2 10:6 9:2 | 7:4 9:4 8:8', base=48); s.play('bass', 'sub', '4:14 .:2 | 5,:7 .:1 1:8', base=36); s.beat('snap', 'snap', '....x.......x... ....x...........'); s.fx('keys', lambda a: D.tremolo(D.eq(a, 'hp110 lp6500'), 3.2, .25)); s.send('sax', .4, .2); s.send('snap keys', .2)
    return s, s.mix({'sax': 0, 'keys': -4, 'bass': -5, 'snap': -11}, room=2.0)


def linkroad():
    s = ident('Link Road FM', 96, 'C'); s.prog('Fmaj7 G_C'); s.play('thumb', 'thumb', '3:1 5:1 8:2 5:2 6:2 9:2 8:2 .:4 | 7:2 9:2 10:8 .:4', base=60); s.comp('keys', 4, 'x--------------- x-------x-------', '*', 52, 71); s.play('bass', 32, '4:12 .:4 | 5,:6 .:2 1:8', base=36); s.beat('clap', 'clap1', '....x.......x... ....x.x.........', db=-3); s.send('thumb', .3, .2); s.send('clap', .3)
    return s, s.mix({'thumb': 0, 'keys': -4, 'bass': -6, 'clap': -11}, room=1.2)
