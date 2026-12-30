import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise

TAU = math.tau

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(7)

def _principled(m):
    return m.node_tree.nodes.get("Principled BSDF")

def mat(name, color, rough=0.8, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = _principled(m)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = alpha
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else m.blend_method
    m.diffuse_color = (*color, alpha)
    return m

def stone_mat(name, c1=(0.16,0.15,0.14), c2=(0.045,0.042,0.04), scale=3.0, rough=0.88, moss=0.0, bump=0.35):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = scale; n1.inputs["Detail"].default_value = 9; n1.inputs["Roughness"].default_value = 0.62
    n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = scale*7; n2.inputs["Detail"].default_value = 6
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = scale*1.6; vor.feature = 'DISTANCE_TO_EDGE'
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28; ramp.color_ramp.elements[0].color = (*c2,1)
    ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (*c1,1)
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs["Factor"].default_value = 0.55
    nt.links.new(ramp.outputs["Color"], mix.inputs[6])
    crack = nt.nodes.new("ShaderNodeValToRGB")
    crack.color_ramp.elements[0].position = 0.0; crack.color_ramp.elements[0].color = (0.25,0.25,0.25,1)
    crack.color_ramp.elements[1].position = 0.08; crack.color_ramp.elements[1].color = (1,1,1,1)
    nt.links.new(vor.outputs["Distance"], crack.inputs["Fac"])
    nt.links.new(crack.outputs["Color"], mix.inputs[7])
    out = mix.outputs[2]
    if moss > 0:
        mm = nt.nodes.new("ShaderNodeMix"); mm.data_type='RGBA'; mm.blend_type='MIX'
        mr = nt.nodes.new("ShaderNodeValToRGB")
        mr.color_ramp.elements[0].position = 0.5; mr.color_ramp.elements[1].position = 0.5+ (1-moss)*0.2
        nt.links.new(n1.outputs["Fac"], mr.inputs["Fac"])
        nt.links.new(mr.outputs["Color"], mm.inputs["Factor"])
        nt.links.new(out, mm.inputs[6])
        mm.inputs[7].default_value = (0.05,0.075,0.035,1)
        out = mm.outputs[2]
    nt.links.new(out, b.inputs["Base Color"])
    rr = nt.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = max(0.3, rough-0.15); rr.inputs["To Max"].default_value = min(1.0, rough+0.1)
    nt.links.new(n2.outputs["Fac"], rr.inputs["Value"])
    nt.links.new(rr.outputs["Result"], b.inputs["Roughness"])
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump
    add = nt.nodes.new("ShaderNodeMath"); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = 0.35; 
    nt.links.new(n2.outputs["Fac"], add.inputs[0]); nt.links.new(n1.outputs["Fac"], add.inputs[2])
    nt.links.new(add.outputs["Value"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    m.diffuse_color = (*c1,1)
    return m

def cloth_mat(name, color, rough=0.92):
    m = bpy.data.materials.get(name)
    if m: return m
    m = mat(name, color, rough)
    nt = m.node_tree; b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    w = nt.nodes.new("ShaderNodeTexWave"); w.inputs["Scale"].default_value = 60; w.inputs["Distortion"].default_value = 2.0
    w2 = nt.nodes.new("ShaderNodeTexWave"); w2.inputs["Scale"].default_value = 60; w2.inputs["Distortion"].default_value = 2.0; w2.bands_direction = 'Y'
    nt.links.new(tc.outputs["Object"], w.inputs["Vector"]); nt.links.new(tc.outputs["Object"], w2.inputs["Vector"])
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.12
    ad = nt.nodes.new("ShaderNodeMath"); ad.operation='ADD'
    nt.links.new(w.outputs["Fac"], ad.inputs[0]); nt.links.new(w2.outputs["Fac"], ad.inputs[1])
    nt.links.new(ad.outputs["Value"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

def finish(o, m=None, smooth=True, bevel=0.0, segments=2, subsurf=0, displace=0.0, dscale=1.0, flat_shade=False):
    if m: 
        o.data.materials.clear(); o.data.materials.append(m)
    if bevel > 0:
        md = o.modifiers.new("bev", 'BEVEL'); md.width = bevel; md.segments = segments; md.limit_method = 'ANGLE'
    if subsurf:
        md = o.modifiers.new("sub", 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    if displace > 0:
        tex = bpy.data.textures.new("d", 'CLOUDS'); tex.noise_scale = dscale
        md = o.modifiers.new("disp", 'DISPLACE'); md.texture = tex; md.strength = displace; md.mid_level = 0.5
    for p in o.data.polygons: p.use_smooth = smooth and not flat_shade
    return o

def link(o, parent=None):
    if o.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def empty(name, loc=(0,0,0), parent=None):
    o = bpy.data.objects.new(name, None)
    o.location = loc
    return link(o, parent)

def cube(name, size=(1,1,1), loc=(0,0,0), rot=(0,0,0), m=None, parent=None, **kw):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.scale = size; o.location = loc; o.rotation_euler = rot
    link(o, parent)
    return finish(o, m, **kw)

def cyl(name, r=0.5, r2=None, depth=1.0, loc=(0,0,0), rot=(0,0,0), m=None, verts=16, parent=None, caps=True, **kw):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.rotation_euler = rot
    link(o, parent)
    return finish(o, m, **kw)

def sphere(name, r=0.5, loc=(0,0,0), scale=(1,1,1), m=None, seg=16, rings=10, parent=None, rot=(0,0,0), **kw):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.scale = scale; o.rotation_euler = rot
    link(o, parent)
    return finish(o, m, **kw)

def ico(name, r=0.5, loc=(0,0,0), scale=(1,1,1), m=None, sub=2, parent=None, rot=(0,0,0), **kw):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.scale = scale; o.rotation_euler = rot
    link(o, parent)
    return finish(o, m, **kw)

def torus(name, R=0.5, r=0.1, loc=(0,0,0), rot=(0,0,0), m=None, maj=20, mnr=8, parent=None, scale=(1,1,1), **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mnr, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    if parent: o.parent = parent
    return finish(o, m, **kw)

def lathe(name, profile, loc=(0,0,0), m=None, segs=20, parent=None, rot=(0,0,0), scale=(1,1,1), folds=0.0, foldn=6, **kw):
    """profile: list of (radius, z). Revolves around Z."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for i in range(segs):
            a = TAU * i / segs
            rr = r * (1 + folds * math.sin(a * foldn)) if r > 0.001 else r
            ring.append(bm.verts.new((rr*math.cos(a), rr*math.sin(a), z)))
        rings.append(ring)
    for j in range(len(rings)-1):
        for i in range(segs):
            k = (i+1) % segs
            a, b, c, d = rings[j][i], rings[j][k], rings[j+1][k], rings[j+1][i]
            try:
                if profile[j][0] < 0.001 and profile[j+1][0] < 0.001: continue
                bm.faces.new([a,b,c,d])
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc; o.rotation_euler = rot; o.scale = scale
    link(o, parent)
    return finish(o, m, **kw)

def tube_along(name, points, radii, m=None, segs=8, parent=None, **kw):
    """Tube through points (list of Vector) with per-point radius."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    n = len(points)
    for i, p in enumerate(points):
        p = Vector(p)
        if i == 0: t = Vector(points[1]) - p
        elif i == n-1: t = p - Vector(points[i-1])
        else: t = Vector(points[i+1]) - Vector(points[i-1])
        t.normalize()
        up = Vector((0,0,1)) if abs(t.z) < 0.9 else Vector((1,0,0))
        u = t.cross(up).normalized(); v = t.cross(u).normalized()
        ring = []
        for k in range(segs):
            a = TAU*k/segs
            ring.append(bm.verts.new(p + (u*math.cos(a) + v*math.sin(a)) * radii[i]))
        rings.append(ring)
    for j in range(n-1):
        for k in range(segs):
            q = (k+1) % segs
            bm.faces.new([rings[j][k], rings[j][q], rings[j+1][q], rings[j+1][k]])
    # caps
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    link(o, parent)
    return finish(o, m, **kw)

def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=md.name)
        except Exception as e: print("mod fail", o.name, md.name, e)

def join(objs, name):
    objs = [o for o in objs if o and o.type == 'MESH']
    for o in objs: apply_mods(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    j = bpy.context.active_object; j.name = name
    return j

def tri_count():
    dg = bpy.context.evaluated_depsgraph_get()
    t = 0
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            me = o.evaluated_get(dg).to_mesh()
            me.calc_loop_triangles(); t += len(me.loop_triangles)
    return t

def export(path):
    for o in bpy.context.scene.objects:
        if o.type == 'MESH': apply_mods(o)
    t = tri_count()
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
        export_extras=True, export_image_format='AUTO')
    import os
    print("EXPORTED", path, "tris=", t, "bytes=", os.path.getsize(path))
    return t
