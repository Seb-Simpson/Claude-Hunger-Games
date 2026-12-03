"""
The tribute train, modelled properly: interiors for the sleeper, dining and observation cars, the exterior,
and the small things the script needs (the mentor's glass, the dinner service).
Run: blender-venv/bin/python tools/blender/train.py [name ...]

Authored in GAME coordinates through G(): x across the car (-1.5..1.5), y up from the floor, z along the train
(front at z=0, rear at z=63). Blender is Z-up with front at -Y, so G(x, y, z) = (x, -z, y).

Dressing sheet (every object has a reason to be where it is, see docs/DESIGN.md):
  sleeper   four compartments: a made-up berth (linen, blanket, one bolster), luggage rack, a writing table under
            the window with a reading lamp and a carafe of water (the welcome tray), a wardrobe of Capitol
            clothes left for each tribute (they arrive with nothing). Sliding doors stand open.
  dining    one table laid for four (Escort, Mentor, you, Tam); tonight's dinner on it: lamb in a thick sauce in a
            tureen, orange ice in a bowl of ice, a dish of pomegranates, bread; glasses, cutlery, napkins.
            Sideboards: desserts waiting under the window, decanters for the mentor.
  observation  sofas facing the broadcast screen (recaps at nine), a drinks trolley, panoramic glass at the rear.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector
from lib import reset, box, cylinder, lathe, join, finish, export, obj_from_bm, mat
from d12_props import tube
from d12_buildings import pleats

WALNUT = 'tex:black_walnut_veneer_02:1.4:#7a5038'
BRASS = 'flat:#c9a15a:0.28'
DAMASK = 'tex:quatrefoil_jacquard_fabric:0.5:#7d8a6e'
VELVET = 'tex:velour_velvet:0.8:#6b1d2a'
VELVET_G = 'tex:velour_velvet:0.8:#1f4a3e'
CARPET = 'tex:quatrefoil_jacquard_fabric:1.1:#8a2a2c'
CEIL = 'flat:#efe4cc:0.5'
LINEN = 'fabric:cotton:0.35:#ece5d4'
DARK = 'flat:#16130f:0.8'
W, H = 1.5, 2.5
CARS = {'sleeper': (0, 20), 'dining': (21.5, 41.5), 'obs': (43, 63)}


def blob(name, r, loc, material, seed=1, squash=(1, 1, 1), rough=0.18):
    """A soft irregular lump (a piece of meat, a scoop, a roll): a subdivided sphere pushed about by noise."""
    rnd = random.Random(seed)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    ph = [rnd.random() * 6.28 for _ in range(3)]
    for v in bm.verts:
        n = v.co.normalized()
        k = 1 + rough * (math.sin(n.x * 3.1 + ph[0]) * math.sin(n.y * 2.7 + ph[1]) + 0.5 * math.sin(n.z * 4.3 + ph[2]))
        v.co = n * r * k
        v.co.x *= squash[0]; v.co.y *= squash[2]; v.co.z *= squash[1]
    ob = obj_from_bm(bm, name, material); ob.location = G(*loc)
    for f in ob.data.polygons: f.use_smooth = True
    return ob


def G(x, y, z):
    return (x, -z, y)


def gbox(name, size, loc, material, bevel=0.0, segs=1, rot=(0, 0, 0)):
    w, h, d = size
    return box(name, (w, d, h), G(*loc), material, bevel=bevel, segs=segs, rot=rot)


def openings(z0, z1, panoramic):
    L = z1 - z0
    step, ww = (3.2, 2.8) if panoramic else (2.5, 1.5)
    pw = step - ww
    n = int((L - pw) // step)
    start = z0 + (L - (n * step - pw)) / 2
    return [(start + k * step, start + k * step + ww) for k in range(n)]


def shell(p, name, z0, z1, winH=(1.0, 1.9), panoramic=False):
    """Floor, panelled walls with framed windows, barrel-vaulted coffered ceiling, pelmets and drapes."""
    L, cz = z1 - z0, (z0 + z1) / 2
    y0, y1 = winH
    p.append(gbox(f'{name}_floor', (2 * W, 0.05, L), (0, -0.025, cz), 'tex:old_wooden_floor_01:1.6:#6a4a32'))
    p.append(gbox(f'{name}_runner', (1.5, 0.012, L - 0.3), (0, 0.006, cz), CARPET))
    ops = openings(z0, z1, panoramic)
    for sx in (-1, 1):
        x = sx * (W + 0.05)
        # dado: walnut below the windows, with raised panels between the window bays
        p.append(gbox(f'{name}_dado{sx}', (0.1, y0, L), (x, y0 / 2, cz), WALNUT))
        p.append(gbox(f'{name}_rail{sx}', (0.05, 0.05, L), (sx * (W - 0.02), y0 - 0.03, cz), WALNUT, bevel=0.012, segs=2))
        p.append(gbox(f'{name}_skirt{sx}', (0.04, 0.14, L), (sx * (W - 0.02), 0.07, cz), WALNUT, bevel=0.008))
        k = max(1, int(L / 1.25))
        for i in range(k):
            pz = z0 + (i + 0.5) * L / k
            p.append(gbox(f'{name}_pan{sx}{i}', (0.025, y0 - 0.36, L / k - 0.25), (sx * (W - 0.012), y0 / 2 + 0.02, pz), WALNUT, bevel=0.02, segs=2))
        # piers between windows, upper wall in fabric
        prev = z0
        for (a, b) in ops + [(z1, z1)]:
            if a - prev > 0.01:
                p.append(gbox(f'{name}_pier{sx}{a:.1f}', (0.1, y1 - y0, a - prev), (x, (y0 + y1) / 2, (prev + a) / 2), WALNUT))
                if a - prev > 0.3:  # a fluted pilaster on each pier
                    p.append(gbox(f'{name}_pil{sx}{a:.1f}', (0.03, y1 - y0, 0.16), (sx * (W - 0.015), (y0 + y1) / 2, (prev + a) / 2), WALNUT, bevel=0.01, segs=2))
            prev = b
        p.append(gbox(f'{name}_upper{sx}', (0.1, H - y1, L), (x, (y1 + H) / 2, cz), DAMASK))
        for (a, b) in ops:
            oc, ow = (a + b) / 2, b - a
            # brass-lined reveal, sash bar, glass, sill
            p.append(gbox(f'{name}_sill{sx}{a:.1f}', (0.16, 0.04, ow + 0.08), (sx * (W - 0.06), y0 + 0.02, oc), WALNUT, bevel=0.01))
            p.append(gbox(f'{name}_head{sx}{a:.1f}', (0.03, 0.04, ow), (sx * (W - 0.005), y1 - 0.02, oc), BRASS))
            for ez in (a, b):
                p.append(gbox(f'{name}_jamb{sx}{ez:.1f}', (0.03, y1 - y0, 0.035), (sx * (W - 0.005), (y0 + y1) / 2, ez), BRASS))
            p.append(gbox(f'{name}_bar{sx}{a:.1f}', (0.02, 0.025, ow), (sx * (W + 0.03), y0 + (y1 - y0) * 0.72, oc), BRASS))
            p.append(gbox(f'{name}_glass{sx}{a:.1f}', (0.006, y1 - y0, ow), (sx * (W + 0.05), (y0 + y1) / 2, oc), 'glass'))
            # drapes tied back either side of each window
            dw = 0.34 if panoramic else 0.28
            for (dz, g) in ((a + dw / 2 - 0.04, -1), (b - dw / 2 + 0.04, 1)):
                c = pleats(f'{name}_drape{sx}{dz:.2f}', dw, (y1 - y0) + 0.25, (0, 0, 0), VELVET, axis='y', depth=0.03, gather=g)
                c.location = G(sx * (W - 0.09), y1 + 0.13, dz)  # hangs from the pelmet
                p.append(c)
                # Gather the folds toward the jamb and wrap them with a braided tie.
                tie_y = y1 + 0.13 - 0.62 * (y1 - y0 + 0.25)
                tie_z = dz - g * dw * 0.225
                pts = [G(sx * (W - 0.09) + 0.046 * math.cos(t), tie_y + 0.008 * math.sin(t), tie_z + dw * 0.32 * math.sin(t)) for t in [j * math.tau / 12 for j in range(13)]]
                p.append(tube(f'{name}_cord{sx}{dz:.2f}', pts, 0.008, BRASS))
        # pelmet with a gold fringe, cornice moulding, a cove light
        p.append(gbox(f'{name}_pelmet{sx}', (0.1, 0.2, L), (sx * (W - 0.07), y1 + 0.12, cz), VELVET, bevel=0.01))
        p.append(gbox(f'{name}_fringe{sx}', (0.012, 0.04, L), (sx * (W - 0.125), y1 + 0.005, cz), BRASS))
        p.append(gbox(f'{name}_cornice{sx}', (0.1, 0.09, L), (sx * (W - 0.05), H - 0.05, cz), WALNUT, bevel=0.015, segs=2))
        p.append(gbox(f'{name}_cove{sx}', (0.06, 0.02, L - 0.2), (sx * (W - 0.13), H - 0.1, cz), 'lit'))
    # barrel-vault ceiling: a shallow arc of panels across the car, with brass ribs every metre
    R, A = 2.9, 0.56  # the vault spans wall to wall: R sin(A) = 1.54
    n = 14
    for i in range(n):
        a0, a1 = -A + 2 * A * i / n, -A + 2 * A * (i + 1) / n
        xm = math.sin((a0 + a1) / 2) * R
        ym = H + (math.cos((a0 + a1) / 2) - math.cos(A)) * R
        wseg = R * (a1 - a0) * 1.04
        p.append(box(f'{name}_vault{i}', (wseg, L, 0.03), G(xm, ym, cz), CEIL, rot=(0, (a0 + a1) / 2, 0)))  # outer edges fall toward the walls
    p.append(gbox(f'{name}_roofback', (2 * W + 0.3, 0.05, L), (0, H + (1 - math.cos(A)) * R + 0.06, cz), DARK))  # nothing shows through
    for k in range(int(L)):
        z = z0 + 0.5 + k
        if k % 2 == 0:
            p.append(tube(f'{name}_rib{k}', [G(math.sin(a) * (R - 0.03), H + (math.cos(a) - math.cos(A)) * R - 0.03, z) for a in [-A + 2 * A * j / 12 for j in range(13)]], 0.012, BRASS))
    # a frosted light panel down the crown of the vault
    p.append(gbox(f'{name}_crown', (0.5, 0.02, L - 1.2), (0, H + (1 - math.cos(A)) * R - 0.03, cz), 'lit'))
    return ops


def door_end(p, name, z, door_x=0.0, solid=False):
    """End wall with a panelled doorway (or solid)."""
    if solid:
        p.append(gbox(f'{name}_end', (2 * W, H, 0.1), (0, H / 2, z), WALNUT))
        return
    d0, d1 = door_x - 0.45, door_x + 0.45
    for (a, b) in ((-W, d0), (d1, W)):
        if b - a > 0.02:
            p.append(gbox(f'{name}_endw{a:.1f}', (b - a, H, 0.1), ((a + b) / 2, H / 2, z), WALNUT))
    p.append(gbox(f'{name}_lintel', (0.9, H - 2.1, 0.1), (door_x, 2.1 + (H - 2.1) / 2, z), WALNUT))
    for sx in (-1, 1):
        p.append(gbox(f'{name}_arch{sx}', (0.07, 2.12, 0.14), (door_x + sx * 0.48, 1.06, z), WALNUT, bevel=0.012))
    p.append(gbox(f'{name}_archt', (1.06, 0.09, 0.15), (door_x, 2.15, z), WALNUT, bevel=0.015))
    p.append(gbox(f'{name}_seal', (0.42, 0.02, 0.02), (door_x, 2.32, z - 0.06), BRASS))


def berth(p, name, z, green=False):
    """A made-up berth along the outer (-x) wall: base, mattress, linen, folded blanket, bolster, buttoned back."""
    v = VELVET_G if green else VELVET
    p.append(gbox(f'{name}_base', (0.86, 0.36, 2.0), (-W + 0.45, 0.18, z), WALNUT, bevel=0.01))
    p.append(gbox(f'{name}_matt', (0.82, 0.14, 1.96), (-W + 0.45, 0.43, z), LINEN, bevel=0.03, segs=2))
    p.append(gbox(f'{name}_blanket', (0.84, 0.05, 0.9), (-W + 0.45, 0.515, z + 0.45), v, bevel=0.02, segs=2))
    p.append(gbox(f'{name}_turn', (0.84, 0.055, 0.12), (-W + 0.45, 0.52, z - 0.02), LINEN, bevel=0.02, segs=2))
    bol = cylinder(f'{name}_bolster', 0.09, 0.78, loc=G(-W + 0.45, 0.58, z - 0.82), material=LINEN, rot=(0, math.pi / 2, 0), verts=14)
    p.append(bol)
    # buttoned headboard panel on the wall
    p.append(gbox(f'{name}_back', (0.08, 0.6, 1.96), (-W + 0.05, 0.82, z), v, bevel=0.03, segs=2))
    for i in range(6):
        for j in range(2):
            p.append(gbox(f'{name}_btn{i}{j}', (0.02, 0.025, 0.025), (-W + 0.095, 0.66 + j * 0.3, z - 0.82 + i * 0.33), BRASS))
    # luggage rack above: brass rails on brackets
    for k in range(3):
        p.append(tube(f'{name}_rack{k}', [G(-W + 0.08 + k * 0.12, 2.05, z - 0.9), G(-W + 0.08 + k * 0.12, 2.05, z + 0.9)], 0.008, BRASS))
    for dz in (-0.85, 0.85):
        p.append(tube(f'{name}_rb{dz}', [G(-W + 0.02, 1.95, z + dz), G(-W + 0.3, 2.05, z + dz)], 0.01, BRASS))


def lamp(p, name, x, y, z):
    """A brass reading lamp with a glowing pleated shade."""
    p.append(lathe(f'{name}_base', [(0.0, 0.0), (0.07, 0.0), (0.06, 0.02), (0.015, 0.04), (0.012, 0.3), (0.0, 0.3)], loc=G(x, y, z), material=BRASS, segments=14))
    p.append(lathe(f'{name}_shade', [(0.0, 0.0), (0.11, 0.0), (0.06, 0.14), (0.0, 0.14)], loc=G(x, y + 0.26, z), material='lit', segments=16))


def writing_table(p, name, z):
    """Under the window: a hinged walnut table with a lamp and the welcome tray (carafe and a glass)."""
    x = -1.05
    p.append(gbox(f'{name}_top', (0.5, 0.035, 0.6), (x, 0.7, z), WALNUT, bevel=0.008))
    p.append(gbox(f'{name}_apron', (0.46, 0.08, 0.56), (x, 0.64, z), WALNUT))
    p.append(tube(f'{name}_leg', [G(x + 0.2, 0.62, z), G(x + 0.2, 0.0, z)], 0.02, BRASS))
    p.append(tube(f'{name}_brace', [G(x + 0.2, 0.25, z), G(-W + 0.02, 0.55, z)], 0.012, BRASS))
    lamp(p, f'{name}_lamp', x - 0.1, 0.72, z - 0.18)
    p.append(gbox(f'{name}_tray', (0.26, 0.012, 0.2), (x + 0.04, 0.724, z + 0.12), BRASS, bevel=0.004))
    p.append(lathe(f'{name}_carafe', [(0.0, 0.0), (0.045, 0.0), (0.05, 0.08), (0.03, 0.15), (0.016, 0.2), (0.02, 0.22), (0.0, 0.22)], loc=G(x, 0.73, z + 0.12), material='glass', segments=14))
    p.append(lathe(f'{name}_water', [(0.0, 0.0), (0.04, 0.0), (0.045, 0.07), (0.0, 0.07)], loc=G(x, 0.735, z + 0.12), material='flat:#a8c4c8:0.05', segments=12))
    p.append(lathe(f'{name}_glass', [(0.0, 0.0), (0.025, 0.0), (0.03, 0.09), (0.0, 0.09)], loc=G(x + 0.09, 0.73, z + 0.12), material='glass', segments=12))


def wardrobe(p, name, z, closed=False):
    """Walnut wardrobe standing against the car's end wall, doors closed: the Capitol clothes are inside."""
    x = -0.75
    p.append(gbox(f'{name}_body', (1.1, 2.1, 0.6), (x, 1.05, z), WALNUT, bevel=0.01))
    p.append(gbox(f'{name}_cornice', (1.18, 0.08, 0.66), (x, 2.12, z), WALNUT, bevel=0.015, segs=2))
    p.append(gbox(f'{name}_plinth', (1.16, 0.1, 0.64), (x, 0.05, z), WALNUT, bevel=0.01))
    for sx in (-1, 1):
        p.append(gbox(f'{name}_door{sx}', (0.52, 1.85, 0.03), (x + sx * 0.27, 1.07, z - 0.31), WALNUT, bevel=0.01))
        p.append(gbox(f'{name}_panel{sx}', (0.38, 1.2, 0.02), (x + sx * 0.27, 1.17, z - 0.33), WALNUT, bevel=0.02, segs=2))
        p.append(gbox(f'{name}_handle{sx}', (0.015, 0.14, 0.03), (x + sx * 0.03, 1.1, z - 0.345), BRASS))


def interior():
    reset()
    p = []
    shell(p, 'sl', *CARS['sleeper'])
    shell(p, 'dn', *CARS['dining'])
    shell(p, 'ob', *CARS['obs'], winH=(0.55, 2.2), panoramic=True)
    door_end(p, 'e0', 0.0, solid=True)
    door_end(p, 'e1', 20.0, door_x=0.98)
    door_end(p, 'e2', 21.5)
    door_end(p, 'e3', 41.5)
    door_end(p, 'e4', 43.0, door_x=1.0)  # off-centre, so the broadcast screen can stand at the front of the car
    # vestibules: dark passages with a bellows look
    for (a, b, xa, xb) in ((20.0, 21.5, -0.6, 1.5), (41.5, 43.0, -0.6, 1.5)):
        cx, w = (xa + xb) / 2, xb - xa
        p.append(gbox(f'vf{a}', (w, 0.05, b - a), (cx, -0.02, (a + b) / 2), DARK))
        p.append(gbox(f'vc{a}', (w, 0.06, b - a), (cx, 2.15, (a + b) / 2), DARK))
        for x in (xa, xb):
            for k in range(5):
                p.append(gbox(f'vb{a}{x}{k}', (0.06, 2.2, 0.12), (x, 1.1, a + 0.15 + k * 0.3), 'flat:#24201b:0.9', bevel=0.02))
    for z in (0, 20, 21.5, 41.5, 43, 63):
        # Close the crescent between the end wall and the barrel vault.
        for k in range(16):
            x = -W + (k + 0.5) * 2 * W / 16
            rise = math.sqrt(2.9 ** 2 - x * x) - 2.9 * math.cos(0.56)
            p.append(gbox(f'vault_end{z}_{k}', (2 * W / 16 + 0.005, rise + 0.02, 0.08), (x, H + rise / 2, z), CEIL))
    # rear: a panoramic glass end with a brass rail
    p.append(gbox('rear_glass', (2 * W, H - 0.6, 0.01), (0, 0.3 + (H - 0.6) / 2, 63.0), 'glass'))
    p.append(gbox('rear_sill', (2 * W, 0.3, 0.12), (0, 0.15, 63.0), WALNUT))
    p.append(tube('rear_rail', [G(-1.3, 0.95, 62.75), G(1.3, 0.95, 62.75)], 0.02, BRASS))

    # ── sleeper: three compartments off a corridor (escort, mentor, Tam), then your suite across the car's full width.
    # Every wall stands on a pier between windows, never across a pane.
    z0, z1 = CARS['sleeper']
    px = 0.45
    SUITE = 13.75
    for c, (a, b) in enumerate(((0.0, 3.75), (3.75, 8.75), (8.75, SUITE))):
        d0, d1 = b - 1.35, b - 0.5
        p.append(gbox(f'part{c}a', (0.08, H, d0 - a), (px, H / 2, (a + d0) / 2), WALNUT))
        p.append(gbox(f'part{c}b', (0.08, H, b - d1), (px, H / 2, (d1 + b) / 2), WALNUT))
        p.append(gbox(f'part{c}h', (0.08, H - 2.05, d1 - d0), (px, 2.05 + (H - 2.05) / 2, (d0 + d1) / 2), WALNUT))
        # the sliding door, open: parked over the partition on the corridor side, with an etched glass light
        p.append(gbox(f'sdoor{c}', (0.04, 2.0, 0.85), (px + 0.07, 1.02, d0 - 0.45), WALNUT, bevel=0.01))
        p.append(gbox(f'sdglass{c}', (0.01, 0.6, 0.55), (px + 0.095, 1.45, d0 - 0.45), 'tex:quatrefoil_jacquard_fabric:0.2:#e8eef0'))
        p.append(tube(f'strack{c}', [G(px + 0.07, 2.06, a + 0.3), G(px + 0.07, 2.06, b - 0.3)], 0.012, BRASS))
        p.append(gbox(f'num{c}', (0.01, 0.12, 0.12), (px + 0.045, 1.75, d1 + 0.2), BRASS))
        if c > 0:
            p.append(gbox(f'wall{c}', (W + px, H, 0.08), ((px - W) / 2, H / 2, a), WALNUT))
        berth(p, f'b{c}', a + (1.15 if c == 0 else 2.1))
        if c > 0:
            writing_table(p, f'wt{c}', b - 0.55)
    # the suite: a full-width wall with a panelled doorway on the corridor side
    p.append(gbox('suite_wall', (0.98 - 0.45 + W, H, 0.08), ((-W + 0.53) / 2, H / 2, SUITE), WALNUT))
    p.append(gbox('suite_wall2', (W - 1.43, H, 0.08), ((1.43 + W) / 2, H / 2, SUITE), WALNUT))
    p.append(gbox('suite_lintel', (0.9, H - 2.1, 0.08), (0.98, 2.1 + (H - 2.1) / 2, SUITE), WALNUT))
    for sx in (-1, 1):
        p.append(gbox(f'suite_arch{sx}', (0.07, 2.12, 0.14), (0.98 + sx * 0.48, 1.06, SUITE), WALNUT, bevel=0.012))
    p.append(gbox('suite_archt', (1.06, 0.09, 0.15), (0.98, 2.15, SUITE), WALNUT, bevel=0.015))
    # suite dressing (the furniture itself is from the library, placed by the game): a closed wardrobe, a rug, a mirror
    wardrobe(p, 'wardrobe', 19.55, closed=True)
    p.append(gbox('suite_rug', (2.2, 0.012, 3.2), (0.1, 0.008, 16.9), 'tex:quatrefoil_jacquard_fabric:0.9:#6e3a2e'))
    p.append(gbox('suite_mirror', (0.02, 0.9, 0.6), (0.0, 1.5, SUITE + 0.05), 'flat:#c9d2d6:0.04'))
    p.append(gbox('suite_mframe', (0.03, 0.98, 0.68), (0.0, 1.5, SUITE + 0.045), BRASS))
    # corridor: a brass handrail under the windows
    p.append(tube('corr_rail', [G(W - 0.06, 1.0, 0.4), G(W - 0.06, 1.0, SUITE - 0.2)], 0.018, BRASS))

    # ── dining car: the table, sideboards, serving
    dz0, dz1 = CARS['dining']
    tz = 31.3
    p.append(gbox('dt_top', (1.0, 0.05, 3.4), (0, 0.76, tz), WALNUT, bevel=0.012, segs=2))
    p.append(gbox('dt_apron', (0.9, 0.1, 3.3), (0, 0.68, tz), WALNUT))
    for (x, z) in ((-0.4, tz - 1.5), (0.4, tz - 1.5), (-0.4, tz + 1.5), (0.4, tz + 1.5)):
        p.append(lathe(f'dt_leg{x}{z}', [(0.0, 0.0), (0.035, 0.0), (0.03, 0.08), (0.045, 0.16), (0.028, 0.5), (0.04, 0.6), (0.04, 0.66), (0.0, 0.66)], loc=G(x, 0.0, z), material=WALNUT, segments=12))
    p.append(gbox('dt_cloth', (1.08, 0.012, 3.48), (0, 0.791, tz), LINEN, bevel=0.004))
    for side in (-1, 1):
        drop = pleats(f'dt_drop{side}', 3.48, 0.18, (0, 0, 0), LINEN, axis='y', depth=0.012, cols=56, rows=3)
        drop.location = G(side * 0.537, 0.79, tz)
        p.append(drop)
    p.append(gbox('dt_runner', (0.36, 0.006, 3.3), (0, 0.8, tz), 'tex:velour_velvet:0.8:#7a1a26'))
    for (sx, zc, length) in ((-1, dz1 - 2.0, 3.2), (1, dz0 + 2.2, 3.2)):
        x = sx * (W - 0.3)
        p.append(gbox(f'sb{sx}', (0.5, 0.86, length), (x, 0.45, zc), WALNUT, bevel=0.01))
        p.append(gbox(f'sbtop{sx}', (0.54, 0.04, length + 0.04), (x, 0.9, zc), 'tex:marble_01:1.2', bevel=0.006))
        for k in range(4):
            dzz = zc - length / 2 + (k + 0.5) * length / 4
            p.append(gbox(f'sbd{sx}{k}', (0.02, 0.55, length / 4 - 0.08), (x - sx * 0.26, 0.4, dzz), WALNUT, bevel=0.015, segs=2))
            p.append(gbox(f'sbh{sx}{k}', (0.03, 0.02, 0.12), (x - sx * 0.28, 0.72, dzz), BRASS))
    # the dinner service: four places, tonight's meal in the middle
    places = {'me': (-0.3, 30.4), 'tam': (0.3, 30.4), 'mentor': (-0.3, 32.2), 'escort': (0.3, 32.2)}
    for k, (x, z) in places.items():
        side = -1 if x < 0 else 1
        p.append(lathe(f'plate_{k}', [(0.0, 0.0), (0.1, 0.0), (0.13, 0.012), (0.14, 0.02), (0.0, 0.012)], loc=G(x, 0.798, z), material='flat:#f6f2ea:0.25', segments=24))
        p.append(lathe(f'rim_{k}', [(0.125, 0.0), (0.14, 0.0), (0.14, 0.022), (0.125, 0.018)], loc=G(x, 0.798, z), material='flat:#c9a15a:0.3', segments=24))
        p.append(gbox(f'fork_{k}', (0.02, 0.006, 0.19), (x, 0.8, z - 0.19), 'flat:#d8d8d8:0.2'))
        p.append(gbox(f'knife_{k}', (0.02, 0.006, 0.21), (x, 0.8, z + 0.19), 'flat:#d8d8d8:0.2'))
        p.append(gbox(f'napkin_{k}', (0.11, 0.025, 0.11), (x - side * 0.02, 0.81, z + 0.32 * (1 if z < 31 else -1) * 0), 'flat:#f2ece0:0.9', rot=(0, 0, 0.3)))
        # a served portion: lamb in its sauce, with a few peas
        p.append(blob(f'sauce_{k}', 0.07, (x, 0.806, z), 'flat:#5e2a12:0.25', seed=hash(k) % 97, squash=(1.3, 0.08, 1.0), rough=0.1))
        if k != 'mentor' or True:
            for j in range(3):
                a = j * 2.1 + len(k)
                p.append(blob(f'meat_{k}{j}', 0.028, (x + math.cos(a) * 0.035, 0.82, z + math.sin(a) * 0.035), 'flat:#7a4228:0.45', seed=j + len(k), squash=(1.2, 0.7, 0.9)))
        for j in range(5):
            p.append(blob(f'pea_{k}{j}', 0.007, (x + 0.06 + (j % 2) * 0.012, 0.812, z - 0.04 + j * 0.014), 'flat:#5f9a3a:0.4', seed=j, rough=0.05))
        p.append(lathe(f'wine_{k}', [(0.0, 0.0), (0.035, 0.0), (0.035, 0.006), (0.004, 0.012), (0.004, 0.09), (0.03, 0.11), (0.04, 0.16), (0.035, 0.2), (0.0, 0.2)], loc=G(x - side * 0.17, 0.798, z - 0.16), material='glass', segments=14))
    # the meal itself: lamb in a thick sauce (tureen), orange ice in a bowl of ice, pomegranates, bread
    p.append(lathe('tureen', [(0.0, 0.0), (0.08, 0.0), (0.1, 0.02), (0.15, 0.07), (0.15, 0.12), (0.14, 0.13), (0.0, 0.13)], loc=G(0, 0.8, tz - 0.35), material='flat:#f4f0e6:0.2', segments=24))
    stew = bpy.data.objects.new('stew', bpy.data.meshes.new('stew')); bpy.context.collection.objects.link(stew)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=0.13)
    rr = random.Random(2)
    for v in bm.verts:
        v.co.z = max(-0.01, v.co.z * 0.35) + (0.012 * rr.random() if v.co.z > 0 else 0)
    bm.to_mesh(stew.data); bm.free(); stew.location = G(0, 0.92, tz - 0.35); stew.data.materials.append(mat('flat:#6a3418:0.45')); p.append(stew)
    for k in range(6):  # chunks of lamb breaking the surface of the sauce
        a = k / 6 * math.tau
        p.append(blob(f'lamb{k}', 0.03, (math.cos(a) * 0.065, 0.945, tz - 0.35 + math.sin(a) * 0.065), 'flat:#7e4a2c:0.5', seed=k, squash=(1.2, 0.7, 1.0)))
    p.append(lathe('icebowl', [(0.0, 0.0), (0.06, 0.0), (0.13, 0.06), (0.16, 0.1), (0.15, 0.11), (0.0, 0.03)], loc=G(0, 0.8, tz + 0.45), material='glass', segments=24))
    for k in range(9):  # crushed ice
        a = k * 2.4
        p.append(gbox(f'ice{k}', (0.03, 0.025, 0.03), (math.cos(a) * 0.09, 0.87, tz + 0.45 + math.sin(a) * 0.09), 'flat:#e8f2f4:0.1', rot=(a, a, 0)))
    for k in range(3):  # scoops of orange ice
        a = k / 3 * math.tau
        p.append(blob(f'scoop{k}', 0.036, (math.cos(a) * 0.04, 0.9, tz + 0.45 + math.sin(a) * 0.04), 'flat:#f2892e:0.55', seed=k + 7, squash=(1, 0.85, 1), rough=0.12))
    p.append(lathe('breadbasket', [(0.0, 0.0), (0.09, 0.0), (0.12, 0.06), (0.11, 0.065), (0.0, 0.01)], loc=G(-0.3, 0.8, tz - 1.15), material='tex:rough_wood:0.6:#a07a40', segments=16))
    # (the basket is filled with croissants by the game, from the asset library)
    # candelabra: the table is lit because they dine after dark
    p.append(lathe('candelabra', [(0.0, 0.0), (0.06, 0.0), (0.04, 0.02), (0.012, 0.05), (0.012, 0.26), (0.0, 0.26)], loc=G(0, 0.8, tz + 1.15), material=BRASS, segments=14))
    for k in (-1, 0, 1):
        p.append(tube(f'cand_arm{k}', [G(0, 1.02, tz + 1.15), G(k * 0.1, 1.06, tz + 1.15)], 0.006, BRASS))
        p.append(cylinder(f'candle{k}', 0.011, 0.12, loc=G(k * 0.1, 1.12, tz + 1.15), material='flat:#f4ecd8:0.8', verts=8))
        p.append(cylinder(f'flame{k}', 0.006, 0.025, loc=G(k * 0.1, 1.195, tz + 1.15), material='lit', verts=6, r2=0.0))
    # decanters on the sideboard by the mentor's seat; desserts under the window on the other
    for k in range(3):
        p.append(lathe(f'decanter{k}', [(0.0, 0.0), (0.05, 0.0), (0.06, 0.09), (0.03, 0.16), (0.015, 0.22), (0.025, 0.25), (0.0, 0.26)], loc=G(-(W - 0.3), 0.92, dz1 - 3.2 + k * 0.22), material='glass', segments=14))
        p.append(lathe(f'spirit{k}', [(0.0, 0.0), (0.048, 0.0), (0.055, 0.08), (0.0, 0.08)], loc=G(-(W - 0.3), 0.925, dz1 - 3.2 + k * 0.22), material=['flat:#8a4a14:0.1', 'flat:#b07a1a:0.1', 'flat:#5a1a20:0.1'][k], segments=12))
    p.append(gbox('sbtray', (0.4, 0.012, 0.7), (-(W - 0.3), 0.926, dz1 - 3.0), BRASS))

    # ── observation car: the broadcast screen in a walnut cabinet, a drinks trolley
    oz0, oz1 = CARS['obs']
    TVX = -0.45
    p.append(gbox('tv_cab', (1.85, 1.35, 0.22), (TVX, 1.32, oz0 + 0.12), WALNUT, bevel=0.02))
    p.append(gbox('tv_bezel', (1.7, 1.02, 0.04), (TVX, 1.45, oz0 + 0.23), 'flat:#0d0d0f:0.3'))
    p.append(gbox('tv_grille', (1.1, 0.14, 0.03), (TVX, 0.78, oz0 + 0.24), BRASS))
    p.append(gbox('tv_plinth', (1.7, 0.55, 0.5), (TVX, 0.275, oz0 + 0.3), WALNUT, bevel=0.015))
    p.append(gbox('tv_crest', (0.45, 0.12, 0.03), (TVX, 2.1, oz0 + 0.24), BRASS))
    tx, tz2 = 1.0, oz1 - 4.2
    for dy in (0.25, 0.72):
        p.append(gbox(f'trol{dy}', (0.45, 0.025, 0.7), (tx, dy, tz2), 'flat:#c9a15a:0.25', bevel=0.004))
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        p.append(tube(f'trolleg{sx}{sz}', [G(tx + sx * 0.2, 0.06, tz2 + sz * 0.32), G(tx + sx * 0.2, 0.86, tz2 + sz * 0.32)], 0.01, BRASS))
        p.append(lathe(f'castor{sx}{sz}', [(0.0, 0.0), (0.03, 0.0), (0.03, 0.04), (0.0, 0.04)], loc=G(tx + sx * 0.2, 0.0, tz2 + sz * 0.32), material=DARK, segments=8))
    for k in range(2):
        p.append(lathe(f'tdec{k}', [(0.0, 0.0), (0.05, 0.0), (0.055, 0.1), (0.02, 0.18), (0.028, 0.24), (0.0, 0.25)], loc=G(tx, 0.735, tz2 - 0.15 + k * 0.25), material='glass', segments=12))
        p.append(lathe(f'tliq{k}', [(0.0, 0.0), (0.045, 0.0), (0.05, 0.08), (0.0, 0.08)], loc=G(tx, 0.74, tz2 - 0.15 + k * 0.25), material='flat:#9a5a1a:0.1', segments=10))
    for k in range(4):
        p.append(lathe(f'tumbler{k}', [(0.0, 0.0), (0.03, 0.0), (0.034, 0.08), (0.0, 0.08)], loc=G(tx + (k % 2 - 0.5) * 0.15, 0.265, tz2 + (k // 2 - 0.5) * 0.2), material='glass', segments=10))
    finish(p, ao=False)
    export('train_interior', p)


def goblet():
    """The mentor's glass: crystal with a little amber left in it. Held in the hand, then set down."""
    reset()
    p = [lathe('glass', [(0.0, 0.0), (0.035, 0.0), (0.035, 0.006), (0.004, 0.012), (0.004, 0.08), (0.028, 0.1), (0.038, 0.15), (0.034, 0.19), (0.0, 0.19)], material='glass', segments=16),
         lathe('drink', [(0.0, 0.0), (0.024, 0.0), (0.033, 0.035), (0.0, 0.035)], loc=(0, 0, 0.1), material='flat:#a0601a:0.1', segments=12)]
    finish(p, ao=False)
    export('goblet', p)


def exterior():
    """Pearl body with tumblehome and a rounded roof, recessed windows that line up with the interior, doors,
    gold pinstripes, roof gear, ribbed gangways, bogies with springs and wheels, and a long streamlined nose."""
    reset()
    p = []
    BODY = 'flat:#f2efe8:0.18'
    GOLD = 'flat:#d0a75a:0.25'
    STEEL = 'flat:#4c4e52:0.45'
    FLOOR, w, h = 1.05, 1.72, 3.75
    prof = []  # cross-section: (x, y) around the body, outward normals by winding
    for i in range(0, 11):
        a = -math.pi / 2 + math.pi * i / 10
        prof.append((w * 0.92 + 0.08 * math.cos(a), 0.55 + 0.5 + 0.5 * math.sin(a)))
    prof += [(w, 1.55), (w, h - 0.8)]
    for i in range(1, 9):
        a = i / 8 * math.pi / 2
        prof.append((0.55 * w + 0.45 * w * math.cos(a), h - 0.8 + 0.8 * math.sin(a)))
    right = prof
    left = [(-x, y) for (x, y) in reversed(prof)]
    ring = right + left

    def loft(name, z0, z1, material, scale=lambda t: 1.0, drop=lambda t: 0.0, n=1):
        bm = bmesh.new()
        rings = []
        for i in range(n + 1):
            t = i / n
            z = z0 + (z1 - z0) * t
            s = scale(t)
            rings.append([bm.verts.new(G(x * s, 0.55 + (y - 0.55) * s - drop(t), z)) for (x, y) in ring])
        R = len(ring)
        for i in range(n):
            for j in range(R):
                a, b = rings[i][j], rings[i][(j + 1) % R]
                c, d = rings[i + 1][(j + 1) % R], rings[i + 1][j]
                bm.faces.new((a, b, c, d))
        bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = obj_from_bm(bm, name, material)
        ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        return ob

    for (z0, z1, pano), nm in zip(((0, 20, False), (21.5, 41.5, False), (43, 63, True)), ('a', 'b', 'c')):
        p.append(loft(f'body{nm}', z0, z1, BODY))
        y0, y1 = (0.55, 2.2) if pano else (1.0, 1.9)
        for sx in (-1, 1):
            x = sx * (w + 0.003)
            # dark glazed band with the windows set into it (glass catches the sky; the lit room is drawn by the game)
            p.append(gbox(f'band{nm}{sx}', (0.012, (y1 - y0) + 0.34, z1 - z0 - 1.0), (x, FLOOR + (y0 + y1) / 2, (z0 + z1) / 2), 'flat:#14171c:0.08'))
            for (a, b) in openings(z0, z1, pano):
                p.append(gbox(f'wf{nm}{sx}{a:.1f}', (0.02, (y1 - y0) + 0.06, (b - a) + 0.06), (x + sx * 0.004, FLOOR + (y0 + y1) / 2, (a + b) / 2), GOLD))
                p.append(gbox(f'wg{nm}{sx}{a:.1f}', (0.022, (y1 - y0) - 0.02, (b - a) - 0.02), (x + sx * 0.006, FLOOR + (y0 + y1) / 2, (a + b) / 2), 'carwindow'))
            for yy in (FLOOR + y0 - 0.3, FLOOR + y1 + 0.32):
                p.append(gbox(f'pin{nm}{sx}{yy:.1f}', (0.01, 0.04, z1 - z0 - 0.2), (x + sx * 0.003, yy, (z0 + z1) / 2), GOLD))
            for dz in (z0 + 0.9, z1 - 0.9):  # doors: recess, panel, window, handrail
                p.append(gbox(f'dr{nm}{sx}{dz}', (0.012, 2.15, 1.0), (x + sx * 0.002, FLOOR + 1.07, dz), 'flat:#2a2b2f:0.5'))
                p.append(gbox(f'dp{nm}{sx}{dz}', (0.02, 2.0, 0.9), (x + sx * 0.006, FLOOR + 1.05, dz), BODY))
                p.append(gbox(f'dw{nm}{sx}{dz}', (0.024, 0.55, 0.45), (x + sx * 0.008, FLOOR + 1.6, dz), 'carwindow'))
                p.append(tube(f'dh{nm}{sx}{dz}', [G(x + sx * 0.06, FLOOR + 0.5, dz + 0.5), G(x + sx * 0.06, FLOOR + 1.6, dz + 0.5)], 0.015, GOLD))
                for k in range(2):
                    p.append(gbox(f'step{nm}{sx}{dz}{k}', (0.35, 0.04, 0.8), (sx * (w - 0.05 + k * 0.08), 0.55 + k * 0.25, dz), STEEL))
        # roof: a raised spine with vents and an aerial
        p.append(gbox(f'spine{nm}', (0.9, 0.08, z1 - z0 - 1.2), (0, h + 0.03, (z0 + z1) / 2), 'flat:#c9c6c0:0.35', bevel=0.02))
        for z in range(int(z0) + 3, int(z1) - 2, 4):
            p.append(lathe(f'vent{nm}{z}', [(0.0, 0.0), (0.2, 0.0), (0.2, 0.08), (0.14, 0.16), (0.0, 0.18)], loc=G(0, h + 0.05, z), material='flat:#b0ada6:0.35', segments=14))
        # underframe: tanks and a battery box between the bogies
        p.append(gbox(f'tank{nm}', (1.6, 0.45, (z1 - z0) - 8.5), (0, 0.42, (z0 + z1) / 2), STEEL, bevel=0.04))
        # bogies: frame, coil springs, axle boxes, four wheels with spokes
        for bz in (z0 + 3, z1 - 3):
            p.append(gbox(f'bog{nm}{bz}', (2.2, 0.28, 2.9), (0, 0.55, bz), 'flat:#1d1e21:0.6', bevel=0.03))
            for sx in (-1, 1):
                for wz in (-0.95, 0.95):
                    wh = cylinder(f'wh{nm}{bz}{sx}{wz}', 0.42, 0.12, loc=G(sx * 0.72, 0.42, bz + wz), material=STEEL, rot=(0, math.pi / 2, 0), verts=24)
                    p.append(wh)
                    p.append(cylinder(f'hub{nm}{bz}{sx}{wz}', 0.12, 0.16, loc=G(sx * 0.74, 0.42, bz + wz), material='flat:#2a2b2e:0.5', rot=(0, math.pi / 2, 0), verts=12))
                    p.append(gbox(f'axb{nm}{bz}{sx}{wz}', (0.18, 0.24, 0.3), (sx * 0.95, 0.5, bz + wz), 'flat:#1d1e21:0.6', bevel=0.02))
                for k in range(2):
                    sz = bz + (k - 0.5) * 0.7
                    pts = [G(sx * 0.95 + 0.08 * math.cos(t * 6 * math.tau), 0.62 + t * 0.3, sz + 0.08 * math.sin(t * 6 * math.tau)) for t in [i / 48 for i in range(49)]]
                    p.append(tube(f'spring{nm}{bz}{sx}{k}', pts, 0.018, 'flat:#7a2a22:0.5'))
    # gangways between cars: ribbed bellows
    for (a, b) in ((20, 21.5), (41.5, 43)):
        for k in range(7):
            z = a + 0.1 + k * (b - a - 0.2) / 6
            p.append(gbox(f'bel{a}{k}', (2.5, 2.8, 0.14), (0, FLOOR + 1.35, z), 'flat:#1a1b1d:0.85', bevel=0.04, segs=2))
    # the nose: the body section lofted down to a point 9 m ahead, with a wraparound windscreen and lamps
    nose = loft('nose', 0, -9, BODY, scale=lambda t: max(0.04, math.sqrt(max(0.0, 1 - t * t * 0.985))), drop=lambda t: -t * 0.15 + t * t * 0.3, n=20)
    p.append(nose)
    ws = loft('windscreen', -0.9, -4.2, 'carwindow', scale=lambda t: 1.004 * math.sqrt(max(0.0, 1 - (0.1 + t * 0.37) ** 2 * 0.985)), drop=lambda t: 0, n=8)
    # keep only the upper part of the windscreen loft: cut it with a box below the window line
    from lib import boolean_cut
    boolean_cut(ws, box('wscut', (5, 12, 2.85), loc=G(0, 1.425, -2.5)))
    p.append(ws)
    for sx in (-1, 1):
        p.append(lathe(f'lamp{sx}', [(0.0, 0.0), (0.12, 0.0), (0.12, 0.05), (0.0, 0.05)], loc=G(sx * 0.42, 1.05, -8.35), material='lit', segments=16))
        p[-1].rotation_euler = (math.pi / 2, 0, 0)
        p.append(tube(f'nosepin{sx}', [G(sx * w * 0.97 * math.sqrt(max(0.0, 1 - (t * 0.9) ** 2 * 0.985)), FLOOR + 0.72 - t * 0.2, -t * 8.0) for t in [i / 12 for i in range(13)]], 0.012, GOLD))
    seal = cylinder('seal', 0.38, 0.03, loc=G(0, 1.55, -7.6), material=GOLD, rot=(math.pi / 2 - 0.55, 0, 0), verts=32)
    p.append(seal)
    finish(p, ao=False)
    export('train_exterior', p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (interior, goblet, exterior)}
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
