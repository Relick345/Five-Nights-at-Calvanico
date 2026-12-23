"""Hats, glasses and back gear -> models/gear.glb. Rigid pieces in head space / torso space (see PIVOT)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from human import *
import random
reset()
for n, c, r, m in (('main', 0x264b82, .7, 0), ('accent', 0xf0b429, .6, 0), ('dark', 0x1b1d23, .6, 0), ('metal', 0x9aa3ad, .32, .92), ('gold', 0xe0ac2b, .28, .96), ('white', 0xf1f3f6, .7, 0), ('red', 0xc0202b, .55, 0), ('pink', 0xf472b6, .5, 0), ('glow', 0x22d3ee, .4, 0),
                   ('glass', 0x101820, .06, .4), ('clear', 0xa9d4ff, .04, .1), ('bone', 0xf3e6c4, .5, 0), ('wood', 0x7a4a24, .55, 0), ('fur', 0x5b5650, .95, 0), ('leather', 0x6e4122, .6, 0), ('blue', 0x2563eb, .65, 0), ('purple', 0x4c1d95, .6, 0), ('green', 0x4ade80, .3, 0), ('yellow', 0xf2b705, .4, .3)): mat(n, c, r, m, 1.5 if n in ('glow', 'green') else 0)
H = Human({'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-averageweight': .45, 'macrodetails/universal-male-young-maxmuscle-averageweight': .55, 'torso/torso-vshape-incr': .1}, head=1.13)
hd = H.part('body', lambda c: c[1] > 1.69, 'main'); T = BVHTree.FromPolygons([(v.co.x, v.co.z, -v.co.y) for v in hd.data.vertices], [list(p.vertices) for p in hd.data.polygons])
body = H.part('body', lambda c: c[1] < 1.69 and abs(c[0]) < .3, 'main'); TB = BVHTree.FromPolygons([(v.co.x, v.co.z, -v.co.y) for v in body.data.vertices], [list(p.vertices) for p in body.data.polygons])
E_ = (H.V[sorted(H.groups['helper-l-eye'])].mean(0) + H.V[sorted(H.groups['helper-r-eye'])].mean(0)) / 2; EX = .0364; EY, EZ = E_[1], E_[2]; TOP = H.V[:13380, 1].max()
CX = Vector((0, EY + .035, EZ - .085)); print('eye', EY, EZ, 'top', TOP, 'head pivot', H.J['head'], 'torso', H.J['torso'])
PARTS = {}
def hp(az, el, off=0., c=CX):
    d = Vector((sin(az) * cos(el), sin(el), cos(az) * cos(el))); h = T.ray_cast(c + d * .4, -d, .42); return (h[0] if h[0] else c + d * .1) + d * off
def ring(y, off, n=40, tilt=0., egg=0.):
    out = []
    for i in range(n):
        a = 2 * pi * i / n; d = Vector((sin(a), 0, cos(a))); yy = y + tilt * cos(a); o = Vector((0, yy, CX.z)); h = T.ray_cast(o + d * .4, -d, .4); r = (h[0] - o).dot(d) if h[0] else .02; out.append(tuple(o + d * (r + off)))
    return out
def even(L, k=6):   # rings read off a face are bumpy: relax them into a hat-like oval
    P = [Vector(p) for p in L]
    for _ in range(k): P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    return [tuple(p) for p in P]
def dome(m, y0, off, tilt=0., n=40, rows=9, puff=0., close=True, squash=1.):
    """cap that follows the skull from height y0 up"""
    base = even(ring(y0, off, n, tilt)); L = [base]; top = TOP + off * 1.1
    for j in range(1, rows):
        t = j / rows; e = t * pi / 2; row = []
        for i, p in enumerate(base):
            a = 2 * pi * i / n; s_ = cos(e) ** (.82 * squash); y = p[1] + (top - p[1]) * sin(e); b = 1 + puff * sin(t * pi)
            row.append((p[0] * s_ * b, y, CX.z - .004 + (p[2] - CX.z + .004) * s_ * b))
        L.append(row)
    o = loft(L, m, caps=False); v = o.data; return hemmed(capoff(o, n, (0, top, CX.z - .004)))
def capoff(o, n, top):
    me = o.data; k = len(me.vertices); v = [(a.co.x, a.co.z, -a.co.y) for a in me.vertices] + [top]; f = [list(p.vertices) for p in me.polygons] + [(k - n + i, k - n + (i + 1) % n, k) for i in range(n)]
    m = me.materials[0]; bpy.data.objects.remove(o); return fix(mesh('dome', v, f, m))
def hemmed(o, t=.006): return mod(o, 'SOLIDIFY', thickness=t, offset=-1)
def band(m, y, h, off, th=.004, tilt=0., n=40, smooth_=6):
    L = [even(ring(y - h / 2, off - .003, n, tilt), smooth_), even(ring(y - h / 2, off + th, n, tilt), smooth_), even(ring(y + h / 2, off + th, n, tilt), smooth_), even(ring(y + h / 2, off - .003, n, tilt), smooth_)]; return fix(loft(L + [L[0]], m, caps=False))
def brim(m, y, w, off=.004, tilt=0., curl_=lambda a: 0., th=.005, n=48):
    B = [Vector(p) for p in even(ring(y, off, n, tilt))]; rows = []
    for k in range(6):
        q = k / 5; row = []
        for i, p in enumerate(B):
            a = 2 * pi * i / n; d = Vector((p.x, 0, p.z - CX.z)).normalized(); ww = w(a) if callable(w) else w; row.append(tuple(p + d * ww * q + Vector((0, curl_(a) * q * q, 0))))
        rows.append(row)
    return mod(fix(loft(rows, m, caps=False)), 'SOLIDIFY', thickness=th, offset=0)
def horn(m, pts, r0, r1=.002, k=12, n=5): return tube(curve(pts, n), lambda t: r0 + (r1 - r0) * t ** .85, m, k)
def reg(name, *O, angle=40, dist=.06, gain=1.1, others=(), pivot='head'):
    o = join([x for x in O if x], name); reduce(o, 3600 if pivot == 'head' else 5200); smooth(o, angle); ao(o, list(others), n=26, dist=dist, gain=gain); p = H.J[pivot]; o.data.transform(Matrix.Translation((-p[0], p[2], -p[1]))); PARTS[name] = o; print(name, ntris(o), flush=True)
sides = lambda f: [x for s in (-1, 1) for x in (lambda r: r if isinstance(r, list) else [r])(f(s))]
HY = EY + .072     # hat line

# ---- hats -------------------------------------------------------
def cap():
    o = dome('main', HY - .01, .010, tilt=.012); pk = []; n = 17
    for k in range(6):
        q = k / 5; row = []
        for i in range(n):
            a = (i / (n - 1) * 2 - 1) * 1.02; p = Vector(ring_at(HY - .008 + .012 * cos(a), a, .012)); d = Vector((sin(a) * .35, 0, cos(a))); row.append(tuple(p + d * q * .078 * cos(a * 1.25) ** .7 + Vector((0, -.020 * q * q - .012 * q + .014 * (1 - (a / 1.02) ** 2) * q, 0))))
        pk.append(row)
    v = mod(loft(pk, 'dark', caps=False, closed=False), 'SOLIDIFY', thickness=.005, offset=0); b = band('dark', HY - .004, .024, .010, .0035, .012)
    seams = [tube([tuple(hp(a, e, .0135)) for e in np.linspace(.62, 1.5, 9)], .0016, 'dark', 5) for a in np.linspace(0, 2 * pi, 7)[:-1]]
    badge = extrude([(0, -.017), (.013, -.008), (.015, .008), (.007, .013), (0, .018), (-.007, .013), (-.015, .008), (-.013, -.008)], .005, 'gold', tuple(Vector(ring_at(HY + .030, 0, .012))), (-.25, 0, 0), .0015); return o, v, b, badge, ball(.008, 'dark', (0, TOP + .012, CX.z - .004), 12, (1, .5, 1))
def ring_at(y, a, off):
    d = Vector((sin(a), 0, cos(a))); o = Vector((0, y, CX.z)); h = T.ray_cast(o + d * .4, -d, .4); return tuple((h[0] if h[0] else o + d * .09) + d * off)
reg('hat_cap', *cap())
def hard():
    o = dome('main', HY - .006, .020, tilt=.01, puff=.03); ribs = [tube([tuple(Vector((sin(a) * .03 * 0 + x, 0, 0)) + hp(0 if t > 0 else pi, abs(abs(t) - pi / 2) * 0 + (pi / 2 - abs(t)), .026)) for t in np.linspace(-.95, .95, 15)], .008 if x == 0 else .005, 'main', 8, flat=.6) for x in (-.032, 0, .032) for a in (0,)]
    b = brim('main', HY - .006, lambda a: .014 + .030 * max(0, cos(a)) ** 2, .018, .01, lambda a: -.008 * max(0, cos(a))); l = [cyl(.018, .03, 'dark', 18, tuple(Vector(ring_at(HY + .040, 0, .030))), (pi / 2 - .1, 0, 0), .003), cyl(.014, .033, 'glow', 18, tuple(Vector(ring_at(HY + .040, 0, .032))), (pi / 2 - .1, 0, 0), .002)]
    st = [tube(curve([ring_at(HY - .01, s * 1.35, .016), (s * .080, EY - .05, EZ - .075), (s * .045, EY - .125, EZ - .045), (0, EY - .137, EZ - .04)], 5), .0045, 'dark', 6, flat=.5) for s in (-1, 1)]; return [o, b, *ribs, *l, *st, band('dark', HY + .008, .012, .019, .003, .01)]
reg('hat_helmet', *hard())
def chef():
    b = band('white', HY + .030, .066, .008, .005, .008); pl = [tube([ring_at(HY + .004, a, .0135), ring_at(HY + .058, a, .0135)], .0028, 'white', 5) for a in np.linspace(0, 2 * pi, 33)[:-1]]; pf = []; R = random.Random(1)
    for i in range(11): a = i / 11 * 2 * pi; pf.append(ball(.052 + R.uniform(-.004, .006), 'white', (sin(a) * .075, TOP + .040 + R.uniform(-.006, .008), CX.z - .005 + cos(a) * .080), 14, (1, .92, 1)))
    pf += [ball(.075, 'white', (0, TOP + .070, CX.z - .005), 16, (1.2, .7, 1.25)), ball(.085, 'white', (0, TOP + .02, CX.z - .005), 16, (1.1, .6, 1.15))]; return [b, *pl, melt(pf, 'white', .006, 5, 2600)]
reg('hat_chef', *chef(), angle=70)
def fedora(m='main', bm='dark', w=.062, crease=True, crown=.105, cw=0):
    base = even(ring(HY + .004, .010, 44, .010)); L = []; 
    for j in range(9):
        t = j / 8; row = []
        for i, p in enumerate(base):
            a = 2 * pi * i / 44; s_ = 1 - .16 * t - (.20 * t * t if crease else .05 * t) * max(0, cos(a)) * (.6 + .4 * abs(sin(a))); y = p[1] + crown * min(1, t * 1.15) - (0 if t < .9 else .002); pin = 1 - .16 * t * math.exp(-((abs(a if a < pi else a - 2 * pi) - .62) / .3) ** 2) if crease else 1; row.append((p[0] * s_ * pin, y, CX.z + (p[2] - CX.z) * s_ * pin))
        L.append(row)
    for q, dy in ((.86, .004), (.6, -.010), (.25, -.022)): L.append([(p[0] * q, L[8][i][1] + dy - .01 * (1 - abs(sin(2 * pi * i / 44))) * (1 - q), CX.z + (p[2] - CX.z) * q) for i, p in enumerate(L[8])])
    o = loft(L, m, caps=False); o = capoff(o, 44, (0, L[-1][0][1] - .004, CX.z)); sub(o, 1); return [o, band(bm, HY + .018, .026, .010, .004, .010), brim(m, HY + .004, w, .008, .010, (lambda a: .016 * sin(a) ** 2 - .010 * max(0, cos(a)) + .010 * max(0, -cos(a))) if not cw else (lambda a: .062 * abs(sin(a)) ** 3 - .014 * cos(a) ** 2))]
reg('hat_fedora', *fedora(), tube(curve([ring_at(HY + .02, 1.5, .016), ring_at(HY + .045, 1.62, .02), ring_at(HY + .06, 1.75, .026)], 4), lambda t: .008 * (1 - t) + .001, 'red', 6, flat=.3))
reg('hat_cowboy', *fedora('leather', 'red', .098, True, .118, 1), *[ball(.005, 'gold', ring_at(HY + .018, a, .016), 8) for a in np.linspace(0, 2 * pi, 19)[:-1]])
def crown(red_=True):
    n = 60; B = even(ring(HY + .012, .012, n, .004), 10); L = []; hh = lambda i: .050 + .040 * (abs(((i / n * 5) % 1) - .5) * 2) ** 1.6
    for q, o_ in ((0, 0), (.15, .002), (1, .012)): L.append([(p[0] * (1 + o_ * 5), p[1] + hh(i) * q, CX.z + (p[2] - CX.z) * (1 + o_ * 5)) for i, p in enumerate(B)])
    c = mod(fix(loft(L, 'gold', caps=False)), 'SOLIDIFY', thickness=.005, offset=0); O = [c, band('gold', HY + .012, .016, .011, .006, .004, 60, 10), band('gold', HY + .034, .005, .012, .005, .004, 60, 10)]
    for k in range(5):
        i = int(k / 5 * n); p = Vector(L[2][i]); O += [ball(.009, 'gold', tuple(p + Vector((0, .006, 0))), 12)]; a = 2 * pi * k / 5; O.append(ball(.008, 'red' if k % 2 else 'glow', ring_at(HY + .023, a, .020), 10, (1, 1.3, .6), (0, a, 0))); a += pi / 5; O.append(ball(.006, 'white', ring_at(HY + .023, a, .019), 10))
    if red_: O.append(dome('red', HY + .016, .006, .004, rows=7))
    return O
reg('hat_crown', *crown())
def ears(outer, inner, w=.034, h=.062, el=.98, az=.95, tuft=False):
    O = []
    for s in (-1, 1):
        b = hp(s * az, el, -.004); up = Vector((s * .30, 1, .02)).normalized(); fw = Vector((s * .25, 0, 1)).normalized(); sd = up.cross(fw).normalized() * -1
        rows = []; rin = []
        for j in range(8):
            t = j / 7; ww = w * (1 - t ** 1.5) * (1 + .15 * sin(t * pi)) + .001; r1 = []; r2 = []
            for i in range(9): q = i / 8 * 2 - 1; c = b + up * h * t + sd * ww * q; dep = -.016 * (1 - q * q) * (1 - t); r1.append(tuple(c + fw * dep)); r2.append(tuple(c * 1 + fw * (dep + .003) + sd * (-ww * q * .3) + up * 0))
            rows.append(r1); rin.append(r2)
        O += [mod(loft(rows, outer, caps=False, closed=False), 'SOLIDIFY', thickness=.006, offset=0), mod(loft(rin[:-1], inner, caps=False, closed=False), 'SOLIDIFY', thickness=.002, offset=0)]
    return O
def headband(m, r=.006, el=None): return tube([tuple(hp(s * pi / 2, e, .006)) for s, es in ((-1, np.linspace(.05, 1.5, 12)), (1, np.linspace(1.5, .05, 12))) for e in es], r, m, 8, flat=.45)
def unicorn():
    b = hp(0, .95, -.004); tip = b + Vector((0, .150, .075)); O = [headband('pink'), horn('gold', [tuple(b), tuple(b.lerp(tip, .5) + Vector((0, .004, 0))), tuple(tip)], .020, .0015, 14)]; ax = (tip - b).normalized(); sd = ax.cross(Vector((1, 0, 0))).normalized(); xx = Vector((1, 0, 0)); pts = []
    for i in range(80): t = i / 79; r = .0205 * (1 - t) + .001; a = t * 7 * 2 * pi; pts.append(tuple(b.lerp(tip, t * .97) + (xx * cos(a) + sd * sin(a)) * r))
    O.append(tube(pts, lambda t: .0036 * (1 - .75 * t), 'pink', 6)); O += ears('white', 'pink', .024, .056, .95, .95)
    for i, m in enumerate(('red', 'yellow', 'green', 'blue', 'purple', 'pink')): O.append(tube(curve([tuple(hp(.25 - i * .10, 1.30, .008)), tuple(hp(.75 - i * .06, .95, .020)), tuple(hp(1.25 + i * .03, .55, .014)), tuple(hp(1.5 + i * .10, .1, .014) + Vector((.004, -.02, 0)))], 6), lambda t: .009 * sin(min(1, t * 2 + .2) * pi / 2) * (1 - .8 * max(0, t - .6) / .4), m, 7))
    return O
reg('hat_unicorn', *unicorn())
reg('hat_cat', headband('dark', .0055), *ears('dark', 'pink', .034, .062))
def party():
    b = Vector((0, TOP - .012, CX.z)); tip = b + Vector((.012, .20, -.01)); o = horn('pink', [tuple(b), tuple(b.lerp(tip, .5)), tuple(tip)], .070, .002, 24); O = [o]
    for i in range(3): pts = []; [pts.append(tuple(b.lerp(tip, t) + Vector((sin(t * 9 + i * 2.1), 0, cos(t * 9 + i * 2.1))) * (.070 * (1 - t) ** .87 + .0015))) for t in np.linspace(.02, .92, 40)]; O.append(tube(pts, .0042, ('yellow', 'glow', 'white')[i], 6))
    R = random.Random(5); O += [melt([ball(.020, 'yellow', tuple(tip), 10)] + [ball(.008, 'yellow', tuple(tip + Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized() * .018), 6) for _ in range(40)], 'yellow', .003, 1, 700)]
    return O + [tube(curve([(s * .06, TOP - .01, CX.z), tuple(hp(s * pi / 2, .2, .004)), (s * .072, EY - .06, EZ - .07), (0, EY - .135, EZ - .04)], 6), .0014, 'white', 5) for s in (-1, 1)] + [torus(.068, .005, 'yellow', tuple(b + Vector((0, .002, 0))), n=30, k=8)]
reg('hat_party', *party())
def viking():
    O = [dome('metal', HY - .004, .014, .008), band('gold', HY + .006, .028, .015, .005, .008)]; O += [tube([tuple(hp(0 if t > 0 else pi, pi / 2 - abs(t), .018)) for t in np.linspace(-1.0, 1.0, 21)], .010, 'gold', 8, up=(1, 0, 0), flat=.4), tube([tuple(hp(s * pi / 2, e, .018)) for s, es in ((-1, np.linspace(.5, 1.5, 8)), (1, np.linspace(1.5, .5, 8))) for e in es], .009, 'gold', 8, up=(0, 0, 1), flat=.4)]
    O += [ball(.0042, 'metal', ring_at(HY + .006 + .008 * cos(a), a, .021), 8) for a in np.linspace(0, 2 * pi, 23)[:-1]]; O.append(extrude([(-.011, -.042), (.011, -.042), (.014, 0), (.010, .025), (-.010, .025), (-.014, 0)], .006, 'gold', (0, HY - .008, ring_at(HY, 0, .021)[2]), (.05, 0, 0), .002))
    for s in (-1, 1):
        p = hp(s * pi / 2, .62, .010); O += [horn('bone', [tuple(p), tuple(p + Vector((s * .045, .012, 0))), tuple(p + Vector((s * .080, .060, .004))), tuple(p + Vector((s * .078, .125, .012)))], .024, .002, 14, 7), cyl(.027, .018, 'gold', 18, tuple(p + Vector((s * .004, .001, 0))), (0, 0, s * (pi / 2 - .2)), .003)]
    return O
reg('hat_viking', *viking())
def astro():
    c = (0, EY + .005, CX.z + .015); g = ball(.152, 'clear', c, 32, (1, 1.04, 1.04)); O = [torus(.112, .016, 'white', (0, EY - .128, CX.z + .012), n=36, k=10, scale=(1.05, 1.3, 1.12)), torus(.118, .008, 'metal', (0, EY - .108, CX.z + .012), n=36, k=8, scale=(1.04, 1, 1.1))]
    r = torus(.1535, .007, 'white', c, (pi / 2 - .0, 0, 0), 40, 8, (1, 1, 1.03)); O += [r] + sides(lambda s: [cyl(.030, .022, 'white', 20, (s * .152, EY + .005, CX.z + .01), (0, 0, pi / 2), .005), cyl(.016, .028, 'red', 16, (s * .154, EY + .005, CX.z + .01), (0, 0, pi / 2), .003)]) + [tube([(-.155, EY + .02, CX.z), (-.165, EY + .13, CX.z - .01)], .0028, 'metal', 6), ball(.007, 'red', (-.165, EY + .135, CX.z - .01), 10)]; return [g, *O]
reg('hat_astro', *astro(), gain=.5)
reg('hat_halo', torus(.092, .0085, 'glow', (0, TOP + .062, CX.z), (.12, 0, 0), 48, 12), torus(.092, .004, 'gold', (0, TOP + .062, CX.z), (.12, 0, 0), 48, 8, (1.12, 1, 1.12)))
reg('hat_devil', *sides(lambda s: [horn('red', [tuple(hp(s * .55, .98, -.006)), tuple(hp(s * .62, 1.0, .040)), tuple(hp(s * .75, 1.05, .085) + Vector((s * .01, 0, .01))), tuple(hp(s * .72, 1.12, .125))], .019, .001, 14, 7)] + [torus(.019 * (1 - k * .13), .0022, 'dark', tuple(hp(s * (.56 + .02 * k), .985, .006 + k * .011)), (.6, 0, -s * .45), 18, 6) for k in range(4)]))
def wizard():
    b = Vector((0, HY + .01, CX.z)); O = [brim('purple', HY + .004, .105, .008, .008, lambda a: -.018 + .03 * abs(sin(a)) * (1 - .5 * cos(a)))]; rows = []; base = even(ring(HY + .002, .009, 32, .008)); P = [Vector(p) for p in curve([(0, 0, 0), (0, .10, -.005), (.012, .19, -.03), (.055, .25, -.075)], 6)]
    for j, c in enumerate(P): t = j / (len(P) - 1); s_ = (1 - t) ** .9 * 1. + .012; R_ = 1 + .05 * sin(t * 26) * (1 - t); rows.append([tuple(Vector((p[0] * s_ * R_, p[1], CX.z + (p[2] - CX.z) * s_ * R_)) + c) for p in base])
    O.append(loft(rows, 'purple')); O.append(band('gold', HY + .020, .026, .009, .004, .008)); O.append(box(.040, .034, .008, 'gold', tuple(Vector(ring_at(HY + .028, 0, .016))), (-.05, 0, 0), .003))
    star = [(r * sin(i * pi / 5), r * cos(i * pi / 5)) for i in range(10)[::-1] for r in ((.013 if i % 2 == 0 else .0055),)]
    for x, y, z, k in ((-.035, .085, .074, 1.1), (.028, .13, .052, .85), (.005, .062, .097, .8), (.05, .08, .058, .7)): O.append(extrude([(a * k, b_ * k) for a, b_ in star], .004, 'yellow', (x, HY + y, CX.z + z - .004), (-.35, x * 9, 0), .0008))
    return O
reg('hat_wizard', *wizard())
def phones():
    O = [tube([tuple(hp(s * pi / 2, e, .016)) for s, es in ((-1, np.linspace(.0, 1.5, 12)), (1, np.linspace(1.5, .0, 12))) for e in es], .012, 'dark', 10, up=(0, 0, 1), flat=.55), tube([tuple(hp(s * pi / 2, e, .009)) for s, es in ((-1, np.linspace(.75, 1.5, 7)), (1, np.linspace(1.5, .75, 7))) for e in es], .015, 'main', 10, up=(0, 0, 1), flat=.5)]
    for s in (-1, 1): p = hp(s * pi / 2, -.42, .010); r = (0, 0, pi / 2); O += [torus(.028, .010, 'dark', tuple(p), r, 24, 10, (1.15, 1, 1)), cyl(.034, .026, 'dark', 24, tuple(p + Vector((s * .020, 0, 0))), r, .006), torus(.026, .003, 'glow', tuple(p + Vector((s * .034, 0, 0))), r, 24, 6), cyl(.016, .004, 'metal', 20, tuple(p + Vector((s * .034, 0, 0))), r, .001)]
    p = hp(-pi / 2, -.42, .03); O += [tube(curve([tuple(p), tuple(p + Vector((-.004, -.04, .05))), (-.045, EY - .085, EZ + .030)], 6), .003, 'dark', 6), ball(.0085, 'dark', (-.043, EY - .085, EZ + .031), 10, (1.4, 1, 1))]; return O
reg('hat_headphones', *phones())
def samurai():
    O = [dome('dark', HY - .002, .015, .008), band('gold', HY + .006, .014, .016, .004, .008)] + [tube([tuple(hp(a, e, .019)) for e in np.linspace(.62, 1.5, 8)], .0024, 'gold', 5) for a in np.linspace(0, 2 * pi, 13)[:-1]]
    for k in range(4):
        rows = []
        for q in (0, 1): rows.append([tuple(Vector((sin(a) * (.112 + .013 * (k + q)), HY - .004 - .020 * (k + q) , CX.z + cos(a) * (.124 + .012 * (k + q))))) for a in np.linspace(1.05, 2 * pi - 1.05, 25)])
        O += [mod(loft(rows, 'dark', caps=False, closed=False), 'SOLIDIFY', thickness=.005, offset=0), tube(rows[1], .0032, 'red', 6)]
    for s in (-1, 1): p = Vector(ring_at(HY + .02, s * .22, .018)); O.append(tube(curve([tuple(p), tuple(p + Vector((s * .03, .045, .012))), tuple(p + Vector((s * .072, .100, .010))), tuple(p + Vector((s * .075, .155, 0)))], 6), lambda t: .013 * (1 - t * .75), 'gold', 8, up=(0, 0, 1), flat=.22))
    O += [cyl(.020, .008, 'gold', 24, tuple(Vector(ring_at(HY + .030, 0, .020))), (pi / 2 - .2, 0, 0), .002), cyl(.013, .011, 'red', 20, tuple(Vector(ring_at(HY + .030, 0, .020))), (pi / 2 - .2, 0, 0), .001), brim('dark', HY - .002, lambda a: .036 * max(0, cos(a)) ** 1.2 + .001, .015, .008, lambda a: -.014 * max(0, cos(a))), ball(.012, 'gold', (0, TOP + .018, CX.z), 14, (1, .8, 1))]; return O
reg('hat_samurai', *samurai())
def beret():
    n = 40; B = even(ring(HY + .008, .008, n, -.002)); rows = [B]; c = Vector((.018, 0, -.008))
    for q, y, sh in ((1.0, .008, 0), (1.18, .022, .4), (1.28, .040, .8), (1.20, .055, 1), (.85, .064, 1), (.4, .066, 1)): rows.append([(p[0] * q + c.x * sh + (.012 * sh if p[0] > 0 else 0), p[1] + y - (.024 * sh * max(0, p[0] / .1)), CX.z + (p[2] - CX.z) * q + c.z * sh) for p in B])
    o = capoff(loft(rows, 'red', caps=False), n, (c.x, HY + .072, CX.z)); sub(o, 1); star = [(r * sin(i * pi / 5), r * cos(i * pi / 5)) for i in range(10)[::-1] for r in ((.014 if i % 2 == 0 else .006),)]
    return o, band('dark', HY + .006, .016, .007, .004, -.002), extrude(star, .005, 'gold', tuple(Vector(ring_at(HY + .030, -.42, .026))), (-.1, -.42, 0), .001), tube(curve([(.02, HY + .078, CX.z), (.026, HY + .09, CX.z - .004)], 3), .003, 'red', 6)
reg('hat_beret', *beret())
def tophat():
    B = even(ring(HY + .006, .008, 44, .006)); rows = [[(p[0] * q, p[1] + y, CX.z + (p[2] - CX.z) * q) for p in B] for q, y in ((1, 0), (.96, .04), (.95, .09), (.99, .140), (1.03, .160), (1.0, .164), (.9, .165))]
    return capoff(loft(rows, 'dark', caps=False), 44, (0, rows[-1][0][1], CX.z)), brim('dark', HY + .006, .046, .006, .006, lambda a: .024 * sin(a) ** 2 - .006), band('red', HY + .026, .034, .0055, .004, .006), box(.024, .036, .008, 'gold', tuple(Vector(ring_at(HY + .032, 1.2, .011))), (0, 1.2, 0), .003)
reg('hat_tophat', *tophat())
def ushanka():
    fur = lambda o, a=.006: displace(sub(o, 1), lambda p, n: a * noise.noise(p * 150) + a * .8 * noise.noise(p * 70)); O = [dome('leather', HY + .02, .016, .0, puff=.05)]
    O.append(fur(band('fur', HY + .022, .056, .014, .016, .006))); 
    for s in (-1, 1): f = box(.022, .110, .080, 'fur', (s * .108, EY - .010, CX.z - .010), (0, 0, s * .06), .010, 3); O += [fur(f), tube([(s * .105, EY - .06, CX.z), (s * .098, EY - .13, CX.z + .012)], .003, 'leather', 6)]
    p = Vector(ring_at(HY + .026, 0, .034)); star = [(r * sin(i * pi / 5), r * cos(i * pi / 5)) for i in range(10)[::-1] for r in ((.017 if i % 2 == 0 else .007),)]; return O + [extrude(star, .006, 'red', tuple(p), (0, 0, 0), .0012), torus(.019, .0018, 'gold', tuple(p), (pi / 2, 0, 0), 24, 6)]
reg('hat_ushanka', *ushanka(), angle=80)
def knight():
    n = 36; rows = []
    for y, rx, rz, zc in ((-.150, .086, .100, .012), (-.12, .092, .108, .014), (-.05, .100, .124, .014), (.02, .102, .126, .010), (.07, .100, .122, .004), (.115, .082, .100, -.002), (.142, .045, .058, -.004)): rows.append([(sin(a) * rx, EY + y, CX.z + zc + cos(a) * rz * (1.0 + .06 * max(0, cos(a)) ** 6)) for a in (2 * pi * i / n for i in range(n))])
    h = capoff(loft(rows, 'metal', caps=False), n, (0, EY + .153, CX.z - .004)); sub(h, 1); hemmed(h, .004); v = CX.z + .014 + .126 * 1.05
    O = [h, box(.100, .009, .03, 'dark', (0, EY + .004, v - .010), b=.002), box(.012, .11, .010, 'gold', (0, EY - .035, v + .001), (-.05, 0, 0), .003), tube(curve([(sin(a) * .104, EY + .022, CX.z + .013 + cos(a) * .130) for a in np.linspace(-1.35, 1.35, 9)], 3), .0055, 'gold', 7)]
    for s in (-1, 1): O += [ball(.0032, 'dark', (s * x, EY + y, CX.z + .014 + math.sqrt(max(0, 1 - (x / .1) ** 2)) * .127), 6) for y in (-.045, -.062, -.079) for x in (.022, .034, .046)] + [cyl(.012, .010, 'gold', 16, (s * .104, EY + .022, CX.z + .01), (0, 0, pi / 2), .002)]
    P = [Vector(p) for p in curve([(0, EY + .148, CX.z + .03), (0, EY + .235, CX.z + .02), (0, EY + .245, CX.z - .07), (0, EY + .16, CX.z - .14), (0, EY + .06, CX.z - .165)], 6)]; R = random.Random(2)
    for i in range(1, len(P) - 1): O.append(tube(curve([tuple(P[i - 1] * .5 + P[i] * .5), tuple(P[i]), tuple(P[i + 1] + Vector((R.uniform(-.01, .01), .006, 0)))], 3), [.010, .014, .015, .013, .009, .006, .003][:7], 'red', 7))
    return O + [cyl(.006, .03, 'gold', 10, (0, EY + .155, CX.z + .022), b=.001)]
reg('hat_knight', *knight())
reg('hat_hood', (lambda rows: mod(sub(loft(rows, 'main', caps=False, closed=False), 1), 'SOLIDIFY', thickness=.006, offset=0))([[(sin(a) * r * (1 + .1 * abs(sin(a))), EY + y + (r * 1.12 * cos(a)), CX.z + z) for a in np.linspace(-2.45, 2.45, 25)] for z, r, y in ((.098, .103, .012), (.080, .112, .012), (.03, .118, .010), (-.04, .117, .004), (-.09, .098, -.004), (-.125, .058, -.012), (-.135, .010, -.02))]), angle=80)

# ---- glasses ----------------------------------------------------
FZ = lambda x, y=EY: (lambda h: h[0].z if h[0] else EZ + .02)(T.ray_cast(Vector((x, y, .5)), Vector((0, 0, -1))))
GZ = max(FZ(.02, EY + .004), FZ(0, EY + .006), FZ(EX, EY + .016), FZ(EX, EY)) + .006; print('GZ', GZ)
def temples(m, r=.0024, y=EY + .006, x=.066, z=None): z = z or GZ - .006; return [tube(curve([(s * x, y, z), (s * .083, y + .001, GZ - .035), (s * .0865, y - .002, CX.z + .008), (s * .084, y - .022, CX.z - .012)], 5), r, m, 6) for s in (-1, 1)]
def lens(poly, m, frame, x, th=.0030, r=.0028, y=EY, yaw=.10):
    s = 1 if x > 0 else -1; P = [(a * s, b) for a, b in poly]; P = P if s > 0 else P[::-1]; L = extrude(P, th, m, b=.0008); f = tube([(a, b, 0) for a, b in P], r, frame, 7, closed=True); return [at(o, (x, y, GZ), (-.06, s * yaw, 0)) for o in (L, f)]
oval = lambda rx, ry, n=22, p=2.: [(rx * abs(cos(a)) ** (2 / p) * (1 if cos(a) > 0 else -1), ry * abs(sin(a)) ** (2 / p) * (1 if sin(a) > 0 else -1)) for a in (2 * pi * i / n for i in range(n))]
bridge = lambda m, y=EY + .008, w=.012, r=.0026: tube(curve([(-w, y, GZ), (0, y + .004, GZ + .003), (w, y, GZ)], 4), r, m, 7)
both = lambda f: f(EX) + f(-EX)
def pixel():
    c = .0085; O = [box(.140, c, .010, 'dark', (0, EY + .016, GZ + .002), b=.0006)]
    for s in (-1, 1):
        for r, (a, b) in enumerate(((-3.2, 3.2), (-2.2, 3.2), (-1.2, 2.2))): x = s * EX; w = (b - a) * c; O.append(box(w, c, .010, 'dark', (x + s * 0 + (a + b) / 2 * c, EY + .016 - (r + 1) * c, GZ + .002), b=.0006))
        O += [box(c, c, .011, 'white', (s * EX - 1.6 * c + k * c, EY + .016 - (1 + k) * c, GZ + .0022), b=.0004) for k in range(2)]
    return O + temples('dark', .003, EY + .016)
reg('gl_pixel', *pixel(), dist=.02)
STAR = [(r * sin(i * pi / 5), r * cos(i * pi / 5)) for i in range(10)[::-1] for r in ((.036 if i % 2 == 0 else .0175),)]
reg('gl_star', *both(lambda x: lens(STAR, 'glass', 'yellow', x, r=.0042)), bridge('yellow', w=.010), *temples('yellow'))
def spiral(x): return lens(oval(.026, .026), 'white', 'purple', x, r=.0036) + [at(tube([(.0215 * t * cos(t * 17), .0215 * t * sin(t * 17), .0030) for t in np.linspace(.04, 1, 60)], .0016, 'purple', 5), (x, EY, GZ), (-.06, .1 if x > 0 else -.1, 0))]
reg('gl_spiral', *both(spiral), bridge('purple'), *temples('purple'), dist=.02)
visor = lambda m, h, w, d, r_, y=EY, z=0., n=15: [[(sin(a) * w, y + v * h / 2 * (1 - .25 * (abs(a) / 1.1) ** 2), GZ - w + d + cos(a) * w + z) for a in np.linspace(-1.1, 1.1, n)] for v in (-1, -.6, 0, .6, 1)]
reg('gl_laser', mod(loft(visor('glow', .026, .079, .012, 0), 'glow', caps=False, closed=False), 'SOLIDIFY', thickness=.004, offset=0), *[tube(visor('dark', .034, .079, .013, 0)[k], .0042, 'dark', 7) for k in (0, 4)], *[box(.012, .036, .04, 'dark', (s * .075, EY, GZ - .034), (0, s * .1, 0), .004) for s in (-1, 1)], *temples('dark', .004, EY, .076, GZ - .05))
HEART = [(.0022 * 16 * sin(t) ** 3, .0021 * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))) for t in np.linspace(2 * pi, 0, 30)[:-1]]
reg('gl_heart', *both(lambda x: lens(HEART, 'glass', 'pink', x, r=.0042)), bridge('pink', w=.010), *temples('pink'))
reg('gl_googly', *[y for s in (-1, 1) for y in (ball(.034, 'white', (s * EX, EY + .004, GZ + .004), 20, (1, 1, .55)), at(cyl(.015, .003, 'dark', 20, b=.001), (s * EX + (.008 if s < 0 else -.010), EY + (.010 if s < 0 else -.006), GZ + .0225), (pi / 2, 0, 0)), torus(.034, .003, 'metal', (s * EX, EY + .004, GZ + .002), (pi / 2, 0, 0), 28, 6))], bridge('metal', w=.006), *temples('metal'))
reg('gl_3d', box(.144, .046, .006, 'white', (0, EY + .002, GZ), b=.002), box(.026, .020, .010, 'white', (0, EY - .016, GZ), b=0), box(.048, .028, .008, 'red', (-EX, EY, GZ + .0005), b=.001), box(.048, .028, .008, 'glow', (EX, EY, GZ + .0005), b=.001), *temples('white', .004, EY + .01, .070))
def pirate():
    p = mod(loft([[(EX + a * q, EY + b * q, GZ + .004 - .006 * q * q + .004 * (1 - q)) for a, b in oval(.029, .030, 24, 2.6)] for q in (1, .75, .4, .05)], 'dark', caps=False), 'SOLIDIFY', thickness=.003, offset=0); L = [ring_at(EY + .034 + .030 * sin(a - .6), a, .004) for a in np.linspace(0, 2 * pi, 41)[:-1]]
    return p, tube(even(L, 3), .0052, 'dark', 6, closed=True, flat=.3), tube([(EX + a, EY + b, GZ - .001) for a, b in oval(.029, .030, 24, 2.6)], .0016, 'leather', 5, closed=True)
reg('gl_pirate', *pirate())
def jaw(m, y0, y1, off, nose=.0, n=21, rows=8, a1=1.25):
    L = []
    for j in range(rows):
        t = j / (rows - 1); y = y0 + (y1 - y0) * t; R_ = [Vector(ring_at(y, a, off)) for a in np.linspace(-a1, a1, n)]
        for _ in range(5): R_ = [R_[0]] + [(R_[i - 1] + R_[i] * 2 + R_[i + 1]) / 4 for i in range(1, n - 1)] + [R_[-1]]
        L.append([tuple(p + Vector((0, 0, nose * math.exp(-(p.x / .02) ** 2) * t ** 2))) for p in R_])
    o = loft(L, m, caps=False, closed=False); sub(o, 1); return mod(o, 'SOLIDIFY', thickness=.006, offset=1), L
def cyber():
    j, L = jaw('dark', EY - .125, EY - .028, .010, .012); O = [j]; F = lambda x, y: Vector((x, y, (lambda h: h[0].z if h[0] else GZ)(tree_(j).ray_cast(Vector((x, y, .6)), Vector((0, 0, -1))))))
    for s in (-1, 1):
        O.append(tube([tuple(F(s * x, y) + Vector((0, 0, .001))) for x, y in ((.012, EY - .058), (.034, EY - .052), (.056, EY - .040))], .0026, 'glow', 6)); O.append(tube([tuple(F(s * x, y) + Vector((0, 0, .001))) for x, y in ((.010, EY - .098), (.034, EY - .094), (.052, EY - .080))], .0026, 'glow', 6)); p = F(s * .040, EY - .073); O += [cyl(.015, .018, 'metal', 20, tuple(p + Vector((0, 0, .002))), (pi / 2 - .1, s * .55, 0), .003), cyl(.009, .021, 'dark', 16, tuple(p + Vector((0, 0, .002))), (pi / 2 - .1, s * .55, 0), .002)]
    return O + [tube(even([ring_at(EY - .045 - .01 * cos(a), a, .005) for a in np.linspace(1.3, 2 * pi - 1.3, 20)], 0), .005, 'dark', 6, flat=.35)]
def tree_(o): return BVHTree.FromPolygons([(v.co.x, v.co.z, -v.co.y) for v in o.data.vertices], [list(p.vertices) for p in o.data.polygons])
reg('gl_cybermask', *cyber())
def oni():
    j, L = jaw('red', EY - .128, EY - .030, .009, .014); O = [j]; t = tree_(j); F = lambda x, y: Vector((x, y, (lambda h: h[0].z if h[0] else GZ)(t.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1))))))
    O.append(tube([tuple(F(x, EY - .082 + 9 * x * x) + Vector((0, 0, .001))) for x in np.linspace(-.036, .036, 11)], .0072, 'dark', 8, flat=.5))
    for i in range(9): x = (i - 4) * .0078; O.append(box(.0066, .008, .005, 'bone', tuple(F(x, EY - .080 + 9 * x * x) + Vector((0, .001, .004))), b=.0012))
    for s in (-1, 1): p = F(s * .026, EY - .086); O += [horn('bone', [tuple(p), tuple(p + Vector((s * .004, .014, .010))), tuple(p + Vector((s * .010, .036, .008)))], .0062, .0008, 9), tube(curve([tuple(F(s * .016, EY - .048)), tuple(F(s * .040, EY - .052)), tuple(F(s * .052, EY - .078))], 4), .0036, 'gold', 6), horn('bone', [tuple(F(s * .02, EY - .108)), tuple(F(s * .022, EY - .100) + Vector((0, .003, .007)))], .004, .0008, 8)]
    return O + [tube(even([ring_at(EY - .045 - .01 * cos(a), a, .005) for a in np.linspace(1.3, 2 * pi - 1.3, 20)], 0), .005, 'gold', 6, flat=.35)]
reg('gl_oni_mask', *oni())
def nvg():
    O = [box(.060, .026, .030, 'dark', (0, EY + .050, GZ + .004), (-.15, 0, 0), .005), box(.030, .060, .014, 'dark', (0, EY + .080, GZ - .008), (-.35, 0, 0), .004), box(.112, .016, .020, 'dark', (0, EY + .016, GZ + .020), b=.004), box(.018, .04, .02, 'dark', (0, EY + .034, GZ + .012), (.2, 0, 0), .004)]
    for x, y in ((-.050, .22), (-.0185, 0), (.0185, 0), (.050, -.22)): c = (x, EY, GZ + .034); O += [cyl(.0155, .052, 'dark', 18, c, (pi / 2, -y, 0), .003), cyl(.0180, .012, 'dark', 18, (x * 1.12, EY, GZ + .056), (pi / 2, -y, 0), .003), cyl(.0135, .003, 'green', 18, (x * 1.14, EY, GZ + .0625), (pi / 2, -y, 0), .0005), torus(.0158, .0016, 'metal', c, (pi / 2, -y, 0), 18, 5)]
    return O + [tube(even([ring_at(EY + .055 + .012 * cos(a), a, .006) for a in np.linspace(0, 2 * pi, 41)[:-1]], 4), .009, 'dark', 6, closed=True, flat=.3)]
reg('gl_nvg', *nvg())
AV = [(.030 * cos(a) * (1.0 if sin(a) > 0 else 1.0), (.021 if sin(a) > 0 else .029) * sin(a) - .002) for a in np.linspace(0, 2 * pi, 27)[:-1]]
reg('gl_aviator', *both(lambda x: lens(AV, 'glass', 'gold', x, r=.0017)), bridge('gold', EY + .004, .009, .0015), bridge('gold', EY + .014, .013, .0015), *temples('gold', .0016))
reg('gl_monocle', *lens(oval(.027, .027), 'clear', 'gold', EX, r=.0030), tube(curve([(EX + .026, EY - .008, GZ - .002), (EX + .045, EY - .07, GZ - .02), (EX + .035, EY - .15, GZ - .005), (EX + .03, EY - .22, GZ + .0)], 6), .0012, 'gold', 5))
reg('gl_welder', *[y for s in (-1, 1) for y in (cyl(.032, .034, 'leather', 22, (s * EX, EY, GZ + .003), (pi / 2, s * .14, 0), .004), cyl(.0345, .012, 'gold', 22, (s * (EX + .002), EY, GZ + .018), (pi / 2, s * .14, 0), .003), cyl(.0255, .005, 'glass', 22, (s * (EX + .003), EY, GZ + .0235), (pi / 2, s * .14, 0), .001), *[ball(.0022, 'metal', (s * (EX + .002) + .030 * cos(a), EY + .030 * sin(a), GZ + .025), 6) for a in np.linspace(0, 2 * pi, 7)[:-1]])], box(.012, .012, .012, 'gold', (0, EY + .002, GZ + .008), b=.003), tube(even([ring_at(EY + .012 * cos(a), a, .006) for a in np.linspace(.75, 2 * pi - .75, 30)], 0), .012, 'leather', 6, up=(0, 1, 0), flat=.25))

# ---- back gear (torso space) ------------------------------------
BZ = lambda y, x=0.: (lambda h: h[0].z if h[0] else -.1)(TB.ray_cast(Vector((x, y, -.6)), Vector((0, 0, 1)))) - .040   # room for jackets and vests
def feather(p, d, ln, w, m='white', side=Vector((0, 0, 1))):
    q = p + d * ln; mid = p.lerp(q, .5) + Vector((0, -.012, 0)); return tube(curve([tuple(p), tuple(mid), tuple(q)], 4), lambda t: w * (.45 + .75 * sin(min(1, t * 1.25 + .1) * pi / 2)) * (1 - max(0, (t - .72) / .28) ** 2 * .95), m, 6, up=tuple(side), flat=.16)
def angel():
    O = []
    for s in (-1, 1):
        r0 = Vector((s * .05, 1.42, BZ(1.42) + .01)); arm = [Vector(p) for p in curve([tuple(r0), (s * .16, 1.60, r0.z - .075), (s * .36, 1.74, r0.z - .10), (s * .56, 1.70, r0.z - .07)], 7)]; O.append(tube([tuple(p) for p in arm], lambda t: .022 * (1 - .6 * t), 'white', 8)); N = len(arm)
        for L, (k, w, off, z) in enumerate(((13, .030, .46, 0.), (12, .026, .30, .010), (11, .022, .17, .018))):
            for i in range(k): t = i / (k - 1); p = arm[min(N - 1, int(t * (N - 1)))]; a = -1.62 + 1.28 * t ** 1.4; d = Vector((s * cos(a), sin(a), -.10 * (1 - t))); O.append(feather(p + Vector((0, 0, z)), d, off * (.62 + .5 * sin(t * pi * .75 + .3)), w, 'white', Vector((0, 0, 1))))
    return O
reg('bk_angel_wings', *angel(), pivot='torso', dist=.12, angle=70)
def leather_wing(m, bone, tips, claw=True, curve_=.10):
    O = []
    for s in (-1, 1):
        z = BZ(1.40) + .01; r = Vector((s * .05, 1.40, z)); el = Vector((s * .22, 1.62, z - .10)); wr = Vector((s * .40, 1.80, z - .08)); O.append(tube(curve([tuple(r), tuple(el), tuple(wr)], 6), lambda t: .020 * (1 - .45 * t), bone, 9)); F = [[Vector(p) for p in curve([tuple(wr), tuple(wr.lerp(Vector((s * x, y, z + dz)), .5) + Vector((s * .03, .05 * max(0, x - .3), -.03))), (s * x, y, z + dz)], 6)] for x, y, dz in tips]
        for f in F: O.append(tube([tuple(p) for p in f], lambda t: .0095 * (1 - .8 * t), bone, 7))
        F.append([Vector(p) for p in curve([tuple(wr), tuple(el * .5 + r * .5 + Vector((s * .02, -.04, 0))), (s * .06, 1.12, z - .01)], 6)])
        for a, b in zip(F, F[1:]):
            rows = []
            for k in range(len(a)):
                t = k / (len(a) - 1); row = []
                for q in np.linspace(0, 1, 7): p = a[k].lerp(b[k], q); sag = sin(q * pi); row.append(tuple(p + (wr - p) * (sag * .26 * t * t) + Vector((0, 0, -sag * .030 * t))))
                rows.append(row)
            O.append(mod(loft(rows, m, caps=False, closed=False), 'SOLIDIFY', thickness=.0045, offset=0))
        if claw: O.append(horn('bone', [tuple(wr), tuple(wr + Vector((s * .012, .045, .015))), tuple(wr + Vector((s * .045, .07, .02)))], .011, .001, 8))
    return O
reg('bk_dragon_wings', *leather_wing('red', 'dark', ((.86, 1.72, -.02), (.80, 1.40, -.05), (.60, 1.14, -.06), (.34, 1.02, -.05))), pivot='torso', dist=.12, angle=60)
reg('bk_bat_wings', *leather_wing('purple', 'dark', ((.78, 1.86, -.02), (.74, 1.56, -.04), (.56, 1.30, -.05), (.32, 1.16, -.04))), pivot='torso', dist=.12, angle=60)
def strap(m='dark', w=.018): # shoulder straps shared by every pack
    out = []
    for s in (-1, 1):
        P = []
        for y, z in ((1.44, -1), (1.56, -1), (1.62, 0), (1.56, 1), (1.44, 1), (1.30, 1), (1.22, .2)): x = s * (.105 if z < 1 else .115); h = TB.ray_cast(Vector((x, y, .6 if z > 0 else -.6)), Vector((0, 0, -1 if z > 0 else 1))) if abs(z) == 1 else TB.ray_cast(Vector((x if z == 0 else s * .5, 1.9 if z == 0 else y, .02)), Vector((0, -1, 0)) if z == 0 else Vector((-s, 0, 0))); p = h[0] if h[0] else Vector((x, y, 0)); n = Vector((0, 0, z)) if abs(z) == 1 else Vector((0, 1, 0)) if z == 0 else Vector((s, 0, 0)); P.append(tuple(p + n * .034))
        out.append(tube(curve(P, 5), w, m, 8, up=(1, 0, 0), flat=.28))
    return out
def pack():
    z = BZ(1.35); b = box(.30, .40, .13, 'blue', (0, 1.34, z - .062), b=.045, seg=4); O = [b, box(.25, .17, .055, 'blue', (0, 1.235, z - .140), b=.022, seg=3), tube([(-.118, 1.295, z - .164), (.118, 1.295, z - .164)], .003, 'accent', 6), box(.012, .024, .004, 'metal', (.10, 1.285, z - .168), b=.001), tube(curve([(-.142, 1.30, z - .09), (-.140, 1.46, z - .09), (0, 1.533, z - .09), (.140, 1.46, z - .09), (.142, 1.30, z - .09)], 7), .003, 'accent', 6), tube(curve([(-.035, 1.525, z - .03), (0, 1.565, z - .03), (.035, 1.525, z - .03)], 5), .0075, 'dark', 8)]
    O += [box(.05, .12, .085, 'blue', (s * .160, 1.23, z - .065), b=.018, seg=3) for s in (-1, 1)]; O += [cyl(.027, .17, 'glow', 16, (.163, 1.31, z - .065), b=.006), cyl(.017, .03, 'dark', 14, (.163, 1.41, z - .065), b=.003), box(.09, .045, .004, 'accent', (0, 1.42, z - .129), b=.0015)]; return O + strap('dark')
reg('bk_backpack', *pack(), pivot='torso')
def jet():
    z = BZ(1.38); O = [box(.13, .30, .06, 'dark', (0, 1.38, z - .025), b=.014)]
    for s in (-1, 1):
        x = s * .085; c = (x, 1.36, z - .075); O += [lathe([(.0, .245), (.022, .235), (.048, .19), (.062, .13), (.064, -.10), (.055, -.15), (.040, -.165)], 'metal', 26, c), torus(.0645, .005, 'red', (x, 1.44, z - .075), n=26, k=8), torus(.0645, .005, 'red', (x, 1.29, z - .075), n=26, k=8), lathe([(.030, -.16), (.036, -.18), (.052, -.235), (.048, -.236), (.030, -.19)], 'dark', 22, c), lathe([(.0, -.205), (.036, -.212), (.028, -.28), (.012, -.37), (0, -.42)][::-1], 'glow', 16, c), box(.004, .16, .075, 'red', (s * .165, 1.27, z - .08), (0, 0, s * .15), .002), tube(curve([(x * .55, 1.50, z - .05), (x * .2, 1.54, z - .08), (x, 1.56, z - .11)], 5), .006, 'dark', 7)]
    return O + [cyl(.018, .010, 'glow', 18, (0, 1.42, z - .058), (pi / 2, 0, 0), .002), box(.06, .03, .01, 'yellow', (0, 1.33, z - .058), b=.003)] + strap()
reg('bk_jetpack', *jet(), pivot='torso')
def cape():
    rows = []
    for j in range(22):
        t = j / 21; y = 1.585 - t * 1.22; w = .165 + .17 * t ** .8; row = []
        for i in range(33): u = i / 32 * 2 - 1; fold_ = sin(u * 13 + t * 1.5) * (.004 + .022 * t) + sin(u * 5 + 1) * .012 * t; edge = (1 - abs(u) ** 3); row.append((u * w, y + .035 * (1 - t) * (1 - u * u) * .3 - (.03 * abs(u) if t < .05 else 0), BZ(max(1.2, y), u * .1) + .012 - t * .10 - .02 * edge * sin(t * pi) + fold_ + (.045 * abs(u) ** 2 * (1 - t))))
        rows.append(row)
    o = mod(loft(rows, 'red', caps=False, closed=False), 'SOLIDIFY', thickness=.004, offset=0); c = tube(curve([(s, y, z) for s, y, z in ((-.165, 1.565, -.01), (-.10, 1.61, .07), (0, 1.605, .115), (.10, 1.61, .07), (.165, 1.565, -.01))], 6), .011, 'gold', 8, flat=.5); return o, c, *[cyl(.022, .012, 'gold', 20, (s * .115, 1.590, .085), (pi / 2 - .3, s * .4, 0), .003) for s in (-1, 1)], tube([(x, rows[-1][i][1] + .004, rows[-1][i][2]) for i, (x, _, _) in enumerate(rows[-1])], .006, 'gold', 6)
reg('bk_cape', *cape(), pivot='torso', angle=80, dist=.10)
def katana():
    O = strap('dark', .013)
    for s in (-1, 1):
        z = BZ(1.40) - .012 - (.022 if s > 0 else 0); k = []; pts = [(.018 * sin(t * pi / 2) ** 2, -.42 + .72 * t, 0) for t in np.linspace(0, 1, 14)]; k.append(tube(pts, .016, 'dark', 10, up=(0, 0, 1), flat=.62)); e = Vector(pts[-1]); k += [cyl(.036, .008, 'gold', 22, tuple(e + Vector((0, .006, 0))), b=.002), tube([tuple(e + Vector((0, .01, 0))), tuple(e + Vector((.004, .25, 0)))], .0145, 'red', 10, flat=.72), cyl(.015, .016, 'gold', 14, tuple(e + Vector((.004, .255, 0))), b=.003), torus(.0165, .004, 'red', (.012, .16, 0), n=16, k=6), torus(.0165, .004, 'red', (.013, .19, 0), n=16, k=6), cyl(.0165, .02, 'gold', 12, pts[0], b=.003)]
        for i in range(8): k.append(box(.010, .010, .024, 'dark', tuple(e + Vector((.002, .03 + i * .026, 0))), (0, 0, pi / 4), .001))
        O += [at(o, (0, 1.38, z), (0, 0, s * .68)) for o in k]
    return O
reg('bk_katana', *katana(), pivot='torso')
def shield():
    z = BZ(1.36) - .02; rows = [[(sin(a) * .42 * 1.0, 1.32 + v * .42, z - .42 + .42 * (2 - cos(a)) * 1.0 - .42 - 0.0) for a in np.linspace(-.62, .62, 13)] for v in np.linspace(-1, 1, 5)]; f = lambda a, y, o=0.: (sin(a) * (.42), y, z - (1 - cos(a)) * -.0 - .02 - .10 * cos(a) + .10 - o - .05 * (1 - (a / .62) ** 2))
    rows = [[f(a, 1.32 + v * .42) for a in np.linspace(-.62, .62, 13)] for v in np.linspace(-1, 1, 5)]; w = [[f(a, 1.50 + v * .07, .006) for a in np.linspace(-.42, .42, 11)] for v in (-1, 0, 1)]; O = [mod(loft(rows, 'dark', caps=False, closed=False), 'SOLIDIFY', thickness=.010, offset=0), mod(loft(w, 'clear', caps=False, closed=False), 'SOLIDIFY', thickness=.008, offset=0)]
    edge = [f(a, 1.74) for a in np.linspace(-.62, .62, 13)] + [f(.62, y) for y in np.linspace(1.72, .92, 8)] + [f(a, .90) for a in np.linspace(.62, -.62, 13)] + [f(-.62, y) for y in np.linspace(.92, 1.72, 8)]; O.append(tube(edge, .009, 'metal', 7, closed=True)); O += [tube([f(a, y, .008) for a in np.linspace(-.42, .42, 11)], .005, 'metal', 6) for y in (1.425, 1.575)] + [box(.30, .075, .006, 'white', (0, 1.28, f(0, 1.28)[2] - .008), b=.002)] + [ball(.008, 'metal', f(s * .5, y, .008), 10) for s in (-1, 1) for y in (1.0, 1.64)]; return O + strap()
reg('bk_shield', *shield(), pivot='torso')
def oxy():
    z = BZ(1.36); O = [box(.16, .30, .03, 'dark', (0, 1.36, z - .012), b=.008)]
    for s in (-1, 1): x = s * .072; c = (x, 1.34, z - .075); O += [lathe([(0, -.215), (.045, -.21), (.062, -.185), (.063, .14), (.050, .19), (.022, .212), (.018, .23), (0, .231)], 'yellow', 26, c), torus(.0635, .006, 'dark', (x, 1.44, z - .075), n=26, k=8, scale=(1, 1.6, 1)), torus(.0635, .006, 'dark', (x, 1.24, z - .075), n=26, k=8, scale=(1, 1.6, 1)), cyl(.013, .05, 'metal', 14, (x, 1.585, z - .075), b=.003), cyl(.019, .012, 'dark', 14, (x, 1.615, z - .075), b=.003)]
    O += [tube([(-.072, 1.595, z - .075), (.072, 1.595, z - .075)], .008, 'metal', 9), cyl(.022, .03, 'metal', 18, (0, 1.595, z - .085), (pi / 2, 0, 0), .004), cyl(.017, .032, 'white', 18, (0, 1.595, z - .088), (pi / 2, 0, 0), .001), tube(curve([(.02, 1.60, z - .07), (.12, 1.64, z + .02), (.13, 1.60, .10), (.09, 1.52, .16)], 7), .009, 'dark', 9)]; return O + strap()
reg('bk_oxygen_tank', *oxy(), pivot='torso')
def guitar():
    z = BZ(1.36) - .035; B = [(.0, -.20), (.09, -.195), (.150, -.13), (.152, -.05), (.105, .02), (.098, .06), (.128, .12), (.150, .20), (.105, .175), (.055, .10), (.032, .085), (-.032, .085), (-.055, .10), (-.115, .19), (-.165, .215), (-.142, .12), (-.105, .05), (-.112, .0), (-.155, -.06), (-.150, -.14), (-.085, -.195)]
    P = [(p[0], p[1]) for p in curve([(a, b, 0) for a, b in B], 3, True)]; O = [extrude(P, .042, 'red', b=.008), extrude([(p[0] * .62 - .01, p[1] * .62 - .035) for p in P], .046, 'white', b=.001)]
    O += [box(.044, .50, .026, 'wood', (0, .32, -.010), b=.006), box(.042, .50, .006, 'dark', (0, .32, -.026), b=.001), extrude([(-.026, .56), (.026, .56), (.055, .64), (.030, .70), (-.040, .66)][::1], .018, 'red', (0, 0, -.010), b=.004), box(.075, .018, .012, 'dark', (0, -.02, -.026), b=.003), box(.075, .018, .012, 'dark', (0, .035, -.026), b=.003), box(.07, .02, .014, 'metal', (0, -.095, -.027), b=.003)]
    O += [box(.043, .0022, .0075, 'metal', (0, .56 - .5 * (1 - 2 ** (-k / 12)), -.0265), b=0) for k in range(1, 15)] + [tube([((i - 2.5) * .0072, -.09, -.036), ((i - 2.5) * .006, .57, -.033)], .0007, 'metal', 4) for i in range(6)] + [cyl(.009, .012, 'gold', 12, (.075, -.09 - k * .032, -.028), (pi / 2, 0, 0), .002) for k in range(3)] + [cyl(.006, .02, 'metal', 10, (-.040 + .012 * k + .0, .635 + .012 * k, -.010), (0, 0, 1.0), .002) for k in range(3)]
    return [at(o, (0, 1.32, z), (0, 0, -.62)) for o in O] + strap('dark', .014)[:1]
reg('bk_guitar', *guitar(), pivot='torso')
for o in list(bpy.data.objects):
    if o.name not in PARTS: bpy.data.objects.remove(o)
if '--shot' in sys.argv: exec(open(sys.argv[sys.argv.index('--shot') + 1]).read())
else: export('gear.glb', uv=False)
