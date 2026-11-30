"""
Shared helpers for building game assets in Blender (bpy, headless).

Conventions
- Units are metres, Z up in Blender (exported Y up for three.js).
- Material names are "tex:<polyhaven folder>:<tile metres>[:#tint]" or "flat:<hex>[:rough]" or "glass".
  The game swaps these for its own shared PBR materials, so GLBs carry geometry only.
- UVs are generated in metres from face orientation (box projection), so textures tile at a real scale.
- Ambient occlusion is baked into vertex colour "AO" so corners and contact points darken without runtime cost.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

OUT = os.environ.get('HG_OUT') or os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'models', 'built')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(7)


def mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    return m


def obj_from_bm(bm, name, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if material:
        me.materials.append(mat(material))
    return ob


def box(name, size, loc=(0, 0, 0), material=None, rot=(0, 0, 0), bevel=0.0, segs=1):
    """Axis-aligned box centred at loc; optional bevel for softened edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = obj_from_bm(bm, name, material)
    ob.location = loc; ob.rotation_euler = rot
    if bevel > 0:
        md = ob.modifiers.new('bevel', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'
    return ob


def cylinder(name, r, depth, loc=(0, 0, 0), material=None, verts=16, rot=(0, 0, 0), r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    ob = obj_from_bm(bm, name, material)
    ob.location = loc; ob.rotation_euler = rot
    return ob


def lathe(name, profile, loc=(0, 0, 0), material=None, segments=24):
    """Spin a (radius, z) profile around Z: columns, balusters, posts, vases."""
    bm = bmesh.new()
    prev = None
    rings = []
    for (r, z) in profile:
        ring = [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in [i / segments * math.tau for i in range(segments)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if profile[0][0] > 0:
        bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 0:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(bm, name, material)
    ob.location = loc
    ob.modifiers.new('smooth', 'WEIGHTED_NORMAL')
    return ob


def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for md in list(ob.modifiers):
        try:
            bpy.ops.object.modifier_apply({'object': ob}, modifier=md.name) if bpy.app.version < (4, 0) else _apply(ob, md)
        except Exception:
            ob.modifiers.remove(md)


def _apply(ob, md):
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier=md.name)


def boolean_cut(target, cutter):
    md = target.modifiers.new('cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'
    _apply(target, md)
    bpy.data.objects.remove(cutter, do_unlink=True)


def join(objs, name):
    objs = [o for o in objs if o]
    for o in objs:
        for md in list(o.modifiers):
            try:
                _apply(o, md)
            except Exception:
                o.modifiers.remove(md)
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def set_origin(ob, pivot=(0.0, 0.0, 0.0)):
    """Move an object's origin to `pivot` (world space) without moving its geometry. Joined objects take the first
    part's origin, so hinged parts (door leaves) must be re-pivoted before they are placed."""
    from mathutils import Vector
    off = Vector(ob.location) - Vector(pivot)
    for v in ob.data.vertices:
        v.co += ob.matrix_world.to_3x3().inverted() @ off
    ob.location = pivot


def metre_uvs(ob, scale=1.0):
    """Box-project UVs in metres (world space), so tiling textures keep a constant real-world size."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    if me.uv_layers.active is None: me.uv_layers.active_index = 0   # joined parts can leave none active
    uv = me.uv_layers.active.data
    mw = ob.matrix_world
    for poly in me.polygons:
        n = (mw.to_3x3() @ poly.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, v = co.y, co.z
            elif ax == 1:
                u, v = co.x, co.z
            else:
                u, v = co.x, co.y
            uv[li].uv = (u * scale, v * scale)


def bake_ao(objs, samples=24, distance=0.5, strength=0.55, start=0.03):
    """Approximate ambient occlusion per vertex by casting rays against the whole set; stored as colour 'AO'."""
    import mathutils
    from mathutils.bvhtree import BVHTree
    depsgraph = bpy.context.evaluated_depsgraph_get()
    tris_all = []
    verts_all = []
    for o in objs:
        me = o.evaluated_get(depsgraph).to_mesh()
        base = len(verts_all)
        verts_all += [o.matrix_world @ v.co for v in me.vertices]
        me.calc_loop_triangles()
        tris_all += [tuple(base + i for i in t.vertices) for t in me.loop_triangles]
        o.evaluated_get(depsgraph).to_mesh_clear()
    tree = BVHTree.FromPolygons(verts_all, tris_all)
    rnd = random.Random(3)
    dirs = []
    for i in range(samples):  # cosine-ish hemisphere directions (z up), rotated per normal
        u, v = rnd.random(), rnd.random()
        r, th = math.sqrt(u), math.tau * v
        dirs.append(Vector((r * math.cos(th), r * math.sin(th), math.sqrt(1 - u))))
    for o in objs:
        me = o.data
        col = me.color_attributes.get('AO') or me.color_attributes.new('AO', 'BYTE_COLOR', 'POINT')
        nm = o.matrix_world.to_3x3()
        for v in me.vertices:
            p = o.matrix_world @ v.co
            n = (nm @ v.normal).normalized()
            rot = n.to_track_quat('Z', 'Y').to_matrix()
            hits = 0
            for d in dirs:
                wd = rot @ d
                h = tree.ray_cast(p + n * start, wd, distance)
                if h[0] is not None:
                    hits += 1
            occ = 1.0 - strength * hits / samples
            col.data[v.index].color = (occ, occ, occ, 1.0)


def finish(objs, uv_scale=1.0, ao=True, smooth=()):
    """Apply modifiers, metre UVs, baked AO. Objects named in `smooth` (cloth, cushions) get smooth shading."""
    for o in objs:
        if o.name in smooth and o.type == 'MESH':
            for poly in o.data.polygons: poly.use_smooth = True
        for md in list(o.modifiers):
            try:
                _apply(o, md)
            except Exception:
                o.modifiers.remove(md)
        metre_uvs(o, uv_scale)
    if ao:
        bake_ao(objs)


def export(name, objs=None, merge=True):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    if objs is not None and merge and len(objs) > 1:
        # one mesh per asset, one primitive per material: a whole house is a dozen draws, not hundreds
        keep = [o for o in objs if o.get('separate')]
        rest = [o for o in objs if not o.get('separate')]
        objs = keep + ([join(rest, name)] if rest else [])
    if objs is not None:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=objs is not None, export_apply=True,
                              export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_yup=True)
    print('exported', path, os.path.getsize(path) // 1024, 'KB')
    return path
