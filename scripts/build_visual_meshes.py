"""Author compact original game props in Blender and bake meshes into a Three.js module.
Run: blender -b -t 2 -P scripts/build_visual_meshes.py
"""
import bpy
import bmesh
import json
import math
import sys
from pathlib import Path
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
assets = {}
source_objects = {}


def box(name, loc, size, bevel=0.01, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Machined edges', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod = obj.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
    return obj


def ring(name, loc, outer, inner, depth, sides=16):
    vertices = []
    for z, radius in [(-depth / 2, outer), (depth / 2, outer),
                      (depth / 2, inner), (-depth / 2, inner)]:
        vertices.extend((radius * math.cos(i * math.tau / sides),
                         radius * math.sin(i * math.tau / sides), z)
                        for i in range(sides))
    faces = []
    for layer in range(4):
        a, b = layer * sides, ((layer + 1) % 4) * sides
        faces.extend((a + i, a + (i + 1) % sides, b + (i + 1) % sides, b + i)
                     for i in range(sides))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    return obj


def export(name, objects):
    source_objects[name] = objects
    deps = bpy.context.evaluated_depsgraph_get()
    vertices, indices, lookup = [], [], {}
    for obj in objects:
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            for i in tri.loops:
                loop = mesh.loops[i]
                p = obj.matrix_world @ mesh.vertices[loop.vertex_index].co
                n = obj.matrix_world.to_3x3() @ mesh.corner_normals[i].vector
                n.normalize()
                # Blender Z-up to Three.js Y-up. Front is local +Z in the game.
                vals = tuple(round(v, 5) for v in (p.x, p.z, -p.y, n.x, n.z, -n.y))
                if vals not in lookup:
                    lookup[vals] = len(vertices) // 6
                    vertices.extend(vals)
                indices.append(lookup[vals])
        evaluated.to_mesh_clear()
    assets[name] = [vertices, indices]

# Ventilation grille mounted flush to a wall, including frame and inclined louvers.
vent = [box('Vent backing', (0, 0, 0), (0.78, 0.045, 0.56), 0.012)]
for x in [-0.38, 0.38]:
    vent.append(box('Vent upright', (x, -0.035, 0), (0.055, 0.055, 0.61), 0.008))
for z in [-0.28, 0.28]:
    vent.append(box('Vent sill', (0, -0.035, z), (0.78, 0.055, 0.055), 0.008))
for i in range(6):
    slat = box('Angled louver', (0, -0.045, (i - 2.5) * 0.084), (0.69, 0.045, 0.045), 0.006)
    slat.rotation_euler.x = math.radians(24)
    vent.append(slat)
export('vent', vent)

# Armoured articulated kneecap, narrow enough to follow the existing rig.
plate = [box('Armour shell', (0, 0, 0), (0.15, 0.045, 0.17), 0.018),
         box('Raised centre', (0, -0.029, 0), (0.082, 0.022, 0.11), 0.009)]
for x in [-0.057, 0.057]:
    plate.append(box('Armour fastener', (x, -0.029, 0.048), (0.019, 0.018, 0.022), 0.004))
export('armour', plate)

# Six-spoke cast rim with an open centre and real machined radial geometry.
rim = [ring('Rim barrel', (0, 0, 0), 0.20, 0.168, 0.052, 16),
       ring('Hub flange', (0, 0, 0), 0.072, 0.038, 0.045, 12)]
for i in range(6):
    a = i * math.tau / 6
    spoke = box('Cast spoke', (0.118 * math.cos(a), 0.118 * math.sin(a), 0.006),
                (0.115, 0.033, 0.045), 0.004, 1)
    spoke.rotation_euler.z = a
    rim.append(spoke)
export('rim', rim)

# Wall-mounted breaker enclosure with inset panels and a locking latch.
panel = [box('Breaker body', (0, 0, 0), (0.62, 0.17, 0.78), .026),
         box('Raised door', (0, -.10, 0), (.54, .06, .69), .02),
         box('Latch', (.22, -.145, 0), (.075, .04, .11), .008)]
for z in [-.24, .24]:
    panel.append(box('Hinge', (-.28, -.095, z), (.045, .07, .12), .006))
for i in range(3):
    panel.append(box('Stamped reinforcement', (-.08, -.14, -.20 + i * .12), (.30, .024, .023), .004))
export('breaker', panel)

# Stone window surround with sill, jambs and a rain-shedding lintel.
window = [box('Stone sill', (0, -.07, -.5), (1.24, .22, .095), .012, 1),
          box('Stone lintel', (0, -.045, .5), (1.17, .14, .10), .01, 1)]
for x in [-.53, .53]:
    window.append(box('Stone jamb', (x, -.035, 0), (.095, .12, 1.0), 0))
export('window', window)

# The receiver/grip shapes are scaled by the game weapon models.
export('receiver', [box('Faceted alloy receiver', (0,0,0), (1,1,1), .11, 2)])

# Sculpt vehicle shells as closed cross-sectional lofts, with actual wheel-well cuts.
def loft(name, sections, make_profile):
    verts = []
    for longitudinal, width, lo, hi in sections:
        verts.extend((x, longitudinal, z) for x, z in make_profile(width, lo, hi))
    n = len(verts) // len(sections)
    faces = [tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))]
    for j in range(len(sections) - 1):
        for i in range(n):
            a = j * n + i
            b = j * n + ((i + 1) % n)
            faces.append((a, b, b + n, a + n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


def shell_profile(w, lo, hi):
    h = hi - lo
    return [(-w*.82,lo),(-w*.98,lo+h*.23),(-w,lo+h*.67),(-w*.94,hi-h*.10),
            (-w*.76,hi),(0,hi+h*.018),(w*.76,hi),(w*.94,hi-h*.10),
            (w,lo+h*.67),(w*.98,lo+h*.23),(w*.82,lo),(0,lo-h*.01)]


def cabin_profile(w, lo, hi):
    return [(-w,lo),(-w*.93,lo+(hi-lo)*.35),(-w*.73,hi-(hi-lo)*.07),
            (-w*.56,hi),(0,hi+.012),(w*.56,hi),(w*.73,hi-(hi-lo)*.07),
            (w*.93,lo+(hi-lo)*.35),(w,lo),(0,lo)]

vehicle_specs = {
    'sedan': (4.4,1.8,1.45,1.36,.92,-1.62,-1.1,.25,1.02),
    'hatch': (3.7,1.68,1.50,1.16,.92,-1.73,-1.32,-.1,.70),
    'suv': (4.6,1.92,1.78,1.42,1.08,-2.05,-1.68,0,.92),
    'sport': (4.3,1.9,1.18,1.32,.78,-1.44,-.72,-.16,.70),
    'van': (5.2,2.0,2.30,1.62,1.15,-2.45,-2.15,0,1.05),
}
for name, (length,width,height,wheel,belt,back,back_top,front_top,front) in vehicle_specs.items():
    hl, hw = length / 2, width / 2
    if name == 'van':
        sections = [(-hl,hw*.84,.31,height-.18),(-hl+.12,hw,.30,height-.01),
                    (-hl+.35,hw,.30,height),(0,hw,.30,height),
                    (hl-1.42,hw,.31,height-.03),(hl-.82,hw*.98,.31,belt),
                    (hl-.14,hw*.94,.34,.92),(hl,hw*.76,.37,.75)]
    else:
        sections = [(-hl,hw*.80,.34,belt-.19),(-hl+.11,hw*.95,.30,belt-.06),
                    (-hl+.32,hw,.30,belt),(back,hw,.30,belt),
                    (front,hw,.30,belt),(hl-.38,hw*.97,.31,belt-.09),
                    (hl-.11,hw*.89,.35,belt-.22),(hl,hw*.77,.39,belt-.30)]
        sections = sorted(sections)
    chassis = loft(name + ' sculpted body', sections, shell_profile)
    bpy.context.view_layer.objects.active = chassis
    for y in [-wheel,wheel]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.415, depth=width+1,
                                           location=(0,y,.34), rotation=(0,math.pi/2,0))
        cutter = bpy.context.object
        bpy.context.view_layer.objects.active = chassis
        boolean = chassis.modifiers.new('Wheel opening','BOOLEAN')
        boolean.operation='DIFFERENCE'
        boolean.solver='EXACT'
        boolean.object=cutter
        bpy.ops.object.modifier_apply(modifier=boolean.name)
        bpy.data.objects.remove(cutter,do_unlink=True)
    # Weighted corner normals keep the bonnet/doors clean across the sculpted transitions.
    bevel = chassis.modifiers.new('Body edge fillets','BEVEL')
    bevel.width=.018
    bevel.segments=1
    bevel.limit_method='ANGLE'
    chassis.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL')
    export(name + 'Body',[chassis])
    if name != 'van':
        canopy = loft(name+' panoramic cabin',[(back,hw*.86,belt-.03,belt+.04),
            (back_top,hw*.85,belt-.01,height-.012),
            (front_top,hw*.85,belt-.01,height-.012),(front,hw*.86,belt-.03,belt+.025)],cabin_profile)
        canopy.modifiers.new('Smooth surface normals','WEIGHTED_NORMAL')
        export(name+'Cabin',[canopy])

# Recessed bore with two real concentric surfaces. Axis is the game Y axis.
export('muzzle', [ring('Muzzle collar', (0, 0, 0), 0.023, 0.0125, 0.022, 16),
                  ring('Inner lip', (0, 0, 0.011), 0.020, 0.0125, 0.006, 16)])

# Sculpted irregular mountain profile; game instances this as background terrain.
vertices = [(0, -0.04, 0.94)]
for j, (r, h) in enumerate([(0.23, .79), (0.48, .54), (0.72, .25), (1.0, 0.0)]):
    for i in range(16):
        a = i * math.tau / 16
        radius = r * (1 + 0.16 * math.sin(a * 3 + j) + 0.09 * math.cos(a * 5 - j))
        z = h + .09 * math.sin(a * 5 + j) * (1 - r)
        vertices.append((radius * math.cos(a), radius * math.sin(a), z))
faces = [(0, 1 + i, 1 + (i + 1) % 16) for i in range(16)]
for j in range(3):
    for i in range(16):
        a, b, c, d = 1 + j * 16 + i, 1 + j * 16 + (i + 1) % 16, 1 + (j + 1) * 16 + (i + 1) % 16, 1 + (j + 1) * 16 + i
        faces.extend([(a, d, b), (b, d, c)])
mesh = bpy.data.meshes.new('Ridge')
mesh.from_pydata(vertices, [], faces)
mesh.update()
obj = bpy.data.objects.new('Ridge', mesh)
bpy.context.collection.objects.link(obj)
export('ridge', [obj])

out = ROOT / 'public/js/visual_mesh_data.js'
with out.open('w', encoding='utf8') as f:
    f.write('// Generated from scripts/build_visual_meshes.py using Blender. Position/normal pairs and triangle indices.\nexport const VISUAL_MESHES = {\n')
    for name, data in assets.items():
        f.write('  ' + name + ': ' + json.dumps(data, separators=(',', ':')) + ',\n')
    f.write('};\n')
print('Exported:', {name: len(data[1]) // 3 for name, data in assets.items()})

# Optional editable library: group the original modelling objects by asset and
# move each assembly to a review-friendly location without rescaling its parts.
if '--' in sys.argv:
    args = sys.argv[sys.argv.index('--') + 1:]
    if len(args) == 2 and args[0] == '--library':
        library_path = Path(args[1]).resolve()
        for i, (name, objects) in enumerate(source_objects.items()):
            collection = bpy.data.collections.new(name)
            bpy.context.scene.collection.children.link(collection)
            offset = Vector(((i % 5) * 4.5, (i // 5) * 6.0, 0))
            for obj in objects:
                for old_collection in list(obj.users_collection):
                    old_collection.objects.unlink(obj)
                collection.objects.link(obj)
                obj.location += offset
                color = (0.33, 0.39, 0.43, 1.0)
                if name.endswith('Body'): color = (0.32, 0.045, 0.035, 1.0)
                if name.endswith('Cabin'): color = (0.035, 0.11, 0.17, 1.0)
                if name == 'ridge': color = (0.29, 0.34, 0.27, 1.0)
                material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
                material.diffuse_color = color
                obj.data.materials.clear()
                obj.data.materials.append(material)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == 'VIEW_3D':
                    space = area.spaces.active
                    space.shading.color_type = 'MATERIAL'
                    space.region_3d.view_location = (8.5, 9.0, 0.5)
                    space.region_3d.view_distance = 31.0
                    space.region_3d.view_rotation = Euler((math.radians(52), 0, math.radians(22))).to_quaternion()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(library_path))
