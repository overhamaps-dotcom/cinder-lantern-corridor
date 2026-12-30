import bpy, os, math

def _img(name, size, noncolor=False):
    im = bpy.data.images.get(name)
    if im: bpy.data.images.remove(im)
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    return im

def _uv(objs):
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True); bpy.context.view_layer.objects.active = o
        if not o.data.uv_layers:
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
            bpy.ops.object.mode_set(mode='OBJECT')

def bake_procedural(outdir, size=512, samples=4, prefix=""):
    """Bake every procedural material used in the scene to basecolor/roughness/normal images and rewire."""
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.render.bake.margin = 6
    sc.render.bake.use_pass_direct = False
    sc.render.bake.use_pass_indirect = False
    sc.render.bake.use_pass_color = True
    meshes = [o for o in sc.objects if o.type == 'MESH']
    for o in meshes:
        for md in list(o.modifiers):
            bpy.context.view_layer.objects.active = o
            try: bpy.ops.object.modifier_apply(modifier=md.name)
            except Exception as e: print("modfail", e)
    _uv(meshes)
    mats = {}
    for o in meshes:
        for m in o.data.materials:
            if m: mats.setdefault(m.name, m)
    for name, m in mats.items():
        nt = m.node_tree
        b = nt.nodes.get("Principled BSDF")
        if not b: continue
        procedural = any(l.to_node == b for l in nt.links)
        if not procedural: continue
        users = [o for o in meshes if m.name in [x.name for x in o.data.materials if x]]
        safe = prefix + name.replace(" ", "_")
        results = {}
        for kind, btype in (("base", 'DIFFUSE'), ("rough", 'ROUGHNESS'), ("normal", 'NORMAL')):
            im = _img(safe + "_" + kind, size if kind != "normal" else max(256, size//2), noncolor=(kind != "base"))
            node = nt.nodes.new("ShaderNodeTexImage"); node.image = im
            nt.nodes.active = node
            bpy.ops.object.select_all(action='DESELECT')
            for o in users: o.select_set(True)
            bpy.context.view_layer.objects.active = users[0]
            bpy.ops.object.bake(type=btype)
            path = os.path.join(outdir, safe + "_" + kind + ".png")
            im.filepath_raw = path; im.file_format = 'PNG'; im.save()
            results[kind] = node
        # rewire
        for l in list(nt.links):
            if l.to_node == b and l.to_socket.name in ("Base Color", "Roughness", "Normal"):
                nt.links.remove(l)
        nt.links.new(results["base"].outputs["Color"], b.inputs["Base Color"])
        nt.links.new(results["rough"].outputs["Color"], b.inputs["Roughness"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(results["normal"].outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
        print("BAKED", name)
