"""The letters, digits and marks that are not in the logo, drawn in its chisel-cut runic style.

Coordinates are stroke centre lines in font units: baseline 0, cap height about 700.
Round letters are angular (hexagonal O, bracket C), as Damir chose on 2026-12-20.
"""
from shapely import affinity
from strokes import chain, stroke, dot, union, quad, wobble, to_contours

HEX_O = [(285, 648), (495, 520), (490, 192), (275, 62), (68, 196), (76, 522)]


def C():
    return chain([(470, 560), (285, 648), (82, 522), (78, 194), (272, 62), (470, 150)])


def D():
    return union(chain([(80, 668), (505, 335), (72, 40)], closed=True, cuts={0: None}))


def E():
    return union(stroke((80, 712), (72, -6)),
                 stroke((70, 632), (425, 664)),
                 stroke((70, 345), (345, 372)),
                 stroke((70, 40), (445, 76)))


def F():
    return union(stroke((82, 712), (74, -8)),
                 stroke((72, 632), (430, 666)),
                 stroke((72, 360), (360, 390)))


def G():
    return union(chain([(470, 560), (285, 648), (82, 522), (78, 194), (272, 62), (472, 150), (478, 350)]),
                 stroke((300, 330), (480, 350)))


def H():
    return union(stroke((80, 708), (72, -6)), stroke((440, 700), (448, -10)), stroke((70, 290), (450, 400)))


def I():
    return stroke((82, 714), (72, -8))


def J():
    return chain([(402, 708), (396, 190), (240, 60), (66, 150)])


def L():
    return union(stroke((82, 714), (76, 0)), stroke((70, 44), (420, 96)))


def M():
    return chain([(50, -6), (150, 660), (330, 250), (510, 660), (612, -6)], cuts={1: None, 2: None, 3: None})


def N():
    return chain([(70, -6), (78, 656), (452, 50), (460, 712)], cuts={1: None, 2: None})


def O():
    return chain(HEX_O, closed=True)


def P():
    return union(stroke((82, 714), (72, -12)), chain([(82, 706), (405, 432), (80, 250)]))


def Q():
    return union(O(), stroke((330, 175), (560, -118)))


def R():
    return union(P(), stroke((140, 290), (470, -6)))


def S():
    return chain([(478, 572), (298, 648), (90, 540), (470, 190), (282, 62), (60, 128)])


def U():
    return chain([(70, 706), (78, 200), (270, 62), (462, 200), (470, 706)])


def V():
    return chain([(50, 706), (282, 46), (522, 706)], cuts={1: None})


def W():
    return chain([(30, 706), (182, 46), (336, 520), (490, 46), (642, 706)], cuts={1: None, 2: None, 3: None})


def X():
    return union(stroke((62, 708), (472, -6)), stroke((452, 714), (70, -10)))


def Z():
    return chain([(68, 632), (442, 664), (78, 40), (472, 72)], cuts={1: 70, 2: 70})


# ---- digits: narrower than the letters, same rules

def zero():
    return chain([(222, 646), (382, 522), (376, 188), (210, 62), (46, 192), (54, 524)], closed=True)


def one():
    return chain([(80, 552), (254, 712), (246, -6)], cuts={1: None})


def two():
    return chain([(68, 552), (240, 648), (420, 556), (72, 40), (442, 72)], cuts={3: 70})


def three():
    return chain([(68, 600), (260, 648), (420, 548), (205, 372), (432, 192), (250, 62), (58, 104)], cuts={3: 80})


def four():
    return union(chain([(330, 712), (56, 232), (452, 232)], cuts={1: 75}), stroke((344, 470), (350, -8)))


def five():
    return chain([(432, 664), (102, 648), (92, 405), (300, 436), (452, 250), (270, 62), (60, 96)])


def six():
    return union(chain([(250, 400), (420, 300), (410, 130), (240, 62), (70, 134), (76, 300)], closed=True),
                 stroke((392, 708), (82, 270)))


def seven():
    return chain([(60, 632), (430, 664), (168, -8)], cuts={1: 70})


def eight():
    return union(chain([(240, 650), (392, 590), (386, 452), (240, 380), (96, 452), (100, 590)], closed=True),
                 chain([(240, 392), (422, 282), (412, 124), (236, 62), (60, 124), (70, 286)], closed=True))


def nine():
    return union(chain([(240, 648), (410, 580), (402, 404), (232, 312), (66, 404), (72, 576)], closed=True),
                 stroke((398, 440), (112, -10)))


# ---- marks and punctuation

def caron(cx, y=772):
    return chain([(cx - 92, y + 112), (cx, y), (cx + 92, y + 112)], w=72, cuts={1: None}, apex_off=0.5)


def acute(cx, y=772):
    return stroke((cx - 40, y), (cx + 70, y + 130), w=[74, 58])


def period():
    return dot(100, 52)


def comma():
    return quad([(52, 108), (152, 100), (128, -20), (30, -150)])


def colon():
    return union(dot(100, 52), dot(100, 420))


def semicolon():
    return union(comma(), dot(102, 420))


def exclam():
    return union(stroke((112, 714), (100, 210), w=[104, 72]), dot(100, 52))


def question():
    return union(chain([(62, 552), (232, 648), (402, 552), (222, 332), (216, 205)]), dot(216, 52))


def quotesingle():
    return stroke((104, 714), (84, 500), w=[84, 44])


def quotedbl():
    return union(stroke((104, 714), (84, 500), w=[84, 44]), stroke((234, 714), (214, 500), w=[84, 44]))


def quoteright():
    return affinity.translate(comma(), 0, 600)


def quoteleft():
    return affinity.rotate(affinity.translate(comma(), 0, 600), 180, origin=(92, 640))


def quotedblright():
    return union(quoteright(), affinity.translate(quoteright(), 130, 0))


def quotedblleft():
    return union(quoteleft(), affinity.translate(quoteleft(), 130, 0))


def hyphen():
    return stroke((50, 268), (300, 292), w=86)


def endash():
    return stroke((50, 268), (500, 300), w=86)


def emdash():
    return stroke((50, 268), (900, 314), w=86)


def parenleft():
    return chain([(262, 770), (96, 350), (262, -90)], w=86)


def parenright():
    return chain([(70, 770), (236, 350), (70, -90)], w=86)


def slash():
    return stroke((60, -40), (380, 750), w=90)


def plus():
    return union(stroke((60, 300), (420, 330), w=90), stroke((246, 520), (236, 100), w=90))


def ampersand():
    return chain([(478, -6), (140, 470), (262, 650), (384, 548), (90, 252), (222, 62), (448, 228)])


def periodcentered():
    return dot(100, 300)


def ellipsis():
    return union(dot(100, 52), dot(270, 52), dot(440, 52))


def asterisk():
    return union(stroke((200, 720), (192, 420), w=70), stroke((80, 650), (310, 490), w=70), stroke((80, 490), (310, 650), w=70))


DRAWN = {
    'C': C, 'D': D, 'E': E, 'F': F, 'G': G, 'H': H, 'I': I, 'J': J, 'L': L, 'M': M, 'N': N, 'O': O,
    'P': P, 'Q': Q, 'R': R, 'S': S, 'U': U, 'V': V, 'W': W, 'X': X, 'Z': Z,
    'zero': zero, 'one': one, 'two': two, 'three': three, 'four': four, 'five': five, 'six': six,
    'seven': seven, 'eight': eight, 'nine': nine,
    'period': period, 'comma': comma, 'colon': colon, 'semicolon': semicolon, 'exclam': exclam,
    'question': question, 'quotesingle': quotesingle, 'quotedbl': quotedbl, 'quoteright': quoteright,
    'quoteleft': quoteleft, 'quotedblright': quotedblright, 'quotedblleft': quotedblleft,
    'hyphen': hyphen, 'endash': endash, 'emdash': emdash, 'parenleft': parenleft, 'parenright': parenright,
    'slash': slash, 'plus': plus, 'ampersand': ampersand, 'ellipsis': ellipsis, 'periodcentered': periodcentered, 'asterisk': asterisk,
}


def centre_x(g):
    b = g.bounds
    return (b[0] + b[2]) / 2


def drawn_glyphs():
    out = {}
    geoms = {}
    for name, fn in DRAWN.items():
        g = fn()
        geoms[name] = g
    # Serbian letters: the mark is placed on the unwobbled base, then the whole is wobbled together
    geoms['Ccaron'] = union(geoms['C'], caron(centre_x(geoms['C'])))
    geoms['Cacute'] = union(geoms['C'], acute(centre_x(geoms['C'])))
    geoms['Scaron'] = union(geoms['S'], caron(centre_x(geoms['S'])))
    geoms['Zcaron'] = union(geoms['Z'], caron(centre_x(geoms['Z'])))
    geoms['Dcroat'] = union(geoms['D'], stroke((-60, 318), (230, 346), w=84))
    for name, g in geoms.items():
        base = name.replace('caron', '').replace('acute', '').replace('croat', '')
        out[name] = to_contours(wobble(g, seed=base))
    return out
