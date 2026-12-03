"""
Chapter III sets: the Remake Centre, a parade chariot, the City Circle avenue with the President's mansion,
and the District 12 floor of the Training Center. Run:
  blender-venv/bin/python tools/blender/capitol_sets.py [name ...]
Authored in game coordinates through G() (x right, y up, z toward the camera), like the train.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from lib import reset, box, cylinder, lathe, finish, export, obj_from_bm, join
from d12_props import tube
from d12_buildings import pleats, sash_window
from train import G, gbox, blob

GOLD = 'flat:#e2b24c:0.2'
WHITE = 'flat:#fbf7f2:0.18'
PINK = 'flat:#ff6fae:0.22'
LACQ = 'flat:#1a1418:0.12'
TILE = 'flat:#f7f3f5:0.12'  # glossy white tile
TERRAZZO = 'tex:terrazzo_tiles:2.0'


# ── Interior helpers: walls with real joinery (skirting, dado rail, raised panel mouldings, picture rail, cornice) ──
def strip(p, name, axis, fixed, inward, a0, a1, y, h, d, material):
    """A horizontal moulding on a wall. axis 'x': wall at z=fixed running along x; 'z': wall at x=fixed along z."""
    if a1 - a0 < 0.02: return
    if axis == 'x': p.append(gbox(name, (a1 - a0, h, d), ((a0 + a1) / 2, y, fixed + inward * d / 2), material))
    else: p.append(gbox(name, (d, h, a1 - a0), (fixed + inward * d / 2, y, (a0 + a1) / 2), material))


def vstrip(p, name, axis, fixed, inward, a, y0, y1, w, d, material):
    if axis == 'x': p.append(gbox(name, (w, y1 - y0, d), (a, (y0 + y1) / 2, fixed + inward * d / 2), material))
    else: p.append(gbox(name, (d, y1 - y0, w), (fixed + inward * d / 2, (y0 + y1) / 2, a), material))


def panel_frame(p, name, axis, fixed, inward, a0, a1, y0, y1, material, w=0.035, d=0.016):
    strip(p, name + 'b', axis, fixed, inward, a0, a1, y0 + w / 2, w, d, material)
    strip(p, name + 't', axis, fixed, inward, a0, a1, y1 - w / 2, w, d, material)
    vstrip(p, name + 'l', axis, fixed, inward, a0 + w / 2, y0, y1, w, d, material)
    vstrip(p, name + 'r', axis, fixed, inward, a1 - w / 2, y0, y1, w, d, material)


def joinery(p, name, axis, fixed, inward, spans, H, trim, rail, upper=True, lower=True, dado=0.95, pic=None):
    """Dress one wall: skirting and cornice everywhere; dado rail, panel mouldings and a picture rail per span.
    spans: [(a0, a1, kind)] kind 'full' | 'low' (furniture in front: rails only) | 'none' (an opening)."""
    pic = pic or H - 0.45
    for k, (a0, a1, kind) in enumerate(spans):
        if kind == 'none': continue
        strip(p, f'{name}sk{k}', axis, fixed, inward, a0, a1, 0.07, 0.14, 0.022, trim)
        strip(p, f'{name}dr{k}', axis, fixed, inward, a0, a1, dado, 0.05, 0.03, rail)
        strip(p, f'{name}pr{k}', axis, fixed, inward, a0, a1, pic, 0.035, 0.02, rail)
        if kind != 'full': continue
        n = max(1, round((a1 - a0) / 1.0))
        cw = (a1 - a0) / n
        for i in range(n):
            b0, b1 = a0 + i * cw + 0.12, a0 + (i + 1) * cw - 0.12
            if lower: panel_frame(p, f'{name}lp{k}{i}', axis, fixed, inward, b0, b1, 0.24, dado - 0.14, trim)
            if upper: panel_frame(p, f'{name}up{k}{i}', axis, fixed, inward, b0, b1, dado + 0.2, pic - 0.2, trim)


def cornice(p, name, axis, fixed, inward, a0, a1, H, material):
    strip(p, name + 'c1', axis, fixed, inward, a0, a1, H - 0.05, 0.1, 0.09, material)
    strip(p, name + 'c2', axis, fixed, inward, a0, a1, H - 0.14, 0.08, 0.05, material)
    strip(p, name + 'c3', axis, fixed, inward, a0, a1, H - 0.2, 0.04, 0.025, material)


def towels(p, name, x, y, z, n, colours, axis='x'):
    """Rolled towels stacked in a pyramid on a shelf, ends facing out."""
    k = 0
    for row in range(3):
        for i in range(n - row):
            off = (i - (n - row - 1) / 2) * 0.13
            c = colours[(k) % len(colours)]; k += 1
            loc = G(x + (off if axis == 'x' else 0), y + 0.06 + row * 0.11, z + (off if axis == 'z' else 0))
            rot = (math.pi / 2, 0, 0) if axis == 'x' else (0, math.pi / 2, 0)
            p.append(cylinder(f'{name}{row}{i}', 0.06, 0.36, loc=loc, material=c, rot=rot, verts=14))


def bottles(p, name, x0, x1, y, z, rnd, cols, n=None, axis='x'):
    n = n or int((x1 - x0) / 0.11)
    for k in range(n):
        a = x0 + (k + 0.5) * (x1 - x0) / n + (rnd.random() - 0.5) * 0.03
        h = 0.1 + rnd.random() * 0.14
        kind = k % 4
        if kind == 0: prof = [(0.0, 0.0), (0.032, 0.0), (0.034, h * 0.72), (0.014, h * 0.82), (0.012, h), (0.0, h)]
        elif kind == 1: prof = [(0.0, 0.0), (0.045, 0.0), (0.05, 0.05), (0.048, 0.08), (0.0, 0.085)]
        elif kind == 2: prof = [(0.0, 0.0), (0.024, 0.0), (0.026, h * 0.8), (0.018, h * 0.85), (0.018, h * 1.1), (0.0, h * 1.1)]
        else: prof = [(0.0, 0.0), (0.04, 0.0), (0.055, h * 0.35), (0.03, h * 0.75), (0.012, h * 0.8), (0.012, h * 0.95), (0.0, h * 0.95)]
        loc = G(a, y, z + (rnd.random() - 0.5) * 0.06) if axis == 'x' else G(z + (rnd.random() - 0.5) * 0.06, y, a)
        p.append(lathe(f'{name}{k}', prof, loc=loc, material=rnd.choice(cols), segments=14))
        if kind in (0, 2):  # a gold cap
            capl = G(a, y + (h if kind == 0 else h * 1.1), z) if axis == 'x' else G(z, y + (h if kind == 0 else h * 1.1), a)
            p[-1:] += []


ROSE = 'flat:#fbcfe0:0.5'       # blush plaster
TRIM = 'flat:#fffafc:0.28'      # white lacquer joinery
RASP = 'flat:#c8336f:0.2'       # raspberry lacquer
CHROME = 'flat:#d9dde2:0.12'
MARBLE = 'tex:marble_01:1.2:#ffffff'
PRODUCTS = ['flat:#ff4fa3:0.12', 'flat:#2ee6c4:0.12', 'flat:#ffd34a:0.15', 'flat:#a77cff:0.12', 'flat:#ffffff:0.1', 'flat:#e2b24c:0.2', 'flat:#ff8a5c:0.12']


def remake_room():
    """A private prep suite in the Remake Centre (6 x 6 m). Dressing sheet:
      back wall   the vanity: a marble-topped raspberry lacquer counter with drawers, one wide mirror ringed with
                  bulbs (the game puts a live reflection in it), glass-shelf niches either side stacked with towels
                  and products. The treatment chair faces it, 1.5 m out.
      left wall   the wash station: a cabinet with a ceramic basin and a chrome gooseneck tap, a shelf of towels
                  above; then the stylist's rail of costume samples under white covers (the game adds a screen).
      front wall  where the stylist sits to talk: a sofa (game), a big candy-coloured painting above it.
      right wall  the Capitol feed on a wall screen over a low cabinet (game); the door out to the corridor, which
                  opens outward so it never meets the furniture.
      trolley     the prep team's: three chrome trays of bottles, brushes and towels, beside the chair.
    Origin at the room's centre, floor at y=0. The corridor runs outside the right wall (x 3.15..5.15)."""
    reset()
    p = []
    W, D, H = 6.0, 6.0, 3.2
    rnd = random.Random(11)
    p.append(gbox('floor', (W, 0.05, D), (0, -0.025, 0), 'tex:marble_01:1.6:#fff4f8'))
    for (nm, size, loc) in (('in1', (W - 0.7, 0.004, 0.04), (0, 0.002, -D / 2 + 0.35)), ('in2', (W - 0.7, 0.004, 0.04), (0, 0.002, D / 2 - 0.35)),
                            ('in3', (0.04, 0.004, D - 0.7), (-W / 2 + 0.35, 0.002, 0)), ('in4', (0.04, 0.004, D - 0.7), (W / 2 - 0.35, 0.002, 0))):
        p.append(gbox(nm, size, loc, GOLD))
    p.append(gbox('ceil', (W + 0.4, 0.1, D + 0.4), (0, H + 0.05, 0), WHITE))
    # walls (the right wall has the doorway at z 0.9..1.9)
    p.append(gbox('wb', (W, H, 0.15), (0, H / 2, -D / 2 - 0.075), ROSE))
    p.append(gbox('wf', (W, H, 0.15), (0, H / 2, D / 2 + 0.075), ROSE))
    p.append(gbox('wl', (0.15, H, D), (-W / 2 - 0.075, H / 2, 0), ROSE))
    p.append(gbox('wr1', (0.15, H, 3.9), (W / 2 + 0.075, H / 2, -1.05), ROSE))
    p.append(gbox('wr2', (0.15, H, 1.1), (W / 2 + 0.075, H / 2, 2.45), ROSE))
    p.append(gbox('wr3', (0.15, H - 2.3, 1.0), (W / 2 + 0.075, 2.3 + (H - 2.3) / 2, 1.4), ROSE))
    # door casing (both faces) and the leaf, standing open outward into the corridor
    for side, fx in (('i', W / 2 - 0.01), ('o', W / 2 + 0.16)):
        p.append(gbox(f'cas{side}1', (0.03, 2.38, 0.09), (fx, 1.19, 0.86), TRIM, bevel=0.008))
        p.append(gbox(f'cas{side}2', (0.03, 2.38, 0.09), (fx, 1.19, 1.94), TRIM, bevel=0.008))
        p.append(gbox(f'cas{side}3', (0.03, 0.09, 1.17), (fx, 2.345, 1.4), TRIM, bevel=0.008))
    leaf = gbox('leaf', (1.0, 2.28, 0.045), (W / 2 + 0.17 + 0.5, 1.14, 1.9 + 0.03), TRIM, bevel=0.006)
    p.append(leaf)
    for k, (y0, y1) in enumerate(((0.25, 1.05), (1.25, 2.05))):
        p.append(gbox(f'lp{k}', (0.8, y1 - y0, 0.012), (W / 2 + 0.67, (y0 + y1) / 2, 1.9 + 0.058), TRIM, bevel=0.01))
    p.append(cylinder('knob', 0.025, 0.1, loc=G(W / 2 + 1.05, 1.0, 1.95), material=GOLD, rot=(math.pi / 2, 0, 0), verts=12))

    # joinery on every wall
    joinery(p, 'jb', 'x', -D / 2, 1, [(-3, -1.4, 'low'), (-1.4, 1.4, 'none'), (1.4, 3, 'low')], H, TRIM, GOLD)
    joinery(p, 'jf', 'x', D / 2, -1, [(-3, 3, 'full')], H, TRIM, GOLD)
    joinery(p, 'jl', 'z', -W / 2, 1, [(-3, -1.3, 'full'), (-1.3, 0.3, 'low'), (0.3, 3, 'full')], H, TRIM, GOLD)
    joinery(p, 'jr', 'z', W / 2, -1, [(-3, 0.84, 'full'), (0.84, 1.96, 'none'), (1.96, 3, 'full')], H, TRIM, GOLD)
    for nm, axis, fixed, inward in (('cb', 'x', -D / 2, 1), ('cf', 'x', D / 2, -1), ('cl', 'z', -W / 2, 1), ('cr', 'z', W / 2, -1)):
        cornice(p, nm, axis, fixed, inward, -3, 3, H, TRIM)
    # ceiling: a raised centre with a gold-edged rose, downlights in a grid
    p.append(gbox('tray', (3.6, 0.04, 3.6), (0, H - 0.02, -0.6), TRIM))
    for (nm, size, loc) in (('te1', (3.6, 0.03, 0.03), (0, H - 0.05, -2.4)), ('te2', (3.6, 0.03, 0.03), (0, H - 0.05, 1.2)),
                            ('te3', (0.03, 0.03, 3.6), (-1.8, H - 0.05, -0.6)), ('te4', (0.03, 0.03, 3.6), (1.8, H - 0.05, -0.6))):
        p.append(gbox(nm, size, loc, GOLD))
    # a cove of light hidden behind the tray's lip washes the ceiling
    for (nm, size, loc) in (('cv1', (3.5, 0.02, 0.05), (0, H - 0.08, -2.34)), ('cv2', (3.5, 0.02, 0.05), (0, H - 0.08, 1.14)),
                            ('cv3', (0.05, 0.02, 3.5), (-1.74, H - 0.08, -0.6)), ('cv4', (0.05, 0.02, 3.5), (1.74, H - 0.08, -0.6))):
        p.append(gbox(nm, size, loc, 'glow'))
    for x in (-2.2, 0.0, 2.2):
        for z in (-2.2, 0.0, 2.2):
            if x == 0 and z == 0: continue
            p.append(cylinder(f'dl{x}{z}', 0.075, 0.012, loc=G(x, H - 0.06, z), material='glow', verts=16))
            p.append(cylinder(f'dlr{x}{z}', 0.1, 0.008, loc=G(x, H - 0.052, z), material=CHROME, verts=16))

    # ── back wall: the vanity ──
    zb = -D / 2
    p.append(gbox('vplinth', (2.5, 0.1, 0.48), (0, 0.05, zb + 0.24), 'flat:#2a1620:0.5'))
    p.append(gbox('vbody', (2.6, 0.72, 0.52), (0, 0.46, zb + 0.26), RASP, bevel=0.01))
    for c in range(3):
        for r in range(2):
            x = -0.87 + c * 0.87
            p.append(gbox(f'dw{c}{r}', (0.82, 0.32, 0.02), (x, 0.28 + r * 0.36, zb + 0.53), RASP, bevel=0.008))
            p.append(gbox(f'dh{c}{r}', (0.3, 0.018, 0.025), (x, 0.38 + r * 0.36, zb + 0.555), GOLD, bevel=0.004))
    p.append(gbox('vtop', (2.7, 0.04, 0.58), (0, 0.84, zb + 0.29), MARBLE, bevel=0.006))
    # the mirror: a dark backing the game covers with a live reflection; gold frame; bulbs on chrome sockets
    MX, MY0, MY1 = 1.0, 1.0, 2.4
    p.append(gbox('mirror', (2 * MX, MY1 - MY0, 0.01), (0, (MY0 + MY1) / 2, zb + 0.01), 'flat:#9aa3aa:0.05'))
    for (nm, size, loc) in (('mfl', (0.07, MY1 - MY0 + 0.14, 0.04), (-MX - 0.035, (MY0 + MY1) / 2, zb + 0.02)), ('mfr', (0.07, MY1 - MY0 + 0.14, 0.04), (MX + 0.035, (MY0 + MY1) / 2, zb + 0.02)),
                            ('mft', (2 * MX + 0.14, 0.07, 0.04), (0, MY1 + 0.035, zb + 0.02)), ('mfb', (2 * MX + 0.14, 0.07, 0.04), (0, MY0 - 0.035, zb + 0.02))):
        p.append(gbox(nm, size, loc, GOLD, bevel=0.006))
    for k in range(7):
        y = MY0 + 0.1 + k * (MY1 - MY0 - 0.2) / 6
        for sx in (-1, 1):
            p.append(cylinder(f'sk{k}{sx}', 0.028, 0.05, loc=G(sx * (MX + 0.035), y, zb + 0.06), material=CHROME, rot=(math.pi / 2, 0, 0), verts=12))
            p.append(blob(f'bl{k}{sx}', 0.04, (sx * (MX + 0.035), y, zb + 0.1), 'glow', seed=k, rough=0.0))
    for k in range(9):
        x = -MX + 0.12 + k * (2 * MX - 0.24) / 8
        p.append(cylinder(f'skt{k}', 0.028, 0.05, loc=G(x, MY1 + 0.035, zb + 0.06), material=CHROME, rot=(math.pi / 2, 0, 0), verts=12))
        p.append(blob(f'blt{k}', 0.04, (x, MY1 + 0.035, zb + 0.1), 'glow', seed=k, rough=0.0))
    # what's on the counter: product bottles at the ends, a brush jar, a folded towel, a tray of pots
    bottles(p, 'vbl', -1.25, -0.62, 0.86, zb + 0.2, rnd, PRODUCTS)
    bottles(p, 'vbr', 0.62, 1.25, 0.86, zb + 0.2, rnd, PRODUCTS)
    p.append(lathe('jar', [(0.0, 0.0), (0.05, 0.0), (0.05, 0.13), (0.0, 0.13)], loc=G(0.42, 0.86, zb + 0.38), material='flat:#ffffff:0.08', segments=16))
    for k in range(6):
        a = k / 6 * math.tau
        p.append(tube(f'brush{k}', [G(0.42 + math.cos(a) * 0.02, 0.9, zb + 0.38 + math.sin(a) * 0.02), G(0.42 + math.cos(a) * 0.05, 1.08, zb + 0.38 + math.sin(a) * 0.05)], 0.006, ['flat:#1a1418:0.3', GOLD][k % 2]))
        p.append(blob(f'bristle{k}', 0.014, (0.42 + math.cos(a) * 0.055, 1.1, zb + 0.38 + math.sin(a) * 0.055), 'flat:#3a2a26:0.8', seed=k, squash=(1, 1.6, 1)))
    p.append(gbox('ftowel', (0.34, 0.05, 0.26), (-0.4, 0.885, zb + 0.34), 'flat:#ffffff:0.95', bevel=0.02, segs=2))
    p.append(gbox('tray', (0.4, 0.015, 0.22), (-0.05, 0.868, zb + 0.3), GOLD, bevel=0.004))
    for k in range(4):
        p.append(lathe(f'pot{k}', [(0.0, 0.0), (0.035, 0.0), (0.036, 0.035), (0.0, 0.04)], loc=G(-0.2 + k * 0.1, 0.876, zb + 0.3), material=PRODUCTS[k], segments=14))
    # glass-shelf niches either side of the vanity
    for sx in (-1, 1):
        cx = sx * 2.15
        p.append(gbox(f'nb{sx}', (1.2, 2.5, 0.02), (cx, 1.35, zb + 0.01), 'flat:#fbe9f0:0.4'))
        for side in (-1, 1):
            p.append(gbox(f'ns{sx}{side}', (0.05, 2.6, 0.36), (cx + side * 0.6, 1.3, zb + 0.18), TRIM, bevel=0.006))
        p.append(gbox(f'nt{sx}', (1.25, 0.06, 0.36), (cx, 2.6, zb + 0.18), TRIM, bevel=0.006))
        p.append(gbox(f'nbase{sx}', (1.25, 0.45, 0.4), (cx, 0.225, zb + 0.2), TRIM, bevel=0.008))
        p.append(gbox(f'nlight{sx}', (1.1, 0.02, 0.03), (cx, 2.56, zb + 0.3), 'glow'))
        for k, y in enumerate((0.85, 1.35, 1.85, 2.3)):
            p.append(gbox(f'ng{sx}{k}', (1.15, 0.015, 0.32), (cx, y, zb + 0.18), 'glass'))
            if k in (0, 2): towels(p, f'tw{sx}{k}', cx, y + 0.008, zb + 0.18, 4, ['flat:#ffffff:0.95', 'flat:#ffd1e3:0.95'])
            else: bottles(p, f'nbt{sx}{k}', cx - 0.5, cx + 0.5, y + 0.008, zb + 0.16, rnd, PRODUCTS, n=7)

    # ── left wall: the wash station ──
    xl = -W / 2
    p.append(gbox('wcab', (0.6, 0.86, 1.5), (xl + 0.3, 0.43, -0.5), RASP, bevel=0.01))
    for k in range(2):
        p.append(gbox(f'wd{k}', (0.02, 0.7, 0.68), (xl + 0.605, 0.42, -0.86 + k * 0.72), RASP, bevel=0.008))
        p.append(gbox(f'wdh{k}', (0.025, 0.25, 0.018), (xl + 0.62, 0.55, -0.6 + k * 0.2), GOLD))
    p.append(gbox('wtop', (0.66, 0.04, 1.56), (xl + 0.32, 0.88, -0.5), MARBLE, bevel=0.006))
    p.append(lathe('basin', [(0.0, 0.02), (0.12, 0.03), (0.2, 0.09), (0.23, 0.16), (0.215, 0.165), (0.19, 0.1), (0.11, 0.05), (0.0, 0.045)], loc=G(xl + 0.33, 0.9, -0.5), material='flat:#ffffff:0.08', segments=28))
    p.append(tube('tap', [G(xl + 0.06, 0.9, -0.5), G(xl + 0.06, 1.22, -0.5), G(xl + 0.12, 1.3, -0.5), G(xl + 0.22, 1.27, -0.5), G(xl + 0.26, 1.18, -0.5)], 0.016, CHROME))
    p.append(cylinder('tapbase', 0.035, 0.03, loc=G(xl + 0.06, 0.915, -0.5), material=CHROME, verts=14))
    bottles(p, 'wb', -1.18, -0.86, 0.9, xl + 0.12, rnd, PRODUCTS, n=3, axis='z')
    p.append(gbox('wshelf', (0.28, 0.035, 1.5), (xl + 0.14, 1.62, -0.5), TRIM, bevel=0.005))
    towels(p, 'wst', xl + 0.14, 1.64, -0.9, 3, ['flat:#ffffff:0.95', 'flat:#ffd1e3:0.95'], axis='z')
    bottles(p, 'wsb', -0.4, 0.2, 1.64, xl + 0.14, rnd, PRODUCTS, n=5, axis='z')
    # the stylist's rail: chrome uprights and a bar, garment bags hung on it
    for z in (0.55, 2.05):
        p.append(cylinder(f'ru{z}', 0.018, 1.8, loc=G(xl + 0.42, 0.9, z), material=CHROME, verts=10))
        p.append(gbox(f'rf{z}', (0.5, 0.03, 0.05), (xl + 0.42, 0.02, z), CHROME))
    p.append(cylinder('rbar', 0.016, 1.56, loc=G(xl + 0.42, 1.8, 1.3), material=CHROME, rot=(math.pi / 2, 0, 0), verts=10))
    for k, z in enumerate((0.85, 1.3, 1.75)):
        p.append(tube(f'hook{k}', [G(xl + 0.42, 1.8, z), G(xl + 0.42, 1.86, z + 0.03), G(xl + 0.42, 1.8, z + 0.05), G(xl + 0.42, 1.72, z)], 0.005, CHROME))
        bag = pleats(f'bag{k}', 0.5, 1.25, (0, 0, 0), 'flat:#f4f1ec:0.9', axis='x', depth=0.035)
        bag.rotation_euler = (0, 0, math.pi / 2); bag.location = G(xl + 0.42, 1.72 - 1.25, z)
        p.append(bag)
        p.append(gbox(f'bagtop{k}', (0.12, 0.04, 0.5), (xl + 0.42, 1.71, z), 'flat:#f4f1ec:0.9', bevel=0.015))

    # ── front wall: a candy painting over where the sofa goes ──
    zf = D / 2
    p.append(gbox('pframe', (2.1, 1.22, 0.06), (-0.7, 1.95, zf - 0.03), GOLD, bevel=0.012))
    p.append(gbox('pcanvas', (1.94, 1.06, 0.01), (-0.7, 1.95, zf - 0.065), 'paint:10'))
    # ── right wall: a bezel for the Capitol feed screen (the game puts the picture in it) ──
    p.append(gbox('tvbez', (0.05, 1.0, 1.72), (W / 2 - 0.025, 1.75, -1.3), 'flat:#121214:0.25', bevel=0.01))

    # ── the prep team's trolley, by the chair ──
    TX, TZ = -1.05, -2.0
    for (dx, dz) in ((-0.2, -0.27), (0.2, -0.27), (-0.2, 0.27), (0.2, 0.27)):
        p.append(cylinder(f'tleg{dx}{dz}', 0.012, 0.86, loc=G(TX + dx, 0.5, TZ + dz), material=CHROME, verts=8))
        p.append(blob(f'twh{dx}{dz}', 0.035, (TX + dx, 0.035, TZ + dz), 'flat:#2a2a2e:0.5', seed=3, rough=0.0))
    for k, y in enumerate((0.2, 0.52, 0.86)):
        p.append(gbox(f'ttray{k}', (0.46, 0.02, 0.6), (TX, y, TZ), CHROME, bevel=0.004))
        for side in (-1, 1):
            p.append(gbox(f'tlip{k}{side}', (0.46, 0.035, 0.01), (TX, y + 0.02, TZ + side * 0.3), CHROME))
    p.append(tube('thandle', [G(TX - 0.2, 0.86, TZ + 0.3), G(TX - 0.2, 0.98, TZ + 0.36), G(TX + 0.2, 0.98, TZ + 0.36), G(TX + 0.2, 0.86, TZ + 0.3)], 0.01, CHROME))
    bottles(p, 'tb1', TZ - 0.24, TZ + 0.2, 0.87, TX - 0.1, rnd, PRODUCTS, n=4, axis='z')
    p.append(gbox('ttowel', (0.3, 0.06, 0.24), (TX + 0.06, 0.56, TZ - 0.1), 'flat:#ffd1e3:0.95', bevel=0.02, segs=2))
    p.append(gbox('ttowel2', (0.3, 0.06, 0.24), (TX + 0.06, 0.62, TZ - 0.1), 'flat:#ffffff:0.95', bevel=0.02, segs=2))
    p.append(lathe('tbowl', [(0.0, 0.0), (0.05, 0.0), (0.09, 0.05), (0.085, 0.055), (0.0, 0.02)], loc=G(TX, 0.88, TZ + 0.12), material='flat:#ffffff:0.1', segments=18))
    for k in range(3):
        p.append(gbox(f'comb{k}', (0.03, 0.006, 0.18), (TX + 0.12 + k * 0.04, 0.875, TZ + 0.1), ['flat:#1a1418:0.3', GOLD, 'flat:#ff4fa3:0.2'][k]))
    bottles(p, 'tb2', TZ - 0.2, TZ + 0.24, 0.215, TX, rnd, PRODUCTS, n=4, axis='z')

    # ── the corridor outside: white, lit, leading away toward the lifts ──
    p.append(gbox('cfloor', (2.0, 0.05, 7.0), (W / 2 + 1.15, -0.025, 1.5), 'tex:marble_tiles:1.2:#fff3f8'))
    p.append(gbox('cceil', (2.0, 0.1, 7.0), (W / 2 + 1.15, 2.85, 1.5), WHITE))
    p.append(gbox('cwall', (0.15, 2.9, 7.0), (W / 2 + 2.22, 1.45, 1.5), ROSE))
    p.append(gbox('cend', (2.2, 2.9, 0.15), (W / 2 + 1.15, 1.45, -2.0), ROSE))
    for z in (-0.5, 1.4, 3.3):
        p.append(gbox(f'cl{z}', (0.5, 0.02, 0.5), (W / 2 + 1.15, 2.79, z), 'glow'))
    strip(p, 'csk', 'z', W / 2 + 2.145, -1, -2, 5, 0.07, 0.14, 0.022, TRIM)
    strip(p, 'cdr', 'z', W / 2 + 2.145, -1, -2, 5, 0.95, 0.05, 0.03, GOLD)
    finish(p, ao=False)
    export('remake_room', p)


def chariot():
    """A parade chariot: a gilded shell open at the back, two tall spoked wheels, an axle and a pole to the horses.
    Origin on the ground under the axle; the horses walk toward -z."""
    reset()
    p = []
    # floor plate and the curved shell (a lofted horseshoe, higher at the front)
    p.append(gbox('deck', (1.5, 0.08, 1.1), (0, 0.62, 0.0), 'tex:black_walnut_veneer_02:1.4:#7a5038', bevel=0.01))
    bm = bmesh.new()
    rows, cols = 6, 24
    grid = []
    for j in range(rows + 1):
        t = j / rows
        row = []
        for i in range(cols + 1):
            a = math.pi * i / cols  # 0..pi around the front
            x = math.cos(a) * 0.78
            z = -math.sin(a) * 0.62 + 0.05
            hgt = 0.62 + t * (0.55 + 0.4 * math.sin(a))  # taller at the front
            out = 1 + 0.06 * math.sin(t * math.pi)
            row.append(bm.verts.new(G(x * out, hgt, z * out)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    shell = obj_from_bm(bm, 'shell', 'tex:black_walnut_veneer_02:0.6:#ad6945')
    shell.modifiers.new('t', 'SOLIDIFY').thickness = 0.03
    for f in shell.data.polygons: f.use_smooth = True
    p.append(shell)
    p.append(tube('rim', [G(math.cos(math.pi * i / 24) * 0.82, 0.62 + 0.55 + 0.4 * math.sin(math.pi * i / 24), -math.sin(math.pi * i / 24) * 0.66 + 0.05) for i in range(25)], 0.025, GOLD))
    # a lacquered lining inside the shell
    bm = bmesh.new(); grid = []
    for j in range(rows + 1):
        t = j / rows; row = []
        for i in range(cols + 1):
            a = math.pi * i / cols
            hgt = 0.62 + t * (0.55 + 0.4 * math.sin(a)) - 0.02
            out = (1 + 0.06 * math.sin(t * math.pi)) * 0.96
            row.append(bm.verts.new(G(math.cos(a) * 0.78 * out, hgt, (-math.sin(a) * 0.62 + 0.05) * out)))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]))
    lining = obj_from_bm(bm, 'lining', 'tex:velour_velvet:0.45:#682138')
    for f in lining.data.polygons: f.use_smooth = True
    p.append(lining)
    # scrollwork: two waving gold bands around the shell
    for k, (hb, amp) in enumerate(((0.78, 0.04), (0.98, 0.05))):
        pts = []
        for i in range(49):
            a = math.pi * i / 48
            y = hb + 0.25 * math.sin(a) * (k + 0.6) * 0.5 + amp * math.sin(i * 1.1)
            pts.append(G(math.cos(a) * 0.835, y, -math.sin(a) * 0.68 + 0.05))
        p.append(tube(f'scroll{k}', pts, 0.014, GOLD))
    # a sunburst medallion on the prow: gold rays round a red enamel disc
    PR = G(0, 1.2, -0.66)
    p.append(cylinder('seal', 0.17, 0.04, loc=PR, material=GOLD, rot=(math.pi / 2 - 0.3, 0, 0), verts=28))
    p.append(cylinder('sealin', 0.12, 0.045, loc=PR, material='flat:#c8102e:0.3', rot=(math.pi / 2 - 0.3, 0, 0), verts=28))
    for k in range(16):
        a = k / 16 * math.tau
        L = 0.34 if k % 2 == 0 else 0.26
        p.append(tube(f'ray{k}', [G(math.cos(a) * 0.15, 1.2 + math.sin(a) * 0.15 * math.cos(0.3), -0.66 - math.sin(a) * 0.15 * math.sin(0.3)), G(math.cos(a) * L, 1.2 + math.sin(a) * L * math.cos(0.3), -0.66 - math.sin(a) * L * math.sin(0.3))], 0.012, GOLD, segs=4))
    # wheels: rim, hub, twelve spokes; each wheel is its own object pivoting on its hub, so the game can turn it
    from lib import set_origin
    for sx in (-1, 1):
        x = sx * 0.85
        wparts = []
        bm = bmesh.new(); R, rr, n1, n2 = 0.62, 0.04, 40, 6
        rings = [[bm.verts.new(G(x + rr * math.sin(b), 0.66 + (R + rr * math.cos(b)) * math.sin(a), (R + rr * math.cos(b)) * math.cos(a))) for b in [j / n2 * math.tau for j in range(n2)]] for a in [i / n1 * math.tau for i in range(n1)]]
        for i in range(n1):
            for j in range(n2):
                bm.faces.new((rings[i][j], rings[(i + 1) % n1][j], rings[(i + 1) % n1][(j + 1) % n2], rings[i][(j + 1) % n2]))
        wparts.append(obj_from_bm(bm, f'rim{sx}', GOLD))
        wparts.append(cylinder(f'hub{sx}', 0.09, 0.16, loc=G(x, 0.66, 0), material=GOLD, rot=(0, math.pi / 2, 0), verts=14))
        for k in range(12):
            a = k / 12 * math.tau
            wparts.append(tube(f'spoke{sx}{k}', [G(x, 0.66, 0), G(x, 0.66 + math.sin(a) * 0.6, math.cos(a) * 0.6)], 0.014, GOLD))
        wh = join(wparts, 'wheel_l' if sx < 0 else 'wheel_r'); set_origin(wh, G(x, 0.66, 0)); wh['separate'] = True
        p.append(wh)
    p.append(cylinder('axle', 0.035, 1.8, loc=G(0, 0.66, 0), material='flat:#2a2b2e:0.4', rot=(0, math.pi / 2, 0), verts=10))
    # the pole runs forward to the horses' yoke
    p.append(tube('pole', [G(0, 0.6, -0.5), G(0, 0.9, -2.6), G(0, 1.0, -3.4)], 0.035, GOLD))
    p.append(tube('yoke', [G(-0.7, 1.05, -3.3), G(0, 1.1, -3.35), G(0.7, 1.05, -3.3)], 0.03, GOLD))
    finish(p, ao=False)
    export('chariot', p)


def fan(p, name, cx, cy, z, r, cols, sign=1, n=6):
    """A bunting fan: a half-disc of alternating stripes hanging from its straight edge, on a wall facing -x*sign."""
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        bm = bmesh.new()
        c = bm.verts.new(G(cx, cy, z))
        pts = [bm.verts.new(G(cx, cy - math.sin(a0 + (a1 - a0) * t / 4) * r, z - math.cos(a0 + (a1 - a0) * t / 4) * r)) for t in range(5)]
        for k in range(4): bm.faces.new((c, pts[k], pts[k + 1]) if sign > 0 else (c, pts[k + 1], pts[k]))
        p.append(obj_from_bm(bm, f'{name}w{i}', cols[i % len(cols)]))
    p.append(tube(f'{name}rim', [G(cx - sign * 0.01, cy - math.sin(math.pi * t / 12) * r, z - math.cos(math.pi * t / 12) * r) for t in range(13)], 0.02, GOLD))


def grandstand():
    """One 24 m bay of the City Circle stands (right side; the game mirrors it for the left). Eight tiers rising away
    from the avenue, a pink barrier hung with bunting fans, an aisle with a gold handrail, a white back wall, and a
    cantilevered canopy on columns with a striped valance and flags. Runs from z=0 to z=-24."""
    reset()
    p = []
    L = 24.0
    X0, DX, DY, N = 13.3, 1.05, 0.55, 8
    XB = X0 + N * DX
    PINKL = 'flat:#ec5a9c:0.35'
    TREAD = 'tex:concrete_floor_worn_001:1.5:#f2e8ea'
    for k in range(N):
        x0 = X0 + k * DX; top = DY * (k + 1)
        p.append(gbox(f't{k}', (XB - x0, DY, L), ((x0 + XB) / 2, top - DY / 2, -L / 2), TREAD))
        p.append(gbox(f'r{k}', (0.02, DY - 0.06, L), (x0 - 0.01, top - DY / 2 - 0.02, -L / 2), PINKL))
        p.append(gbox(f'n{k}', (0.06, 0.05, L), (x0 + 0.02, top - 0.025, -L / 2), WHITE))
    # the aisle: a gold handrail up the middle of the bay
    p.append(tube('aisle', [G(X0 + k * DX + 0.3, DY * (k + 1) + 0.95, -L / 2) for k in range(N)], 0.03, GOLD))
    for k in range(0, N, 2):
        p.append(cylinder(f'ap{k}', 0.025, 0.95, loc=G(X0 + k * DX + 0.3, DY * (k + 1) + 0.475, -L / 2), material=GOLD, verts=8))
    # the barrier in front of the first tier, hung with fans
    p.append(gbox('bar', (0.3, 1.6, L), (X0 - 0.17, 0.8, -L / 2), 'flat:#d93a86:0.3', bevel=0.02))
    p.append(gbox('barcap', (0.42, 0.08, L), (X0 - 0.17, 1.64, -L / 2), 'tex:black_walnut_veneer_02:1.2:#b07849', bevel=0.01))
    p.append(gbox('barbase', (0.4, 0.14, L), (X0 - 0.17, 0.07, -L / 2), WHITE))
    for i in range(int(L / 2)):
        fan(p, f'fan{i}', X0 - 0.33, 1.58, -1.0 - i * 2.0, 0.62, ['flat:#ffffff:0.7', 'flat:#ff4fa3:0.6', 'flat:#e2b24c:0.4'], sign=1)
    # the back: solid behind the tiers, then an arcade of tall arched openings up to the canopy, so the townhouses
    # behind the stands show through (a stand is a structure in a street, not a wall at the end of the world)
    from lib import boolean_cut
    TOPT = DY * N
    p.append(gbox('back', (0.35, TOPT + 0.1, L), (XB + 0.17, (TOPT + 0.1) / 2, -L / 2), WHITE))
    screen = gbox('screen', (0.5, 11.0 - TOPT, L), (XB + 0.25, (11.0 + TOPT) / 2, -L / 2), 'flat:#fbf3f6:0.5')
    for i in range(8):
        z = -1.5 - i * 3.0
        boolean_cut(screen, gbox(f'cutb{i}', (1.2, 3.2, 2.1), (XB + 0.25, TOPT + 0.9 + 1.6, z), None))
        c = cylinder(f'cuta{i}', 1.05, 1.2, loc=G(XB + 0.25, TOPT + 0.9 + 3.2, z), rot=(0, math.pi / 2, 0), verts=24)
        boolean_cut(screen, c)
    p.append(screen)
    p.append(gbox('frieze', (0.7, 0.45, L), (XB + 0.2, TOPT + 0.22, -L / 2), WHITE, bevel=0.02))
    p.append(gbox('friezeg', (0.72, 0.08, L), (XB + 0.2, TOPT + 0.48, -L / 2), GOLD))
    p.append(gbox('cornice', (0.9, 0.35, L), (XB + 0.2, 10.7, -L / 2), WHITE, bevel=0.03))
    for i in range(9):  # gilt keystones over the arches' piers, and long banners on every other pier
        z = -i * 3.0
        p.append(gbox(f'pk{i}', (0.15, 0.6, 0.5), (XB - 0.02, TOPT + 4.8, z if 0 < i < 8 else z + (0.25 if i == 0 else -0.25)), GOLD))
        if i % 2 == 1:
            bn = pleats(f'ban{i}', 0.9, 4.2, (0, 0, 0), ['flat:#ff4fa3:0.65', 'flat:#e2b24c:0.4'][i // 2 % 2], axis='y', depth=0.05, cols=10, rows=4)
            bn.location = G(XB - 0.06, TOPT + 0.75, z); p.append(bn)
    # canopy: columns at the back, tie rods to the front edge, a thin roof, a striped valance, flags
    for i, z in enumerate((-4.0, -12.0, -20.0)):
        p.append(lathe(f'col{i}', [(0.0, 0.0), (0.32, 0.0), (0.32, 0.3), (0.24, 0.45), (0.22, 12.4), (0.3, 12.6), (0.34, 12.8), (0.0, 12.8)], loc=G(XB - 0.25, 0, z), material=WHITE, segments=14))
        p.append(lathe(f'cap{i}', [(0.0, 0.0), (0.42, 0.0), (0.42, 0.3), (0.0, 0.3)], loc=G(XB - 0.25, 12.8, z), material=GOLD, segments=14))
        p.append(tube(f'tie{i}', [G(XB - 0.25, 12.9, z), G(X0 + 1.3, 10.85, z)], 0.04, GOLD))
        p.append(cylinder(f'fp{i}', 0.04, 3.2, loc=G(X0 + 1.3, 12.4, z), material=GOLD, verts=8))
        fl = pleats(f'flag{i}', 1.6, 1.0, (0, 0, 0), ['flat:#ff4fa3:0.7', 'flat:#2ee6c4:0.7', 'flat:#ffd34a:0.7'][i], axis='y', depth=0.05, cols=12, rows=3)
        fl.location = G(X0 + 1.3, 12.95, z - 0.85); p.append(fl)
    roof = gbox('roof', (XB - X0 + 0.6, 0.16, L), ((X0 + XB) / 2 - 0.3, 11.0, -L / 2), WHITE)
    roof.rotation_euler = (0, math.atan2(0.9, XB - X0), 0); p.append(roof)
    p.append(gbox('roofedge', (0.12, 0.3, L), (X0 - 0.4, 10.62, -L / 2), GOLD))
    for i in range(int(L / 1.0)):
        v = pleats(f'val{i}', 1.0, 0.7, (0, 0, 0), ['flat:#ffffff:0.75', 'flat:#ff6fae:0.7'][i % 2], axis='y', depth=0.03, cols=4, rows=2)
        v.location = G(X0 - 0.42, 10.5 - 0.7, -0.5 - i * 1.0); p.append(v)
    p.append(gbox('lightstrip', (0.1, 0.02, L), (X0 + 0.3, 10.55, -L / 2), 'glow'))
    finish(p, ao=False)
    export('grandstand', p)


def townhouse(variant='a'):
    """A Capitol townhouse behind the stands (24 m along the avenue, facade facing -x at x=0): a stone arcade of lit
    shopfronts, pilastered upper floors with pedimented windows and balconies, a cornice, urns along the parapet,
    a roof garden. Variants differ in colour and height."""
    reset()
    p = []
    wall, Hh, tower = {'a': ('tex:grey_plaster:2:#ffc1dc', 20.0, False), 'b': ('tex:grey_plaster:2:#bdf2e2', 24.0, True), 'c': ('tex:grey_plaster:2:#fff0a8', 17.0, False), 'd': ('tex:grey_plaster:2:#dcc8ff', 22.0, False)}[variant]
    Wd, D = 24.0, 14.0
    STONE = 'tex:rectangular_facade_tiles:2.5:#fff8f2'
    DARKG = 'flat:#2b2a3a:0.08'
    p.append(gbox('body', (D, Hh, Wd), (D / 2, Hh / 2, 0), wall))
    p.append(gbox('base', (0.4, 5.0, Wd), (-0.2, 2.5, 0), STONE))
    for i in range(5):
        z = -Wd / 2 + 2.4 + i * 4.8
        p.append(gbox(f'shop{i}', (0.05, 3.0, 3.0), (-0.42, 1.6, z), 'lit' if (i + ord(variant)) % 3 else DARKG))
        arch = cylinder(f'arch{i}', 1.5, 0.05, loc=G(-0.42, 3.1, z), material='lit' if (i + ord(variant)) % 3 else DARKG, rot=(0, math.pi / 2, 0), verts=20)
        p.append(arch)
        p.append(gbox(f'key{i}', (0.2, 0.7, 0.5), (-0.45, 4.6, z), WHITE))
        aw = pleats(f'awn{i}', 3.0, 0.5, (0, 0, 0), ['flat:#ff4fa3:0.7', 'flat:#2ee6c4:0.7', 'flat:#ffffff:0.7'][(i + ord(variant)) % 3], axis='y', depth=0.04, cols=12, rows=2)
        aw.location = G(-0.55, 3.15, z); p.append(aw)
    p.append(gbox('course', (0.6, 0.35, Wd + 0.2), (-0.3, 5.15, 0), GOLD))
    # upper floors: pilasters between six window bays
    floors = int((Hh - 7.5) // 3.4)
    for i in range(7):
        z = -Wd / 2 + i * 4.0
        p.append(gbox(f'pil{i}', (0.2, Hh - 5.3 - 1.2, 0.5), (-0.1, 5.3 + (Hh - 6.5) / 2, z if 0 < i < 6 else z + (0.25 if i == 0 else -0.25)), WHITE))
    for f in range(floors):
        y0 = 6.2 + f * 3.4
        for b in range(6):
            z = -Wd / 2 + 2.0 + b * 4.0
            lit = ((f * 7 + b * 3 + ord(variant)) % 5) < 2
            p.append(gbox(f'wf{f}{b}', (0.12, 2.5, 1.7), (-0.06, y0 + 1.25, z), WHITE, bevel=0.02))
            p.append(gbox(f'wg{f}{b}', (0.05, 2.2, 1.4), (-0.12, y0 + 1.25, z), 'lit' if lit else DARKG))
            p.append(gbox(f'wm{f}{b}', (0.06, 2.2, 0.06), (-0.15, y0 + 1.25, z), WHITE))
            p.append(gbox(f'ws{f}{b}', (0.3, 0.1, 2.0), (-0.15, y0 - 0.05, z), WHITE))
            if f == 0:  # pedimented hoods on the first floor
                for sx in (-1, 1):
                    r = gbox(f'ph{f}{b}{sx}', (0.25, 0.12, 1.15), (-0.15, y0 + 2.75, z + sx * 0.5), WHITE)
                    r.rotation_euler = (sx * 0.35, 0, 0); p.append(r)
            elif f == 1 and b % 2 == 0:  # balconies on the second
                p.append(gbox(f'bs{f}{b}', (0.9, 0.14, 2.2), (-0.45, y0 - 0.07, z), WHITE, bevel=0.02))
                p.append(tube(f'br{f}{b}', [G(-0.05, y0 + 0.95, z - 1.05), G(-0.85, y0 + 0.95, z - 1.05), G(-0.85, y0 + 0.95, z + 1.05), G(-0.05, y0 + 0.95, z + 1.05)], 0.03, GOLD))
                for k in range(7):
                    p.append(cylinder(f'bb{f}{b}{k}', 0.018, 0.95, loc=G(-0.85, y0 + 0.47, z - 0.9 + k * 0.3), material=GOLD, verts=6))
            else:
                p.append(gbox(f'wh{f}{b}', (0.22, 0.15, 1.9), (-0.12, y0 + 2.6, z), WHITE))
    # cornice, parapet with urns, a roof garden
    p.append(gbox('corn1', (0.8, 0.4, Wd + 0.4), (-0.4, Hh - 0.9, 0), WHITE))
    p.append(gbox('corn2', (1.1, 0.25, Wd + 0.6), (-0.55, Hh - 0.6, 0), WHITE))
    p.append(gbox('corng', (1.15, 0.1, Wd + 0.62), (-0.57, Hh - 0.44, 0), GOLD))
    p.append(gbox('parapet', (0.3, 0.9, Wd), (0.0, Hh + 0.05, 0), wall))
    for i in range(7):
        p.append(lathe(f'urn{i}', [(0.0, 0.0), (0.22, 0.0), (0.12, 0.15), (0.32, 0.45), (0.26, 0.75), (0.32, 0.8), (0.0, 0.8)], loc=G(-0.05, Hh + 0.5, -Wd / 2 + 0.3 + i * (Wd - 0.6) / 6), material=GOLD, segments=8))
    for i in range(5):
        p.append(blob(f'hedge{i}', 1.2, (2.5 + (i % 2) * 3, Hh + 0.7, -9 + i * 4.5), 'flat:#5fa04a:0.95', seed=i, squash=(1, 0.6, 1)))
    if tower:
        p.append(cylinder('drum', 3.2, 4, loc=G(5, Hh + 2, 6), material=wall, verts=20))
        p.append(lathe('dome', [(0.0, 0.0), (3.5, 0.0), (3.3, 1.2), (2.6, 2.6), (1.4, 3.6), (0.3, 4.2), (0.0, 5.4)], loc=G(5, Hh + 4, 6), material=GOLD, segments=20))
    finish(p, ao=False)
    export('townhouse_' + variant, p)


def column(p, name, x, y0, h, z, r, cap=GOLD, shaft=WHITE, segs=18):
    p.append(lathe(name + 'b', [(0.0, 0.0), (r * 1.35, 0.0), (r * 1.35, r * 0.3), (r * 1.15, r * 0.45), (r * 1.15, r * 0.6), (0.0, r * 0.6)], loc=G(x, y0, z), material=shaft, segments=segs))
    p.append(lathe(name + 's', [(0.0, 0.0), (r, 0.0), (r * 0.98, h * 0.3), (r * 0.86, h - r * 1.1), (0.0, h - r * 1.1)], loc=G(x, y0 + r * 0.6, z), material=shaft, segments=segs))
    p.append(lathe(name + 'c', [(0.0, 0.0), (r * 0.9, 0.0), (r * 1.1, r * 0.25), (r * 1.4, r * 0.4), (r * 1.4, r * 0.5), (0.0, r * 0.5)], loc=G(x, y0 + h - r * 0.5, z), material=cap, segments=segs))


def avenue():
    """The City Circle: a 300 m avenue paved in pale marble, kerbed in gold, with pavements of lamps and flower urns
    (the stands, townhouses and crowd are added by the game). It ends at the President's mansion: a rusticated base,
    a giant order of columns, a pediment with the Panem seal, the balcony he speaks from with its French doors and
    red drapes, banners down the facade, a dome. Origin at the centre of the avenue's start; the parade runs toward -z."""
    reset()
    p = []
    L, RW = 300.0, 11.0
    p.append(gbox('road', (2 * RW, 0.1, L), (0, -0.05, -L / 2), 'tex:marble_tiles:3.0:#f7e7ef'))
    for sx in (-1, 1):
        p.append(gbox(f'line{sx}', (0.18, 0.012, L), (sx * 0.7, 0.006, -L / 2), GOLD))
        p.append(gbox(f'pave{sx}', (2.2, 0.16, L - 18), (sx * (RW + 1.1), 0.08, -L / 2 - 9), 'tex:terrazzo_tiles:2.0:#ffffff'))
        p.append(gbox(f'kerb{sx}', (0.16, 0.18, L - 18), (sx * (RW + 0.08), 0.09, -L / 2 - 9), GOLD))
        for i, z in enumerate(range(-24, -282, -16)):
            x = sx * (RW + 1.2)
            if i % 2 == 0:  # lamp standard: fluted gold post, a cluster of three globes, a hanging basket of roses
                p.append(lathe(f'lp{sx}{z}', [(0.0, 0.0), (0.3, 0.0), (0.3, 0.4), (0.16, 0.6), (0.1, 5.2), (0.16, 5.4), (0.0, 5.5)], loc=G(x, 0.16, z), material=GOLD, segments=12))
                for k in range(3):
                    a = k / 3 * math.tau + 0.5
                    p.append(tube(f'la{sx}{z}{k}', [G(x, 5.3, z), G(x + math.cos(a) * 0.6, 5.6, z + math.sin(a) * 0.6)], 0.035, GOLD))
                    p.append(blob(f'lg{sx}{z}{k}', 0.22, (x + math.cos(a) * 0.6, 5.85, z + math.sin(a) * 0.6), 'glow', seed=k, rough=0.0))
                bx = x - sx * 0.55
                p.append(tube(f'lbarm{sx}{z}', [G(x, 4.9, z), G(bx, 4.9, z), G(bx, 4.6, z)], 0.025, GOLD, segs=6))
                p.append(lathe(f'lbk{sx}{z}', [(0.0, 0.0), (0.12, 0.0), (0.3, 0.12), (0.36, 0.3), (0.34, 0.32), (0.0, 0.2)], loc=G(bx, 4.15, z), material=GOLD, segments=16))
                for k in range(5):
                    a = k / 5 * math.tau
                    p.append(blob(f'lb{sx}{z}{k}', 0.13, (bx + math.cos(a) * 0.2, 4.5, z + math.sin(a) * 0.2), ['flat:#ff4f9a:0.85', 'flat:#ffffff:0.85'][k % 2], seed=i + k, rough=0.3))
            else:  # flower urn
                p.append(lathe(f'urn{sx}{z}', [(0.0, 0.0), (0.35, 0.0), (0.22, 0.2), (0.25, 0.4), (0.6, 0.85), (0.62, 0.95), (0.0, 0.95)], loc=G(x, 0.16, z), material=GOLD, segments=14))
                p.append(blob(f'urnf{sx}{z}', 0.6, (x, 1.25, z), ['flat:#ff4f9a:0.85', 'flat:#ffd34a:0.85', 'flat:#c77dff:0.85'][i % 3], seed=i, rough=0.3, squash=(1, 0.7, 1)))
        # masts with long banners every 32 m, on the pavement edge
        for j, z in enumerate(range(-16, -282, -32)):
            x = sx * (RW + 1.6)
            p.append(lathe(f'mast{sx}{z}', [(0.0, 0.0), (0.3, 0.0), (0.18, 0.5), (0.14, 16.0), (0.0, 16.0)], loc=G(x, 0.16, z), material=GOLD, segments=10))
            p.append(tube(f'arm{sx}{z}', [G(x, 15.4, z), G(x - sx * 1.3, 15.4, z)], 0.05, GOLD))
            ban = pleats(f'ban{sx}{z}', 2.0, 8.5, (0, 0, 0), ['flat:#c8102e:0.6', 'flat:#ff2e88:0.6', 'flat:#2ee6c4:0.6', 'flat:#ffd34a:0.6'][j % 4], axis='x', depth=0.06, cols=16, rows=4)
            ban.rotation_euler = (0, 0, math.pi / 2); ban.location = G(x - sx * 1.25, 15.35 - 8.5, z); p.append(ban)
            p.append(cylinder(f'seal{sx}{z}', 0.6, 0.03, loc=G(x - sx * 1.25 - sx * 0.08, 12.2, z), material='flat:#e2b24c:0.3', rot=(0, math.pi / 2, 0), verts=24))
            p.append(lathe(f'fin{sx}{z}', [(0.0, 0.0), (0.25, 0.1), (0.3, 0.3), (0.0, 0.8)], loc=G(x, 16.1, z), material=GOLD, segments=10))

    # ── the forecourt and the President's mansion ──
    MZ = -306.0
    p.append(gbox('court', (140, 0.1, 30), (0, -0.04, -294), 'tex:marble_tiles:3.0:#f7e7ef'))
    for k in range(6):  # grand steps up to the base
        p.append(gbox(f'step{k}', (30 - k * 0.6, 0.18 * (k + 1), 0.45), (0, 0.09 * (k + 1), MZ + 3.2 - k * 0.45), WHITE))
    BODY = 'flat:#fbf7f2:0.35'
    RUST = 'tex:rectangular_facade_tiles:3.0:#fffaf4'
    p.append(gbox('mbody', (110, 30, 32), (0, 15, MZ - 16), BODY))
    p.append(gbox('mbase', (110.6, 9, 0.6), (0, 4.5, MZ + 0.3), RUST))
    p.append(gbox('mcourse', (111, 0.6, 1.0), (0, 9.2, MZ + 0.4), WHITE))
    # base: arched doorways (the central one grand), lit inside
    for i in range(-7, 8):
        x = i * 7.0
        w, h = (4.0, 6.5) if i == 0 else (2.4, 4.4)
        p.append(gbox(f'door{i}', (w, h - w / 2, 0.05), (x, (h - w / 2) / 2 + 0.6, MZ + 0.62), 'lit' if i == 0 or abs(i) % 3 == 1 else 'flat:#2b2420:0.3'))
        p.append(cylinder(f'darch{i}', w / 2, 0.05, loc=G(x, h - w / 2 + 0.6, MZ + 0.62), material='lit' if i == 0 or abs(i) % 3 == 1 else 'flat:#2b2420:0.3', rot=(math.pi / 2, 0, 0), verts=24))
        p.append(gbox(f'dkey{i}', (0.6, 0.9, 0.3), (x, h + 0.75, MZ + 0.7), WHITE))
    # piano nobile and attic windows across the wings (the portico covers the centre)
    for i in range(-7, 8):
        x = i * 7.0
        if abs(x) < 17: continue
        for (y0, h, ped) in ((11.0, 4.6, True), (18.5, 3.2, False), (24.0, 2.2, False)):
            p.append(gbox(f'wfr{i}{y0}', (2.5, h + 0.3, 0.25), (x, y0 + h / 2, MZ + 0.12), WHITE, bevel=0.03))
            p.append(gbox(f'wgl{i}{y0}', (2.0, h, 0.05), (x, y0 + h / 2, MZ + 0.26), 'lit' if (i + int(y0)) % 3 == 0 else 'flat:#2b2a3a:0.08'))
            p.append(gbox(f'wsl{i}{y0}', (2.9, 0.18, 0.5), (x, y0 - 0.1, MZ + 0.3), WHITE))
            if ped:
                for sx in (-1, 1):
                    r = gbox(f'wpd{i}{sx}', (1.75, 0.22, 0.45), (x + sx * 0.78, y0 + h + 0.7, MZ + 0.3), WHITE)
                    r.rotation_euler = (0, sx * 0.32, 0); p.append(r)
            else:
                p.append(gbox(f'whd{i}{y0}', (2.8, 0.25, 0.4), (x, y0 + h + 0.35, MZ + 0.28), WHITE))
        p.append(gbox(f'pil{i}', (0.9, 18, 0.35), (x + 3.5, 18.4, MZ + 0.18), WHITE))
    # the portico: six giant columns either side of the balcony bay, entablature, pediment, seal
    for x in (-15.5, -10.5, -5.5, 5.5, 10.5, 15.5):
        column(p, f'col{x}', x, 9.5, 17.0, MZ + 2.0, 0.95)
    p.append(gbox('podium', (34, 0.5, 3.4), (0, 9.25, MZ + 1.7), WHITE))
    p.append(gbox('entab', (35, 2.4, 4.0), (0, 27.7, MZ + 1.9), WHITE))
    p.append(gbox('frieze', (35.1, 0.5, 4.1), (0, 27.4, MZ + 1.9), GOLD))
    bm = bmesh.new()
    a, b, c = bm.verts.new(G(-18, 28.9, MZ + 3.9)), bm.verts.new(G(18, 28.9, MZ + 3.9)), bm.verts.new(G(0, 35.5, MZ + 3.9))
    a2, b2, c2 = bm.verts.new(G(-18, 28.9, MZ - 0.5)), bm.verts.new(G(18, 28.9, MZ - 0.5)), bm.verts.new(G(0, 35.5, MZ - 0.5))
    bm.faces.new((a, b, c)); bm.faces.new((a2, c2, b2)); bm.faces.new((a, c, c2, a2)); bm.faces.new((b, b2, c2, c)); bm.faces.new((a, a2, b2, b))
    p.append(obj_from_bm(bm, 'pediment', WHITE))
    for sx in (-1, 1):
        r = gbox(f'praking{sx}', (19.8, 0.5, 4.6), (sx * 9.0, 32.3, MZ + 1.9), GOLD)
        r.rotation_euler = (0, sx * math.atan2(6.6, 18), 0); p.append(r)
    p.append(cylinder('pseal', 2.2, 0.3, loc=G(0, 31.2, MZ + 3.95), material=GOLD, rot=(math.pi / 2, 0, 0), verts=32))
    p.append(cylinder('psealin', 1.6, 0.32, loc=G(0, 31.2, MZ + 3.97), material='flat:#c8102e:0.4', rot=(math.pi / 2, 0, 0), verts=32))
    # the balcony: a slab on gold corbels, a fine balustrade, French doors with red drapes behind
    BY = 14.3
    p.append(gbox('balcony', (9.0, 0.5, 5.8), (0, BY - 0.25, MZ + 2.9), WHITE, bevel=0.05))
    for k in range(5):
        p.append(gbox(f'corbel{k}', (0.4, 1.4, 1.6), (-3.6 + k * 1.8, BY - 1.2, MZ + 5.0), GOLD, bevel=0.05))
    for k in range(25):
        p.append(lathe(f'bal{k}', [(0.0, 0.0), (0.08, 0.0), (0.05, 0.12), (0.085, 0.38), (0.045, 0.62), (0.08, 0.7), (0.0, 0.72)], loc=G(-4.2 + k * 0.35, BY + 0.08, MZ + 5.6), material=GOLD, segments=10))
    for side in (-1, 1):
        for k in range(14):
            p.append(lathe(f'bals{side}{k}', [(0.0, 0.0), (0.08, 0.0), (0.05, 0.12), (0.085, 0.38), (0.045, 0.62), (0.08, 0.7), (0.0, 0.72)], loc=G(side * 4.3, BY + 0.08, MZ + 0.6 + k * 0.36), material=GOLD, segments=10))
    p.append(gbox('balrail', (9.0, 0.14, 0.3), (0, BY + 0.86, MZ + 5.6), GOLD, bevel=0.02))
    p.append(gbox('balplinth', (9.0, 0.12, 0.3), (0, BY + 0.06, MZ + 5.6), WHITE))
    for side in (-1, 1):
        p.append(gbox(f'balrails{side}', (0.3, 0.14, 5.2), (side * 4.3, BY + 0.86, MZ + 3.0), GOLD))
    p.append(gbox('fdoor', (4.0, 5.6, 0.08), (0, BY + 2.8, MZ + 0.04), 'flat:#3a0a12:0.5'))
    p.append(gbox('fdframe', (4.6, 0.35, 0.3), (0, BY + 5.75, MZ + 0.15), GOLD))
    for sx in (-1, 1):
        p.append(gbox(f'fdj{sx}', (0.3, 5.9, 0.3), (sx * 2.15, BY + 2.95, MZ + 0.15), GOLD))
        cur = pleats(f'drape{sx}', 1.6, 5.4, (0, 0, 0), 'tex:velour_velvet:0.8:#8a0f22', axis='x', depth=0.09, gather=sx)
        cur.location = G(sx * 1.2, BY + 0.1, MZ + 0.35); p.append(cur)
        p.append(gbox(f'leaf{sx}', (0.05, 4.8, 1.0), (sx * 1.6, BY + 2.4, MZ + 0.85), 'glass'))
    # banners down the wings, a parapet with urns, the dome
    for x in (-24.5, -38.5, 24.5, 38.5):
        ban = pleats(f'mban{x}', 4.0, 17.0, (0, 0, 0), 'flat:#c8102e:0.6', axis='x', depth=0.08, cols=24, rows=4)
        ban.location = G(x, 27.5 - 17.0, MZ + 0.5); p.append(ban)
        p.append(cylinder(f'mbs{x}', 1.3, 0.05, loc=G(x, 22.5, MZ + 0.62), material=GOLD, rot=(math.pi / 2, 0, 0), verts=28))
        p.append(gbox(f'mbr{x}', (4.4, 0.25, 0.25), (x, 27.6, MZ + 0.5), GOLD))
    p.append(gbox('cornice', (111, 1.0, 1.6), (0, 29.6, MZ + 0.3), WHITE))
    p.append(gbox('corng', (111, 0.15, 1.7), (0, 30.15, MZ + 0.3), GOLD))
    p.append(gbox('mpar', (110, 1.2, 0.4), (0, 30.8, MZ + 0.2), WHITE))
    for i in range(-7, 8):
        if abs(i * 7) < 19: continue
        p.append(lathe(f'murn{i}', [(0.0, 0.0), (0.4, 0.0), (0.22, 0.25), (0.55, 0.8), (0.45, 1.3), (0.55, 1.4), (0.0, 1.4)], loc=G(i * 7, 31.4, MZ + 0.2), material=GOLD, segments=12))
    p.append(cylinder('drum', 11, 8, loc=G(0, 34, MZ - 16), material=BODY, verts=40))
    for k in range(20):
        a = k / 20 * math.tau
        p.append(cylinder(f'dcol{k}', 0.5, 7, loc=G(math.cos(a) * 11.4, 34, MZ - 16 + math.sin(a) * 11.4), material=WHITE, verts=10))
    p.append(gbox('drumring', (0.1, 0.1, 0.1), (0, 38.2, MZ - 16), GOLD))
    p.append(lathe('dome', [(0.0, 0.0), (12.0, 0.0), (11.5, 3.0), (9.5, 7.0), (6.0, 10.5), (2.0, 12.3), (0.0, 12.6)], loc=G(0, 38, MZ - 16), material=GOLD, segments=40))
    p.append(lathe('lantern', [(0.0, 0.0), (1.6, 0.0), (1.4, 3.0), (1.8, 3.2), (0.0, 6.5)], loc=G(0, 50.3, MZ - 16), material=GOLD, segments=16))
    finish(p, ao=False)
    export('city_circle', p)


def place_setting(p, name, x, z, ry):
    """One cover: a gold charger, a white plate with a gold rim, folded napkin, knife and fork, a goblet."""
    ca, sa = math.cos(ry), math.sin(ry)
    def at(dx, dz):  # offsets in the diner's frame (dz toward the diner)
        return x + dx * ca + dz * sa, z - dx * sa + dz * ca
    TOP = 0.79
    p.append(cylinder(name + 'ch', 0.16, 0.008, loc=G(x, TOP + 0.004, z), material=GOLD, verts=28))
    p.append(lathe(name + 'pl', [(0.0, 0.012), (0.135, 0.02), (0.12, 0.012), (0.08, 0.0), (0.0, 0.0)], loc=G(x, TOP + 0.008, z), material='flat:#ffffff:0.12', segments=28))
    p.append(tube(name + 'rim', [G(x + math.cos(a / 24 * math.tau) * 0.126, TOP + 0.0275, z + math.sin(a / 24 * math.tau) * 0.126) for a in range(25)], 0.004, GOLD, segs=4))
    for side, mat in ((-1, CHROME), (1, CHROME)):
        cx, cz = at(side * 0.21, 0.0)
        b = gbox(name + f'cut{side}', (0.018, 0.006, 0.2), (cx, TOP + 0.004, cz), mat)
        b.rotation_euler = (0, 0, ry); p.append(b)
    nx, nz = at(-0.3, 0.02)
    n = gbox(name + 'nap', (0.1, 0.02, 0.16), (nx, TOP + 0.01, nz), 'flat:#ffd1e3:0.9', bevel=0.008)
    n.rotation_euler = (0, 0, ry); p.append(n)
    gx, gz = at(0.2, -0.2)
    p.append(lathe(name + 'gob', [(0.0, 0.0), (0.035, 0.0), (0.01, 0.01), (0.007, 0.08), (0.035, 0.1), (0.04, 0.16), (0.0, 0.11)], loc=G(gx, TOP, gz), material='glass', segments=14))


def apartment():
    """The District 12 floor of the Training Center (14 x 9 m). Dressing sheet:
      glass wall (-z)  floor-to-ceiling over the city, gold mullions, sheer curtains gathered at the ends.
      lounge (left)    a rug, sofa and two armchairs facing the wall screen (where they'll watch the recaps), media
                       cabinet under it (furniture from the library, placed by the game).
      dining (right)   a long table under a white cloth laid for five: chargers, plates, cutlery, goblets, napkins;
                       a gold runner; the food sits on stands and platters (game). Chandelier above (game).
      back wall (+z)   the doorway to the bedroom corridor (three doors, one each and the mentor's); a sideboard
                       with art above it (game); the menu panel and the lift on the right wall.
    Origin at the room's centre, floor y=0."""
    reset()
    p = []
    W, D, H = 14.0, 9.0, 3.6
    PEARL = 'flat:#f6eef4:0.4'
    p.append(gbox('floor', (W, 0.05, D), (0, -0.025, 0), 'tex:marble_01:2.0:#fff4fa'))
    for (nm, size, loc) in (('in1', (W - 0.8, 0.004, 0.06), (0, 0.002, -D / 2 + 0.4)), ('in2', (W - 0.8, 0.004, 0.06), (0, 0.002, D / 2 - 0.4)),
                            ('in3', (0.06, 0.004, D - 0.8), (-W / 2 + 0.4, 0.002, 0)), ('in4', (0.06, 0.004, D - 0.8), (W / 2 - 0.4, 0.002, 0))):
        p.append(gbox(nm, size, loc, GOLD))
    p.append(gbox('ceil', (W + 0.4, 0.1, D + 0.4), (0, H + 0.05, 0), WHITE))
    # coffered ceiling: beams on a 2 m grid, a hidden cove of light inside each coffer's edge
    for k in range(1, 7):
        x = -W / 2 + k * 2.0
        p.append(gbox(f'bx{k}', (0.22, 0.2, D), (x, H - 0.1, 0), WHITE))
    for k in range(1, 4):
        z = -D / 2 + k * 2.25
        p.append(gbox(f'bz{k}', (W, 0.2, 0.22), (0, H - 0.1, z), WHITE))
    for k in range(7):
        x = -W / 2 + 1.0 + k * 2.0
        p.append(gbox(f'cvx{k}', (1.4, 0.015, 0.04), (x, H - 0.21, -D / 2 + 0.25), 'glow'))
    # the glass wall: panes between slim gold mullions; sheers gathered at both ends
    for k in range(8):
        x = -W / 2 + (k + 0.5) * W / 8
        p.append(gbox(f'pane{k}', (W / 8 - 0.08, H, 0.02), (x, H / 2, -D / 2), 'glass'))
        p.append(gbox(f'mull{k}', (0.06, H, 0.12), (-W / 2 + k * W / 8, H / 2, -D / 2), GOLD))
    p.append(gbox('mullend', (0.06, H, 0.12), (W / 2, H / 2, -D / 2), GOLD))
    p.append(gbox('transom', (W, 0.08, 0.12), (0, 0.04, -D / 2), GOLD))
    p.append(gbox('track', (W, 0.06, 0.1), (0, H - 0.05, -D / 2 + 0.25), GOLD))
    for sx in (-1, 1):
        sh = pleats(f'sheer{sx}', 1.4, H - 0.12, (0, 0, 0), 'flat:#fff6fb:0.9', axis='x', depth=0.08, cols=30, rows=4)
        sh.location = G(sx * (W / 2 - 0.8), 0.02, -D / 2 + 0.3); p.append(sh)
    # walls: pearl lacquer with joinery; the bedroom doorway in the back wall, the lift in the right
    p.append(gbox('wl', (0.2, H, D), (-W / 2 - 0.1, H / 2, 0), PEARL))
    # right wall, with the lift's doorway through it (z 0.5..2.5, 2.5 high)
    p.append(gbox('wr1', (0.2, H, D / 2 + 0.5), (W / 2 + 0.1, H / 2, (-D / 2 + 0.5) / 2), PEARL))
    p.append(gbox('wr2', (0.2, H, D / 2 - 2.5), (W / 2 + 0.1, H / 2, (2.5 + D / 2) / 2), PEARL))
    p.append(gbox('wr3', (0.2, H - 2.5, 2.0), (W / 2 + 0.1, 2.5 + (H - 2.5) / 2, 1.5), PEARL))
    p.append(gbox('wb1', (W / 2 - 0.8, H, 0.2), (-W / 4 - 0.4, H / 2, D / 2 + 0.1), PEARL))
    p.append(gbox('wb2', (W / 2 - 0.8, H, 0.2), (W / 4 + 0.4, H / 2, D / 2 + 0.1), PEARL))
    p.append(gbox('wblint', (1.6, H - 2.5, 0.2), (0, 2.5 + (H - 2.5) / 2, D / 2 + 0.1), PEARL))
    for side in (-1, 1):
        p.append(gbox(f'dcas{side}', (0.1, 2.6, 0.3), (side * 0.85, 1.3, D / 2), TRIM, bevel=0.01))
    p.append(gbox('dcast', (1.8, 0.12, 0.3), (0, 2.56, D / 2), TRIM, bevel=0.01))
    joinery(p, 'jl', 'z', -W / 2, 1, [(-D / 2, D / 2, 'full')], H, TRIM, GOLD, dado=0.9)
    joinery(p, 'jr', 'z', W / 2, -1, [(-D / 2, 0.3, 'full'), (0.3, 2.7, 'none'), (2.7, D / 2, 'full')], H, TRIM, GOLD, dado=0.9)
    joinery(p, 'jb', 'x', D / 2, -1, [(-W / 2, -0.9, 'full'), (-0.9, 0.9, 'none'), (0.9, W / 2, 'full')], H, TRIM, GOLD, dado=0.9)
    for nm, axis, fixed, inward, a0, a1 in (('cl', 'z', -W / 2, 1, -D / 2, D / 2), ('cr', 'z', W / 2, -1, -D / 2, D / 2), ('cb', 'x', D / 2, -1, -W / 2, W / 2)):
        cornice(p, nm, axis, fixed, inward, a0, a1, H, TRIM)
    # the lift: gold doors in a stone frame, a call panel
    for jz in (0.4, 2.6):  # a marble surround: two jambs and a head round the opening
        p.append(gbox(f'liftjamb{jz}', (0.14, 2.9, 0.2), (W / 2 - 0.05, 1.45, jz), 'tex:marble_01:1.0:#ffffff', bevel=0.02))
    p.append(gbox('lifthead', (0.14, 0.4, 2.4), (W / 2 - 0.05, 2.7, 1.5), 'tex:marble_01:1.0:#ffffff', bevel=0.02))
    # the two door leaves slide apart (the game opens them): separate objects, origin at each leaf's centre
    for k, dz in enumerate((-0.49, 0.49)):
        leaf = gbox('lift_l' if k == 0 else 'lift_r', (0.055, 2.52, 1.002), (W / 2 - 0.1, 1.25, 1.5 + dz), GOLD, bevel=0.01)
        leaf['separate'] = True; p.append(leaf)
    # the car behind them: mirror-backed, gold rail, a glowing ceiling, the floor numbers above the door inside
    LX0, LX1, LZ0, LZ1, LH = W / 2 + 0.02, W / 2 + 1.9, 0.4, 2.6, 2.65
    p.append(gbox('carfloor', (LX1 - LX0, 0.05, LZ1 - LZ0), ((LX0 + LX1) / 2, -0.025, 1.5), 'tex:marble_01:1.0:#2a2226'))
    p.append(gbox('carceil', (LX1 - LX0, 0.06, LZ1 - LZ0), ((LX0 + LX1) / 2, LH, 1.5), 'glow'))
    p.append(gbox('carback', (0.05, LH, LZ1 - LZ0), (LX1, LH / 2, 1.5), 'flat:#d9dde2:0.05'))
    for sz, z in ((-1, LZ0), (1, LZ1)):
        p.append(gbox(f'carside{sz}', (LX1 - LX0, LH, 0.05), ((LX0 + LX1) / 2, LH / 2, z), 'flat:#e7d2a0:0.25'))
        p.append(gbox(f'carrail{sz}', (LX1 - LX0 - 0.3, 0.04, 0.04), ((LX0 + LX1) / 2, 0.95, z - sz * 0.07), GOLD))
    # outside the glass: the tower's stone ledge, then nothing until the street far below
    p.append(gbox('ledge', (W + 1.2, 0.25, 1.4), (0, -0.2, -D / 2 - 0.75), 'tex:marble_01:2.0:#f2ece6'))
    p.append(gbox('ledgelip', (W + 1.2, 0.3, 0.12), (0, 0.05, -D / 2 - 1.42), 'tex:marble_01:2.0:#f2ece6'))
    p.append(gbox('liftsign', (0.05, 0.2, 0.7), (W / 2 - 0.08, 2.75, 1.5), 'glow'))
    p.append(gbox('callpanel', (0.03, 0.3, 0.12), (W / 2 - 0.02, 1.2, 2.9), GOLD))
    # the menu panel: a lit screen on the right wall (the game draws the menu on it)
    p.append(gbox('menubez', (0.05, 1.0, 0.7), (W / 2 - 0.025, 1.45, -0.9), 'flat:#121214:0.25', bevel=0.01))
    # the wall screen over the lounge (the game puts a picture in it)
    p.append(gbox('tvbez', (0.06, 1.55, 2.7), (-W / 2 + 0.03, 1.75, -0.9), 'flat:#121214:0.25', bevel=0.012))
    # the dining table: a white cloth falling to a hem, a gold runner, five covers, stands for the food
    TX, TZ = 3.8, -0.6
    p.append(gbox('cloth', (1.3, 0.03, 3.5), (TX, 0.775, TZ), 'flat:#fffafc:0.85', bevel=0.01))
    for side in (-1, 1):
        p.append(gbox(f'hem{side}', (0.015, 0.3, 3.5), (TX + side * 0.655, 0.635, TZ), 'flat:#fffafc:0.85'))
        p.append(gbox(f'hemz{side}', (1.3, 0.3, 0.015), (TX, 0.635, TZ + side * 1.755), 'flat:#fffafc:0.85'))
    p.append(gbox('runner', (0.36, 0.004, 3.5), (TX, 0.792, TZ), 'tex:quatrefoil_jacquard_fabric:0.4:#e2b24c'))
    for (dx, dz) in ((-0.55, -1.6), (0.55, -1.6), (-0.55, 1.6), (0.55, 1.6)):
        p.append(cylinder(f'leg{dx}{dz}', 0.04, 0.5, loc=G(TX + dx, 0.25, TZ + dz), material=GOLD, verts=12))
    for k, (dx, dz, ry) in enumerate(((-0.38, -0.9, -math.pi / 2), (0.38, -0.9, math.pi / 2), (-0.38, 0.4, -math.pi / 2), (0.38, 0.4, math.pi / 2), (0.0, 1.45, 0.0))):
        place_setting(p, f'ps{k}', TX + dx, TZ + dz, ry)
    for k, dz in enumerate((-1.25, 0.95)):  # two-tier stands for the food
        p.append(lathe(f'stand{k}', [(0.0, 0.0), (0.09, 0.0), (0.03, 0.03), (0.02, 0.16), (0.2, 0.17), (0.2, 0.185), (0.02, 0.19), (0.015, 0.36), (0.13, 0.37), (0.13, 0.385), (0.01, 0.39), (0.0, 0.45)], loc=G(TX, 0.79, TZ + dz), material=GOLD, segments=24))
    p.append(lathe('platter', [(0.0, 0.0), (0.2, 0.005), (0.24, 0.03), (0.0, 0.01)], loc=G(TX, 0.792, TZ - 0.25), material=GOLD, segments=24))
    # a plinth for a sculpture between the zones, by the glass
    p.append(gbox('plinth', (0.6, 0.9, 0.6), (-0.6, 0.45, -3.3), 'tex:marble_01:1.0:#ffffff', bevel=0.01))
    # the bedroom corridor beyond the doorway: lit, three closed doors
    CZ0, CZ1 = D / 2 + 0.2, D / 2 + 2.2
    p.append(gbox('cfloor', (9, 0.05, CZ1 - D / 2), (0, -0.025, (D / 2 + CZ1) / 2), 'tex:marble_01:2.0:#fff4fa'))  # runs under the doorway: no gap at the threshold
    p.append(gbox('cceil', (9, 0.1, 2.0), (0, 2.85, (CZ0 + CZ1) / 2), WHITE))
    p.append(gbox('cback', (9, 2.9, 0.15), (0, 1.45, CZ1 + 0.075), PEARL))
    for sx in (-1, 1):
        p.append(gbox(f'cend{sx}', (0.15, 2.9, 2.0), (sx * 4.5, 1.45, (CZ0 + CZ1) / 2), PEARL))
    for k, x in enumerate((-2.6, 0.0, 2.6)):
        p.append(gbox(f'cdoor{k}', (0.95, 2.2, 0.05), (x, 1.1, CZ1 - 0.02), 'tex:black_walnut_veneer_02:0.7:#955c45', bevel=0.008))
        for y0, y1 in ((0.25, 1.0), (1.2, 2.0)):
            p.append(gbox(f'cdp{k}{y0}', (0.7, y1 - y0, 0.012), (x, (y0 + y1) / 2, CZ1 - 0.05), 'tex:black_walnut_veneer_02:0.5:#724535', bevel=0.01))
        p.append(cylinder(f'cknob{k}', 0.025, 0.06, loc=G(x + 0.38, 1.0, CZ1 - 0.07), material=GOLD, rot=(math.pi / 2, 0, 0), verts=12))
        p.append(gbox(f'cl{k}', (0.4, 0.02, 0.4), (x, 2.79, (CZ0 + CZ1) / 2), 'glow'))
    strip(p, 'csk', 'x', CZ1, -1, -4.5, 4.5, 0.07, 0.14, 0.022, TRIM)
    strip(p, 'cdr', 'x', CZ1, -1, -4.5, 4.5, 0.9, 0.05, 0.03, GOLD)
    finish(p, ao=False)
    export('tc_apartment', p)


def plume():
    """A tall dyed plume for a horse's headstall."""
    reset()
    p = [lathe('quill', [(0.0, 0.0), (0.03, 0.0), (0.09, 0.15), (0.1, 0.35), (0.06, 0.55), (0.0, 0.7)], material='flat:#ffffff:0.6', segments=14)]
    finish(p, ao=False)
    export('plume', p)


def planters():
    """Capitol planters for the library plants: a tall glossy white cylinder with a gold band, a low gold bowl.
    Soil sits 3 cm below the rim; the plant's root goes at the soil (top - 0.03)."""
    for name, prof, soil, body in (
            ('planter_tall', [(0.0, 0.0), (0.19, 0.0), (0.2, 0.02), (0.24, 0.5), (0.25, 0.52), (0.225, 0.52), (0.21, 0.49), (0.0, 0.49)], (0.215, 0.49), 'flat:#fbf7f2:0.12'),
            ('planter_bowl', [(0.0, 0.0), (0.12, 0.0), (0.13, 0.04), (0.25, 0.1), (0.31, 0.22), (0.32, 0.25), (0.295, 0.25), (0.0, 0.22)], (0.3, 0.22), GOLD)):
        reset()
        p = [lathe(name, prof, material=body, segments=32)]
        p.append(cylinder('soil', soil[0], 0.01, loc=(0, 0, soil[1] - 0.005), material='flat:#2a1d15:0.95', verts=24))
        if name == 'planter_tall':
            p.append(cylinder('band', 0.236, 0.04, loc=(0, 0, 0.44), material=GOLD, verts=32))
        finish(p, ao=False)
        export(name, p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (remake_room, chariot, avenue, apartment, plume, planters, grandstand)}
    for v in 'abcd': todo['townhouse_' + v] = (lambda v=v: townhouse(v))
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
