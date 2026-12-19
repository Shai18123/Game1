# Builds every game piece as a low-poly model and exports assets/models.glb.
# Run:  blender -b --factory-startup --python blender/make_models.py -- <project folder>
# Materials named "Tint" are recoloured in the game (faction or suit colour).
import bpy, math, sys, os

ROOT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.getcwd()
bpy.ops.wm.read_factory_settings(use_empty=True)

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

MATS = {}
def M(name, col, emit=0.0, rough=0.85):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*lin(col), 1)
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(col), 1)
        b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*lin(col), 1)
    MATS[name] = m; return m

TINT = M('Tint', '#dddddd')
BARK, WOOD, PLANK = M('Bark', '#6e4a2c'), M('Wood', '#a8743f'), M('Plank', '#c9965a')
STONE, DSTONE, MOSS = M('Stone', '#9a9690'), M('DarkStone', '#6d6a66'), M('Moss', '#5f8f3a')
BLACK, WHITE, GOLD = M('Black', '#1b1b1f'), M('White', '#f4f1ea'), M('Gold', '#e7bd4f', rough=0.4)
EMBER = M('Ember', '#ffb347', emit=4)
LEAF1, LEAF2, LEAF3 = M('Leaf', '#3f8a3e'), M('LeafDark', '#2c6b36'), M('LeafLight', '#68a845')

PARTS = []
OPS = {'cube': bpy.ops.mesh.primitive_cube_add, 'cyl': bpy.ops.mesh.primitive_cylinder_add,
       'cone': bpy.ops.mesh.primitive_cone_add, 'sph': bpy.ops.mesh.primitive_uv_sphere_add,
       'ico': bpy.ops.mesh.primitive_ico_sphere_add, 'torus': bpy.ops.mesh.primitive_torus_add}
DEF = {'cube': dict(size=1), 'cyl': dict(vertices=8, radius=0.5, depth=1), 'cone': dict(vertices=8, radius1=0.5, depth=1),
       'sph': dict(segments=10, ring_count=6, radius=0.5), 'ico': dict(subdivisions=1, radius=0.5),
       'torus': dict(major_segments=12, minor_segments=6, major_radius=0.5, minor_radius=0.12)}

def P(kind, mat, loc=(0, 0, 0), s=(1, 1, 1), r=(0, 0, 0), **kw):
    """Add a primitive. Sizes: cube/cyl/cone/sph are 1 unit across before scale s."""
    OPS[kind](location=loc, rotation=r, **{**DEF[kind], **kw})
    o = bpy.context.active_object
    o.scale = s if isinstance(s, (tuple, list)) else (s, s, s)
    o.data.materials.append(mat); PARTS.append(o); return o

BUILT = []
def build(name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS: o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name; o.data.name = name
    BUILT.append(o); PARTS.clear(); return o

def eyes(z, y, dx, r=0.07, mat=BLACK):
    for sx in (-1, 1): P('sph', mat, (sx * dx, y, z), r * 2)

# ---------------- faction warriors (about 1 unit tall) ----------------
# Ironbark Legion: log golem with ember eyes
for sx in (-1, 1): P('cube', BARK, (sx * .14, 0, .12), (.17, .2, .24))
P('cyl', BARK, (0, 0, .5), (.6, .55, .5), vertices=7)
P('cyl', PLANK, (0, 0, .755), (.52, .48, .02), vertices=7)
P('cube', TINT, (0, 0, .68), (.78, .42, .12))
for sx in (-1, 1): P('cyl', BARK, (sx * .36, 0, .48), (.13, .13, .42), vertices=6)
P('cube', WOOD, (0, 0, .94), (.36, .32, .3))
eyes(.96, -.165, .08, .045, EMBER)
build('warrior_1')

# Moth Court: velvet moth noble
P('sph', WHITE, (0, 0, .42), (.44, .44, .7))
P('sph', WHITE, (0, 0, .84), .36)
eyes(.86, -.14, .08, .06)
for sx in (-1, 1):
    P('cube', TINT, (sx * .32, .08, .66), (.52, .04, .46), (0, sx * .35, 0))
    P('cube', TINT, (sx * .26, .08, .34), (.34, .04, .3), (0, -sx * .3, 0))
    P('cyl', BLACK, (sx * .08, 0, 1.08), (.025, .025, .3), (0, sx * .4, 0), vertices=5)
    P('sph', GOLD, (sx * .14, 0, 1.2), .07)
P('torus', GOLD, (0, 0, 1.0), (.36, .36, .36))
build('warrior_2')

# Thorn Uprising: bramble sprite with leaf hood and thorn spear
P('cone', LEAF1, (0, 0, .33), (.6, .6, .66))
P('sph', LEAF3, (0, 0, .76), .36)
eyes(.78, -.15, .07, .05)
P('cone', TINT, (0, .04, .98), (.44, .44, .36), (-.25, 0, 0), vertices=6)
for i in range(6):
    a = i * math.pi / 3
    P('cone', BARK, (.24 * math.cos(a), .24 * math.sin(a), .3), (.07, .07, .18), (0, 1.2, a), vertices=4)
P('cyl', BARK, (.34, -.05, .55), (.04, .04, 1.1), vertices=5)
P('cone', STONE, (.34, -.05, 1.15), (.1, .1, .16), vertices=4)
build('warrior_3')

# The Drifter: hooded wanderer with staff and lantern
P('cone', M('Cloak', '#6b5a44'), (0, 0, .45), (.72, .72, .9), vertices=9)
P('sph', M('Hood', '#4a3e30'), (0, 0, .95), (.42, .42, .44))
P('sph', BLACK, (0, -.1, .93), (.28, .2, .26))
eyes(.95, -.2, .06, .035, EMBER)
P('torus', TINT, (0, 0, .78), (.6, .6, .6))
P('cyl', BARK, (-.32, -.05, .65), (.05, .05, 1.3), vertices=5)
P('cube', GOLD, (.3, -.12, .5), (.14, .14, .18))
P('cube', EMBER, (.3, -.12, .5), (.1, .1, .12))
build('pawn_4')

# Glowcap Cult: mushroom folk with glowing cap
P('cyl', M('Stem', '#efe3cf'), (0, 0, .28), (.3, .3, .56), vertices=8)
eyes(.36, -.14, .06, .045)
P('sph', M('Cap', '#c062b8', emit=0.6), (0, 0, .62), (.8, .8, .45), segments=12)
for i in range(5):
    a = i * 2 * math.pi / 5
    P('sph', WHITE, (.25 * math.cos(a), .25 * math.sin(a), .72), .09)
P('sph', WHITE, (0, 0, .84), .1)
P('torus', TINT, (0, 0, .42), (.34, .34, .3))
build('warrior_5')

# Reedwater Guild: frog merchant in vest and reed hat
FROG = M('Frog', '#6dbf4b')
P('sph', FROG, (0, 0, .32), (.66, .6, .6))
P('cyl', TINT, (0, 0, .36), (.68, .62, .22), vertices=10)
P('sph', FROG, (0, -.02, .64), (.6, .52, .38))
for sx in (-1, 1):
    P('sph', FROG, (sx * .14, -.1, .8), .2)
    P('sph', WHITE, (sx * .14, -.17, .82), .13)
    P('sph', BLACK, (sx * .14, -.22, .83), .06)
P('cone', M('Straw', '#d8c27a'), (0, .03, .93), (.66, .66, .2), vertices=10)
build('warrior_6')

# ---------------- buildings (about 1 unit across) ----------------
def hut(wall, roof=TINT, h=.5, w=.8):
    P('cube', wall, (0, 0, h / 2), (w, w * .85, h))
    P('cone', roof, (0, 0, h + .2), (w * 1.25, w * 1.1, .42), (0, 0, math.pi / 4), vertices=4)

hut(WOOD); P('cyl', M('Steel', '#c8ccd2', rough=.3), (.46, 0, .3), (.5, .5, .04), (0, math.pi / 2, 0), vertices=12)
P('cyl', BARK, (-.25, -.5, .1), (.18, .18, .6), (0, math.pi / 2, 0), vertices=6)
build('b_mill')
hut(STONE); P('cube', DSTONE, (.25, .15, .8), (.16, .16, .5)); P('cube', EMBER, (.25, .15, 1.06), (.12, .12, .04))
P('cube', BLACK, (0, -.35, .18), (.24, .04, .32))
build('b_forge')
hut(PLANK, h=.6); P('cyl', BARK, (.42, -.3, .7), (.04, .04, 1.4), vertices=5); P('cube', TINT, (.42, -.47, 1.22), (.02, .3, .2))
build('b_barracks')
P('cyl', BARK, (0, 0, .5), (.1, .1, 1), vertices=6)
P('torus', WOOD, (0, 0, .95), (.8, .8, .9)); P('sph', TINT, (0, 0, 1.08), (.5, .5, .34))
P('cone', PLANK, (0, 0, 1.36), (.7, .7, .3), vertices=6)
for sx in (-1, 1): P('cyl', BARK, (sx * .3, 0, .25), (.06, .06, .5), (0, sx * .5, 0), vertices=5)
build('b_roost')
P('sph', M('Mound', '#5b6e3a'), (0, 0, .05), (1, .95, .8), segments=10, ring_count=6)
P('cube', BLACK, (0, -.42, .2), (.26, .1, .3))
for i in range(7):
    a = i * 2 * math.pi / 7
    P('cone', BARK, (.42 * math.cos(a), .42 * math.sin(a), .32), (.08, .08, .26), (0, .9, a), vertices=4)
P('cyl', BARK, (.2, .1, .7), (.03, .03, .6), vertices=5); P('cube', TINT, (.2, -.03, .9), (.02, .24, .16))
build('b_hideout')
P('cyl', STONE, (0, 0, .3), (.3, .3, .6), vertices=6); P('ico', M('Orb', '#ffffff', emit=1.5), (0, 0, .72), .26)
P('cyl', TINT, (0, 0, .62), (.36, .36, .06), vertices=6)
for i in range(6):
    a = i * math.pi / 3
    P('cyl', M('Stem', '#efe3cf'), (.42 * math.cos(a), .42 * math.sin(a), .1), (.08, .08, .2), vertices=6)
    P('sph', M('Cap', '#c062b8', emit=0.6), (.42 * math.cos(a), .42 * math.sin(a), .22), (.22, .22, .12))
build('b_shrine')
P('cube', PLANK, (0, 0, .16), (1, .8, .08))
for x in (-.42, .42):
    for y in (-.32, .32): P('cyl', BARK, (x, y, .1), (.08, .08, .3), vertices=5)
P('cube', WOOD, (.1, .1, .45), (.5, .45, .5))
P('cube', TINT, (.1, -.05, .78), (.62, .62, .06), (.25, 0, 0))
P('cyl', WOOD, (-.32, -.22, .34), (.2, .2, .28), vertices=8)
build('b_dock')

# ---------------- tokens ----------------
for i, (x, z) in enumerate([(-.12, .1), (.12, .1), (0, .28)]):
    P('cyl', BARK, (x, 0, z), (.22, .22, .7), (math.pi / 2, 0, 0), vertices=7)
    P('cyl', PLANK, (x, -.352, z), (.18, .18, .01), (math.pi / 2, 0, 0), vertices=7)
build('t_timber')
P('cyl', STONE, (0, 0, .4), (.5, .5, .8), vertices=8)
P('cone', TINT, (0, 0, 1.0), (.66, .66, .45), vertices=8)
P('cube', BLACK, (0, -.25, .2), (.16, .04, .24))
build('t_keep')
P('cyl', DSTONE, (0, 0, .05), (.36, .36, .1), vertices=6)
P('cyl', BARK, (0, 0, .5), (.04, .04, 1), vertices=5)
P('cube', TINT, (.17, 0, .82), (.32, .02, .28))
build('t_banner')

# ---------------- ruins ----------------
P('cube', STONE, (0, 0, .06), (1, .9, .12))
P('cyl', STONE, (-.3, .2, .4), (.22, .22, .7), vertices=6)
P('cyl', STONE, (.3, .22, .2), (.22, .22, .3), vertices=6)
P('cube', DSTONE, (.15, -.2, .2), (.4, .2, .16), (0, 0, .4))
P('ico', MOSS, (-.3, .2, .78), (.3, .3, .12))
build('ruin')

# ---------------- nature ----------------
P('cyl', BARK, (0, 0, .3), (.18, .18, .6), vertices=6)
P('cone', LEAF2, (0, 0, .9), (1.2, 1.2, 1.0), vertices=7)
P('cone', LEAF1, (0, 0, 1.4), (.95, .95, .85), vertices=7)
P('cone', LEAF3, (0, 0, 1.85), (.65, .65, .7), vertices=7)
build('tree_pine')
P('cyl', BARK, (0, 0, .45), (.2, .2, .9), vertices=6)
P('ico', LEAF3, (0, 0, 1.25), (1.3, 1.3, 1.1))
P('ico', LEAF1, (.25, .2, 1.6), (.8, .8, .7))
build('tree_round')
P('ico', LEAF1, (0, 0, .2), (.7, .6, .5)); P('ico', LEAF3, (.25, .1, .25), (.45, .45, .4))
build('bush')
P('ico', STONE, (0, 0, .15), (.7, .55, .45)); P('ico', DSTONE, (.28, .1, .1), (.35, .3, .25))
build('rock')

# ---------------- layout, export, preview ----------------
for i, o in enumerate(BUILT): o.location = ((i % 8) * 1.8, -(i // 8) * 2.2, 0)
bpy.ops.object.select_all(action='DESELECT')
for o in BUILT: o.select_set(True)
os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'models.glb'), export_format='GLB', use_selection=True, export_apply=True)

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_shadows = True; sc.display.shading.show_cavity = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 15.5
cam.location = (6.3, -14, 9); cam.rotation_euler = (math.radians(58), 0, 0)
sc.render.filepath = os.path.join(ROOT, 'blender', 'preview.png')
bpy.ops.render.render(write_still=True)
print('DONE', [o.name for o in BUILT])
