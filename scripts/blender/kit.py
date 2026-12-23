"""Small modelling kit for the Calvanico GLB assets (run with Blender's Python: bpy).

Everything is authored in GAME axes: x right, y up, z towards the viewer. Blender is z-up,
so `B()` converts on the way in and the glTF exporter converts back on the way out.
Material names are the contract with the game (public/js/kit.js recolours by name).
"""
import bpy, bmesh, math, os, subprocess, sys
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'models')
G2B = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
pi, sin, cos, rad = math.pi, math.sin, math.cos, math.radians

PALETTE = {}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PALETTE.clear()

def mat(name, color=(.6, .6, .6), rough=.6, metal=0., emit=0.):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    if isinstance(color, int): color = tuple(srgb((color >> s & 255) / 255) for s in (16, 8, 0))
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*color, 1); p.inputs['Emission Strength'].default_value = emit
    m.use_backface_culling = True
    PALETTE[name] = color
    return m

def srgb(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

def mesh(name, verts, faces, m=None):
    """verts in game axes"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(v[0], -v[2], v[1]) for v in verts], [], [tuple(int(i) for i in f) for f in faces]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m is not None: me.materials.append(mat(m) if isinstance(m, str) else m)
    return o

def _bm(o, fn):
    bm = bmesh.new(); bm.from_mesh(o.data); r = fn(bm); bm.to_mesh(o.data); bm.free(); o.data.update(); return r

def fix(o):
    _bm(o, lambda bm: (bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6), bmesh.ops.recalc_face_normals(bm, faces=bm.faces))); return o

def active(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; return o

def apply(o):
    active(o)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    return o

def mod(o, kind, **kw):
    md = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(md, k, v)
    return apply(o)

def bev(o, w=.004, seg=2, angle=35):
    if w <= 0: return o
    return mod(o, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=rad(angle), harden_normals=False)

def at(o, pos=(0, 0, 0), rot=(0, 0, 0), scale=1):
    """move/rotate/scale in game axes, baked into the mesh"""
    s = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    M = Matrix.Translation(pos) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))
    o.data.transform(G2B @ M @ G2B.inverted())
    if s[0] * s[1] * s[2] < 0: o.data.flip_normals()
    o.data.update(); return o

def dup(o, **kw):
    c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); return at(c, **kw) if kw else c

def mirror(o): return at(dup(o), scale=(-1, 1, 1))

def box(sx, sy, sz, m, pos=(0, 0, 0), rot=(0, 0, 0), b=.004, seg=2):
    x, y, z = sx / 2, sy / 2, sz / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)]
    o = fix(mesh('box', v, f, m)); bev(o, min(b, min(sx, sy, sz) * .45), seg); return at(o, pos, rot)

def lathe(prof, m, n=24, pos=(0, 0, 0), rot=(0, 0, 0), b=0, arc=1.0, scale=1):
    """prof: [(radius, y)] bottom to top; radius 0 closes the end"""
    v, f = [], []; rows = []
    full = arc >= .999; k = n if full else n + 1
    for r, y in prof:
        if r < 1e-6: rows.append([len(v)] * k); v.append((0, y, 0)); continue
        rows.append(list(range(len(v), len(v) + k)))
        for i in range(k):
            a = 2 * pi * arc * i / n; v.append((r * sin(a), y, r * cos(a)))
    for a, c in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % k; q = [a[i], a[j], c[j], c[i]]; q = [x for t, x in enumerate(q) if x not in q[:t]]
            if len(q) > 2: f.append(q)
    if full:
        for row, flip in ((rows[0], True), (rows[-1], False)):
            if row[0] != row[1]: f.append(row[::-1] if flip else row)
    o = fix(mesh('lathe', v, f, m)); bev(o, b, 2); return at(o, pos, rot, scale)

def cyl(r, h, m, n=20, pos=(0, 0, 0), rot=(0, 0, 0), b=.002, r2=None, seg=2):
    """centred on y"""
    o = lathe([(r, -h / 2), (r if r2 is None else r2, h / 2)], m, n)
    if b: bev(o, min(b, h * .45, r * .45), seg, 50)
    return at(o, pos, rot)

def ball(r, m, pos=(0, 0, 0), n=16, scale=1, rot=(0, 0, 0)):
    k = max(4, n // 2)
    return lathe([(r * sin(pi * i / k) if 0 < i < k else 0, -r * cos(pi * i / k)) for i in range(k + 1)], m, n, pos, rot, scale=scale)

def torus(R, r, m, pos=(0, 0, 0), rot=(0, 0, 0), n=28, k=10, scale=1, arc=1.0):
    """ring lying in the xz plane"""
    pts = [(R * sin(2 * pi * arc * i / n), 0, R * cos(2 * pi * arc * i / n)) for i in range(n if arc >= .999 else n + 1)]
    return at(tube(pts, r, m, k, closed=arc >= .999), pos, rot, scale)

def extrude(poly, d, m, pos=(0, 0, 0), rot=(0, 0, 0), b=.003, seg=2):
    """poly in xy (counter-clockwise), depth d centred on z"""
    n = len(poly); v = [(x, y, -d / 2) for x, y in poly] + [(x, y, d / 2) for x, y in poly]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = fix(mesh('ext', v, f, m)); bev(o, b, seg, 28); return at(o, pos, rot)

def curve(pts, n=8, closed=False):
    """catmull-rom through the points"""
    P = [np.array(p, float) for p in pts]; out = []; N = len(P)
    for i in range(N if closed else N - 1):
        g = lambda k: P[k % N] if closed else P[min(max(k, 0), N - 1)]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return [tuple(p) for p in out]

def tube(pts, r, m, k=8, closed=False, up=None, flat=1., caps=True):
    """r: number, list, or f(t). flat squashes the section along the frame's second axis"""
    P = [Vector(p) for p in pts]; n = len(P); v, f = [], []
    R = (lambda i: r(i / (n - 1))) if callable(r) else (lambda i: r[i]) if isinstance(r, (list, tuple, np.ndarray)) else (lambda i: r)
    side = None
    for i, p in enumerate(P):
        t = (P[(i + 1) % n] - P[i - 1]) if closed or 0 < i < n - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])
        t.normalize()
        if side is None or up is not None:
            u = Vector(up) if up is not None else (Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0)))
            side = t.cross(u).normalized()
        else: side = (side - t * side.dot(t)).normalized()
        nn = side.cross(t)
        for j in range(k):
            a = 2 * pi * j / k; q = p + side * (cos(a) * R(i)) + nn * (sin(a) * R(i) * flat); v.append(tuple(q))
    for i in range(n if closed else n - 1):
        a, b = i * k, ((i + 1) % n) * k
        for j in range(k): f.append((a + j, a + (j + 1) % k, b + (j + 1) % k, b + j))
    if caps and not closed: f += [tuple(range(k))[::-1], tuple((n - 1) * k + j for j in range(k))]
    return fix(mesh('tube', v, f, m))

def loft(loops, m, caps=True, closed=True):
    k = len(loops[0]); v = [p for l in loops for p in l]; f = []
    for i in range(len(loops) - 1):
        for j in range(k if closed else k - 1):
            f.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    if caps and closed: f += [tuple(range(k))[::-1], tuple((len(loops) - 1) * k + j for j in range(k))]
    return fix(mesh('loft', v, f, m))

def ell(cx, cy, cz, rx, rz, n=20, p=2., yaw=0):
    """superellipse ring at height cy"""
    out = []
    for i in range(n):
        a = 2 * pi * i / n; c, s = cos(a), sin(a)
        out.append((cx + rx * abs(c) ** (2 / p) * (1 if c >= 0 else -1), cy, cz + rz * abs(s) ** (2 / p) * (1 if s >= 0 else -1)))
    return out

def hull(pts, m):
    o = mesh('hull', pts, [], m)
    def fn(bm):
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=list({e for e in r['geom_interior'] + r['geom_unused'] if isinstance(e, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _bm(o, fn); return o

def join(objs, name='part'):
    objs = [o for o in objs if o is not None]
    active(objs[0])
    for o in objs[1:]: o.select_set(True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o

def melt(objs, m, voxel=.006, smooth=6, tris=None):
    """organic union: join, voxel remesh, relax, reduce"""
    o = join(objs) if isinstance(objs, (list, tuple)) else objs
    mod(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    if smooth: mod(o, 'SMOOTH', factor=.5, iterations=smooth)
    if tris: reduce(o, tris)
    o.data.materials.clear(); o.data.materials.append(mat(m)); return o

def ntris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def reduce(o, tris):
    n = ntris(o)
    if n > tris: mod(o, 'DECIMATE', ratio=tris / n)
    return o

def cut(o, tool, op='DIFFERENCE'):
    md = o.modifiers.new('b', 'BOOLEAN'); md.object = tool; md.operation = op; md.solver = 'EXACT'; md.use_hole_tolerant = True
    apply(o); bpy.data.objects.remove(tool); return o

def sub(o, lv=1): return mod(o, 'SUBSURF', levels=lv, render_levels=lv)

def solid(o, t): return mod(o, 'SOLIDIFY', thickness=t, offset=-1)

def displace(o, fn):
    """fn(pos, normal) in game axes -> distance along the normal"""
    me = o.data; ns = [Vector(v.normal) for v in me.vertices]
    for v, nn in zip(me.vertices, ns): v.co += nn * fn(Vector((v.co.x, v.co.z, -v.co.y)), Vector((nn.x, nn.z, -nn.y)))
    me.update(); return o

def smooth(o, angle=38, weighted=False):
    me = o.data
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=rad(angle))
    if weighted: mod(o, 'WEIGHTED_NORMAL', keep_sharp=True, weight=60)
    return o

_dirs = None
def _rays(n):
    out = []
    for i in range(n):
        z = 1 - (i + .5) / n * .98; a = i * 2.399963; r = math.sqrt(1 - z * z); out.append(Vector((r * cos(a), r * sin(a), z)))
    return out

def ao(o, others=(), dist=.35, n=28, gain=1.0, floor=.25, keep=False):
    """bake occlusion into the vertex colours ('Color'), optionally multiplying what is there"""
    V, F = [], []
    for x in [o, *others]:
        b = len(V); V += [v.co.copy() for v in x.data.vertices]; F += [[b + i for i in p.vertices] for p in x.data.polygons]
    tree = BVHTree.FromPolygons(V, F); rays = _rays(n); me = o.data; vals = np.ones(len(me.vertices))
    for v in me.vertices:
        q = Vector((0, 0, 1)).rotation_difference(v.normal); org = v.co + v.normal * .0016; hit = 0.
        for d in rays:
            h = tree.ray_cast(org, q @ d, dist)
            if h[0] is not None: hit += 1 - (h[3] / dist) ** .8
        vals[v.index] = max(floor, 1 - gain * hit / n)
    att = me.color_attributes.get('Color')
    if att is None: att = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); keep = False
    old = np.ones(len(vals) * 4); 
    if keep: att.data.foreach_get('color', old)
    old = old.reshape(-1, 4); old[:, :3] *= vals[:, None]; att.data.foreach_set('color', old.ravel()); me.color_attributes.active_color = att
    return o

def tint(o, fn):
    """fn(pos game axes, normal) -> rgb multiplier written to the vertex colours"""
    me = o.data; att = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a = []
    for v in me.vertices: a += [*fn(Vector((v.co.x, v.co.z, -v.co.y)), Vector((v.normal.x, v.normal.z, -v.normal.y))), 1]
    att.data.foreach_set('color', a); me.color_attributes.active_color = att; return o

def boxuv(o, scale=1.):
    """world-size box projection so tiling fabric/wood/brick details keep one size everywhere"""
    me = o.data; uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u = (c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y); uv.data[li].uv = (u[0] * scale, u[1] * scale)
    return o

def export(path, objs=None, compress=True, uv=True):
    path = os.path.join(OUT, path); os.makedirs(os.path.dirname(path), exist_ok=True); tmp = path + '.raw.glb'
    for o in bpy.data.objects: o.select_set(objs is None or o in objs)
    bpy.ops.export_scene.gltf(filepath=tmp, use_selection=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_texcoords=uv, export_animations=False, export_yup=True, export_influence_nb=4, export_def_bones=False)
    cli = os.environ.get('GLTF_TRANSFORM', 'gltf-transform')
    if compress:
        r = subprocess.run([*cli.split(), 'meshopt', tmp, path, '--level', 'high'], capture_output=True, text=True)
        if r.returncode: print(r.stdout, r.stderr); raise SystemExit('gltf-transform failed')
        os.remove(tmp)
    else: os.replace(tmp, path)
    print('GLB', os.path.relpath(path, ROOT), os.path.getsize(path) // 1024, 'KB', sum(ntris(o) for o in (objs or bpy.data.objects) if o.type == 'MESH'), 'tris')

def shot(path, cam=(0, 1.2, 5), look=(0, 1, 0), fov=30, res=(900, 700), samples=16, colors=True):
    """quick Cycles look, for the author only"""
    sc = bpy.context.scene
    for m in bpy.data.materials:
        if not m.use_nodes or m.node_tree.nodes.get('aoMul'): continue
        nt = m.node_tree; p = nt.nodes.get('Principled BSDF')
        if p is None or not colors: continue
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; x = nt.nodes.new('ShaderNodeMix'); x.name = 'aoMul'; x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        x.inputs[6].default_value = p.inputs['Base Color'].default_value[:]; nt.links.new(a.outputs[0], x.inputs[7]); nt.links.new(x.outputs[2], p.inputs['Base Color'])
    extra = []
    def add(o): extra.append(o); bpy.context.collection.objects.link(o); return o
    for pos, e, s in (((3, 4, 4), 420, 2), ((-4, 3, 2), 160, 3), ((0, 4, -4), 260, 2)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; o = add(bpy.data.objects.new('l', l)); p = Vector((pos[0], -pos[2], pos[1])); o.location = p
        o.rotation_euler = (Vector((look[0], -look[2], look[1])) - p).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.angle = rad(fov); o = add(bpy.data.objects.new('c', c)); p = Vector((cam[0], -cam[2], cam[1])); o.location = p
    o.rotation_euler = (Vector((look[0], -look[2], look[1])) - p).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o
    w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .36, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6; sc.world = w
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = path; sc.view_settings.view_transform = 'AgX'
    bpy.ops.render.render(write_still=True)
    for o in extra: bpy.data.objects.remove(o)
