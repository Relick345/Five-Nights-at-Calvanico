"""Player characters: body, faces, hair, clothes, trousers, shoes -> models/people.glb
Every mesh is skinned to the 11 joints the game animates. `x_lo` is the light version."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from human import *
import random
FAST = '--fast' in sys.argv; ONLY = [a for a in sys.argv[1:] if not a.startswith('--') and not a.endswith('.py')]
reset()
for n, c, r, m in (('skin', 0xd9a585, .52, 0), ('hair', 0x2a1c14, .7, 0), ('eyew', 0xf2f0ec, .2, 0), ('iris', 0x5a3a20, .15, 0), ('pupil', 0x050506, .1, 0), ('main', 0x2f4f86, .82, 0), ('accent', 0xf0b429, .7, 0),
                   ('dark', 0x1b1d23, .7, 0), ('metal', 0x9aa3ad, .35, .9), ('gold', 0xd9a520, .3, .95), ('white', 0xe9ebee, .75, 0), ('red', 0xb3202a, .6, 0), ('pants', 0x232733, .85, 0), ('pants2', 0x40485a, .8, 0),
                   ('shoe', 0x20242c, .6, 0), ('shoe2', 0x5b6472, .6, 0), ('sole', 0xd8d8d4, .8, 0), ('glow', 0x22d3ee, .4, 0), ('glass', 0x101820, .08, .3)): mat(n, c, r, m, 1.5 if n == 'glow' else 0)

H = Human({'macrodetails/caucasian-male-young': 1, 'macrodetails/universal-male-young-averagemuscle-averageweight': .45, 'macrodetails/universal-male-young-maxmuscle-averageweight': .55, 'torso/torso-vshape-incr': .1}, head=1.13)
def graft(targets, w0='macrodetails/universal-male-young-averagemuscle-averageweight', w1='macrodetails/universal-male-young-maxmuscle-averageweight'):
    X = Human({**targets, w0: .45, w1: .55}, head=1.13); w = np.clip(H.W[:, 2:3], 0, 1)
    X.V = H.V * (1 - w) + (X.V - X.J['head'] + H.J['head']) * w; X.J = H.J; return X
J = H.J; V = H.V; PARTS = {}
WAIST, NECK = 1.165, 1.655
arm_w = H.W[:, 3:7].sum(1)

def tree(objs, who=None):
    """who: 'torso', 'armL', 'legR'... keeps rays meant for one limb from hitting its neighbour"""
    v, f = [], []; ai = {j for j, n in enumerate(JOINTS) if n.startswith('arm')}
    for o in objs:
        b = len(v); v += [(c.co.x, c.co.z, -c.co.y) for c in o.data.vertices]; ok = None
        if who and len(o.vertex_groups):
            aw = [sum(g.weight for g in c.groups if g.group in ai) for c in o.data.vertices]; sx = 1 if who[-1] == 'R' else -1
            ok = [(a < .55) if who == 'torso' else (a > .3 and c.co.x * sx > 0) if who[:3] == 'arm' else (a < .5 and c.co.x * sx > -.004) for a, c in zip(aw, o.data.vertices)]
        for p in o.data.polygons:
            if ok is None or all(ok[i] for i in p.vertices): f.append([b + i for i in p.vertices])
    return BVHTree.FromPolygons(v, f)

def orient(o, inside):
    """open pieces: make the faces look away from the axis they wrap"""
    s_ = 0.
    for p in o.data.polygons:
        c = p.center; g = (c.x, c.z, -c.y); i = inside(g[1]); s_ += (p.normal.x * (g[0] - i[0]) - p.normal.y * (g[2] - i[1])) * p.area
    if s_ < 0: o.data.flip_normals()
    return o

class Fit:
    """wrap things around a body part: angle a (0 = front, + = game right) and height y"""
    def __init__(s, objs, axis): s.t = tree(objs) if isinstance(objs, list) else objs; s.ax = axis; s.hang = -9
    def p(s, a, y, off=0.):
        if y < s.hang: q = s.p(a, s.hang, off); k = s.hang - y; return (q[0] * (1 + k * .15), y, q[2] + min(.045, k * 1.1) + k * .05)
        d = Vector((sin(a), 0, cos(a)))
        for dy in (0, .015, -.015, .03, -.03, .05, -.05):
            cx, cz = s.ax(y + dy); o = Vector((cx, y + dy, cz)); h = s.t.ray_cast(o + d * .6, -d, .62)
            if h[0] is not None: h = (h[0] - Vector((0, dy, 0)),); break
        if h[0] is None: return tuple(o + d * (.08 + off))
        return tuple(h[0] + d * off)
    def ring(s, y, off, n=28, tilt=0.): return [s.p(2 * pi * i / n, y + tilt * cos(2 * pi * i / n), off) for i in range(n)]
    def patch(s, m, a, y, off=.004, th=.006, nu=8, nv=6, round_=.0, shape=None, b=.0):
        """a,y: (lo, hi) ranges; shape(u,v)->(u,v) with u,v in -1..1 to change the outline"""
        F, B = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu * 2 - 1, j / nv * 2 - 1
                if round_: k = 1 - round_ * (1 - math.sqrt(max(0, 1 - abs(v) ** 4))); q = 1 - round_ * (1 - math.sqrt(max(0, 1 - abs(u) ** 4))); u, v = u * k, v * q
                if shape: u, v = shape(u, v)
                an, yy = (a[0] + a[1]) / 2 + u * (a[1] - a[0]) / 2, (y[0] + y[1]) / 2 + v * (y[1] - y[0]) / 2
                F.append(s.p(an, yy, off + th)); B.append(s.p(an, yy, off - .003))
        n = len(F); w = nu + 1; f = []
        for j in range(nv):
            for i in range(nu): q = (j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i); f += [q]
        rim = [i for i in range(nu)] + [nu + j * w for j in range(nv)] + [nv * w + nu - i for i in range(nu)] + [(nv - j) * w for j in range(nv)]
        for x, z in zip(rim, rim[1:] + rim[:1]): f.append((x, x + n, z + n, z))
        o = orient(mesh('patch', F + B, f, m), s.ax); return bev(o, b, 2) if b else o
    def band(s, m, y, h, off=.004, th=.006, n=36, tilt=0.):
        L = [s.ring(y - h / 2, off - .004, n, tilt), s.ring(y - h / 2, off + th, n, tilt), s.ring(y + h / 2, off + th, n, tilt), s.ring(y + h / 2, off - .004, n, tilt)]
        return orient(loft(L, m, caps=False), s.ax)

def seg(a, b):
    return lambda y: tuple(np.array([a[0], a[2]]) + (np.array([b[0], b[2]]) - np.array([a[0], a[2]])) * np.clip((a[1] - y) / (a[1] - b[1]), -.3, 1.4))
def arm_axis(s):
    u, d = seg(J[f'arm{s}_sh'], J[f'arm{s}_el']), seg(J[f'arm{s}_el'], J[f'wrist{s}']); return lambda y: u(y) if y > J[f'arm{s}_el'][1] else d(y)
def leg_axis(s):
    u, d = seg(J[f'leg{s}_hip'], J[f'leg{s}_knee']), seg(J[f'leg{s}_knee'], J[f'ankle{s}']); return lambda y: u(y) if y > J[f'leg{s}_knee'][1] else d(y)
torso_axis = lambda y: (0., .0)

def clip(o, y, above=True, tilt=0., only=None):
    """cut with a horizontal (or tilted) plane and drop one side. only: 'arm' / 'body' / joint names"""
    def fn(bm):
        dl = bm.verts.layers.deform.active; ids = [j for j, n in enumerate(JOINTS) if (n.startswith('arm') if only == 'arm' else not n.startswith('arm'))]
        if only is None: geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        else:
            ok = {v for v in bm.verts if sum(v[dl].get(i, 0) for i in ids) > .55}; geom = [v for v in ok] + [e for e in bm.edges if all(v in ok for v in e.verts)] + [f for f in bm.faces if all(v in ok for v in f.verts)]
        n = Vector((0, tilt, 1)).normalized(); bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, y), plane_no=n if above else -n, clear_outer=False, clear_inner=True)
    _bmrun(o, fn); return o
def _bmrun(o, fn):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.layers.deform.verify(); fn(bm); bm.to_mesh(o.data); bm.free(); o.data.update()

def relax(o, it, f=.5):
    """smooth without shrinking the open edges"""
    g = o.vertex_groups.new(name='_in'); bm = bmesh.new(); bm.from_mesh(o.data); inner = [v.index for v in bm.verts if not v.is_boundary]; bm.free()
    g.add(inner, 1, 'REPLACE'); mod(o, 'SMOOTH', factor=f, iterations=it, vertex_group='_in'); o.vertex_groups.remove(o.vertex_groups['_in']); return o

def fold(p, seed, f=(9, 24, 9)): return noise.noise(Vector((p.x * f[0] + seed, p.y * f[1], p.z * f[2] + seed * .7)))

def cloth(keep, thick, m='main', it=4, wr=.004, seed=1., lv=1, puff=None, src='helper-tights'):
    o = H.part(src, keep, m); sub(o, lv); displace(o, lambda p, n: thick(p)); relax(o, it)
    ea, ka = J['armR_el'], J['legR_knee']
    def wrinkle(p, n):
        ax = abs(p.x); w = .35
        if ax > .175 and p.y > .9: d = (p.y - ea[1]) / .085; w = .5 + 1.5 * math.exp(-d * d) + .5 * math.exp(-((p.y - 1.0) / .05) ** 2)
        elif p.y < 1.0: d = (p.y - ka[1]) / .09; w = .45 + 1.3 * math.exp(-d * d) + 1.3 * math.exp(-((p.y - .16) / .07) ** 2) + .7 * math.exp(-((p.y - .95) / .07) ** 2)
        else: w = .5 + .9 * math.exp(-((p.y - 1.22) / .07) ** 2)
        a = fold(p, seed); r = (1 - abs(a) * 2.6) ** 2 if abs(a) < .38 else 0
        d = wr * w * (r - .35)
        return d + (puff(p) if puff else 0)
    if wr or puff: displace(o, wrinkle)
    return o

def hem(o, t=.012): return mod(o, 'SOLIDIFY', thickness=t, offset=-1, use_rim=True, use_rim_only=True)

def finish(name, objs, others=(), lo=.3, angle=42, uv=True, gain=1.05, keep=False, dist=.22):
    if ONLY and not any(name.startswith(x) for x in ONLY):
        for o in objs: bpy.data.objects.remove(o)
        return None
    for o in objs:
        if not len(o.vertex_groups): H.follow(o, legs=name.startswith(('legs_', 'belt', 'ankles', 'feet', 'socks')))
    o = join(objs, name)
    cap = next((c for k, c in (('top_royal', 8500), ('top_', 6200), ('legs_', 4600), ('shoe_', 4200), ('vest_', 4200), ('head_', 7200), ('hair_', 5200), ('arms', 4200), ('hands', 3200), ('feet', 2000)) if name.startswith(k)), 9999)
    reduce(o, cap); smooth(o, angle); ao(o, [x for x in others if x], n=10 if FAST else 30, gain=gain, keep=keep, dist=dist); PARTS[name] = o
    if lo:
        c = dup(o); c.name = c.data.name = name + '_lo'; n = ntris(c); reduce(c, max(120, int(n * lo))); c.data.validate(); smooth(c, 60); PARTS[c.name] = c
    print(name, ntris(o), flush=True); return o

def orient_out(o):
    if sum(p.normal.dot(p.center) for p in o.data.polygons) < 0: o.data.flip_normals()
    return o
def rigid(o, joint): return H.follow(o, joint)

# ---------------------------------------------------------------- faces
MASK = {}
def mask(n):
    if n not in MASK:
        im = bpy.data.images.load(f'{MH}/textures/mpfb_{n}.jpg'); a = np.empty(im.size[0] * im.size[1] * im.channels, np.float32); im.pixels.foreach_get(a); MASK[n] = a.reshape(im.size[1], im.size[0], im.channels)[..., 0]
    return MASK[n]

def face(name, HH, beard=0., liner=.5, brow=(.0048, .032), tone=(1, 1, 1), browc='hair'):
    ny = HH.J['head'][1]
    h = HH.part('body', lambda c: c[1] > ny - .075 and abs(c[0]) < .17 and c[1] > 1.55, 'skin', uv=True)
    eyes = [HH.V[sorted(HH.groups[g])] for g in ('helper-l-eye', 'helper-r-eye')]; C = [e.mean(0) for e in eyes]; R = [(e.max(0) - e.min(0)).max() / 2 for e in eyes]
    me = h.data; uv = np.zeros((len(me.vertices), 2)); l = me.uv_layers[0].data
    for lp in me.loops: uv[lp.vertex_index] = l[lp.index].uv
    smp = lambda m: mask(m)[np.clip((uv[:, 1] * mask(m).shape[0]).astype(int), 0, mask(m).shape[0] - 1), np.clip((uv[:, 0] * mask(m).shape[1]).astype(int), 0, mask(m).shape[1] - 1)]
    lips, ears = smp('lips'), smp('ears'); col = np.ones((len(me.vertices), 4)); P = np.array([(v.co.x, v.co.z, -v.co.y) for v in me.vertices])
    def mul(w, c): col[:, :3] *= 1 - w[:, None] * (1 - np.array(c))
    mid = (C[0] + C[1]) / 2; g = lambda c, s: np.exp(-(((P - c) / s) ** 2).sum(1))
    mul(np.ones(len(P)), tone); mul(np.clip(lips, 0, 1), (.8, .5, .5)); mul(np.clip(ears, 0, 1) * .5, (1, .8, .76))
    for s in (-1, 1): mul(g(mid + [s * .052, -.045, 0], (.03, .026, .06)) * .55, (1, .8, .76))
    mul(g(mid + [0, -.045, .03], (.02, .018, .05)) * .5, (1, .8, .77))
    for c, r in zip(C, R):
        d = np.linalg.norm(P - c, axis=1) - r; mul(np.clip(1 - d / .0035, 0, 1) * liner, (.25, .18, .16)); mul(g(c + [0, -.016, .01], (.022, .009, .04)) * .28, (.75, .66, .68))
    if beard:
        n = np.array([noise.noise(Vector(p * 260)) for p in P]); y0 = mid[1] - .062
        w = np.clip((y0 - P[:, 1]) / .02, 0, 1) * np.clip((P[:, 2] + .0) / .03, 0, 1) * np.clip((P[:, 1] - (mid[1] - .165)) / .02, 0, 1) * (1 - np.clip(lips * 1.4, 0, 1))
        w = np.maximum(w, g(mid + [0, -.069, .03], (.032, .008, .05))); mul(np.clip(w * beard * (1 + n * .5), 0, 1), (.42, .36, .34))
    att = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); att.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = att
    objs = [h]; T = tree([h]); fit = Fit(T, lambda y: (0., .02))
    for k, (c, r) in enumerate(zip(C, R)):
        yaw = .03 if c[0] > 0 else -.03; r *= .985
        def cap(a0, a1, m, rr, n=22, k_=3):
            pr = [(rr * sin(a0 + (a1 - a0) * i / k_), -rr * cos(a0 + (a1 - a0) * i / k_)) for i in range(k_ + 1)]; pr = [(0 if x < 1e-5 else x, y) for x, y in pr]
            v = lathe(pr, m, n); v = orient_out(v); return at(v, tuple(c), (-pi / 2, yaw, 0))
        objs += [rigid(x, 'head') for x in (cap(rad(27), rad(100), 'eyew', r, k_=6), cap(rad(12), rad(28), 'iris', r * 1.004, k_=2), cap(0, rad(13), 'pupil', r * 1.012, k_=2))]
        s = 1 if c[0] > 0 else -1; pts = []
        for i in range(9):
            t = i / 8; x = c[0] + s * (-.017 + .046 * t); y = c[1] + brow[1] * .72 + .0075 * sin(t * pi * .72) - .006 * t; h_ = T.ray_cast(Vector((x, y, .4)), Vector((0, 0, -1)))
            pts.append(tuple(h_[0] + Vector((0, 0, .001))) if h_[0] else (x, y, c[2]))
        objs.append(rigid(tube(pts, lambda t: brow[0] * (.62 + .75 * t) * (1 - t ** 4 * .8) , browc, 7, up=(0, 0, 1), flat=.38), 'head'))
    for o in objs[1:]: tint(o, lambda p, n: (1, 1, 1))
    r_ = finish(name, objs, lo=0, angle=60, uv=False, keep=True, gain=.75, dist=.09)
    if r_:
        a = r_.data.color_attributes['Color'].data; ey = {r_.data.materials.find(n) for n in ('eyew', 'iris', 'pupil')}
        for p in r_.data.polygons:
            if p.material_index in ey:
                for i in p.vertices: q = max(.72, a[i].color[0]); a[i].color = (q, q, q, 1)
        c = dup(r_); c.name = c.data.name = name + '_lo'; reduce(c, int(ntris(c) * .36)); smooth(c, 60); PARTS[c.name] = c
    return r_, C, T

F1 = face('head_a', H, beard=.0)
H2 = graft({'macrodetails/caucasian-male-young': .4, 'macrodetails/african-male-young': .6, 'head/head-square': .5})
face('head_b', H2, beard=.62)
H3 = graft({'macrodetails/caucasian-female-young': .75, 'macrodetails/asian-female-young': .25, 'head/head-oval': .4})
face('head_c', H3, liner=.85, brow=(.0034, .033))
HC, HT = F1[1], F1[2]; EYE = (HC[0] + HC[1]) / 2; print('EYE', EYE)

# ---------------------------------------------------------------- hair: overlapping locks laid on the scalp
CR = Vector((0, float(EYE[1]) + .035, float(EYE[2]) - .085))
def scalp(az, el, off=0.):
    d = Vector((sin(az) * cos(el), sin(el), cos(az) * cos(el))); h = HT.ray_cast(CR + d * .4, -d, .4); return (h[0] if h[0] else CR + d * .1) + d * off
def lock(az, el, daz, del_, ln, w, th, lift, curl_=0., tip=.15, k=6, n=7):
    pts = []
    for i in range(n):
        t = i / (n - 1); pts.append(tuple(scalp(az + daz * t * ln + curl_ * t * t, el + del_ * t * ln, lift[0] + (lift[1] - lift[0]) * t)))
    mid = Vector(pts[n // 2]) - CR
    return tube(pts, lambda t: w * (.55 + .9 * math.sin(min(1, t * 1.5 + .12) * pi / 2)) * (1 - (1 - tip) * max(0, (t - .45) / .55) ** 1.5), 'hair', k, up=tuple(mid.normalized()), flat=th / w)
def shell(line, off, m='hair'):
    """a close skull cap whose lower edge follows line(az) -> elevation"""
    v, f = [], []; nu, nv = 36, 12
    for j in range(nv + 1):
        for i in range(nu):
            az = 2 * pi * i / nu - pi; lo = line(abs(az)); el = lo + (pi / 2 - lo) * j / nv; q = min(1, j / 2.5); v.append(tuple(scalp(az, min(el, pi / 2 - 1e-3), off * q - .002 * (1 - q))))
    for j in range(nv):
        for i in range(nu): f.append((j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i))
    return fix(mesh('shell', v, f, m))
def interp(xs, ys): return lambda a: float(np.interp(a, xs, ys))
LINE = interp([0, .55, .95, 1.15, 1.45, 1.75, 2.1, pi], [.62, .60, .42, .05, .12, -.25, -.62, -.72])
def hair_short(flat=False):
    R = random.Random(4); O = [shell(LINE, .010)]
    for row, (el, n, w) in enumerate(((.60, 15, .017), (.80, 15, .018), (1.02, 13, .019), (1.25, 9, .020))):
        for i in range(n):
            az = (i / (n - 1) * 2 - 1) * (1.15 if row < 3 else 1.6) + R.uniform(-.05, .05)
            O.append(lock(az, el + R.uniform(-.03, .03), .75 + R.uniform(-.2, .2), .30 + R.uniform(-.1, .2), .55, w, .008, (.006, .017 + R.uniform(0, .010) + (.010 if row == 0 and az < .3 else 0))))
    for i in range(18):
        az = 1.25 + i / 17 * (2 * pi - 2.5); O.append(lock(az, .35 + R.uniform(-.1, .1), .05, -.6, .9, .02, .006, (.006, .008), tip=.3))
    for i in range(14):
        az = 1.5 + i / 13 * (2 * pi - 3); O.append(lock(az, 1.0 + R.uniform(-.1, .1), .1, -.65, .8, .023, .007, (.009, .011), tip=.3))
    return O
def hair_long():
    R = random.Random(9); O = [shell(LINE, .012)]
    for i in range(26):
        t = i / 25; az = .35 + t * (2 * pi - .7); s = 1 if az < pi else -1; a = [scalp(az * .92 + .13, 1.15, .012), scalp(az, .75, .022), scalp(az, .25, .024)]
        d = Vector((sin(az), 0, cos(az))); fr = max(0, 1 - abs(abs(az - pi) - 2.4) / .6)
        if min(az, 2 * pi - az) < .75: a = [scalp(az * .5, 1.05, .012), scalp(az + s * .2, .72, .024), scalp(az + s * .62, .35, .026)]; d = Vector((s * .93, 0, .3))
        b = CR + d * (.112 + R.uniform(0, .012)); a += [Vector((b.x, CR.y - .10, b.z * .9)), Vector((b.x * 1.03, CR.y - .19 + R.uniform(-.01, .01), min(b.z, .06) * .95 - .008)), Vector((b.x * .86, CR.y - .25 + R.uniform(-.02, .02), min(b.z, .05) * .9))]
        O.append(tube(curve([tuple(p) for p in a], 3), lambda t: .021 * (.6 + .7 * sin(min(1, t * 1.6) * pi / 2)) * (1 - max(0, t - .6) ** 1.6 * 2.4), 'hair', 6, up=tuple(d), flat=.42))
    return O
def hair_bun():
    R = random.Random(3); O = [shell(LINE, .011)]; back = CR + Vector((0, .05, -.125))
    for i in range(26):
        az = i / 26 * 2 * pi; e = LINE(abs(az if az < pi else az - 2 * pi)) + .08; s0 = scalp(az, e, .008); mid = scalp(az + (pi - az) * .45, min(1.2, e + .45), .016); O.append(tube(curve([tuple(s0), tuple(mid), tuple(back)], 4), lambda t: .017 * (1 - .4 * t), 'hair', 6, up=tuple((mid - CR).normalized()), flat=.4))
    for k in range(7): O.append(torus(.026, .015, 'hair', tuple(back + Vector((0, .0, -.012))), (R.uniform(-1, 1), R.uniform(0, 3), R.uniform(-1, 1)), 14, 6))
    return O
def hair_curls():
    R = random.Random(12); O = [shell(LINE, .014)]
    for i in range(120):
        el = math.asin(R.uniform(-.35, 1)); az = R.uniform(-pi, pi)
        if el < LINE(abs(az)) + .06: continue
        p = scalp(az, el, .016 + R.uniform(0, .008)); r = R.uniform(.012, .017); O.append(torus(r, r * .52, 'hair', tuple(p), (R.uniform(0, 3), R.uniform(0, 3), R.uniform(0, 3)), 10, 5))
    return O
def hair(name, O, lo=.3):
    for o in O: rigid(o, 'head')
    o = join(O, name); 
    finish(name, [o], [], lo=lo, angle=75, uv=False, gain=1.15, dist=.05)
hair('hair_short', hair_short()); hair('hair_long', hair_long()); hair('hair_bun', hair_bun()); hair('hair_curls', hair_curls(), .22)
b = shell(LINE, .004); hair('hair_buzz', [b], 0)     # fits under every hat
R_ = random.Random(2); bd = []
for i in range(44):
    az = (i % 22 / 21 * 2 - 1) * 1.12; el = -.62 - .2 * (i // 22) - .12 * cos(az * 1.4); d = Vector((sin(az) * cos(el), sin(el), cos(az) * cos(el))); c = CR + Vector((0, -.02, .0)); h = HT.ray_cast(c + d * .4, -d, .4)
    if h[0] is None: continue
    p = h[0]; bd.append(tube([tuple(p - d * .004), tuple(p + d * .006 + Vector((0, -.012, 0))), tuple(p + d * .006 + Vector((0, -.032 - R_.uniform(0, .01), -.002)))], [.012, .013, .003], 'hair', 6, up=tuple(d), flat=.5))
hair('beard', bd)

if '--faces' in sys.argv: exec(open(sys.argv[sys.argv.index('--shot') + 1]).read()); sys.exit()
# ---------------------------------------------------------------- skin of arms and legs
sel = lambda ylo, yhi: (lambda c: abs(c[0]) > .185 and ylo < c[1] < yhi)
arms = H.part('body', lambda c: abs(c[0]) > .17 and c[1] < 1.47 and np.linalg.norm(c[[0, 2]] - np.array(arm_axis('R' if c[0] > 0 else 'L')(c[1]))) < .13 and c[1] > .72, 'skin')
hands = H.part('body', lambda c: abs(c[0]) > .19 and .72 < c[1] < J['wristR'][1] + .035 and np.linalg.norm(c[[0, 2]] - np.array(arm_axis('R' if c[0] > 0 else 'L')(c[1]))) < .15, 'skin')
shins = H.part('body', lambda c: c[1] < .62 and abs(c[0]) < .3, 'skin')
_t = H.part('helper-tights', lambda c: True, 'skin'); BODY = tree([_t], 'torso'); body_col = bpy.context.view_layer.objects.active
Bt = [o for o in bpy.data.objects if o.name.startswith('p.') or o.name == 'p'][-1]

# ---------------------------------------------------------------- tops
notarm = lambda c: True
def neckline(o, neck):
    """open the garment on an oval around the neck and settle its edge on that oval"""
    rx, rz = .074 + (1.655 - neck) * .5, .082 + (1.655 - neck) * .5
    def fn(bm):
        ins = lambda v: (v.co.x / rx) ** 2 + ((-v.co.y - NZ) / rz) ** 2 < 1 and v.co.z > 1.5 or (-v.co.y > .105 and v.co.z > 1.635)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(ins(v) for v in f.verts) or min(v.co.z for v in f.verts) > 1.69], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        for v in bm.verts:
            if v.is_boundary and v.co.z > 1.5:
                a = math.atan2(v.co.x / rx, (-v.co.y - NZ) / rz); v.co.x = sin(a) * rx; v.co.y = -(cos(a) * rz + NZ); v.co.z = v.co.z * .3 + .7 * (neck - .012 - .026 * cos(a))
        near = [v for v in bm.verts if not v.is_boundary and v.co.z > 1.5 and (v.co.x / rx) ** 2 + ((-v.co.y - NZ) / rz) ** 2 < 2.4]
        for _ in range(4): bmesh.ops.smooth_vert(bm, verts=near, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    _bmrun(o, fn)
def top(thick=.012, sleeve=None, bottom=1.12, neck=NECK, m='main', it=5, wr=.004, seed=1., puff=None, cuff=0):
    """shirt block. sleeve: None long, or height where the short sleeve ends, or 'none'"""
    t = thick if callable(thick) else (lambda p: thick)
    o = cloth(lambda c: c[1] < neck + .06 and abs(c[0]) < .5 and c[1] > (bottom - .06 if abs(c[0]) < .185 + .02 * (c[1] < 1.15) else J['wristR'][1] - .02), t, m, it, wr, seed, puff=puff, src='body')
    neckline(o, neck); clip(o, bottom, True, only='body')
    if sleeve == 'none': clip(o, J['armR_sh'][1] + .0, True, only='arm')
    elif sleeve: clip(o, sleeve, True, only='arm')
    else: clip(o, J['wristR'][1] + .012 + cuff, True, only='arm')
    return o
def fits(o): return Fit(tree([o], 'torso'), torso_axis), Fit(tree([o], 'armR'), arm_axis('R')), Fit(tree([o], 'armL'), arm_axis('L')), o
def neck_ring(y, off, n=32, tilt=.0, z=-.012): return [tuple(Vector((sin(a) * (NR[0] + off), y + tilt * cos(a), cos(a) * (NR[1] + off) + NZ))) for a in (2 * pi * i / n for i in range(n))]
_b = BODY_N = None
NR, NZ = (.0655, .072), .036
def collar(m='main', h=.045, spread=.02, off=.010, y=NECK - .008, tilt=-.028, open_=.35, th=.004):
    """shirt collar: stand + fall, open at the front"""
    n = 30; rows = []
    for y_, o_ in ((y - .006, off), (y + h * .72, off - .001), (y + h * .80, off + .004), (y + h * .1, off + spread), (y + h * .1 - .003, off + spread - th), (y + h * .62, off + .002)):
        row = []
        for i in range(n + 1):
            a = open_ + (2 * pi - 2 * open_) * i / n; f = min(1, min(i, n - i) / 4); drop = -.022 * (1 - f) if o_ >= off + spread - th - 1e-6 and y_ < y + h * .3 else 0
            row.append((sin(a) * (NR[0] + o_), y_ + tilt * cos(a) + drop, cos(a) * (NR[1] + o_) + NZ + (.012 * (1 - f) if drop else 0)))
        rows.append(row)
    o = loft(rows, m, caps=False, closed=False); return mod(o, 'SOLIDIFY', thickness=.002, offset=0)
def stand(m, h=.04, off=.014, y=NECK - .012, tilt=-.026, th=.008, open_=0.):
    n = 32; prof = ((y, off - .006), (y, off + th), (y + h, off + th * .7), (y + h + .003, off), (y + h * .4, off - .004))
    return loft([neck_ring(a, b, n, tilt) for a, b in prof], m, caps=False)
def buttons(fit, ys, a=0., m='metal', r=.0055, off=.003):
    out = []
    for y in ys:
        p = Vector(fit.p(a, y, off)); q = Vector(fit.p(a, y + .01, off)); out.append(cyl(r, .003, m, 12, tuple(p), (pi / 2 - math.atan2(p.z - q.z, .01) * 0, a, 0), .001))
    return out
def cuffs(o, fl, fr, m, y=None, h=.04, off=.002, th=.006): 
    y = y or J['wristR'][1] + .055; return [fl.band(m, y, h, off, th, 20), fr.band(m, y, h, off, th, 20)]
def patchbox(fit, a, y, sx, sy, sz, m, b=.004, off=0.):
    p = Vector(fit.p(a, y, off)); return box(sx, sy, sz, m, tuple(p + Vector((sin(a), 0, cos(a))) * sz * .4), (0, a, 0), b)

_n = H.part('body', lambda c: 1.55 < c[1] < 1.80 and abs(c[0]) < .16, 'skin'); NT = Fit(tree([_n]), lambda y: (0., .0))
for y in (1.62, 1.64, 1.66, 1.68, 1.70): print('neck', y, [round(math.hypot(*[NT.p(a, y)[i] for i in (0, 2)]), 3) for a in (0, pi / 4, pi / 2, 3 * pi / 4, pi)])
U = top(.013, sleeve=1.345, seed=2., bottom=1.155); ft, fr, fl, ut = fits(U)
sh = [hem(U), collar(), ft.patch('main', (-.09, .09), (1.17, 1.61), .001, .003, 4, 14)] + buttons(ft, [1.22, 1.30, 1.38, 1.46, 1.54, 1.60], m='white', off=.004)
for s in (-1, 1):
    sh += [ft.patch('main', tuple(sorted((s * .30, s * .82))), (1.36, 1.45), .001, .003, 6, 5, .1), ft.patch('main', tuple(sorted((s * .28, s * .84))), (1.435, 1.462), .003, .004, 6, 2)] + buttons(ft, [1.443], s * .56, 'metal', off=.007)
    f = fr if s > 0 else fl; sh += [f.patch('accent', (s * pi / 2 - .5, s * pi / 2 + .5), (1.40, 1.47), .001, .002, 6, 6, .35), f.band('main', 1.353, .018, .001, .003, 24)]
    a = J['armR_sh']; sh.append(tube(curve([ft.p(s*1.2,1.645,.0), ft.p(s*1.45,1.615,.0), ft.p(s*1.5,1.58,.0)], 4), .017, 'main', 8, up=(0, 1, 0), flat=.28)); sh.append(ball(.006, 'gold', ft.p(s * 1.25, 1.64, .004), 10))
finish('top_uniform', sh, [arms])
L = top(.013, seed=3., cuff=.01, bottom=1.155); ft, fr, fl, lt = fits(L)
finish('top_long', [hem(L), collar(), ft.patch('main', (-.09, .09), (1.17, 1.61), .001, .003, 4, 14)] + buttons(ft, [1.22, 1.30, 1.38, 1.46, 1.54, 1.60], m='white', off=.004) + cuffs(L, fl, fr, 'main', h=.05), [hands])

# belt + trousers block give the shirts something to tuck into
belt_fit = Fit(BODY, torso_axis)

def hoodie():
    lo = lambda p: .020 + .012 * max(0, 1 - abs(p.y - 1.17) / .1)
    o = top(lo, bottom=1.03, neck=NECK - .012, it=8, wr=.0065, seed=5., cuff=.03); ft, fr, fl, t = fits(o); O = [hem(o)]
    O += [fl.band('main', J['wristR'][1] + .035, .055, -.004, .006, 22), fr.band('main', J['wristR'][1] + .035, .055, -.004, .006, 22), ft.band('main', 1.045, .05, -.008, .006, 40)]
    O.append(ft.patch('main', (-.72, .72), (1.09, 1.23), .001, .007, 12, 7, 0, lambda u, v: (u * (1 - .28 * max(0, v)), v)))
    # hood resting on the shoulders
    rows = []
    for k, (y, off, z, dr) in enumerate(((1.630, .014, 0, .0), (1.650, .040, -.01, .0), (1.690, .054, -.025, .02), (1.705, .040, -.03, .035), (1.690, .016, -.015, .03), (1.655, .004, 0, .0))):
        row = []
        for i in range(31):
            a = .30 + (2 * pi - .6) * i / 30; b = (1 - cos(a)) / 2; row.append((sin(a) * (NR[0] + off + .012 * b), y - .045 * (1 - b) - dr * b * .5, cos(a) * (NR[1] + off + .035 * b) + NZ + z * b))
        rows.append(row)
    h = loft(rows, 'main', caps=False, closed=False); sub(h, 1); O.append(mod(h, 'SOLIDIFY', thickness=.004, offset=0))
    for s in (-1, 1):
        pts = [ft.p(s * .30, y, .006) for y in (1.55, 1.50, 1.45, 1.415)]; O += [tube(curve(pts, 3), .0032, 'accent', 6), cyl(.0042, .018, 'metal', 8, tuple(Vector(pts[-1]) + Vector((0, -.008, 0))))]
    O.append(ft.patch('accent', (-.36, .36), (1.33, 1.40), .0005, .0015, 12, 5, .3)); return O
finish('top_hoodie', hoodie(), [hands])

def bomber():
    pf = lambda p: .006 * sin(p.y * 62) if abs(p.x) > .19 else .003 * sin(p.y * 48)
    o = top(lambda p: .024, bottom=1.075, neck=NECK - .006, it=9, wr=.006, seed=7., cuff=.035, puff=pf); ft, fr, fl, t = fits(o); O = [hem(o)]
    for f in (fl, fr):
        for k in range(3): O.append(f.band('accent' if k == 1 else 'dark', J['wristR'][1] + .022 + k * .016, .016, -.008, .006, 22))
    for k in range(3): O.append(ft.band('accent' if k == 1 else 'dark', 1.052 + k * .017, .017, -.010, .006, 40))
    O += [stand('dark', .032, .014), ft.patch('metal', (-.022, .022), (1.08, 1.63), .001, .004, 2, 16)]
    for s in (-1, 1): O += [ft.patch('dark', tuple(sorted((s * .42, s * .50))), (1.14, 1.25), .001, .003, 2, 5, 0, lambda u, v, s=s: (u + s * v * 1.6, v))]
    O += [ft.patch('accent', (.30, .72), (1.40, 1.48), .001, .003, 8, 6, .5), fr.patch('accent', (pi / 2 - .16, pi / 2 + .16), (1.31, 1.45), .001, .003, 3, 7, .1)]; return O
finish('top_bomber', bomber(), [hands])

def blazer(name, trim='main', gold=False):
    op = lambda y: max(0., (y - 1.24) / .36) * .56      # opening of the V
    o = top(lambda p: .021 + .010 * max(0, (1.12 - p.y) / .15), bottom=.965, neck=NECK - .014, it=8, wr=.003, seed=11., cuff=.022); ft, fr, fl, t = fits(o)
    def fn(bm):
        kill = []
        for f in bm.faces:
            c = f.calc_center_median(); a = math.atan2(c.x, -c.y); y = c.z
            if -c.y > .02 and abs(c.x) < .14 and (abs(a) < op(y) + .10 if y > 1.24 else abs(a) < .02 + max(0, 1.12 - y) * .7): kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context='FACES')
    _bmrun(o, fn); O = [hem(o, .01)]
    fb = Fit(BODY, torso_axis); O += [fb.patch('white', (-.62, .62), (1.10, 1.60), .007, .004, 16, 14)]
    sc = collar('white', .042, .017, .008); O.append(sc)
    if not gold: O += [fb.patch('accent', (-.085, .085), (1.245, 1.595), .013, .005, 4, 14, 0, lambda u, v: (u * (.55 + .45 * (1 - (v + 1) / 2)), v)), box(.032, .028, .018, 'accent', (0, 1.605, NZ + NR[1] + .012), (.35, 0, 0), .007)]
    for s in (-1, 1):   # lapels
        pts = []; rows = []
        for k in range(12):
            y = 1.235 + k / 11 * .375; e = op(y) + .02; w = .30 * min(1, k / 4 + .12) * (1.0 if k < 9 else .85); rows.append([ft.p(s * (e + w * q), y - (0 if k < 9 else .012 * q), .004 + .007 * sin(q * pi)) for q in np.linspace(0, 1, 6)])
        l = loft(rows, trim, caps=False, closed=False); O.append(mod(l, 'SOLIDIFY', thickness=.0045, offset=0))
        O += [ft.patch('main', tuple(sorted((s * .52, s * 1.12))), (1.085, 1.115), .001, .005, 8, 3), ft.patch('main', tuple(sorted((s * .34, s * .7))), (1.40, 1.416), .001, .003, 6, 2)] if s > 0 or True else []
        f = fr if s > 0 else fl; O += buttons(f, [J['wristR'][1] + .045, J['wristR'][1] + .062], s * pi / 2 + s * .9, 'gold' if gold else 'dark', .0045)
        if gold:
            e = lathe([(0, .0), (.045, .0), (.05, .006), (.03, .012), (0, .014)], 'gold', 18, scale=(1.25, 1, 1)); O.append(at(e, (s * .175, 1.592, -.004), (0, 0, -s * .30)))
            for i in range(13): a = -1.4 + i * 2.8 / 12; O.append(cyl(.003, .032, 'gold', 6, (s * (.182 + .052 * cos(a)), 1.560, -.004 + .046 * sin(a)), (0, 0, 0), .0006))
            f = fr if s > 0 else fl; O += [f.band('gold', J['wristR'][1] + .05, .008, .001, .003, 22), f.band('gold', J['wristR'][1] + .068, .005, .001, .003, 22)]
    O += [stand(trim, .036, .015, y=NECK - .018, th=.007)] if gold else []
    if gold:
        for y in (1.20, 1.28, 1.36, 1.44): O += [tube([ft.p(a, y, .005) for a in np.linspace(-.42 - op(y), .42 + op(y), 12)], .0035, 'gold', 6)] + [ball(.008, 'gold', ft.p(s * (.42 + op(y)), y, .006), 10) for s in (-1, 1)]
        O.append(tube(curve([ft.p(1.0, 1.50, .012), ft.p(.75, 1.42, .02), ft.p(.45, 1.40, .02), ft.p(.25, 1.46, .012)], 6), .0045, 'gold', 6))
    O += buttons(ft, [1.21, 1.13], .055, 'gold' if gold else 'dark', .0075); return finish(name, O, [hands])
blazer('top_blazer'); blazer('top_royal', 'accent', True)

def racer():
    o = top(lambda p: .013, bottom=1.06, neck=NECK - .004, it=5, wr=.0035, seed=13., cuff=.0); ft, fr, fl, t = fits(o); O = [hem(o), stand('dark', .04, .012), ft.patch('metal', (-.018, .018), (1.07, 1.63), .001, .004, 2, 16), ft.band('dark', 1.075, .03, .0, .004, 40)]
    for s, f in ((-1, fl), (1, fr)):
        O += [f.patch('accent', (s * pi / 2 - .75, s * pi / 2 + .75), (1.435, 1.53), .002, .009, 9, 6, .4), f.patch('dark', (s * pi / 2 + s * .4 - .7, s * pi / 2 + s * .4 + .7), (1.20, 1.31), .001, .008, 8, 6, .4)]
        for k in range(3): O.append(f.band('dark', 1.335 + k * .014, .007, .0, .003, 22))
        O += [ft.patch('accent', tuple(sorted((s * .55, s * 1.05))), (1.10, 1.50), .001, .003, 5, 14, 0, lambda u, v, s=s: (u * .55 - s * .5 * v, v)), f.band('dark', J['wristR'][1] + .03, .03, .0, .004, 22)]
    O.append(patchbox(ft, pi, 1.50, .14, .10, .03, 'main', .012)); return O
finish('top_racer', racer(), [hands])

def tshirt_vest(kind):
    """gear worn over the shirt block"""
    ft = Fit(tree([PARTS['top_uniform']], 'torso'), torso_axis); O = []
    if kind == 'hivis':
        o = top(.022, sleeve='none', bottom=1.10, neck=NECK - .03, it=8, wr=.003, seed=17., m='main'); f2 = fits(o)[0]; O = [hem(o)]
        for y in (1.20, 1.33): O += [f2.band('accent', y, .052, -.001, .003, 44), f2.band('white', y, .030, .001, .003, 44)]
        for s in (-1, 1): O += [f2.patch('white', tuple(sorted((s * .34, s * .56))), (1.35, 1.56), .001, .004, 3, 8), f2.patch('white', tuple(sorted((pi - s * .56, pi - s * .34))), (1.35, 1.56), .001, .004, 3, 8)]
        return O + [f2.patch('dark', (-.02, .02), (1.11, 1.55), .001, .005, 2, 14)]
    heavy = kind == 'heavy'; off, th = .006, .020 if heavy else .014
    shp = lambda u, v: (u * (1 - .34 * max(0, (v - .35) / .65)), v)
    for a0 in (0, pi): O.append(ft.patch('dark', (a0 - .98, a0 + .98), (1.20, 1.52), off, th, 18, 14, .12, shp, .004))
    fv = Fit(tree([PARTS['top_uniform']] + O, 'torso'), torso_axis)
    for s in (-1, 1):
        O += [tube(curve([fv.p(s * .52, 1.50, .004), fv.p(s * .95, 1.59, .006), fv.p(s * 1.45, 1.632, .006), fv.p(pi - s * .75, 1.60, .006), fv.p(pi - s * .52, 1.50, .004)], 5), .024, 'dark', 8, up=(1, 0, 0), flat=.32), ft.patch('dark', tuple(sorted((s * .85, s * 2.3))), (1.24, 1.32), .004, .010, 10, 3)]
    for a0 in (0, pi):
        for y in (1.27, 1.305, 1.34, 1.375) if heavy or a0 else (1.375,): O.append(fv.patch('metal' if 0 else 'dark', (a0 - .74, a0 + .74), (y - .006, y + .006), .001, .0035, 14, 1))
    fv = Fit(tree([PARTS['top_uniform']] + O[:3], 'torso'), torso_axis)
    for a in (-.42, 0, .42): O += [patchbox(fv, a, 1.255, .062, .092, .030, 'dark', .006), patchbox(fv, a, 1.292, .066, .034, .036, 'dark', .005), patchbox(fv, a, 1.272, .010, .012, .043, 'metal', .002)]
    r = patchbox(fv, .62, 1.425, .046, .080, .026, 'dark', .006); O += [r, tube([fv.p(.70, 1.46, .02), tuple(Vector(fv.p(.70, 1.46, .02)) + Vector((.004, .12, -.01)))], .004, 'dark', 6), patchbox(fv, .60, 1.435, .022, .012, .036, 'glow', .002)]
    O.append(tube(curve([fv.p(.55, 1.46, .02), fv.p(.42, 1.52, .02), (.085, 1.60, .055), (.072, 1.615, .0)], 5), .003, 'dark', 6))
    O += [fv.patch('accent', (-.72, -.30), (1.415, 1.465), .001, .004, 6, 3, .1), fv.patch('white', (-.66, -.36), (1.436, 1.446), .005, .002, 6, 1), fv.patch('accent', (pi - .5, pi + .5), (1.42, 1.475), .001, .004, 8, 3, .1)]
    if heavy:
        for s, f in ((-1, Fit(tree([PARTS['top_uniform']], 'armL'), arm_axis('L'))), (1, Fit(tree([PARTS['top_uniform']], 'armR'), arm_axis('R')))): O.append(f.patch('dark', (s * pi / 2 - .9, s * pi / 2 + .9), (1.42, 1.535), .006, .012, 10, 7, .4))
        O.append(stand('dark', .035, .022, th=.012))
    return O
UN = PARTS.get('top_uniform')
finish('vest_guard', tshirt_vest('light'), [UN]); finish('vest_heavy', tshirt_vest('heavy'), [UN]); finish('vest_hivis', tshirt_vest('hivis'), [UN])

def armor():
    f = Fit(tree([PARTS['top_long']], 'torso'), torso_axis); O = []; shp = lambda u, v: (u * (1 - .25 * max(0, v) ** 2 - .18 * max(0, -v)), v)
    for s in (-1, 1): O.append(f.patch('metal', tuple(sorted((s * .05, s * 1.05))), (1.375, 1.535), .004, .018, 10, 8, .22, None, .003))
    for k in range(3):
        for s in (-1, 1): O.append(f.patch('metal', tuple(sorted((s * .04, s * .62))), (1.19 + k * .06, 1.24 + k * .06), .003, .012, 6, 3, .15, None, .002))
    O += [f.patch('metal', (pi - .95, pi + .95), (1.24, 1.54), .004, .018, 14, 10, .2, shp, .003), f.patch('dark', (pi - .12, pi + .12), (1.14, 1.57), .016, .014, 3, 12)]
    p = Vector(f.p(0, 1.415, .012)); O += [cyl(.034, .03, 'dark', 24, tuple(p), (pi / 2, 0, 0), .004), cyl(.025, .036, 'glow', 24, tuple(p), (pi / 2, 0, 0), .003)]
    for y in (1.25, 1.33, 1.41, 1.49): O.append(patchbox(f, pi, y, .018, .03, .05, 'glow', .003))
    for s, S_ in ((-1, 'L'), (1, 'R')):
        g = Fit(tree([PARTS['top_long']], 'arm' + S_), arm_axis(S_)); a = s * pi / 2
        O += [g.patch('metal', (a - 1.15, a + 1.15), (1.415, 1.535), .006, .022, 12, 7, .35, None, .004), g.patch('metal', (a - 1.2, a + 1.2), (1.03, 1.19), .004, .014, 12, 8, .15, None, .003), g.patch('glow', (a - .06, a + .06), (1.06, 1.16), .016, .005, 2, 4), g.band('dark', J['armR_el'][1], .035, .002, .008, 22)]
    return O
finish('vest_armor', armor(), [PARTS.get('top_long')])

def apron():
    f = Fit(tree([PARTS['top_long']], 'torso'), torso_axis); O = []; f.hang = 1.06
    v = f.patch('white', (-.80, .80), (.78, 1.44), .012, .004, 16, 22, 0, lambda u, v: (u * (1.35 if v < .1 else 1.35 - .75 * min(1, (v - .1) / .35)), v)); displace(v, lambda p, n: .006 * sin(p.x * 38 + p.y * 4) * max(0, 1.12 - p.y) / .3 * (1 if n.z > 0 else -1)); O.append(v)
    O += [f.band('white', 1.175, .028, .012, .003, 40), f.patch('white', (-.42, .42), (1.03, 1.14), .017, .004, 10, 5), patchbox(f, .22, 1.10, .018, .11, .014, 'metal', .003, .016)]
    O.append(tube(curve([f.p(-.36, 1.43, .014), (-.078, 1.60, .03), (0, 1.632, -.085), (.078, 1.60, .03), f.p(.36, 1.43, .014)], 6), .010, 'white', 6, up=(0, 0, 1), flat=.3))
    for s in (-1, 1): O += buttons(f, [1.47, 1.53], s * .30, 'dark', .007, .006)
    n = torus(.082, .016, 'accent', (0, 1.604, -.01), (.28, 0, 0), 26, 8); O += [n, box(.034, .05, .02, 'accent', (0, 1.555, .098), (.25, 0, 0), .008)]
    return O
finish('vest_apron', apron(), [PARTS.get('top_long')])

def hazmat():
    o = top(lambda p: .034, bottom=1.02, neck=NECK - .01, it=11, wr=.009, seed=21., cuff=.02); ft, fr, fl, t = fits(o); O = [hem(o)]
    O += [ft.patch('dark', (-.03, .03), (1.05, 1.62), .001, .006, 3, 16), stand('dark', .05, .03, th=.014)]
    for s, f in ((-1, fl), (1, fr)): O += [f.band('dark', J['wristR'][1] + .03, .05, .001, .006, 22), f.patch('dark', (s * pi / 2 - .8, s * pi / 2 + .8), (1.21, 1.31), .001, .006, 8, 6, .4)]
    O += [ft.patch('dark', (.28, .72), (1.37, 1.47), .001, .005, 6, 5, .1), ft.band('dark', 1.17, .035, .002, .007, 44)]
    p = Vector(ft.p(.5, 1.42, .008)); 
    for k in range(3): a = k * 2 * pi / 3; O.append(lathe([(.006, 0), (.022, 0), (.022, .003), (.006, .003)], 'accent', 10, tuple(p + Vector((sin(a) * .002, 0, 0))), (pi / 2, .5, 0), arc=1 / 6.) if 0 else ball(.007, 'accent', tuple(p + Vector((cos(.5) * sin(a) * .017, cos(a) * .017, -sin(.5) * sin(a) * .017))), 10, (1, 1, .4)))
    return O
finish('top_hazmat', hazmat(), [hands])

def belt():
    f = Fit(BODY, torso_axis); O = [f.band('dark', 1.172, .042, .012, .007, 48)]; g = Fit(tree(O), torso_axis)
    O += [patchbox(g, 0, 1.172, .062, .05, .010, 'metal', .004), patchbox(g, 0, 1.172, .036, .026, .015, 'dark', .003)]
    O += [patchbox(g, a, 1.160, .055, .075, .035, 'dark', .006) for a in (-.95, 2.35, -2.35)] + [patchbox(g, a, 1.188, .058, .022, .04, 'dark', .004) for a in (-.95, 2.35, -2.35)]
    h = [box(.040, .15, .055, 'dark', (.212, 1.085, .015), (.06, 0, -.09), .010), box(.030, .055, .034, 'dark', (.206, 1.178, -.006), (-.3, 0, -.09), .006), box(.044, .018, .06, 'metal', (.213, 1.11, .015), (.06, 0, -.09), .003)]
    O += h; O += [cyl(.014, .13, 'dark', 12, (-.205, 1.10, .055), (0, 0, .1), .003), cyl(.019, .03, 'dark', 12, (-.211, 1.165, .055), (0, 0, .1), .003), cyl(.0165, .004, 'glow', 12, (-.2125, 1.181, .055), (0, 0, .1), .001)]
    for o in O: H.follow(o) if o in O[:3] else H.follow(o, 'pelvis')
    return O
finish('belt', belt(), [UN])

# ---------------------------------------------------------------- trousers
def pants(th, it=6, wr=.006, seed=1., hemy=.075, m='pants', waist=WAIST):
    o = cloth(lambda c: c[1] < waist + .05 and c[1] > hemy - .07 and abs(c[0]) < .30 and arm_free(c), th, m, it, wr, seed); clip(o, waist, False); clip(o, hemy, True); return o
def arm_free(c):
    s = 'R' if c[0] > 0 else 'L'; a = arm_axis(s)(c[1]); return not (c[1] < 1.4 and c[1] > .93 and math.hypot(c[0] - a[0], c[2] - a[1]) < .062 and abs(c[0]) > .195)
def straight(up, lo): return lambda p: lo + (up - lo) * min(1, max(0, (p.y - .12) / .75)) - (up - .003) * min(1, max(0, (p.y - .98) / .07))
def legfits(o): return Fit(tree([o], 'legL'), leg_axis('L')), Fit(tree([o], 'legR'), leg_axis('R')), Fit(tree([o], 'torso'), torso_axis)
def seams(L, R, m, a=pi / 2, w=.10, y=(.14, .98), th=.0015):
    return [L.patch(m, (-a - w, -a + w), y, .0005, th, 2, 26), R.patch(m, (a - w, a + w), y, .0005, th, 2, 26)]
def pockets(T_, m='pants', th=.002): return [T_.patch(m, tuple(sorted((s * .62, s * 1.0))), (1.045, 1.13), .0005, th, 4, 6, 0, lambda u, v, s=s: (u * .55 - s * .45 * v, v)) for s in (-1, 1)] + [T_.patch(m, tuple(sorted((s * 2.35, s * 2.85))), (.985, 1.075), .0005, th + .001, 6, 6, 0, lambda u, v: (u, v if v > -.6 or abs(u) > .5 else v - .12 * (1 - abs(u) * 2))) for s in (-1, 1)]
o = pants(straight(.011, .026), seed=2.); a, b, c = legfits(o); finish('legs_classic', [hem(o)] + pockets(c) + seams(a, b, 'pants', th=.001))
o = pants(straight(.009, .022), wr=.007, seed=4., hemy=.095); a, b, c = legfits(o)
O = [hem(o)] + pockets(c, 'pants', .0025) + seams(a, b, 'pants2', w=.02) + [f.band('pants2', .108, .035, .001, .005, 24) for f in (a, b)]
O += [f.patch('pants2', (-.35 + d, .35 + d), (y, y + .05), .0002, .0008, 6, 4, .5) for f, y, d in ((a, .56, 0), (b, .60, .1), (b, .76, -.3), (a, .80, .4))]; finish('legs_jeans', O)
o = pants(straight(.024, .030), it=8, wr=.009, seed=6., hemy=.085); a, b, c = legfits(o); O = [hem(o)] + pockets(c)
for f, s in ((a, -1), (b, 1)):
    q = s * pi / 2; O += [f.patch('pants', (q - .62, q + .62), (.66, .82), .002, .016, 9, 7, .08, None, .004), f.patch('pants', (q - .66, q + .66), (.795, .835), .014, .008, 9, 3, 0, None, .002), f.patch('pants2', (-.62, .62), (.49, .64), .002, .014, 9, 8, .3, None, .003), f.band('pants2', .515, .014, .0, .003, 24), f.band('pants2', .625, .014, .0, .003, 24)]
    O += buttons(f, [.815], q, 'metal', .006, .021)
finish('legs_cargo', O)
o = pants(straight(.016, .016), it=7, wr=.0055, seed=8., hemy=.09); a, b, c = legfits(o)
finish('legs_track', [hem(o)] + seams(a, b, 'pants2', w=.17) + seams(a, b, 'pants', w=.05, th=.0025) + [f.band('pants', .105, .04, -.010, .006, 24) for f in (a, b)] + pockets(c)[:2])
o = pants(lambda p: .0045, it=2, wr=.0012, seed=9., hemy=.10); a, b, c = legfits(o); finish('legs_tight', [hem(o, .006)] + [f.patch('pants2', (s * pi / 2 - .16, s * pi / 2 + .16), (.12, 1.0), .0005, .0012, 3, 26, 0, lambda u, v: (u + .9 * sin(v * 7), v)) for f, s in ((a, -1), (b, 1))])
o = pants(straight(.028, .046), it=12, wr=.010, seed=10., hemy=.07); a, b, c = legfits(o); finish('legs_loose', [hem(o)] + [f.band('pants2', .085, .022, .001, .003, 24) for f in (a, b)])
shin_o = H.part('body', lambda c: .06 < c[1] < .32 and abs(c[0]) < .3, 'skin'); finish('ankles', [shin_o], uv=False)
foot = H.part('body', lambda c: c[1] < .14 and abs(c[0]) < .32, 'skin'); finish('feet', [foot], uv=False)
sock = H.part('helper-tights', lambda c: c[1] < .24 and abs(c[0]) < .32, 'white'); displace(sock, lambda p, n: .003); relax(sock, 4); clip(sock, .20, False); finish('socks', [sock], uv=False)

# ---------------------------------------------------------------- shoes (built once, mirrored)
AX, AZ = J['ankleR'][0], J['ankleR'][2]
fv = V[sorted(i for i in H.groups['body'] if V[i][1] < .1 and V[i][0] > 0)]; toe, heel = fv[fv[:, 2].argmax()], fv[fv[:, 2].argmin()]; YAW = math.atan2(toe[0] - heel[0], toe[2] - heel[2]) * .75; Z0, Z1 = heel[2] - .010, toe[2] + .012; print('foot', toe, heel, YAW)
FC = ((fv[:, 0].max() + fv[:, 0].min()) / 2, (Z0 + Z1) / 2); LEN = Z1 - Z0
def half(t, side, w=1.):   # outline half width, t 0 heel .. 1 toe
    xs = [0, .04, .12, .3, .5, .68, .82, .93, .985, 1]; o = [.006, .021, .031, .034, .0375, .046, .045, .033, .014, .001]; i = [.006, .021, .031, .030, .031, .044, .043, .031, .013, .001]
    return float(np.interp(t, xs, o if side > 0 else i)) * w
def outline(w=1., grow=0., n=18):
    ts = (1 - np.cos(np.linspace(0, pi, n))) / 2; r = [(half(t, 1, w) + grow, t * (LEN + 2 * grow) - LEN / 2 - grow) for t in ts]; l = [(-half(t, -1, w) - grow, t * (LEN + 2 * grow) - LEN / 2 - grow) for t in ts[::-1]]; return r + l[1:-1]
def slab(m, y0, y1, w=1., grow=0., heel_=0., b=.003, bow=0.):
    """sole: outline between two heights, optionally raised heel"""
    P = outline(w, grow); n = len(P); up = lambda z: heel_ * max(0, min(1, (.02 - z) / .09)) + bow * max(0, (z - LEN * .30) / (LEN * .2)) ** 2
    o = loft([[(x, y0 + (0 if not heel_ else 0) + bow * max(0, (z - LEN * .30) / (LEN * .2)) ** 2, z) for x, z in P], [(x, y1 + up(z), z) for x, z in P]], m); bev(o, b, 2, 40); return o
def upper(m, y0, top_, vamp=.055, toeh=.045, w=1., shaft=0., puff=0., tris=900, low=False):
    """last-shaped body; top_ = collar height at the heel"""
    O = []; hs = lambda t: float(np.interp(t, [0, .08, .30, .46, .60, .78, .92, 1], [top_ * .86, top_, top_, vamp + .030, vamp + .012, toeh + .008, toeh * .74, .012]))
    rows = []; ts = [0, .03, .08, .16, .26, .36, .46, .56, .66, .76, .85, .92, .97, 1]
    for t in ts:
        z = t * LEN - LEN / 2; h_ = hs(t); a, b = half(t, 1, w) + puff, half(t, -1, w) + puff; row = []
        for k in range(15):
            q = k / 14 * pi; x = cos(q); wx = a if x > 0 else b; narrow = 1 - .30 * sin(q) * min(1, max(0, (h_ - .05) / .06)); row.append((abs(x) ** .72 * (1 if x > 0 else -1) * wx * narrow, y0 + (h_ - y0) * sin(q) ** .62, z))
        rows.append(row)
    o = loft(rows, m); sub(o, 1); return o
def hole(o, y, r=.036, z=None, tilt=.25):
    z = AZ - FC[1] + .004 if z is None else z; c = lathe([(r, 0), (r * 1.02, .2)], 'dark', 22, scale=(.92, 1, 1.18)); at(c, (0, y, z), (tilt, 0, 0)); return cut(o, c)
def rim(y, m, r=.036, th=.007, tilt=.25, z=None):
    z = AZ - FC[1] + .004 if z is None else z; return at(torus(r, th, m, n=26, k=8, scale=(.92, 1, 1.18)), (0, y, z), (tilt, 0, 0))
def surf(o): 
    t = tree([o]); return lambda x, z: (lambda h: h[0] if h[0] else Vector((x, .05, z)))(t.ray_cast(Vector((x, .5, z)), Vector((0, -1, 0))))
def laces(o, m, n=5, z0=.055, z1=-.005, w=.020, r=.0032):
    s = surf(o); O = []
    for k in range(n):
        z = z0 + (z1 - z0) * k / (n - 1); w_ = w * (1 + .1 * k); O.append(tube([tuple(s(x, z + .003 * (1 - (x / w_) ** 2)) + Vector((0, r * .6, 0))) for x in np.linspace(-w_, w_, 6)], r, m, 6)); O += [cyl(.0036, .003, 'metal', 8, tuple(s(q * (w_ + .002), z) + Vector((0, .0005, 0))), (0, 0, -q * .7), .0008) for q in (-1, 1)]
    return O
def side(o, m, pts, w=.007, off=.0012):
    """stripe on both flanks: pts (z, y)"""
    t = tree([o]); O = []
    for s in (-1, 1):
        P = []
        for z, y in curve([(a, b, 0) for a, b in pts], 4) and [(p[0], p[1]) for p in curve([(a, b, 0) for a, b in pts], 4)]:
            h_ = t.ray_cast(Vector((s * .2, y, z)), Vector((-s, 0, 0))); 
            if h_[0]: P.append(tuple(h_[0] + Vector((s * off, 0, 0))))
        if len(P) > 2: O.append(tube(P, lambda q: w * (1 - .55 * q), m, 6, up=(s, 0, .0), flat=.25))
    return O
def shaft(m, y0, y1, r0, r1, z=None, th=.006):
    z = AZ - FC[1] if z is None else z; pr = [(r0, y0), (r0 * .97, y0 + (y1 - y0) * .35), (r1, y1 - .01), (r1 + .003, y1), (r1 - .004, y1 + .001), (r1 - .008, y1 - .02)]; return at(loft([ell(0, y, 0, r * .92, r * 1.10, 22) for r, y in pr], m, caps=False), (0, 0, z))
def shoe(style):
    O = []
    if style in ('boot', 'heavy_boot'):
        hv = style == 'heavy_boot'; u = upper('shoe', .022, .085, .062, .052, 1.05 + .06 * hv, puff=.002); O = [u, shaft('shoe', .065, .205 + .03 * hv, .047, .050 + .004 * hv), slab('sole', 0, .020 + .006 * hv, 1.06 + .06 * hv, .003, 0, .002, .010)]
        for k in range(9): z = -LEN / 2 + .02 + k * (LEN - .035) / 8; O.append(box(.10 if 1 < k < 8 else .07, .010, .012, 'sole', (0, .004 + (.010 * max(0, (k - 6) / 2) ** 2), z), b=.002))
        O += laces(u, 'shoe2' if not hv else 'dark', 4, .050, .010, .018); O += [at(torus(.049, .0065, 'shoe2', n=24, k=8, scale=(.92, 1, 1.12)), (0, .20 + .03 * hv, AZ - FC[1]))]
        t = upper('shoe2', .022, .03, .03, .050, 1.075 + .06 * hv, puff=.003); clipz(t, LEN / 2 - .062); O.append(t)
        if hv: O += [at(torus(.052, .006, 'shoe2', n=24, k=6, scale=(.92, 1.6, 1.12)), (0, .15, AZ - FC[1])), box(.02, .024, .012, 'metal', (.052, .15, AZ - FC[1] + .02), b=.003)]
        else:
            for k in range(4): y = .10 + k * .026; O.append(tube(curve([(-.022, y, AZ - FC[1] + .050), (0, y + .004, AZ - FC[1] + .057), (.022, y, AZ - FC[1] + .050)], 3), .0032, 'shoe2', 6))
    elif style in ('air4', 'air2', 'runner'):
        hi = {'air4': .098, 'air2': .118, 'runner': .080}[style]; u = upper('shoe', .026, hi, .064, .050, 1.02, puff=.001); hole(u, hi - .024, .034); O = [u, rim(hi - .012, 'shoe2', .034, .0085)]
        if style == 'runner': O += [slab('sole', 0, .026, 1.10, .004, .012, .006, .014), slab('shoe2', .006, .012, 1.115, .005, 0, .002, .014)]
        else: O += [slab('sole', .006, .027, 1.05, .003, .006, .004, .007), slab('shoe2' if style == 'air4' else 'dark', 0, .008, 1.05, .002, 0, .002, .007)]
        O += laces(u, 'white' if style != 'runner' else 'shoe2', 5, .052, -.004, .019); s = surf(u); p = s(0, -.012); O.append(box(.036, .046, .010, 'shoe', tuple(p + Vector((0, .012, -.004))), (-.5, 0, 0), .005)); O.append(box(.024, .016, .012, 'shoe2', tuple(p + Vector((0, .018, -.001))), (-.5, 0, 0), .003))
        t = upper('shoe2' if style == 'air4' else 'shoe', .026, .03, .03, .046, 1.04, puff=.002); clipz(t, LEN / 2 - .050); O.append(t)
        O += side(u, 'shoe2', [(-.095, .070), (-.06, .050), (-.02, .046), (.02, .062)], .0085) if style != 'air4' else side(u, 'shoe2', [(-.02, .040), (-.03, .058), (-.045, .078)], .010) + side(u, 'dark', [(-.105, .045), (-.08, .06), (-.062, .082)], .008)
        O.append(box(.026, .032, .012, 'shoe2', (0, hi - .030, -LEN / 2 + .006), (-.12, 0, 0), .004))
        if style == 'air4': O += [box(.004, .012, .045, 'glass', (q * .036, .017, -.075), b=.002) for q in (-1, 1)]
    elif style == 'crocs':
        u = upper('shoe', .020, .050, .062, .058, 1.12, puff=.004); c = box(.2, .2, LEN * .56, 'dark', (0, .125, -LEN * .28), b=0); cut(u, c); hole(u, .034, .038, tilt=0); O = [u, slab('sole', 0, .024, 1.14, .004, .008, .006, .008)]; s = surf(u)
        for z, xs in ((.085, (-.018, 0, .018)), (.068, (-.027, -.009, .009, .027)), (.051, (-.030, -.01, .01, .030))): O += [cyl(.0052, .004, 'dark', 10, tuple(s(x, z) + Vector((0, -.0006, 0))), (.35, 0, -x * 14), .0) for x in xs]
        O += [tube(curve([(-.048, .045, -.005), (-.044, .062, -.075), (0, .066, -LEN / 2 - .002), (.044, .062, -.075), (.048, .045, -.005)], 6), .009, 'shoe2', 8, up=(0, 1, 0), flat=.4)] + [cyl(.008, .012, 'white', 12, (q * .051, .047, -.004), (0, 0, pi / 2), .002) for q in (-1, 1)]
    elif style == 'slide':
        O = [slab('sole', 0, .024, 1.10, .004, .004, .006, .006), slab('shoe2', .022, .028, 1.02, 0, .004, .002, .006)]; r = []
        for z, k in ((.022, .92), (.045, 1), (.075, 1), (.096, .92)): r.append([(cos(q) * (.052 + .002 * k), .020 + sin(q) ** .7 * (.050 - (z - .02) * .16) * k, z) for q in np.linspace(0, pi, 13)])
        s_ = loft(r, 'shoe', caps=False, closed=False); sub(s_, 1); O.append(mod(s_, 'SOLIDIFY', thickness=.006, offset=1)); O.append(box(.034, .004, .022, 'shoe2', (0, .071, .058), (.22, 0, 0), .002))
    elif style == 'heels':
        hh = .055; P = outline(.9, 0); lift = lambda z: hh * (1 / (1 + math.exp((z - .015) / .022))); O = [loft([[(x, lift(z), z) for x, z in P], [(x * .98, lift(z) + .006, z) for x, z in P]], 'sole')]; u = upper('shoe', .004, .052, .040, .034, .92)
        c = box(.2, .2, LEN * .60, 'dark', (0, .137, -.034), (-.06, 0, 0), b=0); cut(u, c); displace(u, lambda p, n: 0); me = u.data
        for v in me.vertices: v.co.z += lift(-v.co.y)
        me.update(); O += [u, lathe([(.007, 0), (.006, .02), (.012, hh), (.016, hh + .004)], 'shoe2', 14, (0, 0, -LEN / 2 + .022)), at(torus(.036, .0045, 'shoe2', n=24, k=6, scale=(.92, 1.6, 1.15)), (0, hh + .055, AZ - FC[1] - .002)), box(.012, .014, .006, 'gold', (.034, hh + .055, AZ - FC[1] + .01), b=.002)]
    elif style == 'loafer':
        u = upper('shoe', .014, .066, .050, .040, .98); hole(u, .046, .033); O = [u, rim(.052, 'shoe2', .033, .0035), slab('sole', 0, .015, 1.03, .003, .0, .002, .006), box(.062, .016, .055, 'sole', (0, .006, -LEN / 2 + .036), b=.003)]; s = surf(u); O.append(tube([tuple(s(x, .030) + Vector((0, .002, 0))) for x in np.linspace(-.034, .034, 9)], .009, 'shoe2', 8, up=(0, 1, .4), flat=.35)); O.append(box(.026, .005, .010, 'gold', tuple(s(0, .030) + Vector((0, .006, 0))), (.45, 0, 0), .002))
        O.append(tube([tuple(s(.030 * sin(q), .052 + .036 * cos(q)) + Vector((0, .001, 0))) for q in np.linspace(-1.9, 1.9, 18)], .0028, 'shoe2', 6))
    return O
def clipz(o, z):
    _bmrun(o, lambda bm: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, -z, 0), plane_no=(0, 1, 0), clear_outer=True))
for st in ('boot', 'heavy_boot', 'air4', 'air2', 'runner', 'crocs', 'slide', 'heels', 'loafer'):
    lift_y = {'heels': 0}.get(st, 0); o = join(shoe(st), 'x'); at(o, (FC[0], 0, FC[1]), (0, YAW, 0)); m_ = mirror(o); H.follow(o, 'legR_knee'); H.follow(m_, 'legL_knee'); finish('shoe_' + st, [o, m_], angle=40, uv=False, dist=.12)

arms.name = 'arms'; finish('arms', [arms], [UN], uv=False); finish('hands', [hands], [PARTS.get('top_long')], uv=False)
for o in list(bpy.data.objects):
    if o.name not in PARTS: bpy.data.objects.remove(o)
if '--shot' not in sys.argv:
    A = armature(H)
    for o in PARTS.values(): skin(o, A)
    export('people.glb', uv=False)
else: exec(open(sys.argv[sys.argv.index('--shot') + 1]).read())
