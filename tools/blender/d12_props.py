"""
District 12 props and set pieces, built properly instead of from game-code primitives.
Run: blender-venv/bin/python tools/blender/d12_props.py [name]
Blender Z-up; the game sees +Y up. Front faces -Y (game +Z).
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector
from lib import reset, box, cylinder, lathe, join, finish, export, obj_from_bm, mat, _apply

WALNUT = 'tex:black_walnut_veneer_02:1.6:#8a6a50'
BRASS = 'flat:#b8913f:0.3'
STEEL = 'flat:#3a3c40:0.4'
CHROME = 'flat:#7d8187:0.22'


def tube(name, points, r, material, segs=8):
    """A round tube along a polyline of points (gooseneck, rails, cables)."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1)
    for i, p in enumerate(points): sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    with bpy.context.temp_override(selected_objects=[ob], selected_editable_objects=[ob]):
        bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.get(name) or ob
    ob.data.materials.append(mat(material))
    return ob


# The family bed: the Poly Haven iron frame (old_bed_frame) has only its wire spring, 0.49 m up, 0.86 x 1.9 m inside,
# headboard at +Y. Bedding and the dress are built in the frame's own coordinates, so the game gives them the bed's
# transform and they sit exactly on it.
SPRING = 0.49
MATTRESS_TOP = SPRING + 0.15


def _sim(cloth_obj, colliders, frames=60, mass=0.25, tension=10, bend=0.5, self_col=False, pin=None, friction=12):
    cl = cloth_obj.modifiers.new('cloth', 'CLOTH'); st = cl.settings
    st.quality = 8; st.mass = mass; st.tension_stiffness = tension; st.compression_stiffness = tension; st.bending_stiffness = bend
    st.air_damping = 2.0
    cl.collision_settings.distance_min = 0.004
    cl.collision_settings.use_self_collision = self_col
    if self_col: cl.collision_settings.self_distance_min = 0.003
    if pin: st.vertex_group_mass = pin
    for c in colliders:
        c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = 0.004; c.collision.cloth_friction = friction
    scn = bpy.context.scene; scn.frame_start = 1; scn.frame_end = frames + 2
    for fr in range(1, frames + 1): scn.frame_set(fr)
    _apply(cloth_obj, cl)
    # a cloth that slid off or fell through its support is a broken asset: stop the build rather than export it
    top = max(max((c.matrix_world @ v.co).z for v in c.data.vertices) for c in colliders)
    zs = [(cloth_obj.matrix_world @ v.co).z for v in cloth_obj.data.vertices]
    if max(zs) < top - 0.02:
        raise RuntimeError(f'{cloth_obj.name}: cloth fell off its support (top {max(zs):.2f} m, support {top:.2f} m)')


def _grid(name, w, l, nx, ny, z, material, loc=(0, 0)):
    bm = bmesh.new()
    vs = [[bm.verts.new((loc[0] - w / 2 + w * i / nx, loc[1] - l / 2 + l * j / ny, z)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx): bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    return obj_from_bm(bm, name, material)


def bedding():
    """A thin striped mattress, a lumpy pillow, a worn quilt thrown over and hanging off the sides (cloth sim)."""
    reset(); random.seed(3)
    parts = []
    mat_ = box('mattress', (0.86, 1.9, MATTRESS_TOP - SPRING), loc=(0, 0, (SPRING + MATTRESS_TOP) / 2), material='fabric:ticking:0.5:#5d6b7e', bevel=0.04, segs=3)
    parts.append(mat_)
    # ticking piping round the top edge
    for sy in (-1, 1):
        parts.append(box(f'pipe{sy}', (0.86, 0.012, 0.012), loc=(0, sy * 0.95, MATTRESS_TOP - 0.02), material='flat:#8a8170:0.9'))
    # pillow: a soft block squashed into a plump, slightly dented cushion
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * 0.62, v.co.y * 0.38, v.co.z * 0.16))
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=6, use_grid_fill=True)
    for v in bm.verts:
        nx, ny = v.co.x / 0.31, v.co.y / 0.19
        v.co.z *= max(0.25, 1 - 0.55 * (nx * nx) ** 2 - 0.35 * (ny * ny) ** 2)
        v.co.z -= 0.03 * math.exp(-((v.co.x - 0.05) ** 2 + v.co.y ** 2) / 0.02)   # where a head lies
    pil = obj_from_bm(bm, 'pillow', 'fabric:cotton:0.3:#e2dccd')
    pil.location = (0.02, 0.7, MATTRESS_TOP + 0.075); pil.rotation_euler = (0.12, 0, 0.04)
    pil.modifiers.new('smooth', 'SMOOTH').iterations = 3
    parts.append(pil)
    # quilt: dropped over the lower two thirds, so it drapes over both sides and the foot
    quilt = _grid('quilt', 1.4, 1.55, 48, 52, MATTRESS_TOP + 0.05, 'fabric:quilt:0.9:#8a7458', loc=(0.0, -0.36))
    for v in quilt.data.vertices: v.co.z += 0.02 * math.sin(v.co.x * 9) * math.sin(v.co.y * 7)
    _sim(quilt, [mat_], frames=60, mass=0.3, tension=8, bend=0.08, friction=80)
    quilt.modifiers.new('thick', 'SOLIDIFY').thickness = 0.012
    quilt.modifiers.new('smooth', 'SMOOTH').iterations = 1
    parts.append(quilt)
    for o in (mat_,):
        if 'col' in o.modifiers: o.modifiers.remove(o.modifiers['col'])
    finish(parts, smooth=('pillow', 'quilt', 'mattress'))
    export('home_bedding', parts)
    return quilt


def dress():
    """Her mother's blue dress, laid out on the quilt for her: a real two-layer garment (front and back stitched at
    the shoulders, sides and sleeves), dropped by cloth simulation so the skirt settles in soft folds and the hem
    hangs over the side of the bed. White collar, buttons down the bodice, a sash at the waist, gathers at the skirt."""
    reset(); random.seed(5)
    # half-outline (x along the dress from neckline 0 to hem 1.0, y across), mirrored: shoulder, sleeve, armpit, waist, hem
    half = [(0.0, 0.07), (0.015, 0.17), (0.03, 0.2), (0.17, 0.29), (0.2, 0.2), (0.4, 0.15), (0.45, 0.165), (1.0, 0.42)]
    outline = half + [(x, -y) for (x, y) in reversed(half)]
    bm = bmesh.new()
    front = [bm.verts.new((x, y, 0.008)) for x, y in outline]
    back = [bm.verts.new((x, y, -0.008)) for x, y in outline]
    ff = bm.faces.new(front); fb = bm.faces.new(list(reversed(back)))
    n = len(outline)
    for i in range(n):   # stitch round the edge; the neck stays a little open
        a, b2 = i, (i + 1) % n
        if outline[a][0] == 0.0 and outline[b2][0] == 0.0: continue
        bm.faces.new((front[a], front[b2], back[b2], back[a]))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for _ in range(4): bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    ob = obj_from_bm(bm, 'dress', 'fabric:cotton:0.22:#5a80bd')
    # gathers below the waist on both layers, fading toward the hem
    for v in ob.data.vertices:
        x, y = v.co.x, v.co.y
        if x > 0.45: v.co.z += (0.012 * math.sin(y * 70)) * (1 - (x - 0.45) / 0.8) * (1 if v.co.z > 0 else -1)
    # laid out along the bed: collar just below the pillow, skirt toward the foot, its sides falling over both edges
    ob.rotation_euler = (0, 0, -math.pi / 2 + 0.12); ob.location = (-0.02, 0.45, MATTRESS_TOP + 0.12)
    bpy.context.view_layer.update()
    # the bed it lands on: the mattress with the quilt over it
    bed = box('bedtop', (0.9, 1.9, 0.2), loc=(0, 0, MATTRESS_TOP + 0.012 - 0.1), material=None, bevel=0.05, segs=3)
    pre = [v.co.copy() for v in ob.data.vertices]          # vertex order survives the simulation
    _sim(ob, [bed], frames=60, mass=0.15, tension=15, bend=0.1, self_col=True, friction=60)
    bpy.data.objects.remove(bed, do_unlink=True)
    me, mw = ob.data, ob.matrix_world
    rot = mw.to_3x3().normalized()

    def at(x, y):
        """where a point of the front layer (in the flat pattern) ended up, and which way that cloth faces"""
        best, bd = 0, 1e9
        for i, c in enumerate(pre):
            if c.z <= 0: continue
            d = (c.x - x) ** 2 + (c.y - y) ** 2
            if d < bd: best, bd = i, d
        v = me.vertices[best]
        n = (rot @ v.normal).normalized()
        if n.z < 0: n = -n
        return mw @ v.co, n
    parts = [ob]
    for k, x in enumerate((0.07, 0.14, 0.21, 0.28, 0.35)):        # five cloth-covered buttons
        p, n = at(x, 0.0)
        btn = cylinder(f'button{k}', 0.009, 0.005, loc=p + n * 0.007, material='flat:#e9e4d8:0.5', verts=12)
        btn.rotation_euler = n.to_track_quat('Z', 'Y').to_euler()
        parts.append(btn)
    collar = [at(0.03 + 0.04 * (1 - math.cos(t * math.pi / 2)) , 0.14 * t)[0] for t in [i / 6 - 1 for i in range(13)]]
    collar = [p + Vector((0, 0, 0.008)) for p in collar]
    parts.append(tube('collar', [tuple(p) for p in collar], 0.013, 'fabric:cotton:0.2:#efeae0'))
    sash = [at(0.43, y)[0] + Vector((0, 0, 0.008)) for y in [i * 0.035 - 0.175 for i in range(11)]]
    parts.append(tube('sash', [tuple(p) for p in sash], 0.011, 'fabric:cotton:0.2:#2f4a78'))
    finish(parts, ao=False, smooth=('dress', 'collar', 'sash'))
    export('dress', parts)


def lectern():
    reset()
    p = []
    p.append(box('plinth', (0.95, 0.62, 0.08), loc=(0, 0, 0.04), material=WALNUT, bevel=0.012))
    p.append(box('body', (0.82, 0.5, 1.02), loc=(0, 0, 0.59), material=WALNUT, bevel=0.01))
    for (z, h) in ((0.22, 0.28), (0.62, 0.42)):  # raised front panels with a moulding
        p.append(box(f'panel{z}', (0.66, 0.025, h), loc=(0, -0.26, z + h / 2), material=WALNUT, bevel=0.015, segs=2))
    for sx in (-1, 1):  # side pilasters and the brackets under the desk
        p.append(box(f'pil{sx}', (0.07, 0.56, 1.02), loc=(sx * 0.42, 0, 0.59), material=WALNUT, bevel=0.01))
        p.append(box(f'brk{sx}', (0.05, 0.3, 0.18), loc=(sx * 0.36, 0.12, 1.06), material=WALNUT, rot=(-0.6, 0, 0), bevel=0.01))
    # the reading desk slopes down toward the speaker (+Y), with a lip so papers don't slide off
    top = box('desk', (0.92, 0.62, 0.045), loc=(0, 0.04, 1.16), material=WALNUT, rot=(-0.26, 0, 0), bevel=0.01)
    lip = box('lip', (0.9, 0.03, 0.05), loc=(0, 0.34, 1.1), material=WALNUT, rot=(-0.26, 0, 0), bevel=0.006)
    p += [top, lip]
    # side cheeks close the wedge under the sloped desk, so it reads as one piece of furniture
    for sx in (-1, 1):
        bm = bmesh.new()
        ys, zs = (-0.27, 0.34), (1.1, 1.1)
        v = [bm.verts.new((sx * 0.43, -0.27, 1.1)), bm.verts.new((sx * 0.43, 0.34, 1.1)), bm.verts.new((sx * 0.43, -0.27, 1.25))]
        bm.faces.new(v if sx > 0 else list(reversed(v)))
        ch = obj_from_bm(bm, f'cheek{sx}', WALNUT); ch.modifiers.new('t', 'SOLIDIFY').thickness = 0.04
        p.append(ch)
    p.append(box('front_top', (0.92, 0.04, 0.16), loc=(0, -0.27, 1.18), material=WALNUT, bevel=0.01))
    finish(p)
    export('lectern', p)


def microphone():
    """Old broadcast microphone on a weighted stand with a gooseneck, pointing along -Y (toward the speaker)."""
    reset()
    p = [lathe('base', [(0.0, 0.0), (0.11, 0.0), (0.12, 0.015), (0.1, 0.035), (0.03, 0.05), (0.0, 0.05)], material=CHROME, segments=28)]
    p.append(cylinder('pole', 0.011, 0.42, loc=(0, 0, 0.26), material=CHROME, verts=12))
    pts = [(0, 0, 0.47)] + [(0, -0.09 * math.sin(t * math.pi / 2) * 1.0, 0.47 + 0.1 * math.sin(t * math.pi / 2 + 0.2)) for t in [i / 8 for i in range(1, 9)]]
    p.append(tube('neck', pts, 0.008, CHROME))
    head = lathe('head', [(0.0, -0.06), (0.03, -0.055), (0.036, -0.03), (0.036, 0.03), (0.03, 0.055), (0.0, 0.06)], material='flat:#2a2b2e:0.35', segments=20)
    head.rotation_euler = (math.pi / 2 + 0.35, 0, 0); head.location = (0, -0.13, 0.565)
    grille = cylinder('grille', 0.038, 0.05, loc=(0, -0.15, 0.575), material='flat:#8a8d92:0.5', rot=(math.pi / 2 + 0.35, 0, 0), verts=20)
    p += [head, grille]
    finish(p, ao=False)
    export('microphone', p)


def ball_stand():
    """Brass pedestal and cradle ring that holds a reaping ball (the glass is added in the game)."""
    reset()
    p = [lathe('stand', [(0.0, 0.0), (0.26, 0.0), (0.26, 0.04), (0.2, 0.07), (0.07, 0.12), (0.05, 0.3), (0.07, 0.62), (0.05, 0.7), (0.09, 0.78), (0.0, 0.8)], material=BRASS, segments=32)]
    ring = bpy.data.objects.new('ring', bpy.data.meshes.new('ring')); bpy.context.collection.objects.link(ring)
    bm = bmesh.new(); bmesh.ops.create_circle(bm, segments=40, radius=0.42); bm.to_mesh(ring.data); bm.free()
    ring.location = (0, 0, 0.98)
    md = ring.modifiers.new('skin', 'SCREW'); md.angle = 0; md.steps = 1; md.screw_offset = 0
    ring.data.materials.append(mat(BRASS))
    tor = bpy.data.objects.new('torus', bpy.data.meshes.new('torus')); bpy.context.collection.objects.link(tor)
    bm = bmesh.new()
    R, r, n1, n2 = 0.42, 0.018, 48, 8
    rings = []
    for i in range(n1):
        a = i / n1 * math.tau
        rings.append([bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [j / n2 * math.tau for j in range(n2)]])
    for i in range(n1):
        for j in range(n2):
            bm.faces.new((rings[i][j], rings[(i + 1) % n1][j], rings[(i + 1) % n1][(j + 1) % n2], rings[i][(j + 1) % n2]))
    bm.to_mesh(tor.data); bm.free(); tor.location = (0, 0, 0.98); tor.data.materials.append(mat(BRASS))
    bpy.data.objects.remove(ring, do_unlink=True)
    p.append(tor)
    for k in range(3):  # three curved arms from the pedestal to the ring
        a = k / 3 * math.tau
        pts = [(0.05 * math.cos(a), 0.05 * math.sin(a), 0.78)] + [((0.05 + 0.37 * t) * math.cos(a), (0.05 + 0.37 * t) * math.sin(a), 0.78 + 0.2 * math.sin(t * math.pi / 2)) for t in [i / 6 for i in range(1, 7)]]
        p.append(tube(f'arm{k}', pts, 0.014, BRASS))
    finish(p, ao=False)
    export('ball_stand', p)


def pennant():
    """One cloth pennant: a soft triangle with a hem along the top, slightly rippled."""
    reset()
    bm = bmesh.new()
    W, H = 0.42, 0.55
    cols, rows = 8, 10
    grid = []
    for j in range(rows + 1):
        t = j / rows
        row = []
        for i in range(cols + 1):
            s = (i / cols - 0.5) * W * (1 - t)
            row.append(bm.verts.new((s, 0.025 * math.sin(i * 1.3 + j * 0.8) * t, -t * H)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            if c == d or len({a, b, c, d}) < 3: continue
            bm.faces.new((a, b, c, d))
    ob = obj_from_bm(bm, 'pennant', 'flat:#ffffff:0.9')
    hem = box('hem', (W + 0.02, 0.02, 0.035), loc=(0, 0, -0.012), material='flat:#ffffff:0.9')
    sol = ob.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.003
    finish([ob, hem], ao=False)
    export('pennant', [ob, hem])


def stanchion():
    """Turned wooden post for the rope barriers, with an iron ring at the top."""
    reset()
    IRON = 'flat:#26272a:0.55'
    p = [lathe('base', [(0.0, 0.0), (0.17, 0.0), (0.17, 0.025), (0.12, 0.05), (0.04, 0.08), (0.0, 0.08)], material=IRON, segments=20)]
    p.append(cylinder('post', 0.025, 0.85, loc=(0, 0, 0.5), material=IRON, verts=12))
    p.append(lathe('cap', [(0.0, 0.0), (0.035, 0.0), (0.045, 0.03), (0.03, 0.06), (0.0, 0.07)], loc=(0, 0, 0.92), material=IRON, segments=14))
    tor = bpy.data.objects.new('eye', bpy.data.meshes.new('eye')); bpy.context.collection.objects.link(tor)
    bm = bmesh.new(); R, r = 0.03, 0.007
    rings = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), 0, (R + r * math.cos(b)) * math.sin(a) )) if False else bm.verts.new(((R + r * math.cos(b)) * math.cos(a), r * math.sin(b), (R + r * math.cos(b)) * math.sin(a))) for b in [j / 6 * math.tau for j in range(6)]] for a in [i / 16 * math.tau for i in range(16)]]
    for i in range(16):
        for j in range(6):
            bm.faces.new((rings[i][j], rings[(i + 1) % 16][j], rings[(i + 1) % 16][(j + 1) % 6], rings[i][(j + 1) % 6]))
    bm.to_mesh(tor.data); bm.free(); tor.location = (0, 0, 0.88); tor.data.materials.append(mat(IRON))
    p.append(tor)
    finish(p, ao=False)
    export('stanchion', p)


def utility_pole():
    """A creosoted wooden power pole with a crossarm, braces, and green glass insulators."""
    reset()
    p = [cylinder('pole', 0.13, 8.0, loc=(0, 0, 4.0), material='tex:rough_wood:1.5:#6a5a48', verts=12, r2=0.1)]
    p.append(box('arm', (1.9, 0.1, 0.12), loc=(0, -0.13, 7.25), material='tex:rough_wood:1.5:#6a5a48', bevel=0.01))
    for sx in (-1, 1):
        p.append(box(f'brace{sx}', (0.05, 0.03, 0.75), loc=(sx * 0.3, -0.13, 6.95), material=STEEL, rot=(0, sx * 0.85, 0)))
        for k in (0.4, 0.85):
            p.append(cylinder(f'pin{sx}{k}', 0.012, 0.12, loc=(sx * k, -0.13, 7.37), material=STEEL, verts=8))
            p.append(lathe(f'ins{sx}{k}', [(0.0, 0.0), (0.045, 0.0), (0.05, 0.03), (0.035, 0.06), (0.04, 0.08), (0.02, 0.11), (0.0, 0.115)], loc=(sx * k, -0.13, 7.42), material='flat:#5f8f7a:0.15', segments=12))
    for z in range(2, 7):  # climbing steps
        p.append(cylinder(f'step{z}', 0.012, 0.22, loc=(0.12 * (1 if z % 2 else -1), 0, z * 0.9), material=STEEL, rot=(0, math.pi / 2, 0), verts=6))
    finish(p, ao=False)
    export('utility_pole', p)


def truss(name, h, w, material=STEEL):
    """A square lattice tower: four chords with diagonal bracing."""
    parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(cylinder(f'{name}c{sx}{sy}', 0.035, h, loc=(sx * w / 2, sy * w / 2, h / 2), material=material, verts=8))
    n = int(h / w)
    for i in range(n):
        z0 = i * h / n
        for (ax, sgn) in (('x', 1), ('x', -1), ('y', 1), ('y', -1)):
            a = (sgn * w / 2, -w / 2, z0) if ax == 'y' else (-w / 2, sgn * w / 2, z0)
            b = (sgn * w / 2, w / 2, z0 + h / n) if ax == 'y' else (w / 2, sgn * w / 2, z0 + h / n)
            parts.append(tube(f'{name}d{i}{ax}{sgn}', [a, b], 0.015, material))
    return parts


def screen_rig():
    """Two lattice towers carrying a broadcast screen housing and speaker cabinets (screen surface added in the game)."""
    reset()
    p = []
    for sx in (-1, 1):
        for q in truss(f't{sx}', 8.6, 0.5):
            q.location.x += sx * 3.3; p.append(q)
        p.append(box(f'foot{sx}', (0.9, 0.9, 0.25), loc=(sx * 3.3, 0, 0.125), material='tex:concrete_floor_worn_001:3', bevel=0.02))
    p.append(box('housing', (7.0, 0.45, 4.25), loc=(0, 0.05, 6.4), material='flat:#121316:0.45', bevel=0.04))
    p.append(box('bezel', (6.6, 0.05, 3.85), loc=(0, -0.19, 6.4), material='flat:#1b1c20:0.25', bevel=0.01))
    for sx in (-1, 1):
        p.append(box(f'spk{sx}', (0.7, 0.55, 1.4), loc=(sx * 3.9, -0.05, 7.6), material='flat:#202124:0.6', bevel=0.03))
        for k in range(3):
            p.append(cylinder(f'cone{sx}{k}', 0.16 - k * 0.03, 0.03, loc=(sx * 3.9, -0.33, 8.0 - k * 0.38), material='flat:#0f1012:0.8', rot=(math.pi / 2, 0, 0), verts=16))
    p.append(box('top', (7.4, 0.6, 0.18), loc=(0, 0.05, 8.6), material=STEEL))
    finish(p, ao=False)
    export('screen_rig', p)


def broadcast_camera():
    """A Capitol broadcast camera on a fluid-head tripod: white body, gold trim, big lens, viewfinder hood."""
    reset()
    p = []
    for k in range(3):  # tripod legs with spreaders
        a = k / 3 * math.tau
        p.append(tube(f'leg{k}', [(0, 0, 1.25), (0.55 * math.cos(a), 0.55 * math.sin(a), 0.0)], 0.022, 'flat:#2a2b2e:0.4'))
        p.append(tube(f'spr{k}', [(0, 0, 0.35), (0.42 * math.cos(a), 0.42 * math.sin(a), 0.32)], 0.01, STEEL))
    p.append(cylinder('head', 0.09, 0.14, loc=(0, 0, 1.32), material='flat:#2a2b2e:0.4', verts=16))
    body = box('body', (0.24, 0.55, 0.3), loc=(0, 0, 1.55), material='flat:#ecebe6:0.25', bevel=0.03, segs=3)
    p.append(body)
    p.append(box('trim', (0.25, 0.56, 0.03), loc=(0, 0, 1.47), material='flat:#c9a35a:0.25'))
    p.append(lathe('lens', [(0.0, 0.0), (0.075, 0.0), (0.08, 0.05), (0.08, 0.28), (0.1, 0.32), (0.1, 0.38), (0.0, 0.38)], material='flat:#18191b:0.3', segments=24))
    p[-1].rotation_euler = (math.pi / 2, 0, 0); p[-1].location = (0, -0.27, 1.55)
    p.append(cylinder('glass', 0.085, 0.005, loc=(0, -0.655, 1.55), material='glass', rot=(math.pi / 2, 0, 0), verts=24))
    p.append(box('vf', (0.16, 0.2, 0.13), loc=(-0.15, 0.12, 1.72), material='flat:#18191b:0.4', bevel=0.015))
    for sx in (-1, 1):
        p.append(tube(f'handle{sx}', [(sx * 0.05, 0.28, 1.45), (sx * 0.12, 0.65, 1.3)], 0.015, 'flat:#2a2b2e:0.4'))
    finish(p, ao=False)
    export('broadcast_camera', p)


def stage():
    """The reaping stage: plank deck, pleated velvet skirt, stairs with balustrades, a red runner to the lectern.
    Footprint matches the game: 18 x 7.5 m deck, 1.6 m high, stairs 3.2 m wide on the front (-Y) centre."""
    reset()
    p = []
    W, D, TOP = 18.0, 6.3, 1.6
    p.append(box('frame', (W - 0.1, D - 0.1, TOP - 0.06), loc=(0, 0, (TOP - 0.06) / 2), material='flat:#2a241e:1'))
    p.append(box('deck', (W, D, 0.05), loc=(0, 0, TOP - 0.025), material='tex:old_wooden_floor_01:2.4', bevel=0.004))
    p.append(box('nosing', (W + 0.06, 0.08, 0.08), loc=(0, -D / 2 - 0.01, TOP - 0.03), material='tex:dark_wood:1.6', bevel=0.01))
    # pleated skirt: a vertical sheet with deep folds hanging from just under the deck edge
    def skirt(name, length, at, axis):
        bm = bmesh.new()
        cols = int(length / 0.05)
        top_z, bot_z = TOP - 0.08, 0.02
        grid = []
        for j, z in enumerate((top_z, bot_z)):
            row = []
            for i in range(cols + 1):
                s = -length / 2 + length * i / cols
                fold = 0.06 * math.sin(i * math.pi / 2)
                row.append(bm.verts.new((s, at - fold, z) if axis == 'x' else (at + fold, s, z)))
            grid.append(row)
        for i in range(cols):
            bm.faces.new((grid[0][i], grid[0][i + 1], grid[1][i + 1], grid[1][i]))
        return obj_from_bm(bm, name, 'tex:velour_velvet:1:#7a1820')
    sw = (W - 3.4) / 2
    for sx in (-1, 1):
        sk = skirt(f'skf{sx}', sw, -D / 2 - 0.07, 'x'); sk.location.x = sx * (1.7 + sw / 2); p.append(sk)
    p.append(skirt('skb', W, D / 2 + 0.07, 'x'))
    for sx in (-1, 1): p.append(skirt(f'sks{sx}', D, sx * (W / 2 + 0.07), 'y'))
    # gold fringe along the top of the skirt
    p.append(box('fringe', (W + 0.2, D + 0.2, 0.05), loc=(0, 0, TOP - 0.11), material='flat:#c49a4a:0.4'))
    # stairs: 8 treads with risers and stringers, then a balustrade each side
    SW, steps = 3.2, 8
    run = 3.3 / steps
    for k in range(steps):
        z = TOP * (k + 1) / steps
        y = -D / 2 - 3.3 + k * run + run / 2
        p.append(box(f'tread{k}', (SW, run + 0.03, 0.05), loc=(0, y, z - 0.025), material='tex:old_wooden_floor_01:2.4', bevel=0.004))
        p.append(box(f'riser{k}', (SW - 0.02, 0.025, TOP / steps), loc=(0, y - run / 2, z - TOP / steps / 2 - 0.03), material='tex:dark_wood:1.6'))
    for sx in (-1, 1):
        x = sx * (SW / 2 + 0.06)
        st = box(f'stringer{sx}', (0.08, math.hypot(3.3, TOP) + 0.1, 0.3), loc=(x, -D / 2 - 1.65, TOP / 2 - 0.08), material='tex:dark_wood:1.6', rot=(math.atan2(TOP, 3.3), 0, 0), bevel=0.01)
        p.append(st)
        p.append(tube(f'rail{sx}', [(x, -D / 2 - 3.4, 0.95), (x, -D / 2 - 0.05, TOP + 0.95)], 0.035, 'tex:dark_wood:1.6'))
        for k in range(steps + 1):
            yy = -D / 2 - 3.3 + k * run
            zz = TOP * min(k + 1, steps) / steps
            bal = lathe(f'bal{sx}{k}', [(0.0, 0.0), (0.03, 0.0), (0.03, 0.08), (0.018, 0.15), (0.026, 0.5), (0.016, 0.82), (0.028, 0.9), (0.0, 0.93)], loc=(x, yy, zz), material='tex:dark_wood:1.6', segments=10)
            p.append(bal)
        p.append(lathe(f'newel{sx}', [(0.0, 0.0), (0.07, 0.0), (0.07, 0.95), (0.09, 1.0), (0.06, 1.08), (0.0, 1.12)], loc=(x, -D / 2 - 3.42, 0), material='tex:dark_wood:1.6', segments=12))
    # red carpet runner up the stairs and across to the lectern
    for k in range(steps):
        z = TOP * (k + 1) / steps
        y = -D / 2 - 3.3 + k * run + run / 2
        p.append(box(f'runner{k}', (1.4, run + 0.04, 0.012), loc=(0, y, z + 0.006), material='tex:quatrefoil_jacquard_fabric:0.8:#8e1c22'))
    p.append(box('runner_top', (1.4, 1.2, 0.012), loc=(0, -D / 2 + 0.6, TOP + 0.006), material='tex:quatrefoil_jacquard_fabric:0.8:#8e1c22'))
    finish(p)
    export('stage', p)


def coal_heap():
    """A heap of slag and coal: an uneven, slumped mound rather than a cone."""
    reset()
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    rnd = random.Random(5)
    for v in bm.verts:
        z = v.co.z
        n = 1 + 0.18 * math.sin(v.co.x * 5 + rnd.random()) + 0.12 * math.sin(v.co.y * 7.3) + 0.08 * rnd.random()
        v.co.x *= 8 * n; v.co.y *= 6 * n
        v.co.z = max(0.0, z) * 4.5 * n * (1 - 0.15 * abs(v.co.x) / 8)
    ob = obj_from_bm(bm, 'heap', 'tex:coast_sand_rocks_02:2.5:#4a4642')
    ob.modifiers.new('smooth', 'SMOOTH').iterations = 2
    finish([ob], ao=False)
    export('coal_heap', [ob])


if __name__ == '__main__':
    todo = {f.__name__: f for f in (bedding, dress, lectern, microphone, ball_stand, pennant, stanchion, utility_pole, screen_rig, broadcast_camera, stage, coal_heap)}
    only = sys.argv[1:] or list(todo)
    for n in only:
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
