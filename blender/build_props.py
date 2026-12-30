import sys, math, os, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hlib import *
from hbake import bake_procedural

OUT = "/workspace/horror-roguelike/assets/models"
BAKE = "/workspace/horror-roguelike/blender/bakes"

def P():
    d = {}
    d['stone'] = stone_mat("gothic_stone", (0.2,0.19,0.18), (0.05,0.048,0.045), 2.2, 0.86, moss=0.35, bump=0.45)
    d['stone2'] = stone_mat("worn_stone", (0.15,0.14,0.13), (0.035,0.033,0.03), 3.5, 0.9, moss=0.6, bump=0.5)
    d['floor'] = stone_mat("flagstone", (0.17,0.16,0.15), (0.04,0.038,0.036), 1.6, 0.8, moss=0.25, bump=0.4)
    d['brass'] = stone_mat("aged_brass", (0.55, 0.38, 0.14), (0.18, 0.11, 0.04), 6.0, 0.38, bump=0.2)
    bpy.data.materials["aged_brass"].node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 1.0
    d['iron'] = stone_mat("black_iron", (0.09, 0.085, 0.08), (0.02, 0.02, 0.02), 8.0, 0.45, bump=0.3)
    bpy.data.materials["black_iron"].node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.9
    d['wood'] = stone_mat("dark_wood", (0.16, 0.09, 0.045), (0.04, 0.022, 0.012), 2.5, 0.7, bump=0.3)
    d['ember'] = mat("brazier_ember", (1.0, 0.35, 0.08), 0.5, emit=(1.0, 0.32, 0.05), emit_strength=9.0)
    d['coal'] = mat("charcoal", (0.03,0.025,0.02), 0.9)
    d['flame'] = mat("lantern_flame", (1.0, 0.55, 0.18), 0.4, emit=(1.0, 0.48, 0.12), emit_strength=12.0)
    d['blood'] = mat("dried_blood", (0.16, 0.012, 0.01), 0.3)
    d['cloth'] = cloth_mat("ritual_cloth", (0.25, 0.02, 0.018))
    d['paper'] = mat("talisman_paper", (0.62, 0.5, 0.2), 0.8)
    d['gold'] = mat("relic_glow", (0.9, 0.7, 0.3), 0.25, 1.0, emit=(1.0, 0.65, 0.2), emit_strength=2.5)
    d['curse'] = mat("curse_glow", (0.3, 0.05, 0.4), 0.3, emit=(0.55, 0.1, 0.9), emit_strength=3.0)
    d['bone'] = stone_mat("old_bone", (0.62, 0.57, 0.46), (0.28, 0.24, 0.18), 5.0, 0.6, bump=0.2)
    d['wax'] = mat("candle_wax", (0.7, 0.64, 0.5), 0.5)
    d['clay'] = stone_mat("urn_clay", (0.24, 0.15, 0.1), (0.07, 0.04, 0.03), 4.0, 0.7, bump=0.3)
    d['jade'] = mat("jade", (0.12, 0.32, 0.24), 0.25)
    return d

def pillar():
    reset(); p = P(); s = p['stone']
    cube("base", (1.3,1.3,0.25), (0,0,0.125), m=p['stone2'], bevel=0.04)
    cube("base2", (1.05,1.05,0.2), (0,0,0.35), m=s, bevel=0.03)
    cyl("shaft", 0.4, 0.36, 3.6, (0,0,2.25), m=s, verts=14, displace=0.025, dscale=0.6)
    for i in range(14):
        a = TAU*i/14
        cyl("flute", 0.035, None, 3.5, (0.38*math.cos(a), 0.38*math.sin(a), 2.25), m=p['stone2'], verts=5)
    torus("ring1", 0.42, 0.05, (0,0,0.55), m=s, maj=18, mnr=6)
    torus("ring2", 0.39, 0.05, (0,0,3.95), m=s, maj=18, mnr=6)
    cube("capital", (1.0,1.0,0.22), (0,0,4.16), m=s, bevel=0.04)
    cube("abacus", (1.2,1.2,0.18), (0,0,4.36), m=p['stone2'], bevel=0.03)
    # carved band
    for i in range(8):
        a = TAU*i/8
        cube("glyph", (0.08,0.02,0.18), (0.41*math.cos(a), 0.41*math.sin(a), 1.3), (0,0,a+math.pi/2), m=p['blood'])

def arch():
    reset(); p = P(); s = p['stone']
    for sx in (-1, 1):
        cube("pier", (0.7,0.8,3.2), (sx*1.75,0,1.6), m=s, bevel=0.04, displace=0.015, dscale=0.5)
        cube("pierbase", (0.9,1.0,0.3), (sx*1.75,0,0.15), m=p['stone2'], bevel=0.03)
        cube("impost", (0.95,0.95,0.22), (sx*1.75,0,3.25), m=p['stone2'], bevel=0.03)
    # pointed gothic arch: two arcs, radius = span, centers at opposite spring points
    xl, xr, zs, R = -1.4, 1.4, 3.36, 2.8
    n = 12
    for i in range(n):
        t = (i + 0.5) / n
        if t < 0.5:
            u = t / 0.5
            ang = math.radians(180 - 60*u)
            cx = xr
        else:
            u = (t - 0.5) / 0.5
            ang = math.radians(60 - 60*u)
            cx = xl
        x = cx + R*math.cos(ang)
        z = zs + R*math.sin(ang)
        # tangent angle: block long axis perpendicular to radius
        cube("voussoir", (0.5, 0.85, 0.62), (x, 0, z), (0, -(ang - math.pi/2), 0), m=s if i % 2 == 0 else p['stone2'], bevel=0.025)
    apex_z = zs + R*math.sin(math.radians(60))
    cube("key", (0.42, 0.95, 0.75), (0, 0, apex_z + 0.12), m=p['stone2'], bevel=0.03)
    sphere("key_boss", 0.12, (0,-0.5, apex_z + 0.05), (1,0.5,1), m=p['brass'], seg=8, rings=6)
    # spandrel fill above arch sides
    for sx in (-1, 1):
        cube("spandrel", (0.7, 0.8, 1.2), (sx*1.75, 0, 4.05), m=s, bevel=0.03)

def altar():
    reset(); p = P()
    cube("dais", (3.2,2.2,0.18), (0,0,0.09), m=p['stone2'], bevel=0.03)
    cube("step", (2.6,1.7,0.18), (0,0,0.27), m=p['stone'], bevel=0.03)
    cube("table", (2.1,1.2,0.7), (0,0,0.71), m=p['stone'], bevel=0.05, displace=0.015, dscale=0.5)
    cube("top", (2.3,1.4,0.12), (0,0,1.12), m=p['stone2'], bevel=0.03)
    cube("cloth", (0.9,1.45,0.03), (0,0,1.19), m=p['cloth'])
    for sx in (-1,1):
        cube("cloth_drop", (0.9,0.03,0.5), (0, sx*0.72, 0.95), m=p['cloth'])
    # blood bowl
    lathe("bowl", [(0,0),(0.16,0.01),(0.24,0.08),(0.26,0.16),(0.22,0.17),(0.0,0.1)], loc=(0,0,1.2), m=p['brass'], segs=18)
    cyl("blood", 0.21, None, 0.01, (0,0,1.33), m=p['blood'], verts=18)
    # candles
    for (x,y,h) in ((-0.85,0.35,0.35),(-0.7,-0.4,0.25),(0.8,0.3,0.4),(0.9,-0.3,0.2),(-0.95,-0.1,0.18)):
        cyl("candle", 0.045, 0.04, h, (x,y,1.18+h/2), m=p['wax'], verts=8)
        sphere("cflame", 0.025, (x,y,1.2+h), (1,1,1.8), m=p['flame'], seg=6, rings=4)
    # skull
    sphere("skull", 0.13, (0.45,0.25,1.3), (1,1.15,0.95), m=p['bone'], seg=10, rings=8)
    cube("jaw", (0.14,0.12,0.06), (0.45,0.17,1.2), m=p['bone'], bevel=0.01)
    # talismans hanging front
    for i in range(5):
        cube("talisman", (0.1,0.01,0.36), (-0.8+i*0.4, -0.62, 0.75), (0,0,0.05*(i-2)), m=p['paper'])

def brazier():
    reset(); p = P()
    for i in range(3):
        a = TAU*i/3
        tube_along("leg", [(0.42*math.cos(a), 0.42*math.sin(a), 0), (0.3*math.cos(a), 0.3*math.sin(a), 0.45), (0.2*math.cos(a), 0.2*math.sin(a), 0.75)], [0.035,0.03,0.03], m=p['iron'], segs=6)
        sphere("foot", 0.06, (0.44*math.cos(a), 0.44*math.sin(a), 0.04), (1,1,0.6), m=p['iron'], seg=8, rings=5)
        tube_along("curl", [(0.42*math.cos(a), 0.42*math.sin(a), 0.1),(0.55*math.cos(a), 0.55*math.sin(a), 0.2),(0.5*math.cos(a),0.5*math.sin(a),0.32)], [0.02,0.015,0.004], m=p['iron'], segs=5)
    lathe("bowl", [(0,0.7),(0.2,0.72),(0.42,0.85),(0.52,1.05),(0.5,1.12),(0.44,1.1),(0.36,0.92),(0,0.84)], m=p['iron'], segs=18)
    torus("rim", 0.5, 0.035, (0,0,1.1), m=p['brass'], maj=20, mnr=6)
    for i in range(7):
        a = TAU*i/7
        ico("coal", 0.09, (0.22*math.cos(a), 0.22*math.sin(a), 1.0), m=p['coal'], sub=1, flat_shade=True)
    for i in range(5):
        a = TAU*i/5
        lathe("flame", [(0.07,0),(0.05,0.12),(0.02,0.28),(0,0.42)], loc=(0.14*math.cos(a), 0.14*math.sin(a), 1.02), rot=(0.2*math.sin(a), 0.2*math.cos(a), 0), m=p['ember'], segs=6)
    lathe("flame_c", [(0.1,0),(0.08,0.2),(0.03,0.45),(0,0.65)], loc=(0,0,1.02), m=p['ember'], segs=7)
    # cage bars
    for i in range(6):
        a = TAU*i/6
        tube_along("bar", [(0.5*math.cos(a),0.5*math.sin(a),1.1),(0.42*math.cos(a),0.42*math.sin(a),1.45),(0.1*math.cos(a),0.1*math.sin(a),1.7)], [0.015,0.012,0.01], m=p['iron'], segs=4)
    sphere("finial", 0.06, (0,0,1.74), m=p['brass'], seg=8, rings=6)

def chest(cursed=True):
    reset(); p = P()
    cube("body", (1.2,0.75,0.6), (0,0,0.3), m=p['wood'], bevel=0.03)
    # lid: half cylinder
    lid = cyl("lid", 0.375, None, 1.2, (0,0,0.6), (0,math.pi/2,0), m=p['wood'], verts=14)
    # cut lower half by scaling? keep full cylinder sunk
    for x in (-0.42, 0.42):
        cube("band", (0.1,0.79,0.62), (x,0,0.3), m=p['iron'], bevel=0.01)
        cyl("band_lid", 0.395, None, 0.1, (x,0,0.6), (0,math.pi/2,0), m=p['iron'], verts=14)
    cube("lock", (0.2,0.06,0.26), (0,-0.39,0.52), m=p['brass'], bevel=0.01)
    sphere("lock_gem", 0.045, (0,-0.43,0.55), m=p['curse'] if cursed else p['gold'], seg=8, rings=6)
    for sx in (-1,1):
        for sy in (-1,1):
            cube("foot", (0.14,0.14,0.08), (sx*0.52, sy*0.3, 0.04), m=p['iron'])
    if cursed:
        for i in range(3):
            torus("chain", 0.62, 0.025, (0,0,0.45), (math.radians(90), math.radians(25*i-25), 0), m=p['iron'], maj=24, mnr=5, scale=(1,1,0.75))

def statue():
    reset(); p = P(); s = p['stone2']
    cube("plinth", (1.3,1.3,0.3), (0,0,0.15), m=p['stone'], bevel=0.04)
    cube("plinth2", (1.0,1.0,0.25), (0,0,0.42), m=s, bevel=0.03)
    lathe("robe", [(0,0),(0.42,0),(0.4,0.1),(0.32,0.8),(0.3,1.4),(0.36,1.7),(0.22,1.85)], loc=(0,0,0.55), m=s, segs=16, folds=0.06, foldn=8)
    # broken top: head fallen beside
    sphere("head", 0.2, (0.75,-0.45,0.2), (0.9,1,1.05), m=s, seg=12, rings=8, rot=(0.4,0.3,0.8))
    lathe("hood", [(0,0.25),(0.15,0.2),(0.24,0.0),(0.22,-0.2)], loc=(0.75,-0.45,0.2), m=s, segs=12, rot=(0.4,0.3,0.8))
    # arms
    tube_along("arm", [(-0.28,0,2.1),(-0.42,-0.15,1.7),(-0.3,-0.35,1.45)], [0.09,0.08,0.06], m=s, segs=7)
    tube_along("arm2", [(0.28,0,2.1),(0.4,-0.2,1.8)], [0.09,0.07], m=s, segs=7)
    # broken neck stump
    cyl("neck", 0.1, 0.09, 0.12, (0,0,2.42), m=p['stone'], verts=8)
    ico("rubble", 0.15, (-0.7,0.4,0.08), (1.2,1,0.6), m=s, sub=1, flat_shade=True)
    ico("rubble2", 0.1, (0.5,0.6,0.06), (1,1.3,0.6), m=s, sub=1, flat_shade=True)

def pedestal():
    reset(); p = P()
    cyl("base", 0.55, 0.5, 0.15, (0,0,0.075), m=p['stone2'], verts=8, smooth=False)
    cyl("column", 0.3, 0.26, 0.9, (0,0,0.6), m=p['stone'], verts=8, smooth=False, displace=0.01, dscale=0.4)
    cyl("top", 0.45, 0.48, 0.12, (0,0,1.11), m=p['stone2'], verts=8, smooth=False)
    torus("ring", 0.3, 0.025, (0,0,0.95), m=p['brass'], maj=16, mnr=5)
    # relic: jade bi disc on stand
    torus("bi", 0.16, 0.06, (0,0,1.45), (math.pi/2,0,0), m=p['jade'], maj=20, mnr=8)
    cyl("stand", 0.02, 0.03, 0.25, (0,0,1.28), m=p['brass'], verts=6)
    for i in range(4):
        a = TAU*i/4 + TAU/8
        cube("glyph", (0.06,0.01,0.12), (0.285*math.cos(a), 0.285*math.sin(a), 0.6), (0,0,a+math.pi/2), m=p['gold'])

def floortile():
    reset(); p = P()
    random.seed(3)
    n = 4
    for i in range(n):
        for j in range(n):
            sx = random.uniform(0.9, 0.98); 
            cube("tile", (sx, random.uniform(0.9,0.98), 0.12), (i - 1.5 + random.uniform(-0.01,0.01), j - 1.5, -0.06 + random.uniform(-0.012, 0.012)), (0,0,random.uniform(-0.02,0.02)), m=p['floor'] if (i+j)%3 else p['stone2'], bevel=0.025, segments=1)

def debris():
    reset(); p = P()
    random.seed(11)
    for i in range(9):
        a = random.uniform(0, TAU); r = random.uniform(0, 0.9)
        ico("rock", random.uniform(0.08, 0.24), (r*math.cos(a), r*math.sin(a), 0.05), (random.uniform(0.8,1.5), random.uniform(0.8,1.4), random.uniform(0.4,0.8)), m=p['stone2'] if i%2 else p['stone'], sub=1, rot=(random.random(), random.random(), random.random()), flat_shade=True)
    for i in range(3):
        sphere("skull", 0.11, (random.uniform(-0.8,0.8), random.uniform(-0.8,0.8), 0.1), (1,1.15,0.9), m=p['bone'], seg=8, rings=6, rot=(random.random(),random.random(),random.random()))
    tube_along("bone", [(-0.5,0.3,0.04),(-0.1,0.45,0.04)], [0.025,0.025], m=p['bone'], segs=5)

def urn():
    reset(); p = P()
    lathe("urn", [(0,0),(0.2,0.0),(0.24,0.06),(0.34,0.3),(0.36,0.55),(0.28,0.78),(0.18,0.88),(0.2,0.95),(0.22,0.98),(0.16,0.98),(0.15,0.9)], m=p['clay'], segs=16)
    torus("band", 0.355, 0.02, (0,0,0.5), m=p['brass'], maj=18, mnr=5)
    for i in range(6):
        a = TAU*i/6
        cube("glyph", (0.05,0.01,0.12), (0.35*math.cos(a), 0.35*math.sin(a), 0.62), (0,0,a+math.pi/2), m=p['blood'])
    cyl("seal", 0.15, 0.15, 0.02, (0,0,0.97), m=p['paper'], verts=12)

def wall():
    reset(); p = P()
    random.seed(5)
    # stone block wall segment 4m wide, 4.2m tall, 0.6 thick, with courses
    z = 0
    course = 0
    while z < 4.2:
        h = 0.6
        x = -2.0 + (0.5 if course % 2 else 0)
        if course % 2: cube("blk", (0.5, 0.6, h-0.03), (-1.75, 0, z+h/2), m=p['stone2'])
        while x < 2.0:
            w = min(1.0, 2.0 - x)
            cube("blk", (w-0.03, 0.6, h-0.03), (x + w/2, 0, z+h/2), m=p['stone'] if random.random() > 0.3 else p['stone2'])
            x += 1.0
        z += h; course += 1
    cube("trim", (4.0, 0.75, 0.2), (0,0,4.3), m=p['stone2'])

def gate():
    reset(); p = P()
    for i in range(9):
        x = -1.4 + i*0.35
        cyl("bar", 0.035, None, 3.4, (x,0,1.7), m=p['iron'], verts=6)
        cyl("spike", 0.06, 0.0, 0.25, (x,0,3.5), m=p['iron'], verts=6)
    for z in (0.4, 1.8, 3.2):
        cube("rail", (3.2,0.06,0.08), (0,0,z), m=p['iron'], bevel=0.01)
    torus("ring", 0.12, 0.02, (0,-0.06,1.6), (math.pi/2,0,0), m=p['brass'], maj=12, mnr=5)

def stairs():
    reset(); p = P()
    for i in range(7):
        cube("step", (3.0, 0.45, 0.22), (0, -i*0.45, -i*0.22 - 0.11), m=p['stone'] if i%2 else p['stone2'], bevel=0.025)

def candle_cluster():
    reset(); p = P()
    random.seed(9)
    cyl("dish", 0.4, 0.36, 0.05, (0,0,0.025), m=p['brass'], verts=14)
    for i in range(7):
        a = random.uniform(0, TAU); r = random.uniform(0, 0.26)
        h = random.uniform(0.15, 0.5)
        x, y = r*math.cos(a), r*math.sin(a)
        cyl("candle", 0.04, 0.035, h, (x,y,0.05+h/2), m=p['wax'], verts=7)
        sphere("fl", 0.022, (x,y,0.07+h), (1,1,1.8), m=p['flame'], seg=6, rings=4)

jobs = {
 "prop_pillar": pillar, "prop_archway": arch, "prop_altar": altar, "prop_brazier": brazier,
 "prop_cursed_chest": lambda: chest(True), "prop_chest": lambda: chest(False), "prop_broken_statue": statue,
 "prop_relic_pedestal": pedestal, "prop_floor_tiles": floortile, "prop_debris": debris, "prop_urn": urn,
 "prop_wall": wall, "prop_iron_gate": gate, "prop_stairs": stairs, "prop_candles": candle_cluster,
}
only = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
for name, fn in jobs.items():
    if only and name not in only: continue
    fn()
    bake_procedural(os.path.join(BAKE, name), size=512, prefix=name+"_")
    export(os.path.join(OUT, name + ".glb"))
