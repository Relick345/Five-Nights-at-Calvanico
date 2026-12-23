"""Seamless surface textures and foliage atlas for the outdoor worlds (Royale, GP tracks, gardens).

python3 build_textures.py   ->  public/assets/surf/{albedo,normal,foliage}.webp  (+ *_s.webp, half size for phones)

albedo: one 512 px tile per layer, stacked top to bottom, stored as ratio/2 (127 = keep the vertex colour as it is).
normal: R,G = tangent normal, B = roughness.
The order of LAYERS is the contract with public/js/surfaces.js.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 512
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'surf')
R = np.random.default_rng(7)
Y, X = np.mgrid[0:N, 0:N] / N

def noise(f, oct=5, gain=.5, seed=0, ax=(1, 1), ridged=False):
    """tileable value noise, 0..1"""
    out = np.zeros((N, N)); amp = 1; tot = 0; rng = np.random.default_rng(seed + 1000)
    for _ in range(oct):
        fx, fy = max(1, int(f * ax[0])), max(1, int(f * ax[1]))
        if max(fx, fy) > N // 2: break
        g = rng.random((fy, fx)); x, y = X * fx, Y * fy; i, j = x.astype(int), y.astype(int); u, v = x - i, y - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); i1, j1 = (i + 1) % fx, (j + 1) % fy; i, j = i % fx, j % fy
        n = (g[j, i] * (1 - u) + g[j, i1] * u) * (1 - v) + (g[j1, i] * (1 - u) + g[j1, i1] * u) * v
        if ridged: n = 1 - abs(2 * n - 1)
        out += n * amp; tot += amp; amp *= gain; f *= 2
    return out / tot

def cells(k, seed=0, jit=.9, ax=(1, 1)):
    """tileable worley: distance to the nearest and second point, id of the cell"""
    kx, ky = int(k * ax[0]), int(k * ax[1]); rng = np.random.default_rng(seed + 50)
    px, py = rng.random((ky, kx)) * jit + (1 - jit) / 2, rng.random((ky, kx)) * jit + (1 - jit) / 2; ids = rng.random((ky, kx))
    x, y = X * kx, Y * ky; ci, cj = x.astype(int), y.astype(int); d1 = np.full((N, N), 9.); d2 = d1.copy(); who = np.zeros((N, N))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = ci + a, cj + b; ii, jj = i % kx, j % ky; d = np.hypot(i + px[jj, ii] - x, j + py[jj, ii] - y)
            m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); who = np.where(m, ids[jj, ii], who); d1 = np.where(m, d, d1)
    return d1, d2, who

def lerp(a, b, t): return a + (b - a) * t
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
_F = np.fft.fftfreq(N)
def blur(a, r): return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (_F[:, None] ** 2 + _F[None, :] ** 2))).real
def grey(v, warm=0.): return np.stack([v * (1 + warm), v, v * (1 - warm)], -1)
def strokes(count, l0, l1, w, ang, spread, seed, tone=(0, 1)):
    """thin strokes drawn with wrap-around: grass, straw, wood hair, bristles"""
    S = 2; im = Image.new('F', (N * S, N * S), -1); d = ImageDraw.Draw(im); rng = np.random.default_rng(seed)
    for _ in range(count):
        x, y = rng.random(2) * N * S; a = ang + (rng.random() - .5) * spread; L = (l0 + rng.random() * (l1 - l0)) * S; t = tone[0] + rng.random() * (tone[1] - tone[0]); ww = max(1, int(w * S * (.6 + rng.random() * .8)))
        dx, dy = np.cos(a) * L, np.sin(a) * L
        for ox in (-N * S, 0, N * S):
            for oy in (-N * S, 0, N * S):
                if -L < x + ox < N * S + L and -L < y + oy < N * S + L: d.line((x + ox, y + oy, x + ox + dx, y + oy + dy), fill=float(t), width=ww)
    return np.asarray(im.resize((N, N), Image.BOX))

def grid(nx, ny, off=.5, gap=.03, seed=3, soft=.012, aspect=None):
    """running bond: mask of the block (1 inside), block id noise, local uv"""
    rng = np.random.default_rng(seed); y = Y * ny; row = y.astype(int); x = X * nx + (row % 2) * off; col = np.floor(x).astype(int) % nx
    fx, fy = x - np.floor(x), y - row; ex = np.minimum(fx, 1 - fx) / nx; ey = np.minimum(fy, 1 - fy) / ny; e = np.minimum(ex, ey)
    ids = rng.random((ny, nx))[row, col]; return step(gap / 2, gap / 2 + soft, e), ids, fx, fy, row, col

def L_grass():
    a = strokes(26000, 7, 20, 1.1, -np.pi / 2, 2.6, 1); base = noise(6, 4, seed=2); h = np.where(a < 0, 0, a) * .8 + base * .4
    t = np.where(a < 0, .35, .55 + a * .6) * lerp(.8, 1.15, base); dry = step(.62, .8, noise(9, 4, seed=3)) * .55
    c = np.stack([t * lerp(.92, 1.5, dry), t * lerp(1.04, 1.12, dry), t * lerp(.7, .72, dry)], -1); return c, h * 1.1, .92 + 0 * h
def L_dirt():
    n = noise(5, 6, seed=11); d1, d2, w = cells(26, 4); peb = step(.4, .16, d1 + (noise(40, 2, seed=6) - .5) * .5) * (w > .8); f = noise(60, 2, seed=5)
    v = lerp(.7, 1.2, n) * lerp(.9, 1.1, f); v = lerp(v, .5 + w * .7, peb * .6); c = np.stack([v * 1.06, v * .98, v * .87], -1); return c, n * .8 + peb * .5 + f * .12, .95 - peb * .2
def L_sand():
    wv = np.sin((Y * 9 + noise(3, 3, seed=8) * .9) * 2 * np.pi) * .5 + .5; f = noise(90, 2, seed=9); s = (R.random((N, N)) > .985) * 1.
    v = lerp(.93, 1.05, wv) * lerp(.92, 1.08, f) - blur(s, .7) * .5; return grey(v, .03), wv * .35 + f * .14, .97 + 0 * v
def L_rock():
    a = noise(3, 7, .55, seed=20, ax=(1, 2), ridged=True); d1, d2, w = cells(5, 9, ax=(1, 1.6)); crack = lerp(1, step(.0, .1, d2 - d1 + (noise(20, 4, seed=23) - .5) * .25), .55); b = noise(24, 4, seed=21)
    h = a * 1.1 + crack * .5 + w * .5 + b * .25; v = lerp(.6, 1.25, a) * lerp(.55, 1, crack) * lerp(.85, 1.12, b) * lerp(.9, 1.1, w); li = step(.62, .75, noise(7, 5, seed=22)) * .35
    c = np.stack([v * lerp(1.02, .95, li), v * lerp(1, 1.08, li), v * lerp(.96, .72, li)], -1); return c, h * 1.6, .88 + 0 * v
def L_asphalt():
    d1, d2, w = cells(64, 30); st = step(.5, .12, d1); n = noise(4, 5, seed=31); cr = noise(4, 5, .6, seed=32); crack = step(.012, .0, abs(cr - .5)) * step(.45, .6, noise(3, 2, seed=33))
    v = lerp(.72, 1.22, st * (.35 + w * .9)) * lerp(.86, 1.1, n) * (1 - crack * .6); return grey(v), st * .28 - crack * .8 + n * .1, .9 - st * .12
def L_plaster():
    n = noise(5, 6, seed=40); f = noise(40, 3, seed=41); tw = noise(12, 3, seed=42, ax=(2, .6)); dirt = step(.6, .85, noise(4, 5, seed=43, ax=(2, .5)))
    v = lerp(.93, 1.06, n) * lerp(.96, 1.03, f) * (1 - dirt * .12); return np.stack([v, v * (1 - dirt * .02), v * (1 - dirt * .05)], -1), f * .3 + tw * .25 + n * .2, .93 + 0 * v
def L_brick():
    m, i, fx, fy, *_ = grid(8, 20, .5, .009, 5, .006); n = noise(30, 4, seed=50); b = noise(6, 4, seed=51)
    v = lerp(.72, 1.2, i) * lerp(.82, 1.12, n); mort = lerp(1.15, 1.45, n); r = lerp(mort, v, m); g = lerp(mort * 1.05, v * lerp(.86, 1.02, i), m); bl = lerp(mort * 1.1, v * lerp(.8, 1., i), m)
    return np.stack([r, g, bl], -1) * lerp(.9, 1.08, b)[..., None], m * .9 + n * .22 + i * m * .2, .9 + 0 * v
def wood(seed, rows, fine=1.):
    row = (Y * rows).astype(int); fy = Y * rows - row; rng = np.random.default_rng(seed); off = rng.random(rows)[row]; i = rng.random(rows)[row]
    # every plank samples its own piece of the grain (wrap keeps it seamless)
    g1 = noise(3, 5, .6, seed, ax=(1, 20)); g2 = noise(6, 4, .55, seed + 1, ax=(1, 26)); sh = (off * N).astype(int); gi = (np.arange(N)[None, :] + sh) % N; rr = np.arange(N)[:, None]
    a, b = g1[rr, gi], g2[rr, gi]; ring = np.sin((a * 7 + fy * 2.2 + i * 5) * 2 * np.pi * fine) * .5 + .5; jx = (X + off) % 1; joint = step(0, .006, np.minimum(jx, 1 - jx)); gap = step(0, .035, np.minimum(fy, 1 - fy))
    return a, b, ring, i, gap * joint
def L_planks():
    a, b, r, i, m = wood(60, 10); v = lerp(.72, 1.2, a) * lerp(.86, 1.06, r) * lerp(.8, 1.14, i) * lerp(.35, 1, m); nail = 0 * v
    for k in range(10):
        for s in (.02, .98): nail += step(.0075, .004, np.hypot(X - ((s - np.random.default_rng(60).random(10)[k]) % 1), Y - (k + .5) / 10))
    v *= 1 - .6 * np.clip(nail, 0, 1); return np.stack([v * 1.04, v * .99, v * .9], -1), m * .9 + r * .14 + b * .2, .82 + 0 * v
def L_roof():
    nx, ny = 8, 7; y = Y * ny; row = y.astype(int); fy = y - row; x = X * nx; col = x.astype(int); fx = x - col; rng = np.random.default_rng(70); i = rng.random((ny, nx))[row, col]
    # coppi: a rounded cover between two channels, every course overlaps the next one
    arch = np.sqrt(np.clip(1 - ((fx - .5) / .34) ** 2, 0, 1)); ch = np.sqrt(np.clip(1 - ((np.minimum(fx, 1 - fx)) / .2) ** 2, 0, 1)); h = np.where(arch > 0, .35 + arch * .8, .2 - ch * .12) + fy * .3
    n = noise(18, 5, seed=71); li = step(.68, .84, noise(9, 5, seed=72)) * .6; lip = step(.0, .09, fy); v = lerp(.68, 1.18, i) * lerp(.8, 1.14, n) * lerp(.42, 1, lip) * np.where(arch > 0, .84 + .22 * arch, .66)
    return np.stack([v * lerp(1.05, .9, li), v * lerp(.97, 1.05, li), v * lerp(.92, .85, li)], -1), h * 1.5, .85 + 0 * v
def L_stone():
    # rubble masonry in courses of different height
    hs = np.array([.17, .12, .2, .14, .16, .21]); ed = np.concatenate([[0], np.cumsum(hs)]); row = np.clip(np.searchsorted(ed, Y, side='right') - 1, 0, 5); rng = np.random.default_rng(80); m = np.zeros((N, N)); i = m.copy()
    for r in range(6):
        k = [4, 6, 4, 5, 5, 3][r]; w = rng.random(k) * .7 + .65; w /= w.sum(); cx = np.concatenate([[0], np.cumsum(w)]); x = (X + rng.random()) % 1; c = np.clip(np.searchsorted(cx, x, side='right') - 1, 0, k - 1)
        ex = np.minimum(x - cx[c], cx[c + 1] - x); ey = np.minimum(Y - ed[r], ed[r + 1] - Y); wob = (noise(14, 3, seed=81) - .5) * .02; q = np.minimum(ex, ey) + wob; s = row == r; m[s] = step(.006, .02, q)[s]; i[s] = rng.random(k)[c][s]
    n = noise(16, 5, seed=82); v = lerp(.72, 1.18, i) * lerp(.78, 1.16, n); mort = .62 * lerp(.9, 1.1, n); v = lerp(mort, v, m); return np.stack([v * lerp(.97, 1.06, i), v, v * lerp(1.02, .9, i)], -1), m * 1.1 + n * .4 + i * m * .3, .9 + 0 * v
def L_paving():
    m, i, *_ = grid(4, 4, .5, .008, 9, .006); n = noise(30, 4, seed=90); st = noise(5, 5, seed=91); v = lerp(.88, 1.1, i) * lerp(.9, 1.07, n) * lerp(.84, 1.08, st) * lerp(.5, 1, m); return grey(v, .012), m * .8 + n * .12, .86 + 0 * v
def L_metal():
    w = np.sin(X * 12 * 2 * np.pi); prof = np.clip(w * 2.2, -1, 1) * .5 + .5; n = noise(8, 5, seed=100, ax=(2, .5)); ru = step(.66, .82, noise(5, 6, seed=101, ax=(1.6, .6))); v = lerp(.82, 1.08, prof) * lerp(.88, 1.08, n)
    seam = step(0, .012, np.minimum(Y % .5, .5 - Y % .5)); v *= lerp(.6, 1, seam); return np.stack([v * lerp(1, 1.05, ru), v * lerp(1, .68, ru), v * lerp(1, .45, ru)], -1), prof * 1.5 + seam * .2, .45 + ru * .4 + n * .1
def L_tile():
    m, i, *_ = grid(6, 6, 0, .008, 13, .004); n = noise(6, 5, seed=110); v = lerp(.95, 1.05, i) * lerp(.95, 1.05, n); return grey(lerp(.6, v, m)), m * .8, lerp(.85, .22, m)
def L_concrete():
    n = noise(4, 6, seed=120); f = noise(50, 3, seed=121); d1, d2, w = cells(22, 12); pit = step(.12, .03, d1) * (w > .7); st = noise(8, 4, seed=122, ax=(2.4, .4)); jn = step(0, .008, np.minimum(np.minimum(X % .5, .5 - X % .5), np.minimum(Y % .5, .5 - Y % .5)))
    v = lerp(.82, 1.12, n) * lerp(.94, 1.05, f) * lerp(.88, 1.06, st) * (1 - pit * .4) * lerp(.72, 1, jn); return grey(v, .012), f * .25 - pit * .6 + jn * .5, .88 + 0 * v
def L_leaf():
    h = np.zeros((N, N)); t = np.full((N, N), .3); 
    for k, s in enumerate((34, 30, 26)):
        d1, d2, w = cells(s, 130 + k, ax=(1, 1.2)); lf = step(.52, .3, d1) * (w > .22); hh = (k + 1) / 3 * lf * (1 - d1); t = np.where(hh > h, .42 + .2 * k + w * .5 - d1 * .7, t); h = np.maximum(h, hh)
    return np.stack([t * lerp(.9, 1.1, h), t * 1.05, t * .68], -1), h * 2, .85 + 0 * h
def L_parquet():
    a, b, r, i, m = wood(140, 8, .8); v = lerp(.82, 1.14, a) * lerp(.92, 1.04, r) * lerp(.82, 1.12, i) * lerp(.45, 1, m); return np.stack([v * 1.05, v * .98, v * .88], -1), m * .45 + r * .05, .42 + .12 * a
def L_cobble():
    d1, d2, w = cells(15, 150, .6); e = d2 - d1; m = step(.05, .22, e); n = noise(30, 4, seed=151); v = lerp(.72, 1.18, w) * lerp(.85, 1.12, n); v = lerp(.45, v, m); return grey(v, .015), np.sqrt(np.clip(e, 0, 1)) * m * 1.7 + n * .2, .75 + 0 * v
def L_bark():
    a = noise(5, 5, .6, seed=160, ax=(3, .5), ridged=True); b = noise(14, 4, seed=161, ax=(2, .7)); v = lerp(.45, 1.35, a) * lerp(.85, 1.12, b); mo = step(.62, .8, noise(4, 4, seed=162)) * .4; return np.stack([v * lerp(1.05, .85, mo), v * lerp(.98, 1.1, mo), v * lerp(.9, .6, mo)], -1), a * 2.4 + b * .4, .95 + 0 * v
def L_paint():
    n = noise(6, 5, seed=170); f = noise(70, 2, seed=171); sc = noise(3, 5, .6, seed=172); ch = step(.02, .0, abs(sc - .5)) * step(.5, .7, noise(4, 3, seed=173)); v = lerp(.95, 1.04, n) * (1 - ch * .3); return grey(v), f * .06 - ch * .3, .38 + ch * .4 + n * .1

def L_wood():
    g1 = noise(2, 5, .6, 180, ax=(1, 12)); g2 = noise(6, 4, .55, 181, ax=(1, 22)); r = np.sin((g1 * 9 + Y * 3) * 2 * np.pi) * .5 + .5; v = lerp(.86, 1.1, g1) * lerp(.9, 1.04, r) * lerp(.9, 1.06, g2); return np.stack([v * 1.03, v * .99, v * .92], -1), g2 * .12 + r * .05, .5 + .15 * g2
def L_fabric():
    a = np.sin(X * 96 * 2 * np.pi) * .5 + .5; b = np.sin(Y * 96 * 2 * np.pi) * .5 + .5; ch = ((X * 96).astype(int) + (Y * 96).astype(int)) % 2; h = np.where(ch, a, b); n = noise(5, 4, seed=190); v = lerp(.84, 1.1, h) * lerp(.92, 1.06, n); return grey(v), h * .22, .97 + 0 * v

LAYERS = [L_grass, L_dirt, L_sand, L_rock, L_asphalt, L_plaster, L_brick, L_planks, L_roof, L_stone, L_paving, L_metal, L_tile, L_concrete, L_leaf, L_parquet, L_cobble, L_bark, L_paint, L_wood, L_fabric]
TILE = [3, 3, 3, 4.5, 3, 3, 2, 2.4, 2.4, 3, 2.4, 2, 1.8, 4, 1.6, 2, 2, 1.4, 2, 1.2, .5]

def normal(h, metres):
    k = N / 96. * 1.0  # height unit ~ a few centimetres, softened so close lights do not sparkle
    h = blur(h, .6); dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = 1 / np.sqrt(dx * dx + dy * dy + 1); return -dx * l, dy * l

def surfaces():
    A, B = [], []
    for fn, m in zip(LAYERS, TILE):
        c, h, r = fn(); c = np.clip(c, 0, 3); c /= c.reshape(-1, 3).mean(0).mean(); A.append(np.clip(c * 127.5, 0, 255)); nx, ny = normal(h, m)
        B.append(np.stack([nx * 127.5 + 127.5, ny * 127.5 + 127.5, np.clip(r, 0, 1) * 255], -1))
    for name, S, q in (('albedo', A, 82), ('normal', B, 80)):
        im = Image.fromarray(np.concatenate(S).astype(np.uint8)); im.save(f'{OUT}/{name}.webp', quality=q, method=6)
        im.resize((N // 2, N // 2 * len(S)), Image.BOX).save(f'{OUT}/{name}_s.webp', quality=q, method=6)
    im.resize((128, 128 * len(S))).save('/tmp/n.png'); s = Image.new('RGB', (256 * 7, 256 * 3)); 
    for i, a in enumerate(A): s.paste(Image.fromarray(a.astype(np.uint8)).resize((256, 256)), (i % 7 * 256, i // 7 * 256))
    s.save(os.environ.get('SHEET', '/tmp/sheet.png'))

# ------------------------------------------------------------------ foliage: 4 x 2 cells of 512 px, alpha cut-outs
def leafshape(d, x, y, L, W, a, col, vein=True):
    pts = []; c, s = np.cos(a), np.sin(a)
    for t in np.linspace(0, 1, 9): w = W * np.sin(np.pi * t ** .8) * (1 - .25 * t); pts.append((t * L, w))
    P = pts + [(u, -v) for u, v in pts[::-1]]; d.polygon([(x + u * c - v * s, y + u * s + v * c) for u, v in P], fill=col)
    if vein: d.line((x, y, x + L * .93 * c, y + L * .93 * s), fill=tuple(int(min(255, k * 1.25)) for k in col[:3]) + (255,), width=max(1, int(W * .12)))
def shade(rng, base, lo=.62, hi=1.2):
    k = lo + rng.random() * (hi - lo); w = 1 + (rng.random() - .5) * .22; return (int(min(255, base[0] * k * w)), int(min(255, base[1] * k)), int(min(255, base[2] * k / w)), 255)
S = 1024
def cell(kind, seed):
    rng = np.random.default_rng(seed); im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); C = S / 2; br = (86, 62, 40, 255)
    if kind in ('oak', 'olive', 'bush'):
        base = {'oak': (104, 142, 52), 'olive': (138, 152, 104), 'bush': (88, 128, 52)}[kind]; L0, W0, n = {'oak': (84, 24, 420), 'olive': (74, 11, 520), 'bush': (62, 22, 560)}[kind]
        for k in range(13):
            a = k / 13 * 2 * np.pi + rng.random() * .4; r = C * (.6 + rng.random() * .22); d.line((C, C, C + np.cos(a) * r, C + np.sin(a) * r), fill=br, width=7)
        L = []
        for _ in range(n):
            a = rng.random() * 2 * np.pi; r = C * .84 * np.sqrt(rng.random()) * (.86 + .14 * np.sin(a * 5 + seed)); L.append((r, a))
        for i, (r, a) in enumerate(sorted(L, key=lambda q: rng.random())):
            t = i / n; q = shade(rng, base, .5 + .3 * t, .85 + .45 * t); leafshape(d, C + np.cos(a) * r - np.cos(a) * 30, C + np.sin(a) * r - np.sin(a) * 30, L0 * (.7 + rng.random() * .6), W0 * (.8 + rng.random() * .5), a + (rng.random() - .5) * 1.9, q)
    elif kind in ('fir', 'pine'):
        base = (54, 92, 58) if kind == 'fir' else (84, 116, 58)
        if kind == 'fir':  # a flat branch growing to the right
            for sgn in (0, 1, -1):
                pass
            d.line((10, C, S * .95, C), fill=br, width=14)
            for t in np.linspace(.03, .93, 17):
                for sg in (-1, 1):
                    x = 10 + t * S * .92; L = ((1 - t) * C * .92 + 46) * (.74 + .34 * rng.random()); a = sg * (.95 - .25 * t + (rng.random() - .5) * .22); ex, ey = x + np.cos(a) * L, C + np.sin(a) * L; d.line((x, C, ex, ey), fill=br, width=6)
                    for u in np.linspace(.05, 1, int(L / 9)):
                        for q in (-1, 1):
                            px, py = x + (ex - x) * u, C + (ey - C) * u; b = a + q * (.75 + rng.random() * .25); l = 22 + rng.random() * 26; d.line((px, py, px + np.cos(b) * l, py + np.sin(b) * l), fill=shade(rng, base, .5, 1.35), width=6)
        else:
            for _ in range(74):
                a0 = rng.random() * 2 * np.pi; r = C * .7 * np.sqrt(rng.random()); x, y = C + np.cos(a0) * r, C + np.sin(a0) * r; k = .55 + .6 * rng.random()
                for _ in range(46): b = rng.random() * 2 * np.pi; l = 74 + rng.random() * 40; d.line((x, y, x + np.cos(b) * l, y + np.sin(b) * l), fill=shade(rng, tuple(v * k for v in base), .8, 1.25), width=4)
    elif kind == 'grass':
        for _ in range(150):
            x = S * (.08 + .84 * rng.random()); h = S * (.35 + .6 * rng.random()) * (1 - .5 * abs(x / S - .5) * 2 * .7); lean = (rng.random() - .5) * 260 + (x - C) * .35; w = 7 + rng.random() * 9; c = shade(rng, (118, 146, 60), .55, 1.25); P = []; Q = []
            for t in np.linspace(0, 1, 8): px, py = x + lean * t * t, S - h * t; ww = w * (1 - t) + .6; P.append((px - ww, py)); Q.append((px + ww, py))
            d.polygon(P + Q[::-1], fill=c)
    elif kind == 'flowers':
        for _ in range(90):
            x = S * (.08 + .84 * rng.random()); h = S * (.25 + .5 * rng.random()); lean = (rng.random() - .5) * 160; c = shade(rng, (104, 140, 62), .6, 1.15); d.line([(x + lean * t * t, S - h * t) for t in np.linspace(0, 1, 8)], fill=c, width=8)
            if rng.random() < .42:
                fx, fy = x + lean, S - h; col = [(238, 230, 214), (226, 74, 58), (240, 196, 62), (186, 120, 208)][int(rng.random() * 4)]
                for k in range(7): a = k / 7 * 2 * np.pi; leafshape(d, fx, fy, 38, 13, a, shade(rng, col, .85, 1.1), False)
                d.ellipse((fx - 11, fy - 11, fx + 11, fy + 11), fill=(232, 180, 50, 255))
    elif kind == 'ivy':
        for _ in range(520):
            x, y = rng.random(2) * S * .9 + S * .05
            if rng.random() > .35 + .65 * (1 - abs(x / S - .5) * 1.7): continue
            c = shade(rng, (62, 104, 48), .55, 1.2)
            for k in range(3): leafshape(d, x, y, 56, 22, np.pi / 2 + (k - 1) * .8 + rng.random() * .4, c)
    return im.resize((512, 512), Image.LANCZOS)
def foliage():
    kinds = ['oak', 'olive', 'fir', 'pine', 'bush', 'grass', 'flowers', 'ivy']; im = Image.new('RGBA', (2048, 1024)); 
    for i, k in enumerate(kinds): im.paste(cell(k, 300 + i), (i % 4 * 512, i // 4 * 512))
    a = np.asarray(im).astype(np.float32).copy()
    # bleed the leaf colour into the transparent area, otherwise the mipmaps get dark edges
    rgb, al = a[..., :3], a[..., 3:] / 255
    for r in (2, 6, 20, 60):
        w = np.asarray(Image.fromarray((al[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255 + 1e-3
        b = np.stack([np.asarray(Image.fromarray((rgb[..., c] * al[..., 0]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))) for c in range(3)], -1) / w; known = np.clip(al * 6, 0, 1); rgb = rgb * known + np.clip(b, 0, 255) * (1 - known); al = np.maximum(al, np.clip((w - .02) * 9, 0, 1))
    a[..., :3] = np.clip(rgb, 0, 255); im = Image.fromarray(a.astype(np.uint8)); im.save(f'{OUT}/foliage.webp', quality=82, method=6, exact=True, alpha_quality=88); im.resize((1024, 512), Image.BOX).save(f'{OUT}/foliage_s.webp', quality=82, method=6, exact=True)
    bg = Image.new('RGBA', im.size, (150, 180, 210, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1400, 700)).save(os.environ.get('FSHEET', '/tmp/fsheet.png'))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); import sys
    if 'f' not in sys.argv: surfaces()
    if 's' not in sys.argv: foliage()
