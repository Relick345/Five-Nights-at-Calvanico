"""Bodies of the five animatronics (profs.glb). Heads and faces are NOT here: the game keeps its own.
Rigid parts in pivot space, right side only (the game mirrors): <id>_pelvis, _torso, _armU, _armL, _legU, _legL, _hand..."""
import sys; from kit import *
reset()
for n, c, r, m, e in (('main', 0x23252f, .85, 0, 0), ('pants', 0x15161c, .9, 0, 0), ('accent', 0xb91c1c, .6, 0, 0), ('white', 0xe9e6df, .8, 0, 0), ('dark', 0x101116, .6, .1, 0), ('skin', 0xd9ad8b, .5, 0, 0), ('metal', 0x7b8492, .35, .9, 0), ('steel', 0x3d4450, .4, .9, 0), ('chrome', 0xdce4f0, .14, 1, 0),
    ('brass', 0xb87333, .35, .85, 0), ('red', 0x991b1b, .5, 0, 0), ('gold', 0xf0b429, .25, .95, 0), ('glow', 0xff8844, .3, 0, 2), ('shoe', 0x14151a, .35, .1, 0), ('sole', 0x08090b, .9, 0, 0), ('blue', 0x0284c7, .4, .2, 0), ('wood', 0x78350f, .6, 0, 0), ('green', 0x4ade80, .4, 0, 2)): mat(n, c, r, m, e)
P = {}; Z = (pi / 2, 0, 0); X = (0, 0, pi / 2); N = lambda p, s, a: noise.noise(Vector(p) * s) * a
def flat(o):
    return [] if o is None else [q for x in o for q in flat(x)] if isinstance(o, (list, tuple)) else [o]
def reg(name, *O, angle=50, cap=4200, dist=.12, n=26):
    L = flat(O)
    o = join([x for x in L if x], name); reduce(o, cap); smooth(o, angle); ao(o, dist=dist, n=n, gain=1.1, floor=.3); P[name] = o; o['kit'] = 1; return o
def ring(y, rx, rz, m, r=.012, zc=0, p=2.3, flat=1., n=40): return tube(ell(0, y, zc, rx, rz, n, p), r, m, 7, closed=True, up=(0, 1, 0), flat=flat)
def at_(S, y):   # section size interpolated at height y
    for a, b in zip(S, S[1:]):
        if a[0] <= y <= b[0]: t = (y - a[0]) / max(1e-6, b[0] - a[0]); return [a[i] + (b[i] - a[i]) * t for i in range(1, 4)]
    return S[-1][1:]
def shell(S, m, n=44, p=2.3, wr=.006, cap_=True):
    ys = curve([(s[0], 0, 0) for s in S], 1); pr = curve([(s[0], s[1], s[2]) for s in S], 5); zc = curve([(s[0], s[3], 0) for s in S], 5)
    rows = [ell(0, a[0], b[1], a[1], a[2], n, p) for a, b in zip(pr, zc)]
    def f(q): folds = sin(q[1] * 46 + q[0] * 9 + 3 * noise.noise(Vector(q) * 5)) * max(0, .5 - abs(q[1] - .16) * 2.2); return N(q, 9, wr) + N(q, 26, wr * .35) + folds * wr * .9
    rows = [[tuple(Vector(q) + Vector((q[0], 0, q[2] - r[0][2] * 0)).normalized() * f(q)) for q in r] for r in rows]
    return loft(rows, m, caps=cap_)
def surf(S, x, y, off=.0, p=2.3, back=False):
    rx, rz, zc = at_(S, y); k = max(0., 1 - (abs(x) / rx) ** p) ** (1 / p); return (x, y, zc + (-1 if back else 1) * (rz * k + off))
def strip(S, pts, w, m, off=.006, k=6): return tube(curve([surf(S, x, y, off) for x, y in pts], k), w, m, 8, up=(0, 0, 1), flat=.28)
def bolt(p, r=.011, m='chrome', rot=Z): return cyl(r, .010, m, 10, p, rot, .002)
def tear(S, x, y, w, h, back=False):  # a hole in the suit: endoskeleton ribs behind a torn rim
    c = Vector(surf(S, x, y, .003, back=back)); e = [surf(S, x + cos(a) * w * (1 + .22 * sin(a * 5 + x * 9)), y + sin(a) * h * (1 + .2 * sin(a * 7)), .003, back=back) for a in np.linspace(0, 2 * pi, 27)[:-1]]
    O = [mesh('t', [tuple(c)] + e, [(0, i + 1, (i + 1) % 26 + 1) if not back else (0, (i + 1) % 26 + 1, i + 1) for i in range(26)], 'dark'), tube(e, .0075, 'main', 6, closed=True)]
    for i in range(3): yy = y + (i - 1) * h * .55; ww = w * .82 * (1 - .35 * abs(i - 1)); O.append(tube([surf(S, x + u * ww, yy, .008, back=back) for u in np.linspace(-1, 1, 7)], .0095, 'metal', 7))
    O.append(tube([surf(S, x, y + v * h * .8, .013, back=back) for v in np.linspace(-1, 1, 5)], .011, 'steel', 7)); return O
def neck(w): # visible mechanical neck up to the head
    O = [cyl(.050, .17, 'steel', 20, (0, .925, -.005), b=.004)] + [torus(.056, .010, 'metal', (0, .865 + i * .034, -.005), n=24, k=8) for i in range(5)]
    for s in (-1, 1): O += [tube([(s * .085, .845, .015), (s * .070, 1.00, .020)], .0115, 'chrome', 10), tube([(s * .092, .835, .013), (s * .080, .915, .017)], .018, 'steel', 10), tube(curve([(s * .10, .82, -.05), (s * .135, .90, -.065), (s * .10, .99, -.05)], 6), .010, 'red' if s < 0 else 'brass', 7), tube(curve([(s * .06, .82, -.09), (s * .085, .91, -.115), (s * .05, 1.0, -.075)], 6), .008, 'dark' if s < 0 else 'red', 7)]
    return O
def hatch(S, y=.47, r=.082): # service hatch: the game puts its glowing core in the middle
    c = surf(S, 0, y, .0); z = c[2]; O = [cyl(r, .030, 'steel', 30, (0, y, z - .002), Z, .006), torus(r * .93, .010, 'metal', (0, y, z + .012), Z, 32, 8), cyl(r * .72, .006, 'dark', 26, (0, y, z + .013), Z, 0)]
    return O + [bolt((cos(a) * r * .93, y + sin(a) * r * .93, z + .020), .0075) for a in np.linspace(0, 2 * pi, 9)[:-1]] + [box(.010, r * 1.35, .010, 'chrome', (s * r * .30, y, z + .030), b=.003) for s in (-1, 1)]
def spine(S): return [o for i in range(6) for o in (box(.085, .062, .050, 'metal', surf(S, 0, .14 + i * .118, .012, back=True), b=.012), cyl(.012, .125, 'chrome', 10, surf(S, 0, .14 + i * .118, .022, back=True), X, .002))]
def buttons(S, ys, m='white', r=.0105): return [cyl(r, .006, m, 14, surf(S, 0, y, .008), Z, .0015) for y in ys]
# --------------------------------------------------------- limbs
def limb(L, r, m, fold=.004, n=26, zoff=lambda t: 0, seedy=0):
    rows = []; K = 24
    for i in range(K + 1):
        t = i / K; y = -L * t; rr = np.interp(t, [a for a, _ in r], [b for _, b in r]); q0 = (seedy, y * 7, 0); rows.append([(cos(a) * (rr + fold * sin(y * 60 + cos(a) * 1.7 + 4 * noise.noise(Vector((cos(a), y * 6 + seedy, sin(a))))) + N((cos(a) + seedy, y * 9, sin(a)), 1.4, fold * 1.3)), y, zoff(t) + sin(a) * (rr + fold * sin(y * 60 + cos(a) * 1.7))) for a in np.linspace(0, 2 * pi, n + 1)[:-1]])
    return loft(rows, m)
def joint(r, w): return [ball(r, 'steel', (0, 0, 0), 20), cyl(r * .62, w, 'metal', 20, (0, 0, 0), X, .006)] + [cyl(r * .30, w + .018, 'chrome', 12, (0, 0, 0), X, .003)] + [bolt((s * (w / 2 + .001), cos(a) * r * .44, sin(a) * r * .44), .0075, 'chrome', X) for s in (-1, 1) for a in (0, 2.1, 4.2)]
def hand(s=1., nail=None):
    O = [box(.074 * s, .070 * s, .036 * s, 'steel', (0, -.028 * s, 0), b=.012), box(.058 * s, .050 * s, .042 * s, 'metal', (0, -.026 * s, 0), b=.010), cyl(.026 * s, .036, 'metal', 16, (0, .014, 0), b=.004)]
    for i in range(4):   # fingers along x (hand seen from the side: palm faces the body)
        z = (i - 1.5) * .0225 * s; L = (.036, .042, .040, .032)[i] * s; p = Vector((.0, -.064 * s, z * 1.15)); a = -.18
        for k in range(3): d = Vector((sin(a), -cos(a), 0)); q = p + d * L * (1 - .18 * k); O += [tube([tuple(p + d * .004), tuple(q)], (.0095 - k * .0012) * s, 'metal' if k < 2 or not nail else nail, 8), ball(.0105 * s - k * .0012, 'steel', tuple(p), 10)]; p = q; a -= .42
        O.append(ball(.0078 * s, nail or 'metal', tuple(p), 9))
    p = Vector((-.012, -.022 * s, .036 * s)); a = -.5
    for k in range(2): q = p + Vector((sin(a) * .5, -cos(a), .55 - k * .5)).normalized() * .040 * s; O += [tube([tuple(p), tuple(q)], .0105 * s, 'metal', 8), ball(.0118 * s, 'steel', tuple(p), 10)]; p = q
    return O + [ball(.0092 * s, nail or 'metal', tuple(p), 9)]
def shoe(k=1., m='shoe', high=.0):
    prof = [(-.115, .052, .060), (-.095, .070, .085), (-.03, .072, .100), (.04, .076, .078), (.10, .084, .060), (.17, .080, .050), (.215, .054, .036), (.226, .026, .022)]
    rows = [[(cos(a) * w * (1 + .0 * a), max(0, sin(a)) * h * 1.0 + .022 if sin(a) > 0 else .022 + sin(a) * .008, z) for a in np.linspace(0, 2 * pi, 25)[:-1]] for z, w, h in prof]; o = loft(rows, m); sub(o, 1)
    sole = extrude([(cos(a) * 0, 0) for a in ()] or [(p[0], p[1]) for p in curve([(-.055, -.12, 0), (.055, -.12, 0), (.074, -.03, 0), (.088, .10, 0), (.074, .19, 0), (.0, .236, 0), (-.074, .19, 0), (-.088, .10, 0), (-.074, -.03, 0)], 4, True)], .026, 'sole', b=.005); at(sole, (0, .013, 0), (pi / 2, 0, 0))
    O = [o, sole] + [tube([(-.034, .098 - i * .012, .035 + i * .026), (.034, .098 - i * .012, .035 + i * .026)], .0050, 'white', 6) for i in range(4)] + [torus(.064, .010, m, (0, .115, -.040), n=24, k=8, scale=(1, 1, 1.15))]
    for q in O: at(q, (0, -.525, .0), (0, 0, 0), k)
    return O
def leg_up(r0, r1, m='pants', fold=.0045): return [joint(.085, .15), limb(.425, [(0, r0 * .84), (.08, r0), (.4, (r0 + r1) / 2 * 1.02), (.92, r1), (1, r1 * .96)], m, fold), torus(r1 * .97, .009, 'dark', (0, -.425, 0), n=28, k=7), tube([(r0 * .98, -.04, 0), ((r0 + r1) / 2 * 1.02, -.21, 0), (r1 * 1.0, -.41, 0)], .0045, 'dark', 6)]
def leg_lo(r0, r1, m='pants', sk=False, shoe_=None, fold=.0045):
    O = [joint(.066, .15), torus(r0 * .98, .009, 'dark', (0, -.050, 0), n=28, k=7), at(limb(.36, [(0, r0), (.25, r0 * 1.08), (.7, (r0 + r1) / 2), (1, r1)], m, .0012 if sk else fold, seedy=3), (0, -.05, 0))]
    O += [tube([(s * .040, -.03, -r0 * .72), (s * .030, -.36, -r0 * .70)], .0085, 'chrome', 8) for s in (-1, 1)]
    if sk: O += [cyl(r1 * .80, .05, 'steel', 18, (0, -.425, 0), b=.004), torus(r1 * 1.0, .010, 'white', (0, -.40, 0), n=26, k=7)]
    else: O.append(torus(r1 * 1.0, .010, m, (0, -.405, 0), n=26, k=7))
    return O + (shoe_ or shoe())
def arm_up(r0, r1, m='main', torn=True, short=False, sk='skin'):
    L = .20 if short else .285; O = [ball(.098, 'steel', (0, 0, 0), 22), cyl(.062, .20, 'metal', 20, (.010, 0, 0), X, .006), cyl(.036, .225, 'chrome', 14, (.012, 0, 0), X, .004)]
    O += [at(limb(L, [(0, r0 * .72), (.10, r0 * .98), (.30, r0), (1, r1 if not short else r0 * .98)], m, .0040, seedy=7), (0, .055, 0)), torus((r1 if not short else r0 * .98) * 1.0, .008, m, (0, .055 - L, 0), n=26, k=7)]
    if short: O += [at(limb(.12, [(0, r1 * 1.08), (1, r1 * .98)], sk, .0008), (0, -.135, 0)), torus(r1 * .97, .007, 'dark', (0, -.255, 0), n=26, k=7)]
    return O + [tube([(s * .030, -.20, 0), (s * .030, -.34, 0)], .0150, 'metal', 10) for s in (-1, 1)] + [tube(curve([(0, -.21, r1 * .55), (.015, -.29, r1 * .95), (0, -.36, r1 * .55)], 5), .0075, 'red', 6), tube(curve([(.02, -.21, -r1 * .5), (.035, -.29, -r1 * .85), (.02, -.36, -r1 * .5)], 5), .0065, 'brass', 6)]
def arm_lo(r0, r1, m='skin', cuff=None, nail=None, sleeve=None, hs=1.):
    O = [joint(.056, .125), at(limb(.215, [(0, r0 * .92), (.2, r0), (1, r1)], sleeve or m, .0038 if sleeve else .0008, seedy=11), (0, -.062, 0)), torus(r0 * .92, .008, 'dark', (0, -.062, 0), n=26, k=7), tube([(.0, -.04, -r0 * .80), (.0, -.26, -r1 * 1.05)], .009, 'chrome', 8)]
    if cuff: O += [cyl(r1 * 1.16, .045, cuff, 26, (0, -.268, 0), b=.006)]
    return O + [cyl(r1 * .74, .05, 'steel', 18, (0, -.292, 0), b=.004)] + [at(q, (0, -.322, 0)) for q in hand(hs, nail)]
def pelvis(rx, rz, m='pants', belt='dark', buckle='chrome'):
    S = [(-.175, .055, .075, 0), (-.13, rx * .74, rz * .86, 0), (-.05, rx, rz, 0), (.04, rx * .98, rz * .97, 0), (.085, rx * .93, rz * .93, 0)]; O = [shell(S, m, p=2.4, wr=.004)]
    if belt: O += [mod(loft([ell(0, y, 0, rx * k + .010, rz * k + .010, 44, 2.4) for y, k in ((.045, .985), (.092, .945))], belt, caps=False), 'SOLIDIFY', thickness=.010, offset=0), box(.080, .058, .016, buckle, (0, .069, rz * .965 + .014), b=.008), box(.046, .030, .020, belt, (0, .069, rz * .965 + .015), b=.004)] + [box(.018, .066, .012, m, (s * rx * .52, .069, rz * .80 + .014), (0, s * .5, 0), .003) for s in (-1, 1)]
    return O + [tube([(0, .035, rz * .985), (0, -.05, rz * 1.01), (0, -.12, rz * .84)], .0045, 'dark', 6)]
M_ = [(.02, .222, .168, 0), (.18, .232, .176, .004), (.34, .262, .196, .010), (.52, .296, .212, .012), (.66, .306, .200, .004), (.76, .282, .168, -.006), (.83, .200, .128, -.010), (.868, .122, .104, -.006)]
def scale_(S, kx, kz): return [(y, x * kx if y < .80 else x * (1 + (kx - 1) * .4), z * kz if y < .80 else z * (1 + (kz - 1) * .4), c) for y, x, z, c in S]
# ================================================================ GAUDIERI: dark suit, white shirt, red tie, badge, clipboard
mat("accent2", 0x2d303c, .55); S = M_; JK = [(y, x + .012, z + .012, c) for y, x, z, c in S]
def jacket():
    O = [shell(JK, 'main', wr=.005)]; v = [(0, .24), (-.050, .40), (-.098, .62), (-.105, .80), (0, .86), (.105, .80), (.098, .62), (.050, .40)]
    pts = [surf(JK, x, y, .010) for x, y in curve_2(v)]; c = surf(JK, 0, .56, .010); n = len(pts); O.append(mesh('sh', [c] + pts, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], 'white'))
    for s in (-1, 1): O += [mod(loft([[surf(JK, s * (.004 + u * w0) + s * x0, y, .016) for u in (0, .5, 1)] for y, x0, w0 in ((.245, .0, .012), (.36, .036, .050), (.52, .070, .070), (.64, .092, .082), (.655, .094, .060), (.74, .102, .050), (.82, .100, .034))], 'accent2', caps=False, closed=False), 'SOLIDIFY', thickness=.006, offset=0)]
    return O
def curve_2(v): return [(p[0], p[1]) for p in curve([(a, b, 0) for a, b in v], 3, True)]
mat('accent2', 0x2d303c, .55)
tie = [box(.046, .044, .026, 'accent', surf(JK, 0, .800, .018), (-.35, 0, 0), .010), mod(loft([[surf(JK, u * w, y, .020 + .004 * (1 - abs(u))) for u in (-1, 0, 1)] for y, w in ((.785, .016), (.70, .024), (.58, .032), (.46, .038), (.42, .030), (.385, .002))], 'accent', caps=False, closed=False), 'SOLIDIFY', thickness=.006, offset=0), box(.066, .010, .010, 'gold', surf(JK, 0, .60, .028), b=.002)]
badge = [tube(curve([surf(JK, x, y, .010) for x, y in ((-.115, .84), (-.06, .70), (.10, .56))] , 6), .0065, 'blue', 6, flat=.5), tube(curve([surf(JK, x, y, .010) for x, y in ((.125, .84), (.135, .70), (.12, .56))], 6), .0065, 'blue', 6, flat=.5), box(.090, .118, .008, 'white', surf(JK, .125, .505, .014), (-.02, .30, 0), .004), box(.074, .026, .010, 'accent', surf(JK, .125, .540, .015), (-.02, .30, 0), .001), box(.040, .040, .010, 'dark', surf(JK, .108, .492, .016), (-.02, .27, 0), .002)]
collar_w = [mod(loft([[(s * x, y, z) for x, y, z in r] for r in (((.004, .845, .118), (.060, .850, .100), (.108, .862, .040), (.112, .870, -.03)), ((.012, .795, .150), (.080, .806, .128), (.130, .838, .045), (.130, .850, -.035)))], 'white', caps=False, closed=False), 'SOLIDIFY', thickness=.006, offset=0) for s in (-1, 1)]
reg('gaudieri_torso', jacket(), tie, badge, collar_w, neck(1), hatch(JK, .33, .062), tear(JK, -.185, .22, .050, .072), tear(JK, .13, .60, .055, .085, True), spine(JK), buttons(JK, (.195, .135), 'dark', .011), [tube([surf(JK, s * x, .22, .006) for x in np.linspace(.115, .195, 6)], .008, 'accent2', 6, flat=.5) for s in (-1, 1)], cap=6800)
reg('gaudieri_pelvis', pelvis(.232, .172), mod(loft([ell(0, y, 0, .244 + k, .186 + k, 44, 2.3) for y, k in ((.10, -.004), (.0, .004), (-.085, .016))], 'main', caps=False), 'SOLIDIFY', thickness=.008, offset=0), cap=2200)
reg('gaudieri_armU', arm_up(.098, .078), cap=2400); reg('gaudieri_armL', arm_lo(.076, .060, cuff='white', sleeve='main'), cap=3600)
reg('gaudieri_legU', leg_up(.120, .092), cap=1900); reg('gaudieri_legL', leg_lo(.090, .078), cap=3000)
reg('gaudieri_prop', box(.016, .310, .225, 'wood', (.048, -.40, .035), b=.006), box(.006, .270, .195, 'white', (.059, -.41, .035), b=.001), box(.018, .028, .080, 'metal', (.060, -.262, .035), b=.004), *[box(.0075, .003, .150, 'dark', (.0595, -.33 - i * .024, .035), b=0) for i in range(8)], box(.0076, .040, .060, 'red', (.0597, -.50, .08), b=0), cap=500)
# ================================================================ VOTO ZERO: knitted cream jumper with the big 0, register, chalk
SV = scale_(M_, 1.20, 1.20); KN = [(y, x + .014, z + .014, c) for y, x, z, c in SV]
def knit():
    o = shell(KN, 'main', wr=.004); O = [o] + []
    for s in (-1, 1):   # two cable-knit braids
        for ph in (0, pi): O.append(tube([surf(KN, s * .115 + sin(y * 52 + ph) * .012, y, .008 + .006 * cos(y * 52 + ph)) for y in np.linspace(.09, .74, 64)], .0085, 'main', 6))
        O += [tube([surf(KN, s * x0, y, .004) for y in np.linspace(.09, .74, 20)], .0050, 'main', 6) for x0 in (.082, .148)]
    O += [tube(ell(0, .02 + i * .013, 0, KN[0][1] + .004, KN[0][2] + .004, 40, 2.3), .008, 'main', 6, closed=True) for i in range(5)]
    return O + [tube(ell(0, .850 + i * .015, -.004, .138 - i * .004, .118 - i * .004, 36, 2.1), .0125, 'main', 7, closed=True) for i in range(3)]
zero = [tube([surf(KN, cos(a) * .046, .615 + sin(a) * .070, .012) for a in np.linspace(0, 2 * pi, 29)[:-1]], .0115, 'red', 8, closed=True), tube([surf(KN, cos(a) * .046, .615 + sin(a) * .070, .021) for a in np.linspace(0, 2 * pi, 29)[:-1]], .0045, 'glow', 6, closed=True)]
reg('votozero_torso', knit(), zero, neck(1), hatch(KN, .36, .068), tear(KN, .20, .24, .060, .080), tear(KN, -.16, .58, .070, .095, True), spine(KN), cap=8200)
reg('votozero_pelvis', pelvis(.275, .205), cap=1700); reg('votozero_armU', arm_up(.108, .088), cap=2400); reg('votozero_armL', arm_lo(.086, .066, cuff='main', sleeve='main', hs=1.08), cap=3600); reg('votozero_legU', leg_up(.138, .106), cap=1900); reg('votozero_legL', leg_lo(.104, .086, shoe_=shoe(1.06)), cap=3000)
reg('votozero_prop', box(.050, .330, .250, 'red', (.052, -.42, .05), b=.008), box(.040, .316, .240, 'white', (.052, -.42, .056), b=.002), box(.053, .070, .130, 'gold', (.052, -.36, .05), b=.002), box(.054, .060, .120, 'white', (.052, -.36, .05), b=.001), box(.052, .334, .018, 'dark', (.052, -.42, -.066), b=.004), cap=400)
reg('votozero_chalk', tube([(0, -.385, .02), (.0, -.400, .115)], .0085, 'white', 8), cap=80)
# ================================================================ ZIO BENNI: red polo, olive shorts, blue chair trophy, watch
SB = scale_(M_, 1.24, 1.24); PO = [(y, x + .010, z + .010, c) for y, x, z, c in SB]
polo = [shell(PO, 'main', wr=.006), mod(loft([[surf(PO, u * .024, y, .006) for u in (-1, 0, 1)] for y in np.linspace(.60, .84, 6)], 'main', caps=False, closed=False), 'SOLIDIFY', thickness=.006, offset=0)] + buttons(PO, (.64, .71, .78)) + [mod(loft([[(s * x, y, z) for x, y, z in r] for r in (((.006, .850, .138), (.070, .856, .115), (.128, .870, .045), (.130, .880, -.04)), ((.014, .788, .180), (.098, .800, .150), (.156, .842, .050), (.152, .858, -.045)))], 'accent', caps=False, closed=False), 'SOLIDIFY', thickness=.007, offset=0) for s in (-1, 1)] + [tube(ell(0, .025, 0, PO[0][1] + .006, PO[0][2] + .006, 40, 2.3), .010, 'main', 7, closed=True), box(.044, .044, .006, 'gold', surf(PO, .135, .640, .008), (-.05, .28, 0), .002)]
def chair():
    O = [box(.44, .035, .40, 'blue', (0, 0, 0), b=.014, seg=3), at(box(.43, .30, .028, 'blue', b=.014, seg=3), (0, .36, -.215), (-.14, 0, 0))]
    for s in (-1, 1): O += [tube(curve([(s * .195, -.42, .20), (s * .185, -.02, .16), (s * .185, -.02, -.17), (s * .195, -.42, -.22)], 5), .0135, 'metal', 9), tube([(s * .185, -.02, -.17), (s * .185, .20, -.205), (s * .180, .47, -.250)], .0135, 'metal', 9)]
    return O
ch = [at(o, (0, .52, -.405), (1.45, 0, .30), .92) for o in chair()]; straps = [tube(curve([surf(PO, s * .13, .80, .010), surf(PO, s * .165, .60, .012), surf(PO, s * .20, .36, .010), surf(PO, s * .25, .22, .010)], 6), .020, 'dark', 8, flat=.3) for s in (-1, 1)]
reg('ziobenni_torso', polo, neck(1), hatch(PO, .36, .070), tear(PO, -.21, .30, .062, .085), spine(PO), ch, straps, cap=8000)
reg('ziobenni_pelvis', pelvis(.285, .212, belt='dark', buckle='gold'), cap=1700); reg('ziobenni_armU', arm_up(.116, .082, short=True), cap=2600); reg('ziobenni_armL', arm_lo(.082, .062, m='skin', cuff='dark', hs=1.12), cap=3600)
reg('ziobenni_legU', [joint(.085, .15), limb(.36, [(0, .124), (.1, .148), (1, .140)], 'pants', .0045), torus(.139, .010, 'pants', (0, -.36, 0), n=28, k=7), box(.030, .135, .115, 'pants', (.140, -.215, 0), b=.012), box(.034, .040, .120, 'pants', (.142, -.160, 0), b=.008), at(limb(.11, [(0, .104), (1, .094)], 'skin', .0008), (0, -.33, 0)), torus(.094, .008, 'dark', (0, -.437, 0), n=26, k=7)], cap=2400)
reg('ziobenni_legL', leg_lo(.092, .070, m='skin', sk=True, shoe_=shoe(1.10)), cap=3000); reg('ziobenni_prop', cyl(.074, .034, 'dark', 26, (0, -.236, 0), b=.006), cyl(.034, .016, 'gold', 26, (.070, -.236, 0), X, .004), cyl(.028, .018, 'white', 24, (.071, -.236, 0), X, .001), box(.004, .018, .003, 'dark', (.081, -.229, 0), b=0), cap=600)
# ================================================================ NEKO: black cyber jacket, pink seams, mechanical tail, claws
SN = [(.02, .196, .150, 0), (.18, .188, .148, .004), (.34, .216, .172, .014), (.50, .250, .196, .022), (.64, .262, .184, .010), (.75, .246, .156, -.004), (.83, .178, .122, -.010), (.868, .112, .098, -.006)]; NK = [(y, x + .010, z + .010, c) for y, x, z, c in SN]
nk = [shell(NK, 'main', wr=.004), tube([surf(NK, 0, y, .007) for y in np.linspace(.05, .82, 24)], .0075, 'chrome', 7), box(.018, .040, .010, 'chrome', surf(NK, 0, .70, .014), b=.003)] + [strip(NK, [(s * .055, .82), (s * .120, .62), (s * .105, .40), (s * .150, .06)], .0060, 'accent', .010) for s in (-1, 1)] + [strip(NK, [(s * .20, .72), (s * .185, .52), (s * .15, .44)], .0130, 'dark', .004) for s in (-1, 1)] + [mod(loft([ell(0, y, -.004, rx, rz, 34, 2.1) for y, rx, rz in ((.845, .132, .114), (.885, .126, .108), (.915, .130, .112))], 'main', caps=False), 'SOLIDIFY', thickness=.010, offset=0)][:1]
def tail():
    pts = curve([(0, .06, -.15), (.03, -.02, -.32), (.12, .06, -.50), (.17, .26, -.58), (.10, .44, -.56), (.02, .54, -.50)], 9); O = [tube(pts, .012, 'steel', 8)]
    for i in range(1, len(pts) - 1, 2): a, b = Vector(pts[i - 1]), Vector(pts[i + 1]); d = (b - a).normalized(); e = d.to_track_quat('Y', 'X').to_euler(); r = .034 - .016 * i / len(pts); o = lathe([(r * .6, -.020), (r, -.012), (r * .92, .014), (r * .5, .020)], 'main' if i % 4 == 1 else 'metal', 16); at(o, pts[i], tuple(e)); O.append(o)
    return O + [ball(.030, 'accent', pts[-1], 16, (1, 1.25, 1))]
reg('neko_torso', nk, neck(.9), hatch(NK, .27, .055), tear(NK, .155, .30, .042, .062), spine(NK), tail(), cap=7600)
reg('neko_pelvis', pelvis(.208, .160, belt='dark'), [cyl(.012, .010, 'chrome', 10, (cos(a) * .212, .069, sin(a) * .162), (pi / 2, 0, 0) if abs(sin(a)) > .7 else X, .003) for a in np.linspace(.5, 2 * pi - .3, 12)], cap=2000); reg('neko_armU', arm_up(.086, .068), cap=2400); reg('neko_armL', arm_lo(.066, .052, cuff='accent', sleeve='main', nail='accent', hs=.94), cap=3600)
reg('neko_legU', leg_up(.112, .084), [torus(.106, .010, 'accent', (0, -.18, 0), n=28, k=7)], cap=2100); reg('neko_legL', leg_lo(.082, .066, shoe_=shoe(.94)), cap=3000)
# ================================================================ DIVA: sequin stage gown, crystal sash, long gloves
SD = SN; DV = [(y, x + .007, z + .007, c) for y, x, z, c in SD]
dv = [shell(DV, 'main', wr=.0015)] + [strip(DV, [(-.20, .70), (-.02, .46), (.12, .22), (.18, .06)], .020, 'accent', .006), strip(DV, [(-.20, .735), (.0, .50), (.15, .24)], .006, 'chrome', .012)] + [ball(.0085, 'glow', surf(DV, x, y, .010), 8) for x, y in ((-.15, .635), (-.09, .56), (-.03, .485), (.03, .40), (.08, .31), (.13, .20))] + [tube(ell(0, .845, -.006, .140, .120, 36, 2.1), .012, 'chrome', 8, closed=True)]
reg('diva_torso', dv, neck(.9), hatch(DV, .60, .050), tear(DV, -.15, .30, .040, .060), spine(DV), cap=6200)
def gown():
    rows = []
    for j in range(19):
        t = j / 18; y = .10 - t * .66; r = .215 + .165 * t ** 1.25; row = []
        for i in range(64): a = 2 * pi * i / 64; f = sin(a * 9 + t * .8) * .030 * t ** 1.2 + sin(a * 4 + 1) * .012 * t; row.append((cos(a) * (r + f), y + .012 * sin(a * 9) * t, sin(a) * (r * .86 + f)))
        rows.append(row)
    return [mod(loft(rows, 'main', caps=False), 'SOLIDIFY', thickness=.006, offset=0), tube(rows[-1], .0095, 'accent', 6, closed=True), tube(rows[9], .0055, 'chrome', 6, closed=True)] + [ball(.0085, 'glow', tuple(Vector(rows[9][i]) * 1.02), 7) for i in range(0, 64, 6)]
reg('diva_pelvis', gown(), mod(loft([ell(0, y, 0, .218 + k, .170 + k, 40, 2.2) for y, k in ((.055, .010), (.105, .0))], 'chrome', caps=False), 'SOLIDIFY', thickness=.012, offset=0), cap=4200)
reg('diva_armU', arm_up(.080, .066, m='skin'), cap=2400); reg('diva_armL', arm_lo(.064, .052, cuff='chrome', sleeve='accent', hs=.92), cap=3600); reg('diva_legU', leg_up(.108, .082, m='dark', fold=.0008), cap=1700); reg('diva_legL', leg_lo(.080, .056, m='skin', sk=True, shoe_=shoe(.92, 'accent')), cap=3000)
for o in list(bpy.data.objects):
    if o.name not in P: bpy.data.objects.remove(o)
if '--shot' in sys.argv: exec(open(sys.argv[sys.argv.index('--shot') + 1]).read())
else: export('profs.glb', uv=False)
