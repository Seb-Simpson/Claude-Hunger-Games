"""
District 12 buildings: the Justice Building, shops on the square, the goodbye room inside the Justice Building,
the mine headframe and the railway station.
Run: blender-venv/bin/python tools/blender/d12_buildings.py [name ...]
Blender Z-up, front faces -Y (game +Z). Origins at ground level, centre of the footprint.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from lib import reset, box, cylinder, lathe, join, finish, export, obj_from_bm, mat, _apply, boolean_cut
from d12_props import tube

STONE = 'tex:grey_plaster:3:#d9d1c2'
SASH = 'flat:#2b2723:0.6'
SASH_WHITE = 'flat:#e6e0d4:0.55'
WALNUT = 'tex:black_walnut_veneer_02:1.6:#8a6a50'
GILT = 'flat:#b38f4c:0.32'
DARK = 'flat:#120f0d:1'


def rotate_about_z(objs, angle, pivot=(0, 0, 0)):
    R = Matrix.Rotation(angle, 3, 'Z'); pv = Vector(pivot)
    for o in objs:
        o.location = R @ (Vector(o.location) - pv) + pv
        e = o.rotation_euler.copy(); e.z += angle; o.rotation_euler = e
    return objs


def multi_cut(target, cutters):
    """Boolean several openings at once (union the cutters first, one exact boolean)."""
    if not cutters: return target
    c = join(cutters, target.name + '_cut') if len(cutters) > 1 else cutters[0]
    boolean_cut(target, c)
    return target


def sash_window(name, x, zc, w, h, face_y, depth=0.3, surround=STONE, frame=SASH, cols=2, rows=3, keystone=True, hood=False, backing=DARK, sign=-1):
    """A window set in a wall whose outer face is at y=face_y (wall runs along X, outside toward sign*Y).
    Returns (parts, cutter). The cutter makes the hole; the window sits `depth` back in the reveal."""
    parts = []
    out = face_y + sign * 0.03
    sw = 0.16
    parts.append(box(f'{name}_al', (sw, 0.08, h + sw), loc=(x - w / 2 - sw / 2, out, zc + sw / 2), material=surround, bevel=0.01))
    parts.append(box(f'{name}_ar', (sw, 0.08, h + sw), loc=(x + w / 2 + sw / 2, out, zc + sw / 2), material=surround, bevel=0.01))
    parts.append(box(f'{name}_at', (w + 2 * sw, 0.08, sw), loc=(x, out, zc + h / 2 + sw / 2), material=surround, bevel=0.01))
    parts.append(box(f'{name}_sill', (w + 2 * sw + 0.12, 0.16, 0.08), loc=(x, face_y + sign * 0.06, zc - h / 2 - 0.04), material=surround, bevel=0.01))
    if keystone:
        parts.append(box(f'{name}_key', (0.22, 0.12, 0.34), loc=(x, out + sign * 0.02, zc + h / 2 + 0.12), material=surround, bevel=0.01))
    if hood:
        parts.append(box(f'{name}_hood', (w + 2 * sw + 0.3, 0.22, 0.1), loc=(x, out + sign * 0.06, zc + h / 2 + sw + 0.1), material=surround, bevel=0.015))
        parts.append(box(f'{name}_hood2', (w + 2 * sw + 0.2, 0.16, 0.06), loc=(x, out + sign * 0.04, zc + h / 2 + sw + 0.02), material=surround, bevel=0.01))
    fy = face_y - sign * depth
    # reveal lining
    parts.append(box(f'{name}_rvl', (0.03, depth, h), loc=(x - w / 2 + 0.015, face_y - sign * depth / 2, zc), material=surround))
    parts.append(box(f'{name}_rvr', (0.03, depth, h), loc=(x + w / 2 - 0.015, face_y - sign * depth / 2, zc), material=surround))
    parts.append(box(f'{name}_rvt', (w, depth, 0.03), loc=(x, face_y - sign * depth / 2, zc + h / 2 - 0.015), material=surround))
    parts.append(box(f'{name}_rvb', (w, depth, 0.03), loc=(x, face_y - sign * depth / 2, zc - h / 2 + 0.015), material=surround))
    # sash frame and glazing bars
    t = 0.07
    parts.append(box(f'{name}_ft', (w, 0.06, t), loc=(x, fy, zc + h / 2 - t / 2), material=frame))
    parts.append(box(f'{name}_fb', (w, 0.06, t), loc=(x, fy, zc - h / 2 + t / 2), material=frame))
    parts.append(box(f'{name}_fl', (t, 0.06, h), loc=(x - w / 2 + t / 2, fy, zc), material=frame))
    parts.append(box(f'{name}_fr', (t, 0.06, h), loc=(x + w / 2 - t / 2, fy, zc), material=frame))
    parts.append(box(f'{name}_meet', (w, 0.07, 0.05), loc=(x, fy + sign * 0.01, zc), material=frame))
    for i in range(1, cols):
        parts.append(box(f'{name}_mv{i}', (0.025, 0.04, h), loc=(x - w / 2 + w * i / cols, fy, zc), material=frame))
    for j in range(1, rows * 2):
        if j == rows: continue
        parts.append(box(f'{name}_mh{j}', (w, 0.04, 0.025), loc=(x, fy, zc - h / 2 + h * j / (rows * 2)), material=frame))
    parts.append(box(f'{name}_glass', (w - 0.02, 0.004, h - 0.02), loc=(x, fy + sign * 0.01, zc), material='glass'))
    if backing:
        parts.append(box(f'{name}_back', (w + 0.2, 0.02, h + 0.2), loc=(x, fy - sign * 0.35, zc), material=backing))
    cutter = box(f'{name}_cut', (w, 2.0, h), loc=(x, face_y, zc))
    return parts, cutter


def panelled_leaf(name, w, h, material=WALNUT, panels=((0.3, 0.55), (0.62, 0.9)), glass_top=False, knob_x=None, origin=(0, 0, 0)):
    """A door leaf in the XZ plane centred on x=0, bottom at z=0, with raised panels both sides."""
    p = [box(f'{name}_slab', (w, 0.05, h), loc=(0, 0, h / 2), material=material, bevel=0.006)]
    for (a, b) in panels:
        for sx in (-1, 1):
            for sy in (-1, 1):
                if glass_top and a > 0.5:
                    if sy == -1: p.append(box(f'{name}_g{a}{sx}', (w * 0.36, 0.01, h * (b - a)), loc=(sx * w * 0.22, 0, h * (a + b) / 2), material='glass'))
                    continue
                p.append(box(f'{name}_p{a}{sx}{sy}', (w * 0.34, 0.02, h * (b - a)), loc=(sx * w * 0.22, sy * 0.03, h * (a + b) / 2), material=material, bevel=0.012, segs=2))
    kx = knob_x if knob_x is not None else w / 2 - 0.09
    for sy in (-1, 1):
        p.append(lathe(f'{name}_knob{sy}', [(0.0, 0.0), (0.03, 0.0), (0.012, 0.03), (0.03, 0.055), (0.0, 0.07)], loc=(kx, sy * 0.025, 1.0), material='flat:#c9a24e:0.25', segments=12))
        p[-1].rotation_euler = (sy * -math.pi / 2, 0, 0)
    for o in p: o.location = Vector(o.location) + Vector(origin)
    return p


# ── Justice Building ─────────────────────────────────────────────────────────
J_W, J_D, J_H = 28.0, 16.0, 11.0
PORTICO_TOP = 1.6          # flush with the reaping stage that is built against it
PORTICO_D = 3.2


def justice_building():
    reset(); random.seed(11)
    p = []
    BRICK = 'tex:red_brick_03:2.4'
    FY = -J_D / 2
    core = box('core', (J_W - 1.0, J_D - 1.0, J_H - 0.1), loc=(0, 0, (J_H - 0.1) / 2), material=DARK)
    p.append(core)
    # walls as slabs so the openings are real holes
    front = box('front', (J_W, 0.5, J_H), loc=(0, FY + 0.25, J_H / 2), material=BRICK)
    back = box('back', (J_W, 0.5, J_H), loc=(0, -FY - 0.25, J_H / 2), material=BRICK)
    sides = [box(f'side{sx}', (0.5, J_D - 1.0, J_H), loc=(sx * (J_W / 2 - 0.25), 0, J_H / 2), material=BRICK) for sx in (-1, 1)]
    cuts = []
    for x in (-11, -8.4, 8.4, 11):
        for zc in (3.2, 7.6):
            parts, c = sash_window(f'fw{x}_{zc}', x, zc, 1.3, 2.4, FY, hood=zc < 5, backing='lit' if random.random() < 0.25 else DARK)
            p += parts; cuts.append(c)
    # double doors under the portico, with a fanlight
    dw, dh = 2.4, 3.4
    cuts.append(box('door_cut', (dw, 2.0, dh + 0.9), loc=(0, FY, PORTICO_TOP + (dh + 0.9) / 2)))
    for sx in (-1, 1):
        for q in panelled_leaf(f'dl{sx}', dw / 2 - 0.02, dh, knob_x=-sx * (dw / 4 - 0.1), origin=(sx * dw / 4, FY + 0.32, PORTICO_TOP)):
            p.append(q)
    fan = lathe('fan', [(0.0, 0.0), (dw / 2, 0.0), (dw / 2, 0.05), (0.0, 0.05)], material='glass', segments=24)
    fan.rotation_euler = (math.pi / 2, 0, 0); fan.location = (0, FY + 0.3, PORTICO_TOP + dh + 0.05); fan.scale = (1, 0.75, 1); p.append(fan)
    p.append(box('fanbar', (dw, 0.08, 0.08), loc=(0, FY + 0.28, PORTICO_TOP + dh + 0.04), material=SASH))
    for k in range(5):
        a = math.pi * (k + 1) / 6
        p.append(box(f'fanrib{k}', (0.03, 0.05, dw * 0.37), loc=(math.cos(a) * dw * 0.19, FY + 0.28, PORTICO_TOP + dh + 0.06 + math.sin(a) * dw * 0.14), material=SASH, rot=(0, -(a - math.pi / 2), 0)))
    p.append(box('fanback', (dw + 0.2, 0.02, 1.0), loc=(0, FY + 0.6, PORTICO_TOP + dh + 0.4), material=DARK))
    # door surround: stone pilasters and a cornice
    for sx in (-1, 1):
        p.append(box(f'dpil{sx}', (0.36, 0.14, dh + 0.9), loc=(sx * (dw / 2 + 0.18), FY - 0.07, PORTICO_TOP + (dh + 0.9) / 2), material=STONE, bevel=0.012))
    p.append(box('dcorn', (dw + 1.1, 0.3, 0.22), loc=(0, FY - 0.12, PORTICO_TOP + dh + 1.0), material=STONE, bevel=0.02))
    multi_cut(front, cuts)
    p.append(front)
    for sx in (-1, 1):
        cuts = []
        for yy in (-4.5, -1.5, 1.5, 4.5):
            for zc in (3.2, 7.6):
                parts, c = sash_window(f'sw{sx}{yy}{zc}', 0, zc, 1.2, 2.3, 0, hood=zc < 5)
                rotate_about_z(parts + [c], -sx * math.pi / 2)
                for o in parts + [c]: o.location = Vector(o.location) + Vector((sx * J_W / 2, yy, 0))
                p += parts; cuts.append(c)
        multi_cut(sides[(sx + 1) // 2], cuts)
    p += sides + [back]
    for yy in (-4.5, 0, 4.5):  # blind windows on the back so the north view isn't a blank wall
        for zc in (3.2, 7.6):
            parts, c = sash_window(f'bw{yy}{zc}', yy * 2, zc, 1.3, 2.4, -FY, sign=1, depth=0.12, hood=zc < 5)
            bpy.data.objects.remove(c, do_unlink=True); p += parts
    # plinth, string courses, quoins
    # plinth and string course are rings round the walls, not slabs through the building (rooms inside sit on these heights)
    for nm, size, z in (('plinth', (J_W + 0.24, J_D + 0.24, 0.9), 0.45), ('plinthcap', (J_W + 0.32, J_D + 0.32, 0.1), 0.92), ('course1', (J_W + 0.2, J_D + 0.2, 0.32), 5.35)):
        ring = box(nm, size, loc=(0, 0, z), material=STONE)
        multi_cut(ring, [box(nm + '_in', (J_W - 1.2, J_D - 1.2, size[2] + 1), loc=(0, 0, z))])
        p.append(ring)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for k in range(13):
                z = 1.0 + k * 0.76
                if z > J_H - 0.6: break
                big = k % 2 == 0
                p.append(box(f'q{sx}{sy}{k}', (0.7 if big else 0.45, 0.12, 0.34), loc=(sx * (J_W / 2 - (0.35 if big else 0.225)), sy * (J_D / 2 + 0.06), z + 0.17), material=STONE, bevel=0.015))
                p.append(box(f'qs{sx}{sy}{k}', (0.12, 0.45 if big else 0.7, 0.34), loc=(sx * (J_W / 2 + 0.06), sy * (J_D / 2 - (0.225 if big else 0.35)), z + 0.17 + 0.38), material=STONE, bevel=0.015))
    # main cornice with dentils, parapet, roof
    p.append(box('corn1', (J_W + 0.3, J_D + 0.3, 0.3), loc=(0, 0, J_H - 0.15), material=STONE, bevel=0.01))
    p.append(box('corn2', (J_W + 0.8, J_D + 0.8, 0.22), loc=(0, 0, J_H + 0.11), material=STONE, bevel=0.02))
    p.append(box('corn3', (J_W + 1.0, J_D + 1.0, 0.1), loc=(0, 0, J_H + 0.27), material=STONE, bevel=0.02))
    n = int(J_W / 0.32)
    for i in range(n):
        x = -J_W / 2 + (i + 0.5) * J_W / n
        p.append(box(f'den{i}', (0.14, 0.12, 0.16), loc=(x, FY - 0.2, J_H - 0.04), material=STONE))
    p.append(box('parapet', (J_W, J_D, 0.9), loc=(0, 0, J_H + 0.77), material=BRICK))
    p.append(box('parcap', (J_W + 0.15, J_D + 0.15, 0.12), loc=(0, 0, J_H + 1.27), material=STONE, bevel=0.01))
    p.append(box('roof', (J_W - 0.6, J_D - 0.6, 0.1), loc=(0, 0, J_H + 1.0), material='tex:concrete_floor_worn_001:3'))
    # ── portico: raised deck flush with the stage, six columns, entablature, pediment with a clock
    PY0, PY1 = FY, FY - PORTICO_D
    p.append(box('pdeck', (14.4, PORTICO_D, PORTICO_TOP), loc=(0, (PY0 + PY1) / 2, PORTICO_TOP / 2), material=STONE, bevel=0.02))
    p.append(box('pdeckcap', (14.6, PORTICO_D + 0.15, 0.1), loc=(0, (PY0 + PY1) / 2 - 0.07, PORTICO_TOP - 0.05), material=STONE, bevel=0.015))
    for sx in (-1, 1):  # side steps down to the square at each end of the portico
        for k in range(5):
            h = PORTICO_TOP * (5 - k) / 5
            p.append(box(f'pst{sx}{k}', (0.35, PORTICO_D - 0.2, h), loc=(sx * (7.2 + 0.175 + k * 0.35), (PY0 + PY1) / 2, h / 2), material=STONE, bevel=0.01))
    col_y = FY - 2.6 + 8 - 8  # columns stand 2.6 m out from the wall
    col_y = FY - 2.6
    CB, CT = PORTICO_TOP, J_H - 0.75
    ch = CT - CB
    prof = [(0.0, 0.0), (0.6, 0.0), (0.6, 0.18), (0.55, 0.22), (0.58, 0.3), (0.5, 0.36), (0.5, 0.42)]
    for i in range(1, 12):
        t = i / 12
        prof.append((0.5 - 0.08 * t ** 1.5, 0.42 + (ch - 1.1) * t))
    prof += [(0.44, ch - 0.6), (0.47, ch - 0.56), (0.42, ch - 0.5), (0.48, ch - 0.38), (0.6, ch - 0.22), (0.62, ch - 0.18), (0.0, ch - 0.18)]
    for i in range(6):
        x = -6 + i * 2.4
        c = lathe(f'col{i}', prof, loc=(x, col_y, CB), material=STONE, segments=24)
        p.append(c)
        p.append(box(f'plinthc{i}', (1.3, 1.3, 0.16), loc=(x, col_y, CB + 0.08), material=STONE, bevel=0.01))
        p.append(box(f'abacus{i}', (1.3, 1.3, 0.18), loc=(x, col_y, CT - 0.09), material=STONE, bevel=0.01))
    # flutes as shallow strips so the shafts catch light
    EY0, EY1 = FY + 0.1, FY - PORTICO_D - 0.15
    p.append(box('arch', (14.4, EY0 - EY1, 0.45), loc=(0, (EY0 + EY1) / 2, CT + 0.225), material=STONE, bevel=0.01))
    p.append(box('arch2', (14.5, EY0 - EY1 + 0.05, 0.08), loc=(0, (EY0 + EY1) / 2 - 0.02, CT + 0.48), material=STONE))
    p.append(box('frieze', (14.4, EY0 - EY1, 0.5), loc=(0, (EY0 + EY1) / 2, CT + 0.77), material=STONE))
    p.append(box('pcorn', (15.0, EY0 - EY1 + 0.5, 0.28), loc=(0, (EY0 + EY1) / 2 - 0.25, CT + 1.16), material=STONE, bevel=0.02))
    top = CT + 1.3
    # pediment: a triangular prism, recessed tympanum, raking cornices
    def prism(name, w, rise, y0, y1, z0, material):
        bm = bmesh.new()
        f = [bm.verts.new((x, y0, z)) for (x, z) in ((-w / 2, z0), (w / 2, z0), (0, z0 + rise))]
        b = [bm.verts.new((x, y1, z)) for (x, z) in ((-w / 2, z0), (w / 2, z0), (0, z0 + rise))]
        bm.faces.new(f); bm.faces.new(list(reversed(b)))
        for i in range(3):
            j = (i + 1) % 3
            bm.faces.new((f[i], b[i], b[j], f[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return obj_from_bm(bm, name, material)
    RISE = 2.6
    p.append(prism('ped', 14.6, RISE, EY1 + 0.25, EY0, top, STONE))
    for sx in (-1, 1):
        L = math.hypot(7.5, RISE)
        rk = box(f'rake{sx}', (L + 0.3, EY0 - EY1 + 0.6, 0.26), loc=(sx * 3.65, (EY0 + EY1) / 2 - 0.3, top + RISE / 2 + 0.1), material=STONE, rot=(0, sx * math.atan2(RISE, 7.5), 0), bevel=0.02)
        p.append(rk)
    # clock in the tympanum: stone ring with a recessed face (the face itself is drawn by the game)
    ring = lathe('clockring', [(0.0, 0.0), (0.98, 0.0), (0.98, 0.16), (0.82, 0.2), (0.0, 0.2)], material=STONE, segments=40)
    ring.rotation_euler = (math.pi / 2, 0, 0); ring.location = (0, EY1 + 0.1, top + 1.0); p.append(ring)
    # flagpoles on the parapet
    for sx in (-1, 1):
        p.append(cylinder(f'flag{sx}', 0.05, 5.0, loc=(sx * 11, FY + 1.0, J_H + 3.7), material='flat:#c9a24e:0.3', verts=10))
        p.append(lathe(f'finial{sx}', [(0.0, 0.0), (0.09, 0.02), (0.1, 0.08), (0.0, 0.2)], loc=(sx * 11, FY + 1.0, J_H + 6.2), material='flat:#c9a24e:0.3', segments=12))
    print('JUSTICE clock centre (blender)', 0, EY1 + 0.1 - 0.0, top + 1.0, 'frieze front y', EY1)
    finish(p, ao=False)
    export('justice_building', p)


# ── Shops on the square ──────────────────────────────────────────────────────
def shop(name, brick, H, lit, awning, paint, seed):
    reset(); random.seed(seed)
    W, D = 12.0, 10.0
    FY = -D / 2
    p = []
    p.append(box('core', (W - 0.8, D - 1.4, H - 0.2), loc=(0, 0.3, (H - 0.2) / 2), material=DARK))
    for sx in (-1, 1):
        p.append(box(f'side{sx}', (0.4, D, H), loc=(sx * (W / 2 - 0.2), 0, H / 2), material=brick))
    p.append(box('back', (W, 0.4, H), loc=(0, D / 2 - 0.2, H / 2), material=brick))
    upper = box('upper', (W, 0.4, H - 3.0), loc=(0, FY + 0.2, 3.0 + (H - 3.0) / 2), material=brick)
    cuts = []
    for x in (-0.3, 0, 0.3):
        parts, c = sash_window(f'uw{x}', W * x, 4.6, 0.95, 1.45, FY, keystone=False, hood=False, surround=STONE, rows=2, depth=0.18, backing='lit' if random.random() < 0.3 else DARK)
        p += parts; cuts.append(c)
        p.append(box(f'lintel{x}', (1.35, 0.08, 0.26), loc=(W * x, FY - 0.04, 4.6 + 0.725 + 0.25), material=STONE, bevel=0.01))
    multi_cut(upper, cuts); p.append(upper)
    # brick piers either side of the shopfront
    for sx in (-1, 1):
        p.append(box(f'pier{sx}', (0.6, 0.4, 3.0), loc=(sx * (W / 2 - 0.3), FY + 0.2, 1.5), material=brick))
    # timber shopfront: pilasters with console brackets, fascia for the sign, cornice
    SF = paint
    x0, x1 = -W / 2 + 0.6, W / 2 - 0.6
    door_x = {1: -0.6, 2: 1.5, 3: -2.2, 4: 0.0}[seed]
    for x in (x0 + 0.12, x1 - 0.12, door_x - 0.72, door_x + 0.72):
        p.append(box(f'pil{x}', (0.24, 0.12, 2.9), loc=(x, FY - 0.06, 1.45), material=SF, bevel=0.01))
        p.append(box(f'con{x}', (0.26, 0.26, 0.28), loc=(x, FY - 0.13, 2.78), material=SF, bevel=0.02))
    p.append(box('fascia', (x1 - x0, 0.1, 0.75), loc=(0, FY - 0.05, 3.3), material=SF, bevel=0.01))
    p.append(box('fcorn', (x1 - x0 + 0.3, 0.32, 0.14), loc=(0, FY - 0.12, 3.75), material=SF, bevel=0.02))
    p.append(box('fbase', (x1 - x0, 0.16, 0.08), loc=(0, FY - 0.08, 2.92), material=SF, bevel=0.01))
    # stall risers + display windows left and right of the door
    for (a, b) in ((x0 + 0.24, door_x - 0.6), (door_x + 0.72, x1 - 0.24)):
        w = b - a; cx = (a + b) / 2
        p.append(box(f'riser{a}', (w, 0.14, 0.6), loc=(cx, FY - 0.02, 0.3), material=SF, bevel=0.01))
        p.append(box(f'rpanel{a}', (w - 0.3, 0.03, 0.36), loc=(cx, FY - 0.1, 0.3), material=SF, bevel=0.012, segs=2))
        p.append(box(f'wsill{a}', (w + 0.04, 0.24, 0.06), loc=(cx, FY - 0.06, 0.62), material=SF, bevel=0.01))
        p.append(box(f'glass{a}', (w, 0.006, 2.2), loc=(cx, FY + 0.05, 1.75), material='glass'))
        p.append(box(f'trans{a}', (w, 0.08, 0.08), loc=(cx, FY + 0.03, 2.5), material=SF))
        nb = max(2, int(w / 1.1))
        for i in range(1, nb):
            p.append(box(f'bar{a}{i}', (0.06, 0.08, 2.2), loc=(a + w * i / nb, FY + 0.03, 1.75), material=SF))
        # what's on display: shelves, and in lit shops the glow of a lamp
        p.append(box(f'disp{a}', (w, 0.02, 2.3), loc=(cx, FY + 0.95, 1.75), material='lit' if lit else 'flat:#2a221b:1'))
        for z in (0.95, 1.6):
            p.append(box(f'shelf{a}{z}', (w - 0.1, 0.4, 0.04), loc=(cx, FY + 0.45, z), material='tex:dark_wood:1.6'))
            for k in range(int(w / 0.35)):
                if random.random() < 0.35: continue
                hh = 0.12 + random.random() * 0.2
                p.append(box(f'good{a}{z}{k}', (0.16 + random.random() * 0.1, 0.16, hh), loc=(a + 0.2 + k * 0.35, FY + 0.45, z + 0.02 + hh / 2), material=random.choice(['flat:#6b4a2e:0.8', 'flat:#8a7a5a:0.9', 'flat:#4b5a4a:0.7', 'flat:#7a3a2a:0.8', 'flat:#c9b98f:0.9'])))
    # recessed door with a half-glazed leaf and a transom light
    p.append(box('threshold', (1.25, 0.4, 0.06), loc=(door_x, FY - 0.2, 0.03), material=STONE, bevel=0.012))
    p.append(box('dfloor', (1.2, 0.6, 0.06), loc=(door_x, FY + 0.3, 0.03), material='tex:concrete_floor_worn_001:3'))
    for sx in (-1, 1):
        p.append(box(f'dreveal{sx}', (0.05, 0.6, 2.9), loc=(door_x + sx * 0.6, FY + 0.3, 1.45), material=SF))
    for q in panelled_leaf('sdoor', 1.05, 2.3, material=SF, glass_top=True, origin=(door_x, FY + 0.6, 0.06)):
        p.append(q)
    p.append(box('dback', (1.2, 0.02, 2.4), loc=(door_x, FY + 0.7, 1.2), material=DARK))
    p.append(box('transom', (1.2, 0.006, 0.45), loc=(door_x, FY + 0.6, 2.62), material='glass'))
    # cornice and parapet
    p.append(box('mcorn', (W + 0.1, 0.5, 0.3), loc=(0, FY + 0.12, H - 0.45), material=STONE, bevel=0.02))
    p.append(box('mcorn2', (W + 0.3, 0.62, 0.12), loc=(0, FY + 0.1, H - 0.25), material=STONE, bevel=0.02))
    p.append(box('parapet', (W, 0.35, 1.0), loc=(0, FY + 0.18, H + 0.3), material=brick))
    p.append(box('pcap', (W + 0.1, 0.45, 0.1), loc=(0, FY + 0.18, H + 0.85), material=STONE, bevel=0.01))
    p.append(box('roof', (W - 0.4, D - 0.4, 0.1), loc=(0, 0, H - 0.1), material='tex:concrete_floor_worn_001:3'))
    for sx in (-0.3, 0.32):  # chimney stacks on the party walls
        p.append(box(f'chim{sx}', (0.9, 0.6, 1.6), loc=(W * sx, D * 0.25, H + 0.6), material=brick))
        p.append(box(f'chimcap{sx}', (1.0, 0.7, 0.1), loc=(W * sx, D * 0.25, H + 1.42), material=STONE))
        for k in (-0.2, 0.2):
            p.append(cylinder(f'pot{sx}{k}', 0.1, 0.4, loc=(W * sx + k, D * 0.25, H + 1.65), material='tex:red_brick_03:2.4:#b07050', verts=10))
    # canvas awning on iron arms, with a scalloped valance
    AW = x1 - x0 - 0.2
    bm = bmesh.new()
    cols, rows = 24, 6
    verts = []
    for j in range(rows + 1):
        t = j / rows
        row = []
        for i in range(cols + 1):
            s = -AW / 2 + AW * i / cols
            sag = 0.05 * math.sin(i / cols * math.pi * 6) * t
            row.append(bm.verts.new((s, FY - 0.15 - 1.5 * t, 2.85 - 0.5 * t - sag)))
        verts.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    edge = verts[-1]
    lower = []
    for i, v in enumerate(edge):
        drop = 0.22 + 0.08 * math.cos(i / cols * math.pi * cols / 2 * 2) * (i % 2)
        lower.append(bm.verts.new((v.co.x, v.co.y, v.co.z - drop)))
    for i in range(cols):
        bm.faces.new((edge[i], edge[i + 1], lower[i + 1], lower[i]))
    aw = obj_from_bm(bm, 'awning', awning)
    aw.modifiers.new('t', 'SOLIDIFY').thickness = 0.01
    p.append(aw)
    for sx in (-1, 1):
        p.append(tube(f'arm{sx}', [(sx * AW / 2, FY - 0.05, 2.35), (sx * AW / 2, FY - 1.6, 2.32)], 0.015, 'flat:#1d1d1f:0.5'))
    finish(p, ao=False)
    export(name, p)


# ── The goodbye room (inside the Justice Building) ──────────────────────────
def goodbye_room():
    """Origin at the room centre on the floor. Door on the front (-Y) wall, window on +X, fireplace on +Y."""
    reset(); random.seed(5)
    W, D, H = 10.0, 8.0, 4.2
    p = []
    DAMASK = 'tex:quatrefoil_jacquard_fabric:0.55:#a06a58'
    PAINT = 'tex:grey_plaster:0.85:#dad1bb'
    MARBLE = 'tex:concrete_floor_worn_001:0.85:#a69781'
    p.append(box('floor', (W, D, 0.06), loc=(0, 0, -0.03), material='tex:wood_planks_dirt:1.25:#b8a188'))
    p.append(box('ceiling', (W, D, 0.1), loc=(0, 0, H + 0.05), material='tex:grey_plaster:3:#ebe4d8'))
    walls = {
        'front': box('wf', (W + 0.4, 0.2, H), loc=(0, -D / 2 - 0.1, H / 2), material=DAMASK),
        'back': box('wb', (W + 0.4, 0.2, H), loc=(0, D / 2 + 0.1, H / 2), material=DAMASK),
        'left': box('wl', (0.2, D, H), loc=(-W / 2 - 0.1, 0, H / 2), material=DAMASK),
        'right': box('wr', (0.2, D, H), loc=(W / 2 + 0.1, 0, H / 2), material=DAMASK),
    }
    multi_cut(walls['front'], [box('dcut', (1.2, 1.0, 2.5), loc=(0, -D / 2, 1.25))])
    multi_cut(walls['right'], [box('wcut', (1.0, 1.3, 2.4), loc=(W / 2, 0, 2.1))])
    p += list(walls.values())

    # wall runs: (name, length, centre, axis 'x' or 'y', inward normal sign, openings [(c, w, zmax)])
    runs = [('f', W, (0, -D / 2), 'x', 1, [(0, 1.6, 3.0)]), ('b', W, (0, D / 2), 'x', -1, [(0, 2.3, 1.45)]),
            ('l', D, (-W / 2, 0), 'y', 1, []), ('r', D, (W / 2, 0), 'y', -1, [(0, 1.9, 3.5)])]

    def along(name, axis, c0, s, n, length, z, h, depth, material, bevel=0.01, segs=1):
        """A strip on the wall from s-length/2..s+length/2 along the run, at height z, sticking out `depth`."""
        if axis == 'x':
            return box(name, (length, depth, h), loc=(c0[0] + s, c0[1] + n * depth / 2, z), material=material, bevel=bevel, segs=segs)
        return box(name, (depth, length, h), loc=(c0[0] + n * depth / 2, c0[1] + s, z), material=material, bevel=bevel, segs=segs)

    def segments(length, openings):
        segs, a = [], -length / 2
        for (c, w, _) in sorted(openings):
            if c - w / 2 > a: segs.append((a, c - w / 2))
            a = c + w / 2
        if a < length / 2: segs.append((a, length / 2))
        return segs

    for (nm, length, c0, axis, n, openings) in runs:
        low = [o for o in openings]  # every opening interrupts the wainscot
        for i, (a, b) in enumerate(segments(length, low)):
            L = b - a; s = (a + b) / 2
            p.append(along(f'skirt{nm}{i}', axis, c0, s, n, L, 0.11, 0.22, 0.035, WALNUT))
            p.append(along(f'wain{nm}{i}', axis, c0, s, n, L, 0.62, 1.0, 0.02, WALNUT, bevel=0))
            p.append(along(f'dado{nm}{i}', axis, c0, s, n, L, 1.13, 0.07, 0.05, WALNUT, bevel=0.015, segs=2))
            k = max(1, int(L / 0.95))
            for j in range(k):
                ps = a + (j + 0.5) * L / k
                p.append(along(f'pan{nm}{i}{j}', axis, c0, ps, n, L / k - 0.22, 0.64, 0.66, 0.045, WALNUT, bevel=0.03, segs=2))
        for i, (a, b) in enumerate(segments(length, [o for o in openings if o[2] > 3.4])):
            L = b - a; s = (a + b) / 2
            p.append(along(f'prail{nm}{i}', axis, c0, s, n, L, 3.42, 0.05, 0.035, GILT))
        # frieze band and a three-step crown moulding all the way round
        p.append(along(f'frieze{nm}', axis, c0, 0, n, length, 3.82, 0.66, 0.01, PAINT, bevel=0))
        p.append(along(f'cr1{nm}', axis, c0, 0, n, length, 4.17, 0.06, 0.16, PAINT, bevel=0.01))
        p.append(along(f'cr2{nm}', axis, c0, 0, n, length, 4.1, 0.08, 0.1, PAINT, bevel=0.015))
        p.append(along(f'cr3{nm}', axis, c0, 0, n, length, 4.02, 0.06, 0.05, GILT, bevel=0.01))
    # ceiling: coffer beams and a rose for the chandelier
    for x in (-W / 6, W / 6):
        p.append(box(f'beamx{x}', (0.28, D, 0.2), loc=(x, 0, H - 0.1), material=PAINT, bevel=0.015))
    p.append(box('beamy', (W, 0.28, 0.2), loc=(0, 0, H - 0.1), material=PAINT, bevel=0.015))
    rose = lathe('rose', [(0.0, 0.0), (0.55, 0.0), (0.5, -0.04), (0.38, -0.05), (0.3, -0.09), (0.12, -0.12), (0.0, -0.13)], loc=(0, 0, H - 0.2), material=PAINT, segments=32)
    p.append(rose)
    # door: walnut architrave with a pediment head; the leaf is separate and hinged (origin at the hinge)
    for sx in (-1, 1):
        p.append(box(f'darch{sx}', (0.16, 0.06, 2.6), loc=(sx * 0.68, -D / 2 + 0.03, 1.3), material=WALNUT, bevel=0.012))
    p.append(box('dhead', (1.6, 0.08, 0.18), loc=(0, -D / 2 + 0.04, 2.69), material=WALNUT, bevel=0.015))
    p.append(box('dhead2', (1.8, 0.16, 0.1), loc=(0, -D / 2 + 0.08, 2.83), material=WALNUT, bevel=0.02))
    for sx in (-1, 1):
        p.append(box(f'djamb{sx}', (0.04, 0.2, 2.5), loc=(sx * 0.62, -D / 2 - 0.1, 1.25), material=WALNUT))
    p.append(box('dsoffit', (1.2, 0.2, 0.04), loc=(0, -D / 2 - 0.1, 2.5), material=WALNUT))
    # stops on the corridor side of the closed leaf (it swings into the room): the leaf shuts against them, so no
    # light shows round its edges; the leaf itself hangs 3 mm off the jambs and the soffit
    for sx in (-1, 1):
        p.append(box(f'dstop{sx}', (0.02, 0.03, 2.48), loc=(sx * 0.59, -D / 2 - 0.142, 1.24), material=WALNUT))
    p.append(box('dstophead', (1.2, 0.03, 0.02), loc=(0, -D / 2 - 0.142, 2.47), material=WALNUT))
    p.append(box('dsill', (1.2, 0.2, 0.012), loc=(0, -D / 2 - 0.1, 0.006), material=WALNUT))
    leaf = panelled_leaf('leaf', 1.194, 2.462, panels=((0.08, 0.42), (0.48, 0.92)), knob_x=-0.5)
    for o in leaf: o.location = Vector(o.location) + Vector((-0.6, 0, 0.014))
    leaf_obj = join(leaf, 'door_leaf')
    # pivot on the hinge line (x=0 in leaf space), then hang it in the doorway: the leaf spans x in [-1.18, 0]
    from lib import set_origin
    set_origin(leaf_obj, (0.0, 0.0, 0.0))
    leaf_obj.location = (0.6, -D / 2 - 0.1, 0.0)
    # window: tall sash with shutters folded into the reveal, velvet curtains on a gilt pole, pelmet with fringe
    parts, c = sash_window('win', 0, 2.1, 1.3, 2.4, 0, surround=WALNUT, frame=SASH_WHITE, rows=3, keystone=False, depth=0.16, backing='day')
    rotate_about_z(parts, math.pi / 2)  # outside toward +X
    for o in parts: o.location = Vector(o.location) + Vector((W / 2 + 0.2, 0, 0))
    bpy.data.objects.remove(c, do_unlink=True)
    p += parts
    p.append(box('wseat', (0.38, 1.6, 0.08), loc=(W / 2 - 0.12, 0, 0.88), material=WALNUT, bevel=0.015))
    p.append(cylinder('pole', 0.025, 2.9, loc=(W / 2 - 0.16, 0, 3.55), material=GILT, rot=(math.pi / 2, 0, 0), verts=10))
    for sy in (-1, 1):
        p.append(lathe(f'finial{sy}', [(0.0, 0.0), (0.05, 0.01), (0.06, 0.05), (0.0, 0.12)], loc=(W / 2 - 0.16, sy * 1.5, 3.55), material=GILT, segments=10))
        p[-1].rotation_euler = (sy * -math.pi / 2, 0, 0)
        p.append(pleats(f'curt{sy}', 0.75, 3.5, (W / 2 - 0.2, sy * 1.05, 0.02), 'tex:velour_velvet:0.8:#6e1820', axis='y', gather=sy))
    p.append(pleats('pelmet', 2.5, 0.42, (W / 2 - 0.26, 0, 3.32), 'tex:velour_velvet:0.8:#6e1820', axis='y', depth=0.04, swag=True))
    p.append(box('fringe', (0.03, 2.5, 0.06), loc=(W / 2 - 0.29, 0, 3.32), material=GILT))
    # fireplace: marble surround, black firebox, brass fender, a log basket
    FY = D / 2
    p.append(box('hearth', (2.5, 0.75, 0.05), loc=(0, FY - 0.37, 0.025), material=MARBLE, bevel=0.01))
    for sx in (-1, 1):
        p.append(box(f'fjamb{sx}', (0.42, 0.36, 1.22), loc=(sx * 0.82, FY - 0.18, 0.61), material=MARBLE, bevel=0.012))
        p.append(box(f'fcons{sx}', (0.46, 0.42, 0.18), loc=(sx * 0.82, FY - 0.21, 1.27), material=MARBLE, bevel=0.02, segs=2))
    p.append(box('flintel', (2.06, 0.36, 0.3), loc=(0, FY - 0.18, 1.08), material=MARBLE, bevel=0.012))
    p.append(box('fmantel', (2.4, 0.46, 0.08), loc=(0, FY - 0.23, 1.4), material=MARBLE, bevel=0.015))
    p.append(box('fbox', (1.22, 0.3, 0.95), loc=(0, FY - 0.06, 0.475), material=DARK))
    p.append(box('fback', (1.0, 0.05, 0.85), loc=(0, FY + 0.05, 0.45), material='tex:factory_brick:0.8:#4a3a30'))
    p.append(box('fender', (1.5, 0.04, 0.12), loc=(0, FY - 0.6, 0.09), material=GILT, bevel=0.01))
    for sx in (-1, 1):
        p.append(box(f'fenders{sx}', (0.04, 0.32, 0.12), loc=(sx * 0.73, FY - 0.45, 0.09), material=GILT, bevel=0.01))
    for k in range(3):  # cold grate and logs: it's summer, but the room is kept ready
        p.append(cylinder(f'log{k}', 0.06, 0.7, loc=(-0.1 + k * 0.1, FY - 0.15 + k * 0.02, 0.12 + (k == 1) * 0.1), material='tex:rough_wood:0.8:#6a5440', rot=(0, math.pi / 2, 0.2 * (k - 1)), verts=8))
    p.append(box('grate', (0.8, 0.3, 0.05), loc=(0, FY - 0.15, 0.06), material='flat:#1a1a1a:0.5'))
    # gilt-framed paintings (the canvases are painted by the game: material "paint:<n>")
    def frame(name, x, y, z, w, h, n, face):  # face: 'y+' wall at +Y facing -Y, etc.
        objs = []
        fw = 0.1
        objs.append(box(f'{name}c', (w, 0.01, h), loc=(0, -0.03, 0), material=f'paint:{n}'))
        for sx in (-1, 1):
            objs.append(box(f'{name}v{sx}', (fw, 0.07, h + 2 * fw), loc=(sx * (w / 2 + fw / 2), -0.02, 0), material=GILT, bevel=0.02, segs=2))
        for sz in (-1, 1):
            objs.append(box(f'{name}h{sz}', (w + 2 * fw, 0.07, fw), loc=(0, -0.02, sz * (h / 2 + fw / 2)), material=GILT, bevel=0.02, segs=2))
        objs.append(box(f'{name}in', (w + 0.03, 0.03, h + 0.03), loc=(0, 0.0, 0), material='flat:#5a4422:0.5'))  # backing board behind the canvas
        ang = {'y+': 0, 'y-': math.pi, 'x+': -math.pi / 2, 'x-': math.pi / 2}[face]
        rotate_about_z(objs, ang)
        for o in objs: o.location = Vector(o.location) + Vector((x, y, z))
        return objs
    p += frame('pmain', 0, FY - 0.05, 2.45, 1.05, 1.3, 0, 'y+')
    p += frame('pb1', -3.2, FY - 0.05, 2.3, 0.75, 0.95, 1, 'y+')
    p += frame('pb2', 3.2, FY - 0.05, 2.3, 0.75, 0.95, 2, 'y+')
    p += frame('pf1', -3.0, -D / 2 + 0.05, 2.2, 1.5, 0.9, 3, 'y-')
    p += frame('pf2', 3.0, -D / 2 + 0.05, 2.2, 1.5, 0.9, 4, 'y-')
    p += frame('pr1', W / 2 - 0.05, -2.6, 2.3, 0.6, 0.8, 5, 'x+')
    p += frame('pr2', W / 2 - 0.05, 2.6, 2.3, 0.6, 0.8, 6, 'x+')
    # brass wall sconces either side of the fireplace and the door
    for (x, y, face) in ((-1.7, FY, 1), (1.7, FY, 1), (-1.5, -D / 2, -1), (1.5, -D / 2, -1)):
        p.append(box(f'scb{x}{y}', (0.12, 0.03, 0.2), loc=(x, y - face * 0.015, 2.25), material=GILT, bevel=0.01))
        p.append(tube(f'sca{x}{y}', [(x, y - face * 0.02, 2.2), (x, y - face * 0.16, 2.24), (x, y - face * 0.22, 2.34)], 0.012, GILT))
        p.append(lathe(f'scc{x}{y}', [(0.0, 0.0), (0.035, 0.0), (0.04, 0.05), (0.0, 0.05)], loc=(x, y - face * 0.22, 2.34), material=GILT, segments=10))
        sh = lathe(f'scs{x}{y}', [(0.0, 0.0), (0.06, 0.0), (0.08, 0.06), (0.1, 0.16), (0.0, 0.16)], loc=(x, y - face * 0.22, 2.38), material='lit', segments=14)
        p.append(sh)
    # the corridor behind the door: visitors are walked in from here, so it has to exist
    CY0, CY1 = -D / 2 - 0.2, -D / 2 - 3.6
    p.append(box('cfloor', (2.4, CY0 - CY1, 0.06), loc=(0, (CY0 + CY1) / 2, -0.03), material='tex:old_wooden_floor_01:2.0:#7a5c44'))
    p.append(box('crunner', (1.0, CY0 - CY1, 0.01), loc=(0, (CY0 + CY1) / 2, 0.005), material='tex:velour_velvet:0.8:#5a1418'))
    p.append(box('cceil', (2.4, CY0 - CY1, 0.08), loc=(0, (CY0 + CY1) / 2, 3.04), material=PAINT))
    for sx in (-1, 1):
        p.append(box(f'cwall{sx}', (0.1, CY0 - CY1, 3.0), loc=(sx * 1.25, (CY0 + CY1) / 2, 1.5), material=DAMASK))
        p.append(box(f'cwain{sx}', (0.04, CY0 - CY1, 1.1), loc=(sx * 1.18, (CY0 + CY1) / 2, 0.55), material=WALNUT, bevel=0.01))
    p.append(box('cend', (2.4, 0.1, 3.0), loc=(0, CY1, 1.5), material=WALNUT))
    p.append(box('sconce_plate', (0.16, 0.035, 0.25), loc=(0, CY1 + 0.075, 2.0), material=GILT, bevel=0.015))
    p.append(tube('sconce_arm', [(0, CY1 + 0.09, 1.96), (0, CY1 + 0.23, 1.94), (0, CY1 + 0.27, 2.03)], 0.018, GILT))
    p.append(lathe('sconce_globe', [(0.04, 0), (0.11, 0.05), (0.13, 0.13), (0.11, 0.20), (0.065, 0.23)], loc=(0, CY1 + 0.27, 2.03), material='lit', segments=20))
    p.append(lathe('sconce_crown', [(0.068, 0), (0.075, 0.014), (0.058, 0.025), (0, 0.03)], loc=(0, CY1 + 0.27, 2.25), material=GILT, segments=20))
    p.append(leaf_obj); leaf_obj['separate'] = True
    finish(p, ao=False)
    # move the leaf's origin to its hinge after finish (finish applies modifiers only)
    export('goodbye_room', p)


def pleats(name, width, height, loc, material, axis='x', depth=0.07, gather=0, swag=False, cols=None, rows=8):
    """Hanging cloth with vertical folds. axis: the wall direction it runs along."""
    bm = bmesh.new()
    cols = cols or max(8, int(width / 0.04))
    grid = []
    for j in range(rows + 1):
        t = j / rows  # 0 top, 1 bottom
        row = []
        for i in range(cols + 1):
            u = i / cols
            s = -width / 2 + width * u
            if gather:  # curtains drawn back: pinch toward the outside edge at 60% height
                pinch = math.exp(-((t - 0.62) ** 2) / 0.02) * 0.45
                s = s * (1 - pinch) + gather * width / 2 * pinch
            fold = depth * math.sin(u * cols * math.pi / 2) * (0.7 + 0.3 * t)
            z = -t * height
            if swag:
                z -= 0.08 * math.sin(u * math.pi * 3) ** 2 * t
            row.append(bm.verts.new((s, fold, z) if axis == 'x' else (fold, s, z)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    ob = obj_from_bm(bm, name, material)
    ob.location = (loc[0], loc[1], loc[2] + (height if not swag else 0))
    if swag: ob.location = loc
    ob.modifiers.new('t', 'SOLIDIFY').thickness = 0.008
    return ob


# ── The mine ────────────────────────────────────────────────────────────────
def mine():
    """Headframe with two sheave wheels, raking back-legs, engine house and a brick stack."""
    reset()
    p = []
    STEEL = 'tex:rusty_metal_02:2:#6a5f58'
    Hh = 24.0
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(tube(f'leg{sx}{sy}', [(sx * 2.4, sy * 2.4, 0), (sx * 1.4, sy * 1.4, Hh)], 0.16, STEEL))
    for k in range(7):
        z = 2 + k * 3.3
        t = z / Hh
        r = 2.4 - 1.0 * t
        for (a, b) in (((-r, -r), (r, -r)), ((r, -r), (r, r)), ((r, r), (-r, r)), ((-r, r), (-r, -r))):
            p.append(tube(f'girt{k}{a}{b}', [(a[0], a[1], z), (b[0], b[1], z)], 0.07, STEEL))
        if k < 6:
            z2 = z + 3.3; r2 = 2.4 - 1.0 * z2 / Hh
            for (a, b) in (((-r, -r), (r2, -r2)), ((r, r), (-r2, r2)), ((r, -r), (r2, r2)), ((-r, r), (-r2, -r2))):
                p.append(tube(f'brace{k}{a}', [(a[0], a[1], z), (b[0], b[1], z2)], 0.045, STEEL))
    # back legs raking toward the engine house (+X)
    for sy in (-1, 1):
        p.append(tube(f'back{sy}', [(1.5, sy * 1.5, Hh - 1), (13, sy * 2.2, 0)], 0.2, STEEL))
        for t in (0.3, 0.6):
            a = (1.5 + (13 - 1.5) * t, sy * (1.5 + 0.7 * t), (Hh - 1) * (1 - t))
            p.append(tube(f'bstay{sy}{t}', [a, (1.4 + 1.0 * (1 - (Hh - 1) * (1 - t) / Hh), sy * 1.4, (Hh - 1) * (1 - t))], 0.06, STEEL))
    p.append(box('deck', (3.6, 3.6, 0.2), loc=(0, 0, Hh), material=STEEL))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(cylinder(f'rail{sx}{sy}', 0.03, 1.0, loc=(sx * 1.7, sy * 1.7, Hh + 0.6), material=STEEL, verts=6))
    # two sheave wheels with spokes
    for sy in (-0.6, 0.6):
        R = 2.2
        bm = bmesh.new(); n1, n2, rr = 48, 6, 0.09
        rings = [[bm.verts.new(((R + rr * math.cos(b)) * math.cos(a), sy + rr * math.sin(b), (R + rr * math.cos(b)) * math.sin(a))) for b in [j / n2 * math.tau for j in range(n2)]] for a in [i / n1 * math.tau for i in range(n1)]]
        for i in range(n1):
            for j in range(n2):
                bm.faces.new((rings[i][j], rings[(i + 1) % n1][j], rings[(i + 1) % n1][(j + 1) % n2], rings[i][(j + 1) % n2]))
        w = obj_from_bm(bm, f'wheel{sy}', STEEL); w.location = (0, 0, Hh + 2.6); p.append(w)
        for k in range(8):
            a = k / 8 * math.tau
            p.append(tube(f'spoke{sy}{k}', [(0, sy, Hh + 2.6), (R * math.cos(a), sy, Hh + 2.6 + R * math.sin(a))], 0.04, STEEL))
        p.append(cylinder(f'hub{sy}', 0.2, 0.3, loc=(0, sy, Hh + 2.6), material=STEEL, rot=(math.pi / 2, 0, 0), verts=12))
    p.append(cylinder('axle', 0.07, 1.8, loc=(0, 0, Hh + 2.6), material=STEEL, rot=(math.pi / 2, 0, 0), verts=8))
    for sy in (-0.95, 0.95):
        p.append(box(f'bearing{sy}', (0.5, 0.2, 2.6), loc=(0, sy, Hh + 1.3), material=STEEL))
    # cables down the shaft and to the winding house
    for sy in (-0.6, 0.6):
        p.append(tube(f'cab{sy}', [(-2.2, sy, Hh + 2.6), (-2.2, sy, 1.0)], 0.02, 'flat:#202020:0.5'))
        p.append(tube(f'cabw{sy}', [(0, sy, Hh + 4.8), (14.5, sy * 0.5, 5.5)], 0.02, 'flat:#202020:0.5'))
    # shaft collar and cage
    p.append(box('collar', (6.5, 6.5, 0.6), loc=(0, 0, 0.3), material='tex:concrete_floor_worn_001:3', bevel=0.03))
    p.append(box('cage', (1.4, 1.2, 2.4), loc=(-2.2, 0, 1.8), material=STEEL))
    # engine (winding) house
    BR = 'tex:factory_brick:3'
    EX, EW, ED, EH = 17.0, 9.0, 8.0, 7.0
    body = box('ehouse', (EW, ED, EH), loc=(EX, 0, EH / 2), material=BR)
    cuts, parts = [], []
    for yy in (-2.6, 0, 2.6):
        pr, c = sash_window(f'ew{yy}', 0, 3.6, 1.2, 3.2, 0, surround='tex:red_brick_03:2.4:#9a6a5a', frame=SASH, cols=3, rows=4, keystone=False, depth=0.15, backing='lit' if yy == 0 else DARK)
        rotate_about_z(pr + [c], math.pi / 2)
        for o in pr + [c]: o.location = Vector(o.location) + Vector((EX - EW / 2, yy, 0))
        parts += pr; cuts.append(c)
    multi_cut(body, cuts); p.append(body); p += parts
    # gable roof
    bm = bmesh.new()
    rise = 2.4; ov = 0.4
    pts = [(-EW / 2 - ov, -ED / 2 - ov, EH), (EW / 2 + ov, -ED / 2 - ov, EH), (EW / 2 + ov, 0, EH + rise), (-EW / 2 - ov, 0, EH + rise),
           (-EW / 2 - ov, ED / 2 + ov, EH), (EW / 2 + ov, ED / 2 + ov, EH)]
    v = [bm.verts.new(q) for q in pts]
    bm.faces.new((v[0], v[1], v[2], v[3])); bm.faces.new((v[3], v[2], v[5], v[4]))
    rf = obj_from_bm(bm, 'eroof', 'tex:corrugated_iron_02:2.5:#7a7068'); rf.location = (EX, 0, 0)
    rf.modifiers.new('t', 'SOLIDIFY').thickness = 0.08
    p.append(rf)
    for sx in (-1, 1):
        bm = bmesh.new(); g = [bm.verts.new((sx * EW / 2, y, z)) for (y, z) in ((-ED / 2, EH), (ED / 2, EH), (0, EH + rise))]; bm.faces.new(g)
        ge = obj_from_bm(bm, f'egable{sx}', BR); ge.location = (EX, 0, 0)
        ge.modifiers.new('t', 'SOLIDIFY').thickness = 0.3
        p.append(ge)
    p.append(lathe('stack', [(0.0, 0.0), (1.5, 0.0), (1.5, 1.5), (1.25, 1.8), (1.2, 22), (1.4, 22.3), (1.4, 22.8), (1.15, 23.0), (0.9, 23.0), (0.9, 22.6), (0.0, 22.6)], loc=(EX + 3, -ED / 2 - 4, 0), material=BR, segments=20))
    # conveyor gantry to a tipple over the coal heaps
    p.append(box('tipple', (5, 4, 4), loc=(-12, -8, 9), material='tex:weathered_planks:2'))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(box(f'tleg{sx}{sy}', (0.3, 0.3, 7), loc=(-12 + sx * 2.2, -8 + sy * 1.7, 3.5), material='tex:rough_wood:1.5'))
    p.append(tube('conv', [(-2.5, -2.5, 3), (-10, -7, 9.5)], 0.35, 'tex:rusty_metal_02:2'))
    finish(p, ao=False)
    export('mine', p)


# ── Railway station ─────────────────────────────────────────────────────────
def station():
    """Station house 12 x 7, front (platform side) at -Y, and one 6 m canopy bay exported separately."""
    reset(); random.seed(3)
    W, D, H = 12.0, 7.0, 4.2
    BR = 'tex:factory_brick:3'
    p = [box('core', (W - 0.6, D - 0.6, H), loc=(0, 0, H / 2), material=DARK)]
    front = box('front', (W, 0.4, H), loc=(0, -D / 2 + 0.2, H / 2), material=BR)
    cuts = []
    for x in (-3.6, 3.6):
        pr, c = sash_window(f'sw{x}', x, 1.95, 1.1, 1.5, -D / 2, surround='tex:red_brick_03:2.4:#a07060', keystone=False, hood=False, depth=0.15, backing='lit', rows=2)
        p += pr; cuts.append(c)
    cuts.append(box('dcut', (1.3, 2.0, 2.5), loc=(0, -D / 2, 1.25)))
    multi_cut(front, cuts); p.append(front)
    for q in panelled_leaf('sdoor', 1.25, 2.45, material='flat:#3a4a3e:0.7', glass_top=True, origin=(0, -D / 2 + 0.3, 0)):
        p.append(q)
    p.append(box('dback', (1.4, 0.02, 2.6), loc=(0, -D / 2 + 0.45, 1.3), material='lit'))
    for sx in (-1, 1):
        p.append(box(f'side{sx}', (0.4, D - 0.4, H), loc=(sx * (W / 2 - 0.2), 0, H / 2), material=BR))
    p.append(box('back', (W, 0.4, H), loc=(0, D / 2 - 0.2, H / 2), material=BR))
    p.append(box('band', (W + 0.1, D + 0.1, 0.25), loc=(0, 0, 3.2), material='tex:red_brick_03:2.4:#a07060'))
    p.append(box('plinth', (W + 0.1, D + 0.1, 0.5), loc=(0, 0, 0.25), material='tex:concrete_floor_worn_001:3'))
    # hipped tin roof with deep eaves on brackets
    bm = bmesh.new(); ov, rise = 0.7, 2.0
    a = [bm.verts.new(q) for q in ((-W / 2 - ov, -D / 2 - ov, H), (W / 2 + ov, -D / 2 - ov, H), (W / 2 + ov, D / 2 + ov, H), (-W / 2 - ov, D / 2 + ov, H))]
    r = [bm.verts.new(q) for q in ((-W / 2 + D / 2, 0, H + rise), (W / 2 - D / 2, 0, H + rise))]
    bm.faces.new((a[0], a[1], r[1], r[0])); bm.faces.new((a[2], a[3], r[0], r[1])); bm.faces.new((a[1], a[2], r[1])); bm.faces.new((a[3], a[0], r[0]))
    rf = obj_from_bm(bm, 'roof', 'tex:corrugated_iron_02:2.5:#6f6a62'); rf.modifiers.new('t', 'SOLIDIFY').thickness = 0.06
    p.append(rf)
    for x in range(-5, 6, 2):
        p.append(box(f'brk{x}', (0.1, 0.6, 0.35), loc=(x, -D / 2 - 0.3, H - 0.2), material='tex:dark_wood:1.6', rot=(0.5, 0, 0)))
    p.append(box('sign', (5.2, 0.1, 0.8), loc=(0, -D / 2 - 0.05, 3.55), material='flat:#2a2219:0.8'))
    p.append(box('chim', (0.8, 0.8, 1.6), loc=(3, 1.2, H + 1.6), material=BR))
    finish(p, ao=False)
    export('station_house', p)
    # canopy bay: cast-iron column, curved brackets, tin roof sheet and a fretted valance board
    reset()
    q = []
    IRON = 'flat:#25302a:0.5'
    q.append(lathe('col', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.1), (0.1, 0.18), (0.07, 0.3), (0.06, 3.0), (0.09, 3.1), (0.13, 3.2), (0.0, 3.25)], material=IRON, segments=14))
    for sx in (-1, 1):
        pts = [(sx * (0.1 + 1.9 * t), 0, 2.4 + 0.75 * math.sin(t * math.pi / 2)) for t in [i / 8 for i in range(9)]]
        q.append(tube(f'brk{sx}', pts, 0.035, IRON))
    q.append(box('beam', (4.4, 0.14, 0.2), loc=(0, 0, 3.3), material=IRON))
    q.append(box('purlin', (0.1, 6.0, 0.12), loc=(0, 0, 3.45), material=IRON))
    sheet = box('sheet', (4.6, 6.0, 0.05), loc=(0, 0, 3.55), material='tex:corrugated_iron_02:2.5:#7f776c', rot=(0, -0.08, 0))
    q.append(sheet)
    # valance: boards with pointed ends along the platform edge
    for k in range(40):
        y = -3 + (k + 0.5) * 6 / 40
        bm = bmesh.new()
        vv = [bm.verts.new(c) for c in ((0, -0.07, 0), (0, 0.07, 0), (0, 0.07, -0.42), (0, 0, -0.52), (0, -0.07, -0.42))]
        bm.faces.new(vv)
        v = obj_from_bm(bm, f'val{k}', 'flat:#c9bfa5:0.8'); v.location = (2.32, y, 3.42)
        v.modifiers.new('t', 'SOLIDIFY').thickness = 0.02
        q.append(v)
    finish(q, ao=False)
    export('station_canopy', q)


if __name__ == '__main__':
    def shops():
        shop('shop_a', 'tex:red_brick_03:2.4', 6.0, True, 'flat:#5b3b2c:0.95', 'flat:#2f3b33:0.6', 1)
        shop('shop_b', 'tex:large_red_bricks:2.4:#c0a090', 6.8, False, 'flat:#3c4a3a:0.95', 'flat:#3a2c24:0.6', 2)
        shop('shop_c', 'tex:factory_brick:3', 7.6, True, 'flat:#6a5030:0.95', 'flat:#24282e:0.6', 3)
        shop('shop_d', 'tex:red_brick_03:2.4:#b89a8a', 6.8, False, 'flat:#4a3434:0.95', 'flat:#5a4a32:0.6', 4)
    todo = {f.__name__: f for f in (justice_building, shops, goodbye_room, mine, station)}
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
