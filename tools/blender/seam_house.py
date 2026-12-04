"""
District 12 Seam houses: clapboard shacks with corrugated tin roofs, glazed windows, panelled doors and porches.
Blender: front faces -Y (becomes +Z in the game). Origin at the centre of the footprint, ground at Z=0.

Run: blender-venv/bin/python tools/blender/seam_house.py
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector
from lib import reset, box, cylinder, lathe, join, finish, export, obj_from_bm, mat

FOUND = 0.35          # foundation height
BOARD = 0.19          # clapboard exposure
PLANK = 'tex:weathered_peeling_timber:1.8'
PAINTED = 'tex:wood_peeling_paint_weathered:1.8'


def rough_post(name, x, y, z0, h, r=0.065, material='tex:rough_wood:1.2:#8a7a66', lean=0.02, seed=0):
    """A hand-hewn post: an irregular, slightly tapered and bowed log, not a milled box."""
    rnd = random.Random(seed + hash(name) % 997)
    bm = bmesh.new()
    sides, rings = 9, 8
    lx, ly = (rnd.random() - 0.5) * lean, (rnd.random() - 0.5) * lean
    phase = [rnd.random() * 6.28 for _ in range(3)]
    grid = []
    for j in range(rings + 1):
        t = j / rings
        rr = r * (1.08 - 0.16 * t)
        bow = math.sin(t * math.pi) * 0.012
        row = []
        for i in range(sides):
            a = i / sides * math.tau
            k = 1 + 0.08 * math.sin(a * 2 + phase[0]) + 0.05 * math.sin(a * 3 + phase[1] + t * 4) + 0.03 * rnd.random()
            row.append(bm.verts.new((x + lx * t + bow + rr * k * math.cos(a), y + ly * t + rr * k * math.sin(a), z0 + h * t)))
        grid.append(row)
    for j in range(rings):
        for i in range(sides):
            bm.faces.new((grid[j][i], grid[j][(i + 1) % sides], grid[j + 1][(i + 1) % sides], grid[j + 1][i]))
    bm.faces.new(list(reversed(grid[0]))); bm.faces.new(grid[-1])
    ob = obj_from_bm(bm, name, material)
    ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    return ob


def pole(name, a, b, r=0.03, material='tex:rough_wood:1.2:#8a7a66'):
    """A rough horizontal pole between two points (rails, braces)."""
    from d12_props import tube
    mid = [(a[k] + b[k]) / 2 for k in range(3)]; mid[2] -= 0.01
    return tube(name, [a, tuple(mid), b], r, material)


def clapboards(name, length, height, z0, openings, material, along='x', at=0.0, sign=-1):
    """Horizontal overlapping boards along a wall, skipping openings [(a, b, z0, z1)] measured along the wall."""
    parts = []
    n = int(height / BOARD) + 1
    for i in range(n):
        zb = z0 + i * BOARD
        if zb > z0 + height: break
        h = min(BOARD + 0.03, z0 + height - zb + 0.01)
        segs = [(-length / 2, length / 2)]
        for (a, b, oz0, oz1) in openings:  # cut the board where it crosses an opening
            if zb + h > oz0 and zb < oz1:
                nxt = []
                for (s0, s1) in segs:
                    if b <= s0 or a >= s1: nxt.append((s0, s1)); continue
                    if a > s0: nxt.append((s0, a))
                    if b < s1: nxt.append((b, s1))
                segs = nxt
        for (s0, s1) in segs:
            if s1 - s0 < 0.02: continue
            c = (s0 + s1) / 2
            tilt = 0.07  # each board leans out at the bottom, so its lower edge overlaps the one below
            if along == 'x':
                ob = box(f'{name}_{i}', (s1 - s0, 0.022, h), loc=(c, at + sign * 0.03, zb + h / 2), material=material, rot=(sign * -tilt, 0, 0))
            else:
                ob = box(f'{name}_{i}', (0.022, s1 - s0, h), loc=(at + sign * 0.03, c, zb + h / 2), material=material, rot=(0, sign * tilt, 0))
            parts.append(ob)
    return parts


def window(name, x, z, w, h, face_y, lit, sign=-1, rotz=0.0, cx=None):
    """Framed window: trims, sloped sill, glazing bars, glass, and a room behind it (dark, or lamplit)."""
    parts = []
    trim = 'tex:dark_wood:1.6'
    t = 0.07
    out = face_y + sign * 0.06
    parts.append(box(f'{name}_top', (w + 2 * t, 0.05, t), loc=(x, out, z + h / 2 + t / 2), material=trim, bevel=0.008))
    parts.append(box(f'{name}_sill', (w + 2 * t + 0.08, 0.09, 0.045), loc=(x, out + sign * 0.02, z - h / 2 - 0.03), material=trim, rot=(sign * 0.12, 0, 0), bevel=0.008))
    for sx in (-1, 1):
        parts.append(box(f'{name}_side{sx}', (t, 0.05, h), loc=(x + sx * (w / 2 + t / 2), out, z), material=trim, bevel=0.008))
    parts.append(box(f'{name}_mv', (0.035, 0.03, h), loc=(x, out - sign * 0.005, z), material=trim))
    parts.append(box(f'{name}_mh', (w, 0.03, 0.035), loc=(x, out - sign * 0.005, z), material=trim))
    parts.append(box(f'{name}_glass', (w, 0.004, h), loc=(x, face_y + sign * 0.035, z), material='glass'))
    parts.append(box(f'{name}_room', (w + 0.1, 0.02, h + 0.1), loc=(x, face_y - sign * 0.18, z), material='lit' if lit else 'flat:#16120f:1'))
    # a scrap of curtain inside some windows
    if random.random() < 0.6:
        parts.append(box(f'{name}_curtain', (w * 0.35, 0.01, h * 0.9), loc=(x - w * 0.3, face_y - sign * 0.12, z + 0.02), material=random.choice(['flat:#7a6a55:1', 'flat:#6b5a4a:1', 'flat:#8a7b62:1'])))
    return parts


def door(name, x, face_y, w=1.0, h=2.08, sign=-1, depth=0.135, leaf_material='tex:dark_wood:1.6'):
    """A door that closes properly: linings through the wall's thickness, stops the leaf shuts against, casings on
    both faces, a sill, and a leaf hung 3 mm off the linings. Nothing to see through round the edges.
    The opening is w x h (the cut in the cladding); `sign` points outside; the leaf sits by the inside face and
    swings inward. Parts named *_leaf / *_panel / *_knob / *_plate make up the leaf (see house(interior=True))."""
    parts = []
    trim = 'tex:dark_wood:1.6'
    t, lt = 0.035, 0.045                      # lining and leaf thickness
    y_out = face_y + sign * 0.03              # outer face of the cladding
    y_in = face_y - sign * (depth - 0.03)     # inner face of the wall
    ymid, D = (y_out + y_in) / 2, abs(y_in - y_out)
    cw, ch = w - 2 * t, h - t                 # clear opening inside the linings
    floor = FOUND + (0.03 if depth > 0.1 else 0.0)
    for sx in (-1, 1):
        parts.append(box(f'{name}_lining{sx}', (t, D, h), loc=(x + sx * (w / 2 - t / 2), ymid, FOUND + h / 2), material=trim))
    parts.append(box(f'{name}_linhead', (w, D, t), loc=(x, ymid, FOUND + h - t / 2), material=trim))
    parts.append(box(f'{name}_sill', (cw, D, floor - FOUND + 0.012), loc=(x, ymid, (FOUND + floor + 0.012) / 2), material='tex:weathered_planks:1.8', bevel=0.003))
    # stops: strips on the linings just outside the closed leaf (it shuts against them, so no light gets past)
    ys = y_in + sign * (0.008 + lt + 0.002 + 0.015)
    for sx in (-1, 1):
        parts.append(box(f'{name}_stop{sx}', (0.02, 0.03, ch), loc=(x + sx * (cw / 2 - 0.01), ys, FOUND + ch / 2), material=trim))
    parts.append(box(f'{name}_stophead', (cw, 0.03, 0.02), loc=(x, ys, FOUND + ch - 0.01), material=trim))
    # casings on both faces cover the joint between lining and wall
    for face, yy in (('o', y_out + sign * 0.0125), ('i', y_in - sign * 0.0125)):
        parts.append(box(f'{name}_case{face}h', (w + 0.2, 0.025, 0.1), loc=(x, yy, FOUND + h + 0.05), material=trim, bevel=0.006))
        for sx in (-1, 1):
            parts.append(box(f'{name}_case{face}{sx}', (0.1, 0.025, h), loc=(x + sx * (w / 2 + 0.05), yy, FOUND + h / 2), material=trim, bevel=0.006))
    # the leaf: 3 mm clear of the linings and head, 8 mm over the sill
    leaf_y = y_in + sign * (0.008 + lt / 2)
    lw, lh, lz = cw - 0.006, ch - 0.003 - (floor - FOUND + 0.02), floor + 0.02
    parts.append(box(f'{name}_leaf', (lw, lt, lh), loc=(x, leaf_y, lz + lh / 2), material=leaf_material, bevel=0.004))
    for (pz, ph) in ((0.22, 0.6), (0.95, 0.85)):  # raised panels, lower and upper, on both faces
        for sx in (-1, 1):
            for sy in (-1, 1):
                parts.append(box(f'{name}_panel{pz}{sx}{sy}', (lw * 0.36, 0.012, ph), loc=(x + sx * lw * 0.22, leaf_y + sy * (lt / 2 + 0.004), lz + pz + ph / 2), material=leaf_material, bevel=0.01))
    for sy in (-1, 1):
        kx = x + lw / 2 - 0.08
        parts.append(cylinder(f'{name}_knob{sy}', 0.03, 0.05, loc=(kx, leaf_y + sy * (lt / 2 + 0.035), FOUND + 1.0), material='flat:#5a4a30:0.35', rot=(math.pi / 2, 0, 0), verts=14))
        parts.append(box(f'{name}_plate{sy}', (0.05, 0.008, 0.16), loc=(kx, leaf_y + sy * (lt / 2 + 0.004), FOUND + 1.0), material='flat:#3a3026:0.4'))
    parts.append(box(f'{name}_step', (w + 0.4, 0.35, 0.16), loc=(x, face_y + sign * 0.2, 0.08 + FOUND - 0.16), material='tex:concrete_floor_worn_001:3', bevel=0.02))
    return parts, (x - cw / 2, y_in + sign * 0.008)   # hinge line: the inside edge of the leaf on its left


def corrugated(name, w, length, pitch=0.076, amp=0.012, material='tex:corrugated_iron_02:2.5'):
    """A tin sheet with real corrugations running down its length (along local Y)."""
    bm = bmesh.new()
    cols = int(w / pitch * 2)  # ridge and valley per wave; the texture's normal map does the rest
    rows = 1
    grid = []
    for j in range(rows + 1):
        row = []
        for i in range(cols + 1):
            x = -w / 2 + w * i / cols
            row.append(bm.verts.new((x, -length / 2 + length * j / rows, (amp if i % 2 else -amp))))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    ob = obj_from_bm(bm, name, material)
    sol = ob.modifiers.new('thick', 'SOLIDIFY'); sol.thickness = 0.004
    return ob


def roof(name, w, d, rise, over=0.35):
    """Gable roof, ridge along X: overlapping corrugated sheets, ridge cap, barge boards and fascias."""
    parts = []
    half = d / 2 + over
    slope = math.atan2(rise, d / 2)
    run = half / math.cos(slope)
    W = w + 2 * over
    sheet_w = 0.86
    n = int(W / (sheet_w - 0.08)) + 1
    for side in (-1, 1):
        for k in range(n):
            x = -W / 2 + sheet_w / 2 + k * (sheet_w - 0.08)
            if x - sheet_w / 2 > W / 2: break
            sh = corrugated(f'{name}_s{side}{k}', sheet_w, run)
            sh.rotation_euler = (0, 0, 0)
            # tilt down toward the eave on each side
            sh.rotation_euler = (side * -slope, 0, 0) if side > 0 else (-slope * side, 0, 0)
            cy = side * half / 2
            sh.location = (x, cy, FOUND + 2.7 + rise - math.tan(slope) * half / 2 + 0.02 + k * 0.0015)
            parts.append(sh)
    parts.append(box(f'{name}_ridge', (W + 0.02, 0.32, 0.03), loc=(0, 0, FOUND + 2.7 + rise + 0.035), material='tex:rusty_metal_02:2', bevel=0.01))
    for sx in (-1, 1):  # barge boards along the gables
        for side in (-1, 1):
            bb = box(f'{name}_barge{sx}{side}', (0.04, run, 0.16), loc=(sx * (W / 2 + 0.01), side * half / 2, FOUND + 2.7 + rise / 2 - 0.03), material='tex:dark_wood:1.6', rot=(side * slope if side < 0 else -slope * side, 0, 0))
            bb.rotation_euler = (-side * -slope if False else (slope if side < 0 else -slope), 0, 0)
            parts.append(bb)
    for side in (-1, 1):
        parts.append(box(f'{name}_fascia{side}', (W, 0.03, 0.14), loc=(0, side * half, FOUND + 2.7 - math.tan(slope) * over + 0.0), material='tex:dark_wood:1.6'))
    return parts


def gable_end(name, w, rise, y, sign):
    """Vertical boards filling the triangle under the roof at each end."""
    parts = []
    n = int(w / 0.16)
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        h = rise * (1 - abs(x) / (w / 2))
        if h < 0.04: continue
        parts.append(box(f'{name}_{i}', (w / n - 0.01, 0.025, h), loc=(x, y + sign * 0.02, FOUND + 2.7 + h / 2), material='tex:raw_plank_wall:2'))
    return parts


def inside(w, d, H, door_x, win_x, ww, wh, win_z, rise=1.25):
    """A lived-in interior: plank walls with real openings, a worn board floor, exposed rafters, a partition."""
    from lib import boolean_cut
    parts = []
    inner = 'tex:raw_plank_wall:2:#c8b8a0'
    t = 0.05
    walls = [('in_front', (w - 0.1, t, H), (0, -d / 2 + 0.08, FOUND + H / 2)), ('in_back', (w - 0.1, t, H), (0, d / 2 - 0.08, FOUND + H / 2)),
             ('in_l', (t, d - 0.1, H), (-w / 2 + 0.08, 0, FOUND + H / 2)), ('in_r', (t, d - 0.1, H), (w / 2 - 0.08, 0, FOUND + H / 2))]
    objs = {n: box(n, s, loc=l, material=inner) for (n, s, l) in walls}
    # openings: door and windows go right through
    boolean_cut(objs['in_front'], box('c1', (1.0, 0.4, 2.08), loc=(door_x, -d / 2 + 0.08, FOUND + 1.04)))
    boolean_cut(objs['in_front'], box('c2', (ww + 0.02, 0.4, wh + 0.02), loc=(win_x, -d / 2 + 0.08, win_z)))
    boolean_cut(objs['in_back'], box('c3', (ww + 0.02, 0.4, wh + 0.02), loc=(0, d / 2 - 0.08, win_z)))
    for n in ('in_l', 'in_r'):
        x = -w / 2 + 0.08 if n == 'in_l' else w / 2 - 0.08
        boolean_cut(objs[n], box('c4', (0.4, ww + 0.02, wh + 0.02), loc=(x, 0, win_z)))
    parts += list(objs.values())
    # floor boards and skirting
    n = int(w / 0.16)
    for i in range(n):
        parts.append(box(f'floor{i}', (w / n - 0.006, d - 0.12, 0.03), loc=(-w / 2 + (i + 0.5) * w / n, 0, FOUND + 0.015), material='tex:old_wooden_floor_01:2.4', bevel=0.003))
    # the roof seen from inside follows the real roof (eaves at H, ridge `rise` above): a boarded lining under each
    # slope, rafters on the same pitch, a ridge beam, tie beams; boarded gable triangles close both ends
    slope = math.atan2(rise, d / 2)
    run = math.hypot(d / 2, rise)
    for side in (-1, 1):
        rx = -slope if side > 0 else slope
        parts.append(box(f'lining{side}', (w - 0.1, run, 0.02), loc=(0, side * d / 4, FOUND + H + rise / 2 - 0.07), material='tex:raw_plank_wall:2:#9a8a74', rot=(rx, 0, 0)))
    for i in range(int(w / 0.75) + 1):
        x = -w / 2 + 0.1 + i * 0.75
        parts.append(box(f'tie{i}', (0.06, d - 0.2, 0.1), loc=(x, 0, FOUND + H - 0.05), material='tex:rough_wood:1.5', bevel=0.005))
        for side in (-1, 1):
            rx = -slope if side > 0 else slope
            parts.append(box(f'raf{i}{side}', (0.05, run - 0.1, 0.1), loc=(x, side * d / 4, FOUND + H + rise / 2 - 0.14), material='tex:rough_wood:1.5', rot=(rx, 0, 0)))
    parts.append(box('ridgebeam', (w - 0.1, 0.1, 0.14), loc=(0, 0, FOUND + H + rise - 0.2), material='tex:rough_wood:1.5'))
    for sx in (-1, 1):
        bm = bmesh.new()
        x = sx * (w / 2 - 0.06)
        vs = [bm.verts.new((x, -d / 2 + 0.05, FOUND + H)), bm.verts.new((x, d / 2 - 0.05, FOUND + H)), bm.verts.new((x, 0, FOUND + H + rise - 0.05))]
        bm.faces.new(vs if sx < 0 else list(reversed(vs)))
        g = obj_from_bm(bm, f'gablein{sx}', inner); g.modifiers.new('t', 'SOLIDIFY').thickness = 0.04
        parts.append(g)
    # every window gets a frame inside: linings through the wall, a sill, casings round the opening
    def frame(name, axis, fixed, inward, c, zc, ow, oh):
        def b(nm, along, depth, height, a, off, z):
            if axis == 'y':  # wall runs along x at y=fixed
                return box(f'{name}{nm}', (along, depth, height), loc=(c + a, fixed + inward * off, z), material='tex:rough_wood:1.5:#b9a68a', bevel=0.004)
            return box(f'{name}{nm}', (depth, along, height), loc=(fixed + inward * off, c + a, z), material='tex:rough_wood:1.5:#b9a68a', bevel=0.004)
        out = [b('sill', ow + 0.2, 0.14, 0.035, 0, 0.03, zc - oh / 2 - 0.0175)]
        out += [b('head', ow + 0.16, 0.025, 0.08, 0, 0.04, zc + oh / 2 + 0.04)]
        for sd in (-1, 1):
            out.append(b(f'case{sd}', 0.08, 0.025, oh + 0.16, sd * (ow / 2 + 0.04), 0.04, zc))
            out.append(b(f'lin{sd}', 0.02, 0.16, oh, sd * (ow / 2 - 0.01), -0.04, zc))
        out.append(b('linhead', ow, 0.16, 0.02, 0, -0.04, zc + oh / 2 - 0.01))
        return out
    parts += frame('wfront', 'y', -d / 2 + 0.08, 1, win_x, win_z, ww + 0.02, wh + 0.02)
    parts += frame('wback', 'y', d / 2 - 0.08, -1, 0, win_z, ww + 0.02, wh + 0.02)
    for sx in (-1, 1):
        parts += frame(f'wend{sx}', 'x', sx * (w / 2 - 0.08), -sx, 0, win_z, ww + 0.02, wh + 0.02)
    # A salvaged iron rod screwed to the back-window head, with gathered sackcloth at either end.
    rod_y = d / 2 - 0.23
    rod_z = win_z + wh / 2 + 0.065
    iron = 'flat:#564c40:0.65'
    parts.append(cylinder('window_rod', 0.014, ww + 0.32, loc=(0, rod_y, rod_z),
                          material=iron, rot=(0, math.pi / 2, 0), verts=16))
    for side in (-1, 1):
        x = side * (ww / 2 + 0.05)
        parts.append(cylinder('rod_bracket', 0.018, 0.11, loc=(x, rod_y + 0.055, rod_z),
                              material=iron, rot=(math.pi / 2, 0, 0)))
        bm = bmesh.new()
        rows = []
        for j in range(9):
            t = j / 8
            row = []
            for i in range(25):
                u = i / 24
                fold = math.sin(u * math.tau * 4)
                row.append(bm.verts.new((side * (ww / 2 - u * (0.20 + 0.08 * t)),
                                         rod_y + fold * (0.009 + 0.024 * t),
                                         rod_z - t * (wh + 0.06) + t * 0.006 * fold)))
            rows.append(row)
        for upper, lower in zip(rows, rows[1:]):
            for i in range(24):
                bm.faces.new((upper[i], upper[i+1], lower[i+1], lower[i]))
        cloth = obj_from_bm(bm, 'gathered_linen', 'tex:quatrefoil_jacquard_fabric:0.55:#ac9981')
        cloth.modifiers.new('hem', 'SOLIDIFY').thickness = 0.002
        parts.append(cloth)
    # partition boarding off the sleeping corner (the curtain hangs in its doorway in the game)
    parts.append(box('partition', (2.2, 0.06, H), loc=(1.9, 1.0, FOUND + H / 2), material=inner))
    parts.append(rough_post('partition_post', 0.8, 1.0, FOUND, H, r=0.05, lean=0.0))
    # a shelf with a lip on the back wall, pegs by the door
    parts.append(box('shelf', (1.2, 0.25, 0.03), loc=(-ww / 2 - 0.86, d / 2 - 0.22, FOUND + 1.7), material='tex:rough_wood:1.5', bevel=0.004))
    for k in range(3):
        parts.append(cylinder(f'peg{k}', 0.015, 0.12, loc=(door_x + 0.7 + k * 0.18, -d / 2 + 0.16, FOUND + 1.6), material='tex:dark_wood:1.6', rot=(math.pi / 2, 0, 0), verts=8))
    return parts


def house(name, w=6.0, d=5.0, lit=False, porch=True, paint=None, seed=1, interior=False, door_x=None, windows=None):
    random.seed(seed)
    reset()
    parts = []
    H = 2.7
    plank = (PAINTED + ':' + paint) if paint else PLANK
    # foundation and a dark core so gaps between boards never show daylight
    parts.append(box('found', (w + 0.1, d + 0.1, FOUND), loc=(0, 0, FOUND / 2), material='tex:concrete_floor_worn_001:3', bevel=0.03))
    if not interior:
        parts.append(box('core', (w - 0.08, d - 0.08, H), loc=(0, 0, FOUND + H / 2), material='flat:#2a241e:1'))
    # front wall: a door and one window; back: one window; ends: one window each
    door_x = -w * 0.18 if door_x is None else door_x
    win_x = w * 0.24
    win_z, wh, ww = FOUND + 1.45, 0.95, 0.8
    front_open = [(door_x - 0.5, door_x + 0.5, 0, FOUND + 2.08), (win_x - ww / 2 - 0.08, win_x + ww / 2 + 0.08, win_z - wh / 2 - 0.1, win_z + wh / 2 + 0.1)]
    parts += clapboards('front', w, H, FOUND, front_open, plank, 'x', -d / 2, -1)
    parts += clapboards('back', w, H, FOUND, [(-ww / 2 - 0.08, ww / 2 + 0.08, win_z - wh / 2 - 0.1, win_z + wh / 2 + 0.1)], plank, 'x', d / 2, 1)
    for sx in (-1, 1):
        parts += clapboards(f'end{sx}', d, H, FOUND, [(-ww / 2 - 0.08, ww / 2 + 0.08, win_z - wh / 2 - 0.1, win_z + wh / 2 + 0.1)], plank, 'y', sx * w / 2, sx)
    # corner boards
    for sx in (-1, 1):
        for sy in (-1, 1):
            # corner trim is two boards meeting at the corner, one on each face
            parts.append(box(f'cornerA{sx}{sy}', (0.11, 0.025, H), loc=(sx * (w / 2 - 0.035), sy * (d / 2 + 0.035), FOUND + H / 2), material='tex:weathered_planks:1.8', bevel=0.004))
            parts.append(box(f'cornerB{sx}{sy}', (0.025, 0.11, H), loc=(sx * (w / 2 + 0.035), sy * (d / 2 - 0.035), FOUND + H / 2), material='tex:weathered_planks:1.8', bevel=0.004))
    parts += window('wf', win_x, win_z, ww, wh, -d / 2, lit, -1)
    door_parts, (hinge_x, hinge_y) = door('door', door_x, -d / 2, sign=-1, depth=0.135 if interior else 0.07)
    if interior:
        # the leaf hangs from its hinge line so the game can swing it open; everything else stays in the shell
        leaf = [p for p in door_parts if any(k in p.name for k in ('_leaf', '_panel', '_knob', '_plate'))]
        door_parts = [p for p in door_parts if p not in leaf]
        for p in leaf: p.location.x -= hinge_x; p.location.y -= hinge_y
        from lib import set_origin
        lf = join(leaf, 'door_leaf'); set_origin(lf, (0.0, 0.0, 0.0)); lf.location = (hinge_x, hinge_y, 0); lf['separate'] = True
        parts.append(lf)
    parts += door_parts
    # back and end windows (built facing -Y, then rotated into place)
    for (rz, loc) in ((math.pi, (0, 0)), (math.pi / 2, (0, 0)), (-math.pi / 2, (0, 0))):
        wparts = window(f'w{rz:.1f}', 0, win_z, ww, wh, -(d / 2 if rz == math.pi else w / 2), lit and random.random() < 0.5, -1)
        for p in wparts:
            p.location = Vector(p.location)
            v = p.location.copy(); c, s = math.cos(rz), math.sin(rz)
            p.location = (v.x * c - v.y * s, v.x * s + v.y * c, v.z)
            p.rotation_euler.z += rz
        parts += wparts
    if interior:
        parts += inside(w, d, H, door_x, win_x, ww, wh, win_z, rise=1.25)
        # you can see out of these windows, so no dark room painted behind the glass
        for p in [p for p in parts if p.name.endswith('_room') or p.name.endswith('_curtain')]:
            parts.remove(p); bpy.data.objects.remove(p, do_unlink=True)
    rise = 1.25
    parts += roof('roof', w, d, rise)
    for sx in (-1, 1):
        g = gable_end(f'gable{sx}', d, rise, 0, sx)
        for p in g:  # gable boards run across the end wall (along Y), so rotate the set
            v = p.location.copy(); p.location = (sx * (w / 2 + 0.02), v.x, v.z); p.rotation_euler.z = math.pi / 2
        parts += g
    # stovepipe through the roof with a rain cap
    px, py = -w / 2 + 0.9, d * 0.18
    parts.append(cylinder('pipe', 0.09, 1.6, loc=(px, py, FOUND + H + rise * 0.55 + 0.5), material='flat:#2b2826:0.5', verts=14))
    parts.append(cylinder('cap', 0.2, 0.06, loc=(px, py, FOUND + H + rise * 0.55 + 1.38), material='flat:#2b2826:0.5', verts=14, r2=0.02))
    if porch:
        pw, pd = w * 0.62, 1.5
        cx = door_x + 0.35
        n = int(pd / 0.14)
        for i in range(n):  # deck boards
            parts.append(box(f'deck{i}', (pw, 0.13, 0.05), loc=(cx, -d / 2 - 0.08 - (i + 0.5) * pd / n, FOUND - 0.03), material='tex:wood_planks_dirt:2.2', bevel=0.006))
        parts.append(box('joist', (pw, pd, 0.16), loc=(cx, -d / 2 - pd / 2, FOUND - 0.14), material='flat:#2a241e:1'))
        for k in range(2):  # steps down
            parts.append(box(f'step{k}', (1.1, 0.3, 0.05), loc=(door_x, -d / 2 - pd - 0.15 - k * 0.3, FOUND - 0.13 - k * 0.12), material='tex:wood_planks_dirt:2.2', bevel=0.006))
            parts.append(box(f'riser{k}', (1.1, 0.03, FOUND - 0.15 - k * 0.12), loc=(door_x, -d / 2 - pd - 0.02 - k * 0.3, (FOUND - 0.15 - k * 0.12) / 2), material='flat:#2a241e:1'))
        for sx in (-1, 1):  # posts and a simple rail on one side
            px, py = cx + sx * (pw / 2 - 0.08), -d / 2 - pd + 0.08
            parts.append(rough_post(f'post{sx}', px, py, FOUND - 0.05, 2.38, seed=seed * 3 + sx))
            parts.append(box(f'footing{sx}', (0.22, 0.22, 0.1), loc=(px, py, FOUND - 0.08), material='tex:concrete_floor_worn_001:3', bevel=0.02))
            # knee braces from post to beam, pegged at both ends
            parts.append(pole(f'knee{sx}', (px, py, FOUND + 1.85), (px - sx * 0.4, py, FOUND + 2.24), r=0.025))
        rx = cx + pw / 2 - 0.08
        parts.append(pole('rail', (rx, py + 0.02, FOUND + 0.9), (rx, -d / 2 - 0.02, FOUND + 0.92), r=0.032))
        parts.append(pole('rail2', (rx, py + 0.02, FOUND + 0.45), (rx, -d / 2 - 0.02, FOUND + 0.46), r=0.025))
        for k in range(1, 4):  # a few uneven balusters
            yy = py + (-d / 2 - py) * k / 4
            parts.append(rough_post(f'bal{k}', rx, yy, FOUND - 0.03, 0.95, r=0.022, lean=0.03, seed=seed + k))
        # porch roof: a tin lean-to on a beam
        parts.append(box('beam', (pw + 0.2, 0.12, 0.14), loc=(cx, -d / 2 - pd + 0.08, FOUND + 2.28), material='tex:dark_wood:1.6', bevel=0.01))
        lean = corrugated('porchroof', pw + 0.5, pd + 0.45)
        lean.rotation_euler = (0.17, 0, 0); lean.location = (cx, -d / 2 - pd / 2 - 0.1, FOUND + 2.47)
        parts.append(lean)
    finish(parts)
    export(name, parts)


if __name__ == '__main__':
    variants = [
        ('seam_house_a', dict(w=6.0, d=5.0, lit=False, porch=True, paint=None, seed=1)),
        ('seam_house_b', dict(w=6.6, d=5.4, lit=True, porch=True, paint='#9aa3a6', seed=2)),
        ('seam_house_c', dict(w=5.6, d=4.8, lit=False, porch=False, paint='#a89c88', seed=3)),
        ('seam_house_d', dict(w=7.0, d=5.0, lit=True, porch=True, paint='#8f9a8a', seed=4)),
        # your family's house: you walk inside it (built front -Y; the game rotates it so the door faces the road)
        ('home', dict(w=6.0, d=7.2, lit=False, porch=True, paint=None, seed=9, interior=True, door_x=-0.8)),
    ]
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for n, kw in variants:
        if only and n != only: continue
        house(n, **kw)
