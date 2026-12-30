import sys, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hlib import *
from hbake import bake_procedural

OUT = "/workspace/horror-roguelike/assets/models"
BAKE = "/workspace/horror-roguelike/blender/bakes"
os.makedirs(OUT, exist_ok=True)

def palette():
    P = {}
    P['robe'] = cloth_mat("robe_black", (0.035, 0.03, 0.032))
    P['robe_red'] = cloth_mat("robe_lining_red", (0.22, 0.025, 0.02))
    P['skin'] = mat("pale_skin", (0.55, 0.48, 0.42), 0.62)
    P['skin_dead'] = stone_mat("dead_skin", (0.42, 0.40, 0.36), (0.16, 0.15, 0.14), 4.0, 0.7, bump=0.25)
    P['brass'] = stone_mat("aged_brass", (0.55, 0.38, 0.14), (0.18, 0.11, 0.04), 6.0, 0.38, bump=0.2)
    bpy.data.materials["aged_brass"].node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 1.0
    P['iron'] = stone_mat("black_iron", (0.09, 0.085, 0.08), (0.02, 0.02, 0.02), 8.0, 0.45, bump=0.3)
    bpy.data.materials["black_iron"].node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.9
    P['flame'] = mat("lantern_flame", (1.0, 0.55, 0.18), 0.4, emit=(1.0, 0.48, 0.12), emit_strength=12.0)
    P['glass'] = mat("lantern_glass", (0.9, 0.6, 0.3), 0.15, emit=(1.0, 0.5, 0.15), emit_strength=1.2, alpha=0.35)
    P['eye'] = mat("ember_eye", (1.0, 0.2, 0.05), 0.3, emit=(1.0, 0.12, 0.02), emit_strength=8.0)
    P['eye_cold'] = mat("ghost_eye", (0.4, 0.8, 1.0), 0.3, emit=(0.3, 0.75, 1.0), emit_strength=7.0)
    P['bone'] = stone_mat("old_bone", (0.62, 0.57, 0.46), (0.28, 0.24, 0.18), 5.0, 0.6, bump=0.2)
    P['ghost'] = cloth_mat("wraith_shroud", (0.16, 0.2, 0.24))
    P['hair'] = mat("black_hair", (0.015, 0.012, 0.012), 0.5)
    P['wood'] = stone_mat("dark_wood", (0.16, 0.09, 0.045), (0.04, 0.022, 0.012), 2.5, 0.7, bump=0.3)
    P['blood'] = mat("dried_blood", (0.16, 0.012, 0.01), 0.35)
    P['paper'] = mat("talisman_paper", (0.62, 0.5, 0.2), 0.8)
    P['ink'] = mat("talisman_ink", (0.35, 0.02, 0.015), 0.7)
    P['flesh'] = stone_mat("raw_flesh", (0.32, 0.12, 0.1), (0.1, 0.03, 0.025), 5.0, 0.45, bump=0.35)
    return P

def lantern(parent, loc, P, s=1.0, name="lantern"):
    root = empty(name, loc, parent)
    root.scale = (s, s, s)
    cyl(name+"_top", 0.075, 0.05, 0.035, (0,0,0.13), m=P['brass'], verts=8, parent=root, smooth=False)
    cyl(name+"_bot", 0.05, 0.075, 0.035, (0,0,-0.13), m=P['brass'], verts=8, parent=root, smooth=False)
    cyl(name+"_glass", 0.068, None, 0.23, (0,0,0), m=P['glass'], verts=8, parent=root, smooth=False)
    for i in range(4):
        a = TAU*i/4 + TAU/8
        cyl(name+"_rib%d"%i, 0.006, None, 0.25, (0.07*math.cos(a), 0.07*math.sin(a), 0), m=P['brass'], verts=4, parent=root)
    sphere(name+"_flame", 0.035, (0,0,-0.02), (1,1,1.6), m=P['flame'], seg=8, rings=6, parent=root)
    torus(name+"_ring", 0.035, 0.006, (0,0,0.18), (math.pi/2,0,0), m=P['brass'], maj=10, mnr=4, parent=root)
    cyl(name+"_tassel", 0.012, 0.004, 0.09, (0,0,-0.19), m=P['robe_red'], verts=6, parent=root)
    return root

def weapon(kind, parent, P):
    root = empty("weapon_" + kind, (0,0,0), parent)
    if kind == "dagger":
        cyl("grip", 0.018, 0.02, 0.16, (0,0,-0.06), m=P['wood'], verts=8, parent=root)
        cube("guard", (0.12, 0.025, 0.018), (0,0,0.03), m=P['brass'], parent=root, bevel=0.004)
        lathe("blade", [(0.0,0.34),(0.012,0.28),(0.026,0.14),(0.022,0.04),(0.0,0.04)], m=P['iron'], segs=4, parent=root, smooth=False)
        sphere("pommel", 0.022, (0,0,-0.15), m=P['brass'], seg=8, rings=6, parent=root)
    elif kind == "bellstaff":
        cyl("shaft", 0.018, 0.022, 1.5, (0,0,0.45), m=P['wood'], verts=8, parent=root)
        for z in (0.1, 0.6, 1.05):
            torus("band", 0.023, 0.006, (0,0,z), m=P['brass'], maj=10, mnr=4, parent=root)
        lathe("bell", [(0.0,0.0),(0.11,0.0),(0.115,0.02),(0.08,0.08),(0.06,0.15),(0.02,0.18),(0.0,0.18)], loc=(0,0,1.2), m=P['brass'], segs=14, parent=root)
        sphere("clapper", 0.025, (0,0,1.19), m=P['iron'], seg=8, rings=6, parent=root)
        for i in range(3):
            a = TAU*i/3
            cube("paper%d"%i, (0.035,0.003,0.16), (0.05*math.cos(a), 0.05*math.sin(a), 1.08), (0,0,a), m=P['paper'], parent=root)
    elif kind == "chain":
        cyl("handle", 0.02, 0.02, 0.22, (0,0,-0.05), m=P['wood'], verts=8, parent=root)
        pts = []
        for i in range(9):
            t = i/8
            pts.append(Vector((0.12*math.sin(t*5), 0, 0.08 + t*0.75)))
        for i, p in enumerate(pts):
            torus("link%d"%i, 0.035, 0.009, p, (0 if i%2 else math.pi/2, 0, 0), m=P['iron'], maj=10, mnr=4, parent=root)
        ico("hook", 0.07, (0.12*math.sin(5), 0, 0.9), (0.7,0.7,1.3), m=P['iron'], sub=1, parent=root, flat_shade=True)
    elif kind == "censer":
        torus("cring", 0.03, 0.006, (0,0,0.02), (math.pi/2,0,0), m=P['brass'], maj=10, mnr=4, parent=root)
        for i in range(3):
            a = TAU*i/3
            cyl("chain%d"%i, 0.004, None, 0.42, (0.05*math.cos(a), 0.05*math.sin(a), -0.2), (0.22*math.sin(a+math.pi/2)*-1, 0.22*math.cos(a+math.pi/2), 0), m=P['brass'], verts=4, parent=root)
        lathe("bowl", [(0.0,-0.5),(0.06,-0.49),(0.1,-0.44),(0.11,-0.38),(0.07,-0.34),(0.0,-0.34)], m=P['brass'], segs=14, parent=root)
        lathe("lid", [(0.08,-0.34),(0.06,-0.28),(0.02,-0.24),(0.0,-0.23)], m=P['brass'], segs=14, parent=root)
        sphere("ember", 0.03, (0,0,-0.41), m=P['flame'], seg=8, rings=6, parent=root)
    return root

def build_player(weapon_kind=None):
    reset(); P = palette()
    root = empty("player")
    body = empty("body", (0,0,0), root)
    # robe
    lathe("robe", [(0.0,0.0),(0.36,0.0),(0.37,0.05),(0.33,0.3),(0.28,0.62),(0.25,0.86),(0.27,0.98),(0.2,1.06),(0.1,1.08)],
          m=P['robe'], segs=22, parent=body, folds=0.07, foldn=9)
    lathe("hem_lining", [(0.345,0.0),(0.352,0.06),(0.33,0.1)], m=P['robe_red'], segs=22, parent=body, folds=0.07, foldn=9)
    # belt & sash
    cyl("belt", 0.265, 0.255, 0.07, (0,0,0.9), m=P['robe_red'], verts=22, parent=body)
    cube("belt_buckle", (0.07,0.03,0.06), (0,-0.26,0.9), m=P['brass'], parent=body, bevel=0.005)
    # shoulders cape
    lathe("mantle", [(0.2,1.2),(0.3,1.12),(0.34,1.0),(0.33,0.92),(0.26,0.96),(0.18,1.1)], m=P['robe'], segs=22, parent=body, folds=0.05, foldn=7)
    # head with hood
    head = empty("head", (0,0,1.2), body)
    sphere("face", 0.115, (0,-0.03,0.02), (0.9,0.95,1.1), m=P['skin'], seg=14, rings=10, parent=head)
    lathe("hood", [(0.0,0.2),(0.07,0.19),(0.14,0.13),(0.17,0.02),(0.175,-0.1),(0.2,-0.2),(0.16,-0.24)], m=P['robe'], segs=18, parent=head, loc=(0,0.03,0.0), scale=(1,1.1,1), folds=0.03, foldn=6)
    sphere("hood_shadow", 0.1, (0,-0.075,0.0), (0.85,0.4,1.0), m=P['hair'], seg=10, rings=8, parent=head)
    for sx in (-1, 1):
        sphere("eye", 0.014, (sx*0.038,-0.118,0.03), m=P['eye'], seg=6, rings=4, parent=head)
    # legs
    for sx, nm in ((-1, "leg_l"), (1, "leg_r")):
        lg = empty(nm, (sx*0.11, 0, 0.42), root)
        cyl(nm+"_mesh", 0.06, 0.05, 0.4, (0,0,-0.2), m=P['robe'], verts=8, parent=lg)
        cube(nm+"_boot", (0.1,0.2,0.07), (0,-0.04,-0.39), m=P['iron'], parent=lg, bevel=0.015)
    # arms. Right arm holds lantern forward-down, left holds weapon
    arm_r = empty("arm_r", (0.27, 0, 1.02), body)
    tube_along("arm_r_mesh", [(0,0,0),(0.06,-0.08,-0.22),(0.08,-0.24,-0.36)], [0.075,0.065,0.05], m=P['robe'], segs=8, parent=arm_r)
    sphere("hand_r", 0.045, (0.08,-0.26,-0.38), m=P['skin'], seg=8, rings=6, parent=arm_r)
    lantern(arm_r, (0.08, -0.28, -0.62), P, 1.0)
    cyl("lantern_handle", 0.005, None, 0.12, (0.08,-0.27,-0.44), m=P['brass'], verts=4, parent=arm_r)
    arm_l = empty("arm_l", (-0.27, 0, 1.02), body)
    tube_along("arm_l_mesh", [(0,0,0),(-0.05,-0.1,-0.22),(-0.04,-0.26,-0.3)], [0.075,0.065,0.05], m=P['robe'], segs=8, parent=arm_l)
    sphere("hand_l", 0.045, (-0.04,-0.28,-0.32), m=P['skin'], seg=8, rings=6, parent=arm_l)
    if weapon_kind:
        w = weapon(weapon_kind, arm_l, P)
        w.location = (-0.04, -0.3, -0.3)
        w.rotation_euler = (math.radians(-70), 0, 0)
    return root

def build_stalker():
    reset(); P = palette()
    root = empty("stalker")
    body = empty("body", (0,0,0), root)
    skin = P['skin_dead']
    # hunched elongated torso
    tube_along("spine", [(0,0.05,0.75),(0,-0.02,1.1),(0,-0.12,1.45),(0,-0.2,1.7)], [0.13,0.16,0.17,0.1], m=skin, segs=12, parent=body)
    for i in range(6):
        z = 0.9 + i*0.13
        sphere("vert", 0.035, (0, 0.1 - i*0.045, z), (1,1,0.7), m=P['bone'], seg=6, rings=4, parent=body)
    for i in range(4):
        z = 1.15 + i*0.12
        torus("rib", 0.15 - i*0.005, 0.014, (0, -0.04 - i*0.04, z), (math.radians(75), 0, 0), m=P['bone'], maj=14, mnr=4, parent=body, scale=(1,0.75,1))
    # head tilted, jaw open
    head = empty("head", (0,-0.26,1.78), body)
    sphere("skull", 0.13, (0,0,0.05), (0.85,1.15,1.0), m=skin, seg=14, rings=10, parent=head)
    sphere("jaw", 0.08, (0,-0.08,-0.1), (0.9,1.2,0.6), m=skin, seg=10, rings=8, parent=head)
    for sx in (-1,1):
        sphere("eye", 0.022, (sx*0.045,-0.12,0.07), m=P['eye_cold'], seg=6, rings=4, parent=head)
    for i in range(5):
        cyl("tooth", 0.008, 0.001, 0.04, (-0.04+i*0.02, -0.15, -0.04), (math.pi,0,0), m=P['bone'], verts=4, parent=head)
    # long arms to ground with claws
    for sx, nm in ((-1,"arm_l"),(1,"arm_r")):
        a = empty(nm, (sx*0.2, -0.14, 1.6), body)
        tube_along(nm+"_mesh", [(0,0,0),(sx*0.1,-0.05,-0.55),(sx*0.12,-0.18,-1.05),(sx*0.1,-0.3,-1.45)], [0.06,0.045,0.035,0.03], m=skin, segs=7, parent=a)
        for k in range(3):
            tube_along("claw", [(sx*0.1+(k-1)*0.03,-0.3,-1.45),(sx*0.1+(k-1)*0.035,-0.4,-1.58),(sx*0.1+(k-1)*0.04,-0.42,-1.66)], [0.012,0.007,0.001], m=P['bone'], segs=4, parent=a)
    # digitigrade legs
    for sx, nm in ((-1,"leg_l"),(1,"leg_r")):
        lg = empty(nm, (sx*0.1, 0.05, 0.78), root)
        tube_along(nm+"_mesh", [(0,0,0),(sx*0.02,0.1,-0.32),(sx*0.02,-0.06,-0.6),(sx*0.02,-0.12,-0.76)], [0.07,0.05,0.035,0.03], m=skin, segs=7, parent=lg)
    # rags
    lathe("rags", [(0.2,0.95),(0.24,0.7),(0.2,0.5),(0.26,0.42)], m=P['robe'], segs=14, parent=body, folds=0.12, foldn=5)
    return root

def build_crawler():
    reset(); P = palette()
    root = empty("crawler")
    body = empty("body", (0,0,0), root)
    fl = P['flesh']
    tube_along("torso", [(0,0.55,0.32),(0,0.25,0.42),(0,-0.1,0.4),(0,-0.45,0.3)], [0.16,0.26,0.24,0.14], m=fl, segs=12, parent=body)
    for i in range(5):
        sphere("spine_b", 0.04, (0, 0.4 - i*0.2, 0.6 - abs(i-1.5)*0.03), (1.2,0.8,0.6), m=P['bone'], seg=6, rings=4, parent=body)
    head = empty("head", (0,-0.55,0.3), body)
    sphere("head_m", 0.15, (0,-0.05,0), (1,1.2,0.8), m=P['skin_dead'], seg=12, rings=8, parent=head)
    sphere("maw", 0.09, (0,-0.17,-0.04), (1.1,0.6,0.5), m=P['blood'], seg=10, rings=6, parent=head)
    for sx in (-1,1):
        sphere("eye", 0.02, (sx*0.06,-0.16,0.06), m=P['eye'], seg=6, rings=4, parent=head)
    # 6 limbs
    idx = 0
    for sx in (-1, 1):
        for j, y in enumerate((0.35, 0.0, -0.35)):
            idx += 1
            lm = empty("limb_%d"%idx, (sx*0.2, y, 0.38), body)
            tube_along("limb_m", [(0,0,0),(sx*0.25,0.05*sx,0.18),(sx*0.42,0.0,-0.1),(sx*0.46,-0.05,-0.36)], [0.05,0.04,0.03,0.015], m=fl, segs=6, parent=lm)
    # split back with ribs
    return root

def build_bellwraith():
    reset(); P = palette()
    root = empty("bellwraith")
    body = empty("body", (0,0,0.55), root)
    g = P['ghost']
    lathe("shroud", [(0.02,0.0),(0.12,0.05),(0.2,0.25),(0.3,0.55),(0.26,0.62),(0.34,0.8),(0.3,1.0),(0.36,1.15),(0.22,1.3),(0.1,1.35)],
          m=g, segs=18, parent=body, folds=0.14, foldn=7)
    head = empty("head", (0,0,1.85), root)
    sphere("skull", 0.14, (0,0,0), (0.9,1.0,1.1), m=P['bone'], seg=14, rings=10, parent=head)
    sphere("hood", 0.2, (0,0.04,0.03), (1,1,1.05), m=g, seg=14, rings=10, parent=head)
    # cut hood front by dark face
    sphere("face_dark", 0.12, (0,-0.1,-0.01), (0.85,0.5,1.0), m=P['hair'], seg=10, rings=8, parent=head)
    for sx in (-1,1):
        sphere("eye", 0.022, (sx*0.045,-0.13,0.02), m=P['eye_cold'], seg=6, rings=4, parent=head)
    # bell hat / crown bell
    lathe("bell", [(0.0,0.0),(0.2,0.0),(0.21,0.03),(0.15,0.12),(0.1,0.24),(0.04,0.3),(0.0,0.31)], loc=(0,0,2.02), m=P['brass'], segs=16, parent=body)
    torus("bell_lip", 0.2, 0.018, (0,0,2.02), m=P['brass'], maj=18, mnr=5, parent=body)
    sphere("bell_top", 0.035, (0,0,2.36), m=P['brass'], seg=8, rings=6, parent=body)
    # arms holding chains with small bells
    for sx, nm in ((-1,"arm_l"),(1,"arm_r")):
        a = empty(nm, (sx*0.25, -0.05, 1.7), root)
        tube_along(nm+"_mesh", [(0,0,0),(sx*0.18,-0.12,-0.2),(sx*0.26,-0.3,-0.35)], [0.06,0.045,0.03], m=g, segs=7, parent=a)
        for k in range(4):
            torus("chain", 0.025, 0.006, (sx*0.27,-0.32,-0.42-k*0.06), (0 if k%2 else math.pi/2,0,0), m=P['iron'], maj=8, mnr=4, parent=a)
        lathe("smallbell", [(0.0,0),(0.06,0),(0.045,0.05),(0.0,0.08)], loc=(sx*0.27,-0.32,-0.74), rot=(math.pi,0,0), m=P['brass'], segs=10, parent=a)
    return root

def build_boss():
    reset(); P = palette()
    root = empty("boss")
    body = empty("body", (0,0,0), root)
    robe = cloth_mat("boss_robe", (0.06, 0.012, 0.012))
    lathe("robe", [(0.0,0.0),(1.05,0.0),(1.08,0.12),(0.95,0.6),(0.8,1.3),(0.72,1.9),(0.78,2.25),(0.55,2.45),(0.3,2.5)],
          m=robe, segs=28, parent=body, folds=0.06, foldn=11)
    lathe("hem", [(1.02,0.0),(1.07,0.12),(1.0,0.2)], m=P['brass'], segs=28, parent=body, folds=0.06, foldn=11)
    # torso armor plates
    for i in range(3):
        torus("sash", 0.8 - i*0.03, 0.05, (0,0,1.55+i*0.25), m=P['brass'], maj=28, mnr=6, parent=body)
    # shoulders
    for sx in (-1,1):
        sphere("pauldron", 0.36, (sx*0.72, 0, 2.3), (1.1,1,0.7), m=P['iron'], seg=12, rings=8, parent=body)
        for k in range(3):
            cyl("spike", 0.05, 0.0, 0.35, (sx*(0.8+k*0.1), 0, 2.5+k*0.02), (0, sx*math.radians(30+k*15), 0), m=P['bone'], verts=6, parent=body)
    head = empty("head", (0,-0.05,2.75), body)
    sphere("face", 0.27, (0,-0.06,0), (0.9,0.9,1.15), m=P['skin_dead'], seg=16, rings=12, parent=head)
    # ceremonial mask
    lathe("mask", [(0.0,-0.32),(0.2,-0.28),(0.27,-0.1),(0.28,0.12),(0.2,0.3),(0.0,0.36)], m=P['brass'], segs=16, parent=head, rot=(math.radians(90),0,0), scale=(1,1,0.45))
    for sx in (-1,1):
        sphere("eye", 0.04, (sx*0.09,-0.2,0.04), m=P['eye'], seg=8, rings=6, parent=head)
    # bell crown
    for i in range(5):
        a = TAU*i/5
        x, y = 0.3*math.cos(a), 0.3*math.sin(a)
        lathe("crownbell", [(0.0,0),(0.11,0),(0.08,0.1),(0.03,0.18),(0.0,0.2)], loc=(x,y,0.30), m=P['brass'], segs=10, parent=head)
        cyl("crownspike", 0.025, 0.0, 0.25, (x*1.1, y*1.1, 0.57), m=P['brass'], verts=6, parent=head)
    torus("crown_ring", 0.31, 0.03, (0,0,0.30), m=P['brass'], maj=20, mnr=6, parent=head)
    # four arms
    for sx in (-1,1):
        a = empty("arm_r" if sx>0 else "arm_l", (sx*0.8, -0.05, 2.2), body)
        tube_along("arm_mesh", [(0,0,0),(sx*0.25,-0.2,-0.5),(sx*0.3,-0.55,-0.9)], [0.16,0.13,0.1], m=robe, segs=8, parent=a)
        sphere("hand", 0.12, (sx*0.3,-0.58,-0.95), m=P['skin_dead'], seg=8, rings=6, parent=a)
        for k in range(3):
            tube_along("claw", [(sx*0.3+(k-1)*0.06,-0.62,-1.02),(sx*0.3+(k-1)*0.07,-0.72,-1.2)], [0.025,0.002], m=P['bone'], segs=4, parent=a)
        b = empty("arm2_r" if sx>0 else "arm2_l", (sx*0.6, 0.25, 2.35), body)
        tube_along("arm2_mesh", [(0,0,0),(sx*0.35,0.3,0.25),(sx*0.5,0.2,0.7)], [0.13,0.1,0.08], m=robe, segs=8, parent=b)
        lathe("heldbell", [(0.0,0),(0.16,0),(0.12,0.14),(0.04,0.24),(0.0,0.26)], loc=(sx*0.5,0.2,0.7), m=P['brass'], segs=12, parent=b)
    # back halo of bells
    for i in range(7):
        a = math.pi*0.15 + math.pi*0.7*i/6
        x, z = 1.25*math.cos(a), 2.4 + 1.25*math.sin(a)
        lathe("halobell", [(0.0,0),(0.13,0),(0.1,0.12),(0.03,0.2),(0.0,0.22)], loc=(x,0.45,z), rot=(math.pi,0,0), m=P['brass'], segs=10, parent=body)
    torus("halo", 1.25, 0.025, (0,0.45,2.4), (math.pi/2,0,0), m=P['iron'], maj=32, mnr=5, parent=body)
    return root

jobs = [
    ("player_ritualist", lambda: build_player(None)),
    ("weapon_ritual_dagger", None),
    ("weapon_bell_staff", None),
    ("weapon_chain_hook", None),
    ("weapon_censer", None),
    ("enemy_stalker", build_stalker),
    ("enemy_crawler", build_crawler),
    ("enemy_bell_wraith", build_bellwraith),
    ("boss_bell_matriarch", build_boss),
]
for name, fn in jobs:
    if fn is None:
        reset(); P = palette()
        kind = {"weapon_ritual_dagger":"dagger","weapon_bell_staff":"bellstaff","weapon_chain_hook":"chain","weapon_censer":"censer"}[name]
        weapon(kind, None, P)
    else:
        fn()
    bake_procedural(os.path.join(BAKE, name), size=512, prefix=name+"_")
    export(os.path.join(OUT, name + ".glb"))
