"""GT car, superbike, riders -> public/assets/models/vehicles.glb
Metres, front towards -z, wheels on y = 0. Parts ending in _lo are the phone versions.
Run: blender-python build_vehicles.py [--sheet out_prefix]
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import kit as K
reset()
for n, c, r, m, e in (('main', 0x9e1118, .22, .4, 0), ('accent', 0xfacc15, .4, .1, 0), ('dark', 0x15171b, .5, .1, 0), ('polymer', 0x202329, .62, .05, 0), ('metal', 0x7d848d, .3, .9, 0), ('steel', 0xb9c0c7, .25, .95, 0), ('gold', 0xd9a024, .3, .9, 0),
        ('rubber', 0x17181b, .92, 0, 0), ('red', 0xc92424, .4, 0, 0), ('clear', 0x0e151c, .05, .1, 0), ('lamp', 0xf4f8ff, .2, 0, 3), ('brake', 0xff2418, .3, 0, 2), ('glow', 0x63d2ff, .3, 0, 2), ('leather', 0x24211f, .6, 0, 0), ('stitch', 0xc42a2a, .6, 0, 0), ('white', 0xe6e6e2, .5, 0, 0), ('skin', 0x3a3d44, .5, 0, 0)): mat(n, c, r, m, e)
P = {}; S2 = (-1, 1)
def flat(L):
    for o in L:
        if isinstance(o, (list, tuple)): yield from flat(o)
        elif o is not None: yield o
def reg(name, *O, cap=20000, angle=32, lo=.36, dist=.3, floor=.35, weighted=False):
    o = join(list(flat(O)), name); reduce(o, cap)
    if lo:
        q = dup(o); q.name = q.data.name = name + '_lo'; reduce(q, max(60, int(ntris(o) * lo))); smooth(q, 45); ao(q, dist=dist, n=16, floor=floor); P[name + '_lo'] = q
    smooth(o, angle, weighted); ao(o, dist=dist, n=24, floor=floor); P[name] = o
def bx(w, h, d, m, x=0, y=0, z=0, rot=(0, 0, 0), b=.006, seg=1): return box(w, h, d, m, (x, y, z), rot, b, seg)
def rod(a, b, r, m, n=8): return tube([a, b], r, m, n)
_lathe = lathe
def lathe(prof, m, n=24, *a, **k):
    """like the kit's, but a profile that starts and ends away from the axis stays a ring"""
    if prof[0][0] < 1e-6 or prof[-1][0] < 1e-6: return _lathe(prof, m, n, *a, **k)
    cl = prof[0] == prof[-1]; q = prof[:-1] if cl else prof; K_ = len(q); v = [(r * sin(2 * pi * i / n), y, r * cos(2 * pi * i / n)) for r, y in q for i in range(n)]
    f = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % K_) * n + (j + 1) % n, ((i + 1) % K_) * n + j) for i in range(K_ if cl else K_ - 1) for j in range(n)]
    o = mesh('ring', v, f, m)
    if cl: fix(o)
    else:
        i = K_ // 2 - 1; a1, a2 = Vector(q[max(0, i)] + (0,)), Vector(q[i + 1] + (0,))
        s = sum(p.area * (p.normal.x * p.center.x + p.normal.y * p.center.y) for p in o.data.polygons)
        if s < 0: o.data.flip_normals()
    pos = a[0] if a else k.get('pos', (0, 0, 0)); rot = a[1] if len(a) > 1 else k.get('rot', (0, 0, 0)); return at(o, pos, rot)
def lr(f): return [f(x) for x in S2]
def ip(tab, z, k):
    """smooth interpolation of a table column (monotone cubic)"""
    X = [t[0] for t in tab]; Y = [t[k] for t in tab]
    if z <= X[0]: return Y[0]
    if z >= X[-1]: return Y[-1]
    i = max(j for j in range(len(X) - 1) if X[j] <= z); h = X[i + 1] - X[i]; t = (z - X[i]) / h
    def d(j):
        if j == 0 or j == len(X) - 1: a = min(max(j, 1), len(X) - 1); return (Y[a] - Y[a - 1]) / (X[a] - X[a - 1])
        a, b = (Y[j] - Y[j - 1]) / (X[j] - X[j - 1]), (Y[j + 1] - Y[j]) / (X[j + 1] - X[j]); return 0 if a * b <= 0 else 2 * a * b / (a + b)
    return (2 * t ** 3 - 3 * t * t + 1) * Y[i] + (t ** 3 - 2 * t * t + t) * h * d(i) + (3 * t * t - 2 * t ** 3) * Y[i + 1] + (t ** 3 - t * t) * h * d(i + 1)
def cr(pts, s):
    """catmull-rom point on a polyline, s 0..1"""
    n = len(pts) - 1; q = min(max(s, 0), 1) * n; i = min(int(q), n - 1); t = q - i; g = lambda k: np.array(pts[min(max(k, 0), n)], float)
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
def skin(rows, m, pick=None, close=False):
    k = len(rows[0]); v = [tuple(p) for r in rows for p in r]; f = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(len(rows) - 1) for j in range(k - 1)]
    o = mesh('skin', v, f, m)
    if pick:
        names = []
        for q, p in enumerate(o.data.polygons):
            i, j = divmod(q, k - 1); nm = pick(i, j)
            if nm not in names:
                names.append(nm)
                if nm != m: o.data.materials.append(mat(nm))
            p.material_index = [x.name for x in o.data.materials].index(nm)
    return o
class Surf:
    """one side (+x) of a body: S(z, s) with s from the sill (0) to the middle (1)"""
    def __init__(self, fn): self.fn = fn
    def p(self, z, s, off=0.):
        q = Vector(self.fn(z, s))
        if off:
            a = Vector(self.fn(z + .004, s)) - Vector(self.fn(z - .004, s)); b = Vector(self.fn(z, min(1, s + .004))) - Vector(self.fn(z, max(0, s - .004))); n = b.cross(a)
            if n.length > 1e-9:
                n.normalize(); q += n * off * (1 if n.dot(Vector((q.x, q.y - .45, 0))) > 0 else -1)
        return tuple(q)
    def patch(self, z0, z1, s0, s1, m, off=.003, nz=8, ns=4, z0b=None, z1b=None, thick=0):
        """four sided piece lying on the body; z0b/z1b: the ends at s1, for slanted cuts"""
        z0b = z0 if z0b is None else z0b; z1b = z1 if z1b is None else z1b; o = []
        rows = [[self.p((z0 + (z0b - z0) * v) * (1 - u) + (z1 + (z1b - z1) * v) * u, s0 + (s1 - s0) * v, off) for v in np.linspace(0, 1, ns + 1)] for u in np.linspace(0, 1, nz + 1)]
        a = fix_out(skin(rows, m)); 
        if thick: solid(a, thick)
        return [a, mirror(a)]
    def line(self, pts, w, m, off=.002, n=10):
        """thin strip along (z, s) points: gaps between panels"""
        q = [np.array(cr(pts, t)) for t in np.linspace(0, 1, n * (len(pts) - 1) + 1)] if len(pts) > 2 else [np.array(pts[0]) * (1 - t) + np.array(pts[1]) * t for t in np.linspace(0, 1, n + 1)]
        c = [Vector(self.p(a[0], a[1], off)) for a in q]; e = [Vector(self.p(a[0], a[1], off + .01)) for a in q]; v = []
        for i in range(len(c)):
            t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized(); side = t.cross((e[i] - c[i]).normalized()).normalized() * w / 2; v.append([c[i] - side, c[i] + side])
        a = fix_out(skin(v, m)); return [a, mirror(a)]
def fix_out(o):
    """faces look away from the body's axis"""
    s = sum(p.area * (p.normal.x * p.center.x + p.normal.z * (p.center.z - .45)) for p in o.data.polygons)
    if s < 0: o.data.flip_normals()
    return o

# ============================================================================ GT car
#        z     wB    wS    yS    wC    yC    yb
BODY = [(-2.46, .66, .70, .50, .50, .47, .20), (-2.38, .80, .86, .58, .62, .53, .17), (-2.2, .90, .97, .69, .72, .595, .155), (-1.9, .95, 1.04, .84, .80, .665, .15), (-1.42, .97, 1.085, .965, .86, .745, .15), (-1.0, .95, 1.045, .915, .85, .82, .15),
        (-.5, .925, .975, .85, .84, .87, .15), (0, .925, .965, .865, .84, .89, .15), (.5, .95, 1.0, .92, .86, .92, .15), (.95, 1.0, 1.065, .985, .89, .95, .16), (1.36, 1.02, 1.10, 1.01, .90, .955, .17), (1.8, 1.0, 1.075, .995, .86, .945, .2), (2.2, .95, 1.01, .96, .80, .935, .27), (2.44, .90, .95, .93, .74, .915, .34)]
def body(z, s):
    wB, wS, yS, wC, yC, yb = (ip(BODY, z, k) for k in range(1, 7)); h = yS - yb
    w = math.exp(-((z + .02) / .62) ** 2) * .035  # hollow of the doors
    q = cr([(wB - .03, yb), (wB + .01, yb + .035), (wS - .02 - w * .4, yb + h * .22), (wS - w, yb + h * .47), (wS + .004, yb + h * .70), (wS - .03, yb + h * .88), (wC + .02, yS - .004), (wC * .82, yS * .62 + yC * .38), (wC * .5, yC * .93 + yS * .07), (wC * .22, yC), (0, yC + .004)], s)
    return (max(0, q[0]), q[1], z)
B = Surf(body)
#       z     wb   yb   wr   yr
CAN = [(-1.2, .58, .72, .46, .745), (-1.0, .70, .75, .54, .86), (-.7, .775, .79, .59, 1.035), (-.35, .81, .82, .615, 1.175), (0, .82, .84, .615, 1.235), (.35, .805, .87, .59, 1.225), (.8, .745, .89, .52, 1.155), (1.3, .63, .90, .42, 1.06), (1.8, .50, .90, .33, .965), (2.0, .44, .88, .28, .92)]
def canopy(z, s):
    wb, yb, wr, yr = (ip(CAN, z, k) for k in range(1, 5)); h = yr - yb
    q = cr([(wb, yb - .06), (wb - .005, yb + h * .1), (wb * .72 + wr * .28, yb + h * .42), (wb * .28 + wr * .72 + .012, yb + h * .76), (wr - .012, yb + h * .965), (wr * .72, yr + .012), (wr * .36, yr + .024), (0, yr + .028)], s)
    return (max(0, q[0]), q[1], z)
C = Surf(canopy)
def both(rows): return [r + [(-x, y, z) for x, y, z in r[-2::-1]] for r in rows]

def car_body():
    zs = sorted({*np.round(np.linspace(-2.46, 2.44, 50), 3)}); ss = np.linspace(0, 1, 23)
    rows = both([[body(z, s) for s in ss] for z in zs]); shell = loft(rows, 'main')
    for x in S2:
        for z, r in ((-1.42, .478), (1.36, .49)): cut(shell, cyl(r, .56, 'dark', 40, (x * .96, .445, z), (0, 0, pi / 2), 0))
        cut(shell, extrude([(-.30, -.09), (.14, -.10), (.23, .11), (-.12, .12)], .3, 'dark', (x * 1.06, .62, .66), (0, -pi / 2, 0), .02))  # side intake
        cut(shell, bx(.32, .17, .5, 'dark', x * .66, .325, -2.42, (0, x * -.32, 0), .03))
        cut(shell, bx(.5, .012, .5, 'dark', x * .4, .665, -1.62, (.12, 0, x * .06), 0)) if False else None
    cut(shell, bx(.86, .15, .5, 'dark', 0, .305, -2.46, b=.03)); cut(shell, bx(1.5, .30, .22, 'dark', 0, .50, 2.44, b=.03)); cut(shell, bx(1.34, .5, 1.35, 'dark', 0, .70, -.02, b=.05)); smooth(shell, 40)
    o = [shell]
    # glasshouse
    sc = [0, .06, .12, .18, .24, .30, .36, .42, .48, .53, .575, .62, .66, .71, .77, .83, .89, .95, 1]; n = len(sc) - 1
    def knots(s):
        k = min(1, max(0, (s - .53) / .09)); q = min(1, max(0, (s - .12) / .41)); side = (-1.2, -.92 + .50 * q, -.30 + .1 * q, .36, .86 - .30 * q, 2.0); topk = (-1.2, -1.13, -.30, .43, 1.54, 2.0); return [a * (1 - k) + b * k for a, b in zip(side, topk)]
    U = [(g, t) for g, m in enumerate((2, 8, 6, 9, 4)) for t in np.linspace(0, 1, m, endpoint=False)] + [(4, 1.)]
    def zone(i, j):
        j = j if j < n else 2 * n - 1 - j; a = sc[j]; g = U[i][0]
        if a >= .62: return ('main', 'clear', 'dark', 'clear', 'main')[g]
        return 'clear' if .12 <= a < .53 and 1 <= g <= 3 else 'main' if a >= .53 or g in (0, 4) else 'dark'
    rows = []
    for g, t in U: rows.append([canopy(knots(s)[g] * (1 - t) + knots(s)[g + 1] * t, s) for s in sc])
    top = fix(skin(both(rows), 'main', zone)); fix_out(top); smooth(top, 50); o.append(top)
    # louvres on the engine lid, bonnet vents, panel gaps
    o += [bx(.62 - .05 * i, .014, .085, 'dark', 0, 1.012 - i * .021, 1.62 + i * .095, (.3, 0, 0), .004) for i in range(4)]
    for k in range(4): o += B.patch(-1.30 + k * .075, -1.262 + k * .075, .79, .90, 'dark', .003, 1, 5, -1.36 + k * .075, -1.322 + k * .075)
    G = [([(-.86, .10), (-.82, .3), (-.78, .55)],), ([(.56, .10), (.60, .3), (.44, .58)],), ([(-.86, .10), (-.2, .085), (.56, .10)],), ([(-2.05, .66), (-1.7, .665), (-1.2, .67), (-.98, .68)],), ([(-2.05, .66), (-2.12, .8), (-2.14, 1.)],), ([(1.75, .60), (2.05, .605), (2.4, .61)],), ([(-2.02, .12), (-2.10, .35), (-2.16, .55)],)]
    for g, in G: o += B.line(g, .009, 'dark', .0022, 8)
    o += B.patch(.22, .40, .505, .525, 'dark', .004, 3, 1)  # handle
    # lights
    o += B.patch(-2.30, -1.98, .50, .70, 'dark', .003, 8, 5, -2.22, -1.72); o += B.patch(-2.27, -2.0, .515, .535, 'lamp', .008, 8, 1, -2.262, -1.985); o += B.patch(-2.20, -2.17, .53, .66, 'lamp', .008, 1, 5, -2.15, -2.12)
    for i in range(3):
        b = B.p(-2.09 + i * .08, .59 + i * .022, .0); o += lr(lambda x: ball(.026, 'lamp', (x * b[0], b[1] - .006, b[2]), 10))
    o += [bx(1.62, .045, .05, 'brake', 0, .765, 2.435, b=.012), bx(1.7, .11, .03, 'dark', 0, .765, 2.432, b=.012)] + lr(lambda x: bx(.05, .13, .06, 'brake', x * .82, .72, 2.41, (0, 0, x * .5), .012))
    o += lr(lambda x: [bx(.26, .02, .02, 'brake', x * .56, .70, 2.446, b=.004)]) + [bx(.44, .12, .012, 'white', 0, .57, 2.42, b=.004), bx(.44, .012, .014, 'dark', 0, .57, 2.423, b=0)]
    # aero floor
    o += [extrude([(-.98, -.2), (-.90, .16), (-.60, .30), (0, .335), (.60, .30), (.90, .16), (.98, -.2)][::-1], .022, 'polymer', (0, .135, -2.26), (-pi / 2, 0, 0), .006), bx(1.9, .05, 2.2, 'polymer', 0, .15, -.04)]
    o += lr(lambda x: extrude([(-.86, 0), (.80, 0), (.72, .10), (-.80, .05)], .05, 'polymer', (x * .985, .13, 0), (0, -pi / 2, 0), .008)) + lr(lambda x: rod((x * .46, .15, -2.44), (x * .44, .34, -2.36), .008, 'steel', 6))
    o += [bx(1.62, .03, .60, 'polymer', 0, .27, 2.20, (-.30, 0, 0))] + [bx(.018, .20, .50, 'polymer', x * .16 + (x < 0) * 0, .27, 2.27, (-.1, 0, 0), .004) for x in (-4.4, -3, -1.4, 1.4, 3, 4.4)] + lr(lambda x: bx(.02, .16, .5, 'polymer', x * .93, .33, 2.1, b=.004))
    o += lr(lambda x: [lathe([(.072, 0), (.078, .015), (.078, .13), (.062, .13), (.060, .02), (0, .02)], 'steel', 18, (x * .26, .50, 2.32), (pi / 2, 0, 0)), lathe([(.052, 0), (.056, .012), (.056, .12), (.044, .12), (.042, .02), (0, .02)], 'steel', 16, (x * .42, .50, 2.32), (pi / 2, 0, 0))])
    o += [bx(.80, .008, .012, 'polymer', 0, .27 + i * .035, -2.40, b=0) for i in range(3)] + lr(lambda x: [bx(.27, .008, .012, 'polymer', x * .66, .285 + i * .04, -2.33, (0, x * -.32, 0), 0) for i in range(3)])
    o += lr(lambda x: [rod((x * .84, .90, -.66), (x * 1.0, .955, -.70), .014, 'polymer', 6), at(ball(.10, 'main', n=14, scale=(1.05, .62, .62)), (x * 1.045, .965, -.70)), bx(.15, .085, .01, 'steel', x * 1.045, .965, -.640, b=.004)])
    o += [cyl(.045, .008, 'steel', 14, (.905, .955, 1.30), (0, 0, -.45), .002)] + [cyl(.032, .014, 'gold', 16, (0, .545, -2.42), (pi / 2 - .5, 0, 0), .003)]
    # cabin
    seat = lambda x: [bx(.42, .12, .46, 'leather', x, .50, .06, (-.1, 0, 0), .04, 2), bx(.40, .62, .11, 'leather', x, .80, .36, (.26, 0, 0), .045, 2), bx(.05, .54, .118, 'stitch', x, .80, .355, (.26, 0, 0), .01), bx(.22, .15, .09, 'leather', x, 1.08, .44, (.2, 0, 0), .035, 2)] + [bx(.06, .5, .16, 'leather', x + q * .2, .76, .31, (.26, 0, 0), .03, 2) for q in S2]
    o += [seat(-.33), seat(.33), bx(1.30, .20, .26, 'polymer', 0, .80, -.64, (.2, 0, 0), .05, 2), bx(.22, .2, .8, 'polymer', 0, .52, -.1, b=.04), torus(.165, .016, 'polymer', (-.33, .86, -.40), (pi / 2 - .35, 0, 0), 24, 6), bx(.24, .1, .01, 'glow', -.33, .925, -.545, (-.4, 0, 0), .004), bx(.2, .14, .01, 'glow', .02, .86, -.52, (-.4, 0, 0), .004)]
    cage = [(-.60, .5, .5), (-.55, .98, .42), (-.40, 1.17, .38), (.40, 1.17, .38), (.55, .98, .42), (.60, .5, .5)]; o += [tube(curve(cage, 5), .02, 'steel', 6), rod((-.5, 1.05, .42), (.45, .6, .62), .016, 'steel', 6), rod((.5, 1.05, .42), (-.45, .6, .62), .016, 'steel', 6)]
    return o
reg('car_body', car_body(), angle=34, dist=.35)

def foil(w, c, t, m, y, z, tilt=0.):
    k = [(c * (.5 - .5 * cos(a)), t * (.55 * sin(a) if a <= pi else .25 * sin(a))) for a in np.linspace(0, 2 * pi, 18, endpoint=False)]; k = [(x - c / 2, q - .18 * t * sin(pi * x / c)) for x, q in k]
    return at(loft([[(x, q, u) for u, q in k] for x in np.linspace(-w / 2, w / 2, 9)], m), (0, y, z), (tilt, 0, 0))
reg('aero_ducktail', loft([[(x, .905 - .02 * abs(x), 2.02), (x, .945 - .02 * abs(x), 2.12), (x, 1.025 - .05 * x * x, 2.40), (x, 1.02 - .05 * x * x, 2.44), (x, .90, 2.42)] for x in np.linspace(-.82, .82, 13)], 'main'), cap=700)
swan = lambda x, h: extrude([(0, 0), (.05, .16), (.02, h - .06), (.10, h + .03), (.30, h + .035), (.32, h), (.17, h - .02), (.12, h - .10), (.17, .14), (.24, 0)][::-1], .016, 'polymer', (x, .92, 2.33), (0, pi / 2, 0), .003)
reg('aero_gt', foil(1.92, .34, .05, 'polymer', 1.30, 2.18, .12), swan(-.42, .40), swan(.42, .40), lr(lambda x: extrude([(-.22, -.12), (.20, -.10), (.22, .07), (-.10, .08)], .014, 'main', (x * .965, 1.30, 2.18), (0, -pi / 2, 0), .003)), bx(.9, .012, .03, 'accent', 0, 1.345, 2.32, (.12, 0, 0), 0), cap=1500)
reg('aero_ta', foil(2.12, .40, .06, 'polymer', 1.46, 2.22, .14), foil(2.08, .16, .03, 'main', 1.55, 2.43, .5), swan(-.5, .56), swan(.5, .56), lr(lambda x: extrude([(-.26, -.20), (.30, -.16), (.32, .16), (-.12, .12)], .016, 'polymer', (x * 1.07, 1.46, 2.22), (0, -pi / 2, 0), .003)),
    lr(lambda x: [at(foil(.26, .28, .02, 'polymer', 0, 0), (x * 1.0, .42, -2.08), (-.22, 0, x * .25)), at(foil(.2, .2, .02, 'polymer', 0, 0), (x * 1.0, .54, -2.02), (-.22, 0, x * .25))]), bx(1.96, .02, .22, 'polymer', 0, .125, -2.56), cap=2200)

# ---------------------------------------------------------------------------- car wheels (outside = +x)
def tyre(r, w, ri, n=40, lugs=0):
    k = [(ri, -w * .42), (ri + .02, -w * .47), (r - .05, -w * .5), (r - .018, -w * .47), (r - .004, -w * .38), (r, -w * .2), (r, w * .2), (r - .004, w * .38), (r - .018, w * .47), (r - .05, w * .5), (ri + .02, w * .47), (ri, w * .42)]
    g = [lathe([(r - .006, x - .006), (r + .0012, x - .006), (r + .0012, x + .006), (r - .006, x + .006)], 'dark', n) for x in (-w * .26, -w * .09, w * .09, w * .26)]
    return [at(o, rot=(0, 0, -pi / 2)) for o in [lathe(k, 'rubber', n)] + g]
def rim(ri, w, m='metal', dish=.02, n=40): return at(lathe([(ri + .004, -w * .43), (ri - .022, -w * .40), (ri - .035, -w * .1), (ri - .034, w * .5 - dish - .05), (ri - .014, w * .5 - dish), (ri + .006, w * .475), (ri + .012, w * .455), (ri + .004, w * .43)], m, n), rot=(0, 0, -pi / 2))
def disc(r, x, m='steel'): return [at(lathe([(r * .58, -.011), (r, -.011), (r, .011), (r * .58, .011), (r * .58, -.011)], m, 36), (x, 0, 0), (0, 0, -pi / 2)), at(lathe([(0, -.02), (r * .6, -.014), (r * .6, .014), (0, .02)], 'dark', 24), (x, 0, 0), (0, 0, -pi / 2))] + [cyl(.007, .024, 'dark', 5, (x, r * q * cos(a), r * q * sin(a)), (0, 0, pi / 2), 0) for i in range(18) for q, a in ((.72 + .09 * (i % 3), i * pi / 9),)]
def spin(f, n): return [at(o, rot=(2 * pi * i / n, 0, 0)) for i in range(n) for o in flat([f()])]
def arm(r0, r1, w0, w1, t, x0, x1, m='metal', twist=0., b=.006):
    """one spoke: box going from the hub to the rim, x0/x1 depth of its face"""
    q = [(-w0 / 2, r0), (w0 / 2, r0), (w1 / 2 + twist, r1), (-w1 / 2 + twist, r1)]; v = [(x0 if r < (r0 + r1) / 2 else x1, r, z) for z, r in q] + [((x0 if r < (r0 + r1) / 2 else x1) - t, r, z) for z, r in q]
    return bev(fix(mesh('arm', v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m)), b, 1)
def hub(x, r=.05, nuts=5): return [at(lathe([(0, .03), (r * .5, .028), (r * .8, .012), (r, 0), (r, -.05), (0, -.05)], 'accent', 20), (x, 0, 0), (0, 0, -pi / 2))] + spin(lambda: cyl(.009, .03, 'steel', 6, (x + .002, r + .022, 0), (0, 0, pi / 2), .002), nuts)
W, RT, RI = .33, .44, .325
STY = {
    'y_split': lambda: [spin(lambda: [arm(.05, .19, .05, .034, .035, .10, .125), arm(.17, .315, .028, .024, .03, .124, .135, twist=.045), arm(.17, .315, .028, .024, .03, .124, .135, twist=-.045)], 10)],
    'split5': lambda: [spin(lambda: [arm(.05, .318, .036, .03, .04, .095, .135, twist=.034), arm(.05, .318, .036, .03, .04, .095, .135, twist=-.034)], 5)],
    'mesh': lambda: [spin(lambda: [arm(.05, .316, .02, .018, .026, .10, .132, twist=.10), arm(.05, .316, .02, .018, .026, .096, .128, twist=-.10)], 12)],
    'turbine': lambda: [spin(lambda: at(arm(.05, .316, .055, .085, .014, .10, .135, twist=.07), rot=(0, 0, 0)), 14)],
    'aero_disc': lambda: [at(lathe([(.0, .09), (.09, .115), (.20, .132), (.31, .125), (.318, .10), (.2, .10), (0, .07)], 'metal', 40), rot=(0, 0, -pi / 2)), spin(lambda: arm(.12, .285, .018, .05, .006, .126, .136, 'dark', .02, 0), 6), at(lathe([(.292, .128), (.304, .128), (.304, .131), (.292, .131)], 'accent', 40), rot=(0, 0, -pi / 2))],
    'deep_dish': lambda: [spin(lambda: arm(.045, .27, .062, .046, .04, .05, .075), 6), at(lathe([(.265, .03), (.272, .075), (.30, .10), (.318, .155), (.322, .155), (.31, .09), (.28, .03)], 'steel', 40), rot=(0, 0, -pi / 2)), spin(lambda: cyl(.006, .02, 'gold', 6, (.092, .286, 0), (0, 0, pi / 2), 0), 24)],
}
for k, f in STY.items(): reg('whl_' + k, tyre(RT, W, RI), rim(RI, W, dish=.03 if k != 'deep_dish' else .0), f(), hub(.10 if k != 'deep_dish' else .07), disc(.235, .03), cap=5200, lo=.2, dist=.14, floor=.3)
reg('car_cal', at(extrude([(.235 * 1.04 * cos(a) * q, .235 * 1.04 * sin(a) * q) for q, A in ((1.06, np.linspace(-.5, .5, 7)), (.66, np.linspace(.5, -.5, 7))) for a in A], .075, 'red', b=.008), (.035, 0, 0), (0, pi / 2, 0)), bx(.004, .02, .1, 'white', .075, 0, -.2, b=0), cap=300, lo=.4)

# ============================================================================ superbike
FA, RA = (0, .385, -.88), (0, .40, .86)
def sec(z, cx, cy, rx, ry, n=20, p=2.4, sq=0.):
    """ring in the xy plane; sq narrows the bottom"""
    o = []
    for i in range(n):
        a = 2 * pi * i / n; c, s = cos(a), sin(a); y = ry * abs(s) ** (2 / p) * (1 if s >= 0 else -1); o.append((cx + rx * abs(c) ** (2 / p) * (1 if c >= 0 else -1) * (1 - sq * max(0, -y / ry)), cy + y, z))
    return o
def panel(top, bot, m, bulge, n=22, k=9, thick=.010, x0=0.):
    """fairing side: sheet between two curves given as (z, y, x) points"""
    T = [cr(top, t) for t in np.linspace(0, 1, n)]; D = [cr(bot, t) for t in np.linspace(0, 1, n)]
    rows = [[((a[2] * (1 - v) + b[2] * v) + bulge(a[0] * (1 - v) + b[0] * v, v) , a[1] * (1 - v) + b[1] * v, a[0] * (1 - v) + b[0] * v) for v in np.linspace(0, 1, k)] for a, b in zip(T, D)]
    o = skin(rows, m); s = sum(p.normal.x * p.area for p in o.data.polygons)
    if s < 0: o.data.flip_normals()
    return o
def pair(o, t=.010): solid(o, t); return [o, mirror(o)]
def bike_body():
    o = []
    # nose and upper fairing
    N = ((-1.215, .965, .02, .012, 0), (-1.195, .97, .075, .03, 0), (-1.14, .985, .135, .062, .1), (-1.06, 1.005, .185, .098, .2), (-.96, 1.03, .222, .128, .25), (-.80, 1.055, .25, .142, .25), (-.60, 1.055, .255, .125, .2))
    nose = loft([sec(z, 0, y, rx, ry, 28, 1.9, sq) for z, y, rx, ry, sq in [(z, *[ip(N, z, k) for k in (1, 2, 3, 4)]) for z in np.linspace(-1.215, -.60, 13)]], 'main')
    cut(nose, bx(.36, .20, .60, 'dark', 0, 1.07, -.52, b=.03)); cut(nose, bx(.12, .035, .12, 'dark', 0, .95, -1.18, b=.012, seg=2)); o.append(nose)
    def nf(z, s):
        a = rad(-35 + 125 * s); y, rx, ry = (ip(N, z, k) for k in (1, 2, 3)); c, t = max(0, cos(a)), sin(a); return (rx * c ** (2 / 1.9), y + ry * abs(t) ** (2 / 1.9) * (1 if t >= 0 else -1), z)
    F = Surf(nf); F.p0 = F.p
    F.p = lambda z, s, off=0.: tuple(Vector(nf(z, s)) + (Vector((nf(z, s)[0], (nf(z, s)[1] - ip(N, z, 1)) * 1.8, -.10)).normalized() * off))
    o += F.patch(-1.165, -1.00, .30, .60, 'dark', .004, 8, 5, -1.135, -.94) + F.patch(-1.150, -1.02, .33, .385, 'lamp', .008, 7, 1, -1.146, -1.012) + F.patch(-1.06, -1.035, .40, .56, 'lamp', .008, 1, 4, -1.035, -1.01)
    scr = [[(w * sin(a), y + h * cos(a), z) for a in np.linspace(-pi / 2 * 1.02, pi / 2 * 1.02, 17)] for z, w, y, h in ((-1.04, .06, 1.085, .015), (-.99, .115, 1.10, .055), (-.90, .16, 1.125, .11), (-.78, .185, 1.14, .16), (-.66, .19, 1.145, .195), (-.60, .188, 1.145, .20))]
    o.append(fix_out(skin(scr, 'clear')))
    # sides: from the nose round to the belly
    side = panel([(-1.06, 1.0, .185), (-.90, 1.02, .235), (-.62, 1.0, .262), (-.40, .93, .262), (-.18, .84, .25)], [(-1.01, .92, .18), (-.74, .72, .225), (-.60, .46, .205), (-.36, .30, .175), (.10, .25, .15)], 'main', lambda z, v: .035 * sin(pi * v) + .012 * sin(2 * pi * v), 26, 12)
    solid(side, .012)
    for a in (0, 1, 2): cut(side, extrude([(-.13, -.018), (.10, -.03), (.13, .004), (-.09, .022)], .4, 'dark', (.28, .79 - a * .075, -.36 + a * .035), (0, -pi / 2, 0), .004))
    o += [side, mirror(side)]; o += lr(lambda x: [bx(.012, .20, .26, 'dark', x * .19, .72, -.33, (.25, 0, 0))])
    st = panel([(-1.0, .985, .222), (-.80, .965, .264), (-.55, .90, .285), (-.30, .80, .285)], [(-.98, .955, .220), (-.76, .915, .270), (-.52, .84, .294), (-.27, .755, .288)], 'accent', lambda z, v: .008, 18, 2); solid(st, .003); o += [st, mirror(st)]
    low = panel([(-.60, .53, .222), (-.30, .43, .218), (.05, .38, .20)], [(-.57, .47, .218), (-.28, .355, .205), (.10, .31, .180)], 'accent', lambda z, v: .013, 14, 2); solid(low, .003); o += [low, mirror(low)]
    o.append(loft([sec(z, 0, y, rx, ry, 16, 2.6, .35) for z, y, rx, ry in ((-.60, .43, .10, .05), (-.52, .37, .15, .10), (-.30, .31, .165, .085), (.05, .275, .155, .065), (.22, .27, .10, .04))], 'polymer'))
    # wings
    for y, w, z in ((.93, .15, -.97), (.83, .13, -.88)):
        o += lr(lambda x: [at(foil(w, .13, .014, 'polymer', 0, 0), (x * (.235 + w / 2), y, z), (-.10, 0, x * -.16)), at(extrude([(-.07, -.03), (.06, -.02), (.07, .035), (-.05, .03)], .008, 'main', b=.002), (x * (.235 + w), y - .012, z), (0, -pi / 2, 0))])
    # tank, seat, tail
    tank = loft([sec(z, 0, y, rx, ry, 26, p, sq) for z, y, rx, ry, p, sq in ((-.50, .97, .10, .06, 2.2, 0), (-.46, 1.00, .165, .12, 2.4, .1), (-.36, 1.045, .205, .165, 2.6, .15), (-.22, 1.07, .22, .175, 2.7, .25), (-.06, 1.06, .205, .16, 2.6, .35), (.08, 1.03, .165, .125, 2.4, .3), (.20, 1.00, .12, .075, 2.2, .1), (.25, .99, .06, .03, 2, 0))], 'main'); o.append(tank)
    o += [lathe([(.052, 0), (.052, .010), (.044, .014), (.040, .012), (.012, .012), (0, .014)], 'polymer', 22, (0, 1.236, -.24), (.06, 0, 0))] + [cyl(.004, .006, 'steel', 6, (.047 * cos(a), 1.249, -.24 + .047 * sin(a)), b=0) for a in np.linspace(0, 2 * pi, 6, endpoint=False)] + lr(lambda x: bx(.012, .10, .16, 'polymer', x * .196, 1.02, .0, (0, x * .28, x * -.12), .005))
    o.append(loft([sec(z, 0, y, rx, ry, 18, 3) for z, y, rx, ry in ((.13, 1.00, .09, .03), (.20, 1.0, .145, .045), (.36, 1.015, .165, .04), (.50, 1.04, .15, .04), (.58, 1.09, .12, .05), (.60, 1.12, .09, .02))], 'leather'))
    tail = loft([sec(z, 0, y, rx, ry, 20, 2.6, .4) for z, y, rx, ry in ((.18, .93, .12, .05), (.36, .95, .15, .06), (.56, 1.04, .15, .085), (.78, 1.13, .125, .07), (1.0, 1.20, .09, .045), (1.14, 1.235, .055, .02))], 'main'); cut(tail, bx(.07, .05, .7, 'dark', 0, 1.115, 1.10, (-.3, 0, 0), .01)); o.append(tail)
    o += lr(lambda x: bx(.012, .03, .24, 'accent', x * .137, 1.115, .76, (-.34, x * -.13, 0), .004)) + [bx(.10, .02, .03, 'brake', 0, 1.225, 1.135, b=.006)] + lr(lambda x: bx(.02, .014, .08, 'brake', x * .058, 1.218, 1.10, (-.3, x * -.3, 0), .004)) + [bx(.15, .02, .42, 'polymer', 0, 1.035, .74, (-.36, 0, 0), .006)]
    # frame, engine, gearbox, radiator
    o += lr(lambda x: [tube(curve([(x * .06, 1.02, -.56), (x * .165, .985, -.46), (x * .195, .87, -.20), (x * .175, .72, .10), (x * .15, .58, .22), (x * .14, .47, .25)], 6), .045, 'metal', 10, flat=.42, up=(1, 0, 0)), rod((x * .10, .86, .14), (x * .10, .97, .60), .016, 'metal', 8), rod((x * .11, .72, .16), (x * .10, .96, .52), .013, 'metal', 8)])
    o += [bx(.30, .28, .36, 'polymer', 0, .50, .0, b=.03, seg=2), bx(.27, .24, .20, 'dark', 0, .71, -.17, (.55, 0, 0), .02), bx(.25, .20, .19, 'dark', 0, .73, .03, (-.5, 0, 0), .02), bx(.29, .07, .21, 'metal', 0, .83, -.24, (.55, 0, 0), .02), bx(.40, .30, .03, 'dark', 0, .64, -.50, (.22, 0, 0), .01), bx(.36, .10, .03, 'dark', 0, .41, -.47, (-.1, 0, 0), .01)]
    o += [bx(.38, .005, .006, 'metal', 0, .51 + i * .022, -.525 + i * .0045, b=0) for i in range(12)] + [bx(.285, .006, .215, 'metal', 0, .64 + i * .026, -.13 - i * .016, (.55, 0, 0), 0) for i in range(6)]
    o += [lathe([(.098, 0), (.102, .012), (.092, .03), (.055, .036), (.05, .03), (0, .03)], 'metal', 28, (.15, .50, .04), (0, 0, -pi / 2)), lathe([(.085, 0), (.088, .012), (.078, .026), (0, .032)], 'metal', 26, (-.15, .51, -.05), (0, 0, pi / 2))] + [cyl(.006, .012, 'steel', 6, (.166, .50 + .092 * cos(a), .04 + .092 * sin(a)), (0, 0, pi / 2), 0) for a in np.linspace(0, 2 * pi, 8, endpoint=False)]
    # swingarm, chain, shock, pegs
    o += lr(lambda x: [tube(curve([(x * .12, .53, .22), (x * .145, .50, .42), (x * .15, .43, .66), (x * .15, .40, .90)], 6), lambda t: .062 - .022 * t, 'metal', 10, flat=.42, up=(1, 0, 0)), bx(.02, .05, .10, 'steel', x * .17, .40, .87, b=.008), cyl(.028, .02, 'steel', 10, (x * .185, .40, .86), (0, 0, pi / 2), .003), bx(.03, .10, .16, 'polymer', x * .175, .56, .27, (.2, 0, 0), .01), rod((x * .18, .52, .27), (x * .29, .52, .29), .013, 'steel', 8), bx(.008, .018, .13, 'steel', x * .215, .50, .17, (.15, 0, 0), .004)])
    o += [lathe([(.026, 0), (.026, .26)], 'steel', 10, (0, .55, .30), (.35, 0, 0)), tube([(.036 * cos(a), .58 + .009 * a, .305 + .036 * sin(a) + .0032 * a) for a in np.linspace(0, 6 * 2 * pi * .66, 60)], .0065, 'gold', 5), bx(.02, .010, .56, 'dark', -.098, .52, .53, (.10, 0, 0), .002), bx(.02, .010, .56, 'dark', -.098, .345, .56, (-.03, 0, 0), .002), extrude([(.27 * 1.62 * cos(a) * q, .27 * 1.62 * sin(a) * q) for q, A in ((1, np.linspace(.5, 1.9, 12)), (.965, np.linspace(1.9, .5, 12))) for a in A][::-1], .19, 'polymer', (0, .40, .86), (0, pi / 2, 0), 0)]
    # headers under the engine
    o += [tube(curve([(-.09 + i * .06, .74, -.36), (-.09 + i * .06, .60, -.47), (-.07 + i * .045, .40, -.42), (-.03 + i * .02, .30, -.25), (0, .275, .02)], 6), .019, 'steel', 8) for i in range(4)]
    # cockpit
    o += [bx(.17, .10, .015, 'polymer', 0, 1.135, -.70, (-.55, 0, 0), .008), bx(.145, .078, .004, 'glow', 0, 1.143, -.693, (-.55, 0, 0), .002)]
    return o
reg('bike_body', bike_body(), angle=36, dist=.22, floor=.3)
ax = Vector((0, 1.13 - .385, -.575 + .88)).normalized(); f0 = Vector(FA)
def al(d, x=0.): p = f0 + ax * d; return (x, p.y, p.z + .0)
reg('bike_fork', lr(lambda x: [rod(al(-.02, x * .115), al(.36, x * .115), .021, 'steel', 14), rod(al(.34, x * .115), al(.86, x * .115), .031, 'gold', 16), rod(al(.335, x * .115), al(.36, x * .115), .034, 'polymer', 16), rod(al(.855, x * .115), al(.875, x * .115), .022, 'red', 12), bx(.035, .10, .07, 'polymer', x * .112, .395, -.875, (.39, 0, 0), .012, 2),
        rod(al(.80, x * .12), tuple(Vector(al(.80, x * .36)) + Vector((0, -.045, .05))), .0125, 'polymer', 10), rod(tuple(Vector(al(.80, x * .25)) + Vector((0, -.025, .027))), tuple(Vector(al(.80, x * .37)) + Vector((0, -.047, .052))), .019, 'rubber', 10), tube(curve([al(.82, x * .17), tuple(Vector(al(.80, x * .24)) + Vector((0, -.005, -.075))), tuple(Vector(al(.80, x * .36)) + Vector((0, -.035, -.045)))], 5), .006, 'steel', 6), bx(.04, .04, .05, 'dark', x * .18, *al(.86)[1:], b=.01),
        extrude([(-.05, -.032), (.04, -.04), (.055, .02), (-.03, .04)], .045, 'red', (x * .098, .475, -.755), (0, -pi / 2, 0), .008)]), bx(.30, .035, .075, 'polymer', *al(.79), rot=(.39, 0, 0), b=.012), bx(.29, .035, .07, 'polymer', *al(.55), rot=(.39, 0, 0), b=.012), rod((-.13, .385, -.88), (.13, .385, -.88), .012, 'steel', 10),
    loft([[(.075 * sin(b) * 1.0, (.405 + .035 * cos(b)) * cos(a) + .385, (.405 + .035 * cos(b)) * sin(a) - .88) for b in np.linspace(-pi / 2, pi / 2, 11)] for a in np.linspace(-.62, 1.05, 18)], 'main', caps=False, closed=False), lr(lambda x: bx(.012, .10, .14, 'main', x * .082, .66, -.76, (.5, 0, 0), .004)), cap=5200, lo=.3, dist=.12)
def btyre(r, w, ri): 
    k = [(ri, -w * .40), (ri + .015, -w * .46)] + [(r - (1 - cos(a)) * w * .40, w * .5 * sin(a)) for a in np.linspace(-1.42, 1.42, 13)] + [(ri + .015, w * .46), (ri, w * .40)]
    return [at(lathe(k, 'rubber', 44), rot=(0, 0, -pi / 2))]
def bwheel(r, w, rear):
    ri = r - .105; s = []
    for x in S2: s += spin(lambda: [arm(.045, .15, .034, .024, .022, x * .012 + .011, x * .006 + .011), arm(.135, ri - .01, .02, .018, .02, x * .006 + .011, x * (w * .3) + .011, twist=.028), arm(.135, ri - .01, .02, .018, .02, x * .006 + .011, x * (w * .3) + .011, twist=-.028)], 5) if x > 0 or not rear else []
    d = [disc(.205, x) for x in ((-.082, .082) if not rear else ())]
    if rear: d = [disc(.135, .10), at(lathe([(.09, -.004), (.125, -.004), (.125, .004), (.09, .004), (.09, -.004)], 'gold', 40), (-.098, 0, 0), (0, 0, -pi / 2))] + [bx(.007, .012, .010, 'gold', -.098, .128 * cos(a), .128 * sin(a), (a, 0, 0), 0) for a in np.linspace(0, 2 * pi, 32, endpoint=False)] + spin(lambda: arm(.03, .10, .02, .02, .008, -.092, -.092, 'gold', b=0), 5)
    return [btyre(r, w, ri), at(lathe([(ri + .004, -w * .42), (ri - .016, -w * .36), (ri - .026, 0), (ri - .016, w * .36), (ri + .004, w * .42), (ri + .01, w * .36), (ri - .006, 0), (ri + .01, -w * .36), (ri + .004, -w * .42)], 'metal', 44), rot=(0, 0, -pi / 2)), s, d, cyl(.045, w * .9, 'metal', 20, rot=(0, 0, pi / 2), b=.006), at(lathe([(ri + .012, w * .43), (ri + .018, w * .45), (ri + .014, w * .455)], 'accent', 44), rot=(0, 0, -pi / 2)), at(lathe([(ri + .012, w * .43), (ri + .018, w * .45), (ri + .014, w * .455)], 'accent', 44), rot=(0, 0, pi / 2))]
reg('bike_wheel_f', bwheel(.385, .155, False), cap=5200, lo=.22, dist=.12, floor=.3); reg('bike_wheel_r', bwheel(.40, .235, True), cap=5200, lo=.22, dist=.12, floor=.3)
can = lambda p, rot, l=.34, r=.055: at(join([lathe([(r * .6, 0), (r, .05), (r, l - .05), (r * .92, l), (r * .62, l + .004), (r * .60, l - .05), (0, l - .05)], 'steel', 20), lathe([(r + .003, .07), (r + .003, .10)], 'polymer', 20), lathe([(r + .003, l - .09), (r + .003, l - .055)], 'polymer', 20), bx(.004, .09, .05, 'accent', r + .001, l * .5, 0, b=0)]), p, rot)
reg('ex_side', tube(curve([(0, .275, .0), (.06, .28, .16), (.15, .33, .30), (.21, .42, .40)], 6), .028, 'steel', 10), can((.21, .42, .39), (1.18, 0, -.06)), rod((.17, .60, .36), (.215, .50, .56), .010, 'polymer', 6), cap=900)
reg('ex_under', tube(curve([(0, .275, .0), (.07, .30, .18), (.10, .55, .30), (.06, .88, .50), (.05, .99, .68)], 6), .024, 'steel', 10), can((.05, .99, .66), (1.28, 0, 0), .34, .044), can((-.05, .99, .66), (1.28, 0, 0), .34, .044), cap=1200)
reg('ex_twin', lr(lambda x: [tube(curve([(0, .275, .0), (x * .07, .28, .16), (x * .16, .33, .30), (x * .22, .42, .40)], 6), .026, 'steel', 10), can((x * .22, .42, .39), (1.2, 0, x * -.06), .32, .05), can((x * .235, .52, .42), (1.2, 0, x * -.06), .28, .038)]), cap=1900)

# ============================================================================ people on board: leather suit and helmet
def helmet(c, rot, k=1.):
    h = ball(.150, 'main', n=26, scale=(.93, 1.02, 1.12)); cut(h, bx(.40, .115, .20, 'dark', 0, .012, -.165, b=.03))
    v = [[(.143 * sin(a) * r, y, -.171 * cos(a) * r) for a in np.linspace(-1.12, 1.12, 15)] for y, r in ((-.052, .965), (-.02, 1.0), (.03, .992), (.066, .955))]
    o = [h, fix_out(skin(v, 'polymer')), bx(.12, .045, .08, 'dark', 0, -.095, -.125, b=.02, seg=2), bx(.05, .016, .24, 'accent', 0, .148, .02, (.08, 0, 0), .006), bx(.10, .03, .11, 'main', 0, .10, .15, (-.35, 0, 0), .012)] + lr(lambda x: [cyl(.018, .012, 'steel', 12, (x * .141, .012, -.045), (0, 0, pi / 2), .002), bx(.004, .03, .16, 'accent', x * .137, -.055, .03, (0, 0, x * .3), 0)])
    return [at(q, c, rot, k) for q in flat(o)]
def suit(spine, arms, legs_, k=1.):
    """spine points hip->neck, limbs as joint lists; merged into one skin"""
    b = [tube(curve(spine, 6), lambda t: k * (.135 + .035 * sin(pi * min(1, t * 1.15)) - .05 * max(0, t - .8) * 5 * .6), 'dark', 14, flat=.82, up=(1, 0, 0))]
    for j, r in arms: b += [tube(curve(j, 6), lambda t, r=r: k * (r[0] + (r[1] - r[0]) * t + .008 * sin(pi * 3 * t)), 'dark', 10), ball(k * r[0] * 1.32, 'dark', j[0], 10)]
    for j, r in legs_: b += [tube(curve(j, 6), lambda t, r=r: k * (r[0] + (r[1] - r[0]) * t + .010 * sin(pi * 2 * t)), 'dark', 12), ball(k * r[0] * 1.1, 'dark', j[0], 10)]
    return melt(b, 'dark', .011, 5, 3200)
def dress(o, rule):
    for n in ('main', 'accent', 'polymer'): o.data.materials.append(mat(n))
    names = [m.name for m in o.data.materials]
    for p in o.data.polygons: c = Vector((p.center.x, p.center.z, -p.center.y)); p.material_index = names.index(rule(c))
    return o
#   on the bike, tucked in
sp = [(0, 1.10, .40), (0, 1.22, .34), (0, 1.33, .16), (0, 1.385, -.06), (0, 1.39, -.20), (0, 1.40, -.28)]
arms = [([(x * .17, 1.35, -.15), (x * .29, 1.21, -.22), (x * .325, 1.09, -.31), (x * .315, 1.045, -.535)], (.056, .036)) for x in S2]; lg = [([(x * .10, 1.09, .35), (x * .21, 1.0, .12), (x * .255, .93, -.08), (x * .235, .78, .10), (x * .22, .60, .30)], (.092, .052)) for x in S2]
s = suit(sp, arms, lg)
def r1(c):
    x = abs(c.x)
    if c.y > 1.24 and x < .055: return 'accent' if x > .038 else 'main'
    if c.y > 1.31 and x > .10 or (c.z < -.02 and .86 < c.y < 1.02 and x > .2): return 'main'
    return 'dark'
reg('rider', dress(s, r1), loft([sec(z, 0, y, rx, ry, 12) for z, y, rx, ry in ((-.20, 1.43, .03, .02), (-.08, 1.475, .075, .05), (.07, 1.44, .075, .045), (.20, 1.35, .03, .02))], 'main'),
    lr(lambda x: [box(.075, .055, .10, 'polymer', (x * .315, 1.05, -.56), (.3, 0, 0), .022, 2), box(.085, .11, .26, 'polymer', (x * .235, .545, .27), (.28, 0, 0), .035, 2), box(.08, .24, .10, 'polymer', (x * .228, .665, .24), (.55, 0, 0), .035, 2), box(.03, .09, .10, 'accent', (x * .322, .93, -.10), (.3, 0, x * -.1), .012, 2)]), cap=6200, angle=48, lo=.3, dist=.18)
reg('rider_helmet', helmet((0, 1.475, -.385), (.12, 0, 0)), cap=2400, angle=48, lo=.3, dist=.12)
#   in the car (left seat), hands on the wheel
X = -.33; sp = [(X, .58, .18), (X, .74, .24), (X, .90, .27), (X, .99, .25), (X, 1.02, .23)]
s = suit(sp, [([(X + x * .17, .93, .24), (X + x * .25, .78, .10), (X + x * .20, .80, -.12), (X + x * .145, .88, -.34)], (.052, .034)) for x in S2], [([(X + x * .09, .58, .14), (X + x * .13, .66, -.16), (X + x * .11, .50, -.42)], (.082, .05)) for x in S2], .95)
reg('driver', dress(s, lambda c: 'main' if abs(c.x - X) > .11 and c.y > .86 else 'accent' if abs(abs(c.x - X) - .06) < .02 and c.y > .6 and c.z > .1 else 'dark') , lr(lambda x: box(.06, .06, .08, 'polymer', (X + x * .145, .885, -.37), (.3, 0, 0), .02, 2)), cap=3800, angle=48, lo=.3, dist=.18)
reg('driver_helmet', helmet((X, 1.055, .20), (.0, 0, 0), .84), cap=1800, angle=48, lo=.3, dist=.12)

if '--sheet' in sys.argv:
    out = sys.argv[sys.argv.index('--sheet') + 1]; only = sys.argv[sys.argv.index('--sheet') + 2:]
    sets = {'car': [('car_body', 0, 0, 0), ('aero_gt', 0, 0, 0), ('driver', 0, 0, 0), ('driver_helmet', 0, 0, 0)] + [('whl_y_split', x * .885, .44, z) for x in S2 for z in (-1.42, 1.36)], 'bike': [('bike_body', 0, 0, 0), ('bike_fork', 0, 0, 0), ('bike_wheel_f', *FA), ('bike_wheel_r', *RA), ('ex_side', 0, 0, 0)], 'ride': [('bike_body', 0, 0, 0), ('bike_fork', 0, 0, 0), ('bike_wheel_f', *FA), ('bike_wheel_r', *RA), ('ex_twin', 0, 0, 0), ('rider', 0, 0, 0), ('rider_helmet', 0, 0, 0)], 'whl': [('whl_' + k, .2 + (i % 3) * .001, .5 + .95 * (i // 3), -1 + .98 * (i % 3)) for i, k in enumerate(STY)]}
    cams = {'car': [((-4.2, 1.7, -5.2), (0, .55, 0), 38), ((4.4, 2.1, 5.0), (0, .55, 0), 38)], 'bike': [((-3.4, 1.0, -.6), (0, .72, 0), 38), ((2.4, 1.6, -2.6), (0, .7, 0), 38)], 'ride': [((3.2, 1.3, 1.6), (0, .85, 0), 38), ((-2.2, 1.5, -2.8), (0, .85, 0), 38)], 'whl': [((6, 1.2, 0), (0, .98, 0), 28)]}
    for o in P.values(): o.hide_render = True
    lo = '--lo' in only; only = [x for x in only if x != '--lo']
    for k in (only or sets):
        tmp = []
        for n, x, y, z in sets[k]: c = dup(P[n + ('_lo' if lo else '')]); at(c, (x, y, z), (0, 0, 0), (-1, 1, 1) if n.startswith('whl') and x < 0 else 1); c.hide_render = False; tmp.append(c)
        g = bx(30, .02, 30, 'skin', 0, -.011, 0, b=0)
        for i, (c, l, f) in enumerate(cams[k]): shot('%s_%s%d.png' % (out, k, i), c, l, f, (900, 560), 8)
        for c in tmp + [g]: bpy.data.objects.remove(c)
else: export('vehicles.glb', list(P.values()), uv=False)
for n, o in P.items(): print(n, ntris(o), end=' | ')
