import bpy, sys, math, os
from mathutils import Vector
args = sys.argv[sys.argv.index("--")+1:]
outdir = args[0]; files = args[1:]
os.makedirs(outdir, exist_ok=True)
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    sc = bpy.context.scene
    meshes = [o for o in sc.objects if o.type=='MESH']
    pts = []
    for o in meshes:
        for c in o.bound_box: pts.append(o.matrix_world @ Vector(c))
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (mn+mx)/2; size = max((mx-mn).length, 0.1)
    cam = bpy.data.cameras.new('c'); cam.lens = 50
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    d = size*1.25
    co.location = ctr + Vector((d*0.55, -d*0.85, d*0.45))
    co.rotation_euler = (ctr - co.location).to_track_quat('-Z','Y').to_euler()
    sc.camera = co
    # ground
    bpy.ops.mesh.primitive_plane_add(size=size*6, location=(0,0,mn.z-0.01))
    gm = bpy.data.materials.new('g'); gm.use_nodes=True; gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(0.05,0.05,0.055,1)
    bpy.context.active_object.data.materials.append(gm)
    for (loc, energy, col, rad) in [((ctr.x+size*0.6, ctr.y-size*0.8, ctr.z+size*0.5), 60*size*size, (1.0,0.62,0.32), size*0.1), ((ctr.x-size*0.8, ctr.y-size*0.3, ctr.z+size*0.8), 15*size*size, (0.35,0.5,0.8), size*0.3), ((ctr.x, ctr.y+size, ctr.z+size*0.6), 25*size*size, (0.8,0.2,0.1), size*0.2)]:
        l = bpy.data.lights.new('l','POINT'); l.energy=energy; l.color=col; l.shadow_soft_size=rad
        lo = bpy.data.objects.new('l', l); sc.collection.objects.link(lo); lo.location = loc
    w = bpy.data.worlds.new('w'); w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(0.01,0.012,0.018,1)
    sc.world = w
    sc.render.engine='BLENDER_EEVEE_NEXT'
    sc.eevee.taa_render_samples = 32
    try:
        sc.eevee.use_shadows = True
    except Exception: pass
    sc.view_settings.view_transform = 'AgX'
    sc.render.resolution_x = 360; sc.render.resolution_y = 360
    sc.render.filepath = os.path.join(outdir, os.path.splitext(os.path.basename(f))[0] + ".png")
    bpy.ops.render.render(write_still=True)
