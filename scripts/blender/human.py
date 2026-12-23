"""Posed human base for the player characters, from the MakeHuman hm08 base mesh (CC0).
Set MH_DATA to a folder holding 3dobjs/, targets/ and rigs/standard/ (mpfb2 data layout)."""
from kit import *
import gzip, json
MH = os.environ.get('MH_DATA', ''); S = 1.1
JOINTS = ['pelvis', 'torso', 'head', 'armL_sh', 'armL_el', 'armR_sh', 'armR_el', 'legL_hip', 'legL_knee', 'legR_hip', 'legR_knee']

def to11(b):
    b = b.split(':')[1]; s = 'R' if b.startswith('Left') else 'L'   # game's R is +x
    if b == 'Hips': return 'pelvis'
    if b in ('Head',): return 'head'
    if 'UpLeg' in b: return f'leg{s}_hip'
    if 'Leg' in b or 'Foot' in b or 'Toe' in b: return f'leg{s}_knee'
    if 'ForeArm' in b or 'Hand' in b: return f'arm{s}_el'
    if b.endswith('Arm'): return f'arm{s}_sh'
    return 'torso'

THUMB = [float(x) for x in os.environ.get('THUMB', '40,-20,-20,-30,20').split(',')]
class Human:
    def __init__(h, targets, head=1.1, curl=(66, 84, 50), slim=1.):
        V = []; h.groups = {}; h.faces = {}; h.uvs = {}; g = None; vt = []
        for l in open(f'{MH}/3dobjs/base.obj'):
            t = l.split()
            if not t: continue
            if t[0] == 'v': V.append([float(x) for x in t[1:4]])
            elif t[0] == 'vt': vt.append((float(t[1]), float(t[2])))
            elif t[0] == 'g': g = t[1]
            elif t[0] == 'f':
                q = [x.split('/') for x in t[1:]]; f = [int(x[0]) - 1 for x in q]
                h.faces.setdefault(g, []).append(f); h.groups.setdefault(g, set()).update(f)
                h.uvs.setdefault(g, []).append([vt[int(x[1]) - 1] for x in q] if len(q[0]) > 1 and q[0][1] else [(0, 0)] * len(f))
        V = np.array(V)
        for name, w in targets.items():
            for l in gzip.open(f'{MH}/targets/{name}.target.gz', 'rt'):
                if l[0] == '#' or not l.strip(): continue
                i, x, y, z = l.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
        V *= .1 * S; body = sorted(h.groups['body']); V[:, 1] -= V[body, 1].min()
        rig = json.load(open(f'{MH}/rigs/standard/rig.mixamo.json'))['bones']; W = json.load(open(f'{MH}/rigs/standard/weights.mixamo.json'))['weights']
        W['mixamorig:Head'] = [x for x in W['mixamorig:Head'] if x[0] < 13380] + [[i, 1.] for g in h.groups if g.startswith('helper-') and ('eye' in g or 'teeth' in g or 'tongue' in g) for i in h.groups[g]]
        def head_of(b):
            d = rig[b]['head']; ids = sorted(h.groups[d['cube_name']]) if d['strategy'] == 'CUBE' else d['vertex_indices']; return V[ids].mean(0)
        H = {b: head_of(b) for b in rig}
        # bigger head and hands: a hero silhouette that still reads at 30 metres
        def zoom(names, c, k):
            w = np.zeros(len(V))
            for n in names:
                for i, x in W[n]: w[i] += x
            V[:] = V + (V - c) * ((k - 1) * np.clip(w, 0, 1))[:, None]
        zoom(['mixamorig:Head'], H['mixamorig:Neck'] + np.array([0, .02, 0]), head)
        for s in ('Left', 'Right'): zoom([b for b in rig if f'{s}Hand' in b], H[f'mixamorig:{s}Hand'], 1.1)
        H = {b: head_of(b) for b in rig}
        def rot(ax, a):
            a = rad(a); c, s = cos(a), sin(a)
            return np.array([[1, 0, 0], [0, c, -s], [0, s, c]]) if ax == 'x' else np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) if ax == 'z' else np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        def turn(a, d): return np.array(Matrix.Rotation(rad(d), 3, Vector(a)))
        R = {}
        for s, k in (('Left', 1), ('Right', -1)):
            p = f'mixamorig:{s}'
            def aim(a, b, to):   # shortest turn that points bone a->b along `to`
                u = H[p + b] - H[p + a]; u = Vector(u).normalized(); return np.array(u.rotation_difference(Vector(to).normalized()).to_matrix())
            sh = rot('z', -6 * k); R[p + 'Shoulder'] = sh
            arm = aim('Arm', 'ForeArm', (.15 * k, -1, -.02)); R[p + 'Arm'] = arm @ sh.T
            R[p + 'ForeArm'] = aim('ForeArm', 'Hand', (.07 * k, -1, .2)) @ arm.T
            leg = aim('UpLeg', 'Leg', (.035 * k, -1, .03)); R[p + 'UpLeg'] = leg; shin = aim('Leg', 'Foot', (.02 * k, -1, -.07)); R[p + 'Leg'] = shin @ leg.T
            R[p + 'Foot'] = shin.T
            ax_ = H[p + 'HandPinky1'] - H[p + 'HandIndex1']; ax_ = ax_ / np.linalg.norm(ax_) * (1 if ax_[2] > 0 else -1)   # the knuckle line: a real fist closes around it
            for n in ('Index', 'Middle', 'Ring', 'Pinky'):
                for j in range(3): R[f'{p}Hand{n}{j + 1}'] = turn(ax_, -(curl[j] + (n == 'Pinky') * 4 - (n == 'Index') * 6) * k)
            R[p + 'HandPinky1'] = R[p + 'HandPinky1'] @ turn(np.cross(ax_, H[p + 'HandPinky1'] - H[p + 'Hand']), float(os.environ.get('PK', '-22')) * k)
            along = H[p + 'HandMiddle1'] - H[p + 'Hand']; along /= np.linalg.norm(along)
            R[p + 'HandThumb1'] = turn(along, THUMB[0] * k) @ turn(ax_, THUMB[1] * k); R[p + 'HandThumb2'] = turn(ax_, THUMB[2] * k) @ turn(along, THUMB[4] * k); R[p + 'HandThumb3'] = turn(ax_, THUMB[3] * k)
        Ms = {}
        def M(b):
            if b in Ms: return Ms[b]
            pr = rig[b].get('parent'); P = M(pr) if pr else np.eye(4); r = np.eye(4)
            if b in R:
                c = (P @ np.append(H[b], 1))[:3]; r[:3, :3] = R[b]; r[:3, 3] = c - R[b] @ c
            Ms[b] = r @ P; return Ms[b]
        out = np.zeros_like(V); tot = np.zeros(len(V)); h.W = np.zeros((len(V), 11)); Vh = np.c_[V, np.ones(len(V))]
        for b, l in W.items():
            ids = np.array([i for i, _ in l]); w = np.array([x for _, x in l]); out[ids] += w[:, None] * (Vh[ids] @ M(b).T)[:, :3]; tot[ids] += w; h.W[ids, JOINTS.index(to11(b))] += w
        ok = tot > .01; out[ok] /= tot[ok, None]; out[~ok] = V[~ok]; h.W[ok] /= tot[ok, None]; h.W[~ok, 0] = 1
        lift = -out[body, 1].min(); out[:, 1] += lift; h.V = out; h.T = V
        J = lambda b: (M(b) @ np.append(H[b], 1))[:3] + np.array([0, lift, 0])
        h.J = {'pelvis': np.array([0, .92, 0]), 'torso': np.array([0, 1.07, 0]), 'head': J('mixamorig:Neck')}
        for s, k in (('R', 'Left'), ('L', 'Right')):
            h.J[f'arm{s}_sh'] = J(f'mixamorig:{k}Arm'); h.J[f'arm{s}_el'] = J(f'mixamorig:{k}ForeArm'); h.J[f'hand{s}'] = J(f'mixamorig:{k}HandMiddle1'); h.J[f'wrist{s}'] = J(f'mixamorig:{k}Hand')
            h.J[f'leg{s}_hip'] = J(f'mixamorig:{k}UpLeg'); h.J[f'leg{s}_knee'] = J(f'mixamorig:{k}Leg'); h.J[f'ankle{s}'] = J(f'mixamorig:{k}Foot')
        mid = {n: J(f'mixamorig:LeftHand{n}') for n in ('Index1', 'Index2', 'Index3', 'Pinky1', 'Pinky2', 'Pinky3', 'Middle1', 'Middle2', 'Middle3', 'Thumb2', 'Thumb3')}
        c = (mid['Index1'] + mid['Index2'] + mid['Index3'] + mid['Pinky1'] + mid['Pinky2'] + mid['Pinky3']) / 6; h.fist = c - h.J['armR_el']; a = mid['Index2'] - mid['Pinky2']; h.fist_axis = a / np.linalg.norm(a)
        for a, b in (('L', 'R'),):   # exact symmetry
            for n in ('arm{}_sh', 'arm{}_el', 'hand{}', 'wrist{}', 'leg{}_hip', 'leg{}_knee', 'ankle{}'):
                p, q = h.J[n.format(a)], h.J[n.format(b)]; m = (p * [-1, 1, 1] + q) / 2; h.J[n.format(b)] = m; h.J[n.format(a)] = m * [-1, 1, 1]
        for k in ('head', 'torso', 'pelvis'): h.J[k][0] = 0
        # settle the shoulders/armpits after the arms came down
        for g, it in (('body', 5), ('helper-tights', 7)):
            nb = {}
            for f in h.faces[g]:
                for a, b in zip(f, f[1:] + f[:1]): nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
            arm = h.W[:, 3] + h.W[:, 5]; sel = [i for i in nb if .02 < arm[i] < .98]
            for _ in range(it):
                new = {i: h.V[list(nb[i])].mean(0) for i in sel}
                for i in sel: h.V[i] = h.V[i] * .5 + new[i] * .5

    def part(h, group, keep, m, name='p', uv=False):
        """copy faces whose centre passes keep(centre) as an object with the 11 joint groups"""
        F, U = [], []
        for f, u in zip(h.faces[group], h.uvs[group]):
            if keep(h.V[f].mean(0)): F.append(f); U.append(u)
        ids = sorted({i for f in F for i in f}); ix = {i: k for k, i in enumerate(ids)}
        me = bpy.data.meshes.new(name); me.from_pydata([(h.V[i][0], -h.V[i][2], h.V[i][1]) for i in ids], [], [[ix[i] for i in f] for f in F]); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat(m)); h.weight(o, h.W[ids])
        if uv:
            l = me.uv_layers.new(name='UVMap'); k = 0
            for u in U:
                for c in u: l.data[k].uv = c; k += 1
        return o

    def weight(h, o, W):
        for v in list(o.vertex_groups): o.vertex_groups.remove(v)
        for j, n in enumerate(JOINTS):
            g = o.vertex_groups.new(name=n)
            for i in np.nonzero(W[:, j] > .02)[0]: g.add([int(i)], float(W[i, j]), 'REPLACE')

    def follow(h, o, joint=None, k=4, legs=False):
        """weights for modelled gear: rigid on one joint, or blended from the nearest body points"""
        n = len(o.data.vertices)
        if joint: W = np.zeros((n, 11)); W[:, JOINTS.index(joint)] = 1
        else:
            from mathutils.kdtree import KDTree
            ids = sorted(h.groups['helper-tights'])
            if legs: ids = [i for i in ids if h.W[i][3:7].sum() < .3]
            t = KDTree(len(ids))
            for i in ids: t.insert((h.V[i][0], -h.V[i][2], h.V[i][1]), i)
            t.balance(); W = np.zeros((n, 11))
            for v in o.data.vertices:
                for _, i, d in t.find_n(v.co, k): W[v.index] += h.W[i] / (d + .004)
            W /= W.sum(1, keepdims=True)
            for v in o.data.vertices:   # below the armpit a thing is either on the arm or on the body, never between
                x, y = v.co.x, v.co.z; w = W[v.index]
                if legs: w[3:7] = 0; w /= max(1e-6, w.sum()); continue   # trousers never hang from a hand
                if y > 1.27: continue
                if abs(x) > .205 + max(0, 1.05 - y) * .02 and y > .75: w[:] = 0; w[JOINTS.index('armR_el' if x > 0 else 'armL_el')] = 1
                elif abs(x) < .19: w[3:7] = 0; w /= max(1e-6, w.sum())
        h.weight(o, W); return o

def armature(h, name='rig'):
    a = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, a); bpy.context.collection.objects.link(o); active(o); bpy.ops.object.mode_set(mode='EDIT')
    par = {'torso': 'pelvis', 'head': 'torso', 'armL_sh': 'torso', 'armR_sh': 'torso', 'armL_el': 'armL_sh', 'armR_el': 'armR_sh', 'legL_hip': 'pelvis', 'legR_hip': 'pelvis', 'legL_knee': 'legL_hip', 'legR_knee': 'legR_hip'}
    for n in JOINTS:
        e = a.edit_bones.new(n); p = h.J[n]; e.head = (p[0], -p[2], p[1]); e.tail = e.head + Vector((0, 0, .1)); e.use_connect = False
    for c, p in par.items(): a.edit_bones[c].parent = a.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT'); return o

def skin(o, arm):
    # at most 4 joints per vertex, then the armature
    o.parent = arm; md = o.modifiers.new('rig', 'ARMATURE'); md.object = arm; return o
