"""
The Training Center gym (Chapter IV, and the combat test room) and its equipment. Run:
  blender-venv/bin/python tools/blender/training.py [name ...]
Authored in game coordinates through G() (x right, y up, z toward the entrance). The game's collision for every
station is laid out in src/story/sandbox.js from the same numbers (HALL below).

Dressing sheet (every object is what a real training gym would have, where it would be):
  floor      dark rubber matting, a painted lane for each range, a raised sparring ring in the middle.
  north      the Gamemakers' balcony, 5 m up behind glass: a long table, chairs, a lit back wall. They watch from there.
  west       the throwing range (knives, spears: boards at 10 m) and the archery range (straw butts at 12 and 20 m),
             each with a shooting line and a rack of weapons beside it.
  centre     the sparring ring with padded posts; training dummies beside it; a rack of knives.
  east       the climbing tower (1 m blocks rising to 5 m) and a training tree (branch to branch to a lookout), the
             obstacle lane (a low wall to vault, a bar to slide under, a gap to jump), crash mats under everything high.
  south      the entrance from the lifts, benches, water.
  south      a camouflage bed of long grass and shrubs to hide in, by the entrance.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from lib import reset, box, cylinder, lathe, finish, export, obj_from_bm
from d12_props import tube
from d12_buildings import pleats
from train import G, gbox, blob

W, D, H = 44.0, 30.0, 9.0
CONCRETE = 'tex:brushed_concrete:3.0:#c9c6c2'
PANEL = 'flat:#e9e6e2:0.5'
DARK = 'flat:#26282c:0.7'
RUBBER = 'flat:#2e3034:0.95'
RED = 'flat:#b3262e:0.5'
GOLD = 'flat:#e2b24c:0.25'
STEEL = 'flat:#9aa0a6:0.3'
WOOD = 'tex:old_planks_02:1.2:#b08a62'
PAD = 'flat:#2f4f7a:0.8'
STRAW = 'flat:#d8bf7a:0.95'
WHITE = 'flat:#fbf7f2:0.3'


# ── equipment (separate, small assets: the game places and instances them) ──────────────────────────────────
def knife():
    """A fighting knife: the blade points along +y (Blender) = -z (game), handle behind. Origin at the grip."""
    reset(); p = []
    blade = box('blade', (0.03, 0.21, 0.004), loc=(0, 0.14, 0), material='flat:#c9ced4:0.15')
    for v in blade.data.vertices:  # taper to a point
        if v.co.y > 0.07: v.co.x *= 0.12
    p.append(blade)
    p.append(box('guard', (0.07, 0.014, 0.018), loc=(0, 0.03, 0), material=STEEL))
    p.append(cylinder('grip', 0.014, 0.11, loc=(0, -0.025, 0), material='flat:#2a1d15:0.7', rot=(math.pi / 2, 0, 0), verts=10))
    p.append(cylinder('pommel', 0.017, 0.015, loc=(0, -0.085, 0), material=STEEL, rot=(math.pi / 2, 0, 0), verts=10))
    finish(p, ao=False); export('knife', p)


def spear():
    """A training spear, 1.9 m: ash shaft, steel leaf head toward +y (Blender) = -z (game). Origin at the grip, 0.8 m back."""
    reset(); p = []
    p.append(cylinder('shaft', 0.016, 1.75, loc=(0, 0.1, 0), material='tex:old_planks_02:0.6:#c9a479', rot=(math.pi / 2, 0, 0), verts=10))
    head = lathe('head', [(0.0, 0.0), (0.012, 0.0), (0.03, 0.06), (0.022, 0.16), (0.0, 0.24)], loc=(0, 0.97, 0), material='flat:#c9ced4:0.15', segments=4)
    head.rotation_euler = (-math.pi / 2, 0, 0); head.scale = (1, 0.25, 1); p.append(head)
    p.append(cylinder('ferrule', 0.02, 0.06, loc=(0, 0.96, 0), material=STEEL, rot=(math.pi / 2, 0, 0), verts=10))
    p.append(cylinder('wrap', 0.019, 0.25, loc=(0, 0.0, 0), material='flat:#3a2a20:0.8', rot=(math.pi / 2, 0, 0), verts=10))
    finish(p, ao=False); export('spear', p)


def bow():
    """A recurve bow in the YZ plane (game: limbs up/down, string toward the archer). Origin at the grip."""
    reset(); p = []
    pts = []
    for i in range(21):
        t = -1 + i / 10
        y = t * 0.68
        z = 0.12 * (1 - t * t) - 0.05 * (abs(t) ** 6) * 1.5
        pts.append((0, z, y))
    p.append(tube('limb', pts, 0.013, 'tex:black_walnut_veneer_02:0.4:#6a4a30', segs=6))
    p.append(cylinder('grip', 0.02, 0.12, loc=(0, 0.12, 0), material='flat:#2a1d15:0.7', verts=10))
    p.append(tube('string', [pts[0], pts[-1]], 0.002, 'flat:#e8e2d0:0.6', segs=4))
    finish(p, ao=False); export('bow', p)


def arrow():
    """A 75 cm arrow pointing along +y (Blender) = -z (game). Origin at the nock."""
    reset(); p = []
    p.append(cylinder('shaft', 0.004, 0.72, loc=(0, 0.36, 0), material='flat:#c9a479:0.7', rot=(math.pi / 2, 0, 0), verts=6))
    p.append(lathe('tip', [(0.0, 0.0), (0.007, 0.0), (0.0, 0.035)], loc=(0, 0.72, 0), material=STEEL, segments=6))
    p[-1].rotation_euler = (-math.pi / 2, 0, 0)
    for k in range(3):
        a = k / 3 * math.tau
        f = box(f'fl{k}', (0.002, 0.09, 0.022), loc=(math.cos(a) * 0.012, 0.07, math.sin(a) * 0.012), material=RED if k == 0 else WHITE)
        f.rotation_euler = (0, a, 0); p.append(f)
    finish(p, ao=False); export('arrow', p)


def dummy():
    """A training dummy: a padded torso and head on a sprung post in a weighted base."""
    reset(); p = []
    p.append(lathe('base', [(0.0, 0.0), (0.32, 0.0), (0.32, 0.12), (0.12, 0.2), (0.0, 0.2)], loc=G(0, 0, 0), material=DARK, segments=24))
    p.append(cylinder('post', 0.04, 0.8, loc=G(0, 0.6, 0), material=STEEL, verts=10))
    p.append(lathe('torso', [(0.0, 0.0), (0.17, 0.0), (0.21, 0.15), (0.22, 0.45), (0.19, 0.58), (0.0, 0.6)], loc=G(0, 0.95, 0), material='tex:leather_white:0.6:#b08a62', segments=18))
    p.append(blob('head', 0.13, (0, 1.72, 0), 'tex:leather_white:0.6:#b08a62', seed=2, rough=0.03, squash=(1, 1, 1.15)))
    p.append(cylinder('neck', 0.06, 0.12, loc=G(0, 1.58, 0), material=STEEL, verts=10))
    for y in (1.1, 1.35):
        p.append(cylinder(f'band{y}', 0.222, 0.04, loc=G(0, y, 0), material=RED, verts=18))
    finish(p, ao=False); export('dummy', p)


def target_board():
    """A throwing board: end-grain rounds on a frame, painted rings. Facing +z, centre at 1.4 m."""
    reset(); p = []
    p.append(cylinder('board', 0.45, 0.12, loc=G(0, 1.4, 0), material='tex:old_planks_02:0.6:#c9a479', rot=(math.pi / 2, 0, 0), verts=32))
    for k, (r, c) in enumerate(((0.36, 'flat:#f4efe6:0.8'), (0.26, RED), (0.16, 'flat:#f4efe6:0.8'), (0.07, RED))):
        p.append(cylinder(f'ring{k}', r, 0.005, loc=G(0, 1.4, 0.062 + k * 0.002), material=c, rot=(math.pi / 2, 0, 0), verts=32))
    for sx in (-1, 1):
        l = gbox(f'leg{sx}', (0.07, 2.0, 0.07), (sx * 0.38, 0.95, -0.2), WOOD); l.rotation_euler = (0.18, 0, 0); p.append(l)
    p.append(gbox('foot', (1.0, 0.06, 0.5), (0, 0.03, -0.3), WOOD))
    finish(p, ao=False); export('target_board', p)


def archery_butt():
    """A straw boss on a tripod with a printed face. Facing +z, centre at 1.25 m."""
    reset(); p = []
    p.append(cylinder('boss', 0.6, 0.35, loc=G(0, 1.25, 0), material=STRAW, rot=(math.pi / 2, 0, 0), verts=32))
    for k, (r, c) in enumerate(((0.5, 'flat:#f4efe6:0.8'), (0.4, 'flat:#1a1a1c:0.8'), (0.3, 'flat:#2a6fd0:0.8'), (0.2, RED), (0.1, 'flat:#ffd34a:0.7'))):
        p.append(cylinder(f'face{k}', r, 0.004, loc=G(0, 1.25, 0.177 + k * 0.002), material=c, rot=(math.pi / 2, 0, 0), verts=32))
    for a in (-0.5, 0.5):
        l = gbox(f'tri{a}', (0.06, 2.0, 0.06), (math.sin(a) * 0.45, 0.95, -0.25), WOOD); l.rotation_euler = (0.28, 0, -a * 0.6); p.append(l)
    l = gbox('triback', (0.06, 2.0, 0.06), (0, 0.85, -0.65), WOOD); l.rotation_euler = (-0.5, 0, 0); p.append(l)
    finish(p, ao=False); export('archery_butt', p)


def weapon_rack(kind='knife'):
    """A steel rack. kind: knife (a row of knives on pegs), spear (spears standing), bow (bows hung, a quiver)."""
    reset(); p = []
    for sx in (-1, 1):
        p.append(gbox(f'up{sx}', (0.05, 1.6, 0.05), (sx * 0.7, 0.8, 0), STEEL))
        p.append(gbox(f'ft{sx}', (0.06, 0.04, 0.5), (sx * 0.7, 0.02, 0), STEEL))
    for y in (0.5, 1.2, 1.55):
        p.append(gbox(f'rail{y}', (1.45, 0.04, 0.05), (0, y, 0), STEEL))
    if kind == 'knife':
        for k in range(7):
            x = -0.54 + k * 0.18
            p.append(gbox(f'kb{k}', (0.03, 0.21, 0.004), (x, 1.32, 0.05), 'flat:#c9ced4:0.15'))
            p.append(cylinder(f'kh{k}', 0.014, 0.11, loc=G(x, 1.48, 0.05), material='flat:#2a1d15:0.7', verts=8))
    elif kind == 'spear':
        for k in range(5):
            x = -0.5 + k * 0.25
            p.append(cylinder(f'sh{k}', 0.016, 1.9, loc=G(x, 0.98, 0.08), material='tex:old_planks_02:0.6:#c9a479', verts=8))
            p.append(lathe(f'sp{k}', [(0.0, 0.0), (0.03, 0.05), (0.022, 0.15), (0.0, 0.22)], loc=G(x, 1.93, 0.08), material='flat:#c9ced4:0.15', segments=4))
    else:
        for k in range(3):
            x = -0.45 + k * 0.45
            pts = [G(x, 0.55 + i / 20 * 1.0, 0.06 + 0.1 * (1 - ((i - 10) / 10) ** 2)) for i in range(21)]
            p.append(tube(f'bow{k}', pts, 0.012, 'tex:black_walnut_veneer_02:0.4:#6a4a30', segs=6))
            p.append(tube(f'bs{k}', [pts[0], pts[-1]], 0.002, 'flat:#e8e2d0:0.6', segs=4))
        p.append(cylinder('quiver', 0.07, 0.55, loc=G(0.62, 0.9, 0.12), material='tex:leather_white:0.6:#6a4a30', verts=12))
        for k in range(6):
            p.append(cylinder(f'qa{k}', 0.004, 0.25, loc=G(0.6 + (k % 3 - 1) * 0.025, 1.28, 0.1 + (k // 3) * 0.03), material=RED if k % 2 else WHITE, verts=5))
    finish(p, ao=False); export('rack_' + kind, p)


def training_tree():
    """A climbing tree for the gym: a trunk and six thick branches, each a step of 1 m up a spiral to a lookout at 6 m.
    The game puts a walkable floor on each branch end (BRANCHES below, mirrored in sandbox.js)."""
    reset(); p = []
    BARK = 'tex:rough_wood:1.0:#6a5644'
    p.append(lathe('trunk', [(0.0, 0.0), (0.7, 0.0), (0.45, 0.4), (0.36, 2.0), (0.3, 5.0), (0.24, 6.9), (0.0, 6.92)], loc=G(0, 0, 0), material=BARK, segments=14))
    for k in range(6):
        a = k * 1.05 + 0.3
        y = 1.0 + k
        ex, ez = math.cos(a) * 1.1, math.sin(a) * 1.1
        p.append(tube(f'br{k}', [G(math.cos(a) * 0.2, y - 0.25, math.sin(a) * 0.2), G(ex * 0.6, y - 0.12, ez * 0.6), G(ex, y - 0.1, ez)], 0.16, BARK, segs=8))
        p.append(cylinder(f'pad{k}', 0.42, 0.1, loc=G(ex, y - 0.05, ez), material=BARK, verts=12))
    p.append(cylinder('lookout', 0.95, 0.12, loc=G(0, 6.95, 0), material=WOOD, verts=20))
    # foliage is library shrubs placed by the game at each branch tip (sandbox.js)
    finish(p, ao=False); export('training_tree', p)


# ── the hall ────────────────────────────────────────────────────────────────────────────────────────────────
def training_hall():
    """The gym itself (44 x 30 x 9 m), with every fixed station. Movable equipment is placed by the game."""
    reset(); p = []
    rnd = random.Random(5)
    p.append(gbox('floor', (W, 0.05, D), (0, -0.025, 0), RUBBER))
    p.append(gbox('ceil', (W, 0.2, D), (0, H + 0.1, 0), DARK))
    # walls: concrete with white panels and a red stripe at 1.2 m; the south wall opens to the lifts
    for (nm, size, loc) in (('wn', (W, H, 0.3), (0, H / 2, -D / 2 - 0.15)), ('ww', (0.3, H, D), (-W / 2 - 0.15, H / 2, 0)), ('we', (0.3, H, D), (W / 2 + 0.15, H / 2, 0)),
                            ('ws1', (W / 2 - 2, H, 0.3), (-W / 4 - 1, H / 2, D / 2 + 0.15)), ('ws2', (W / 2 - 2, H, 0.3), (W / 4 + 1, H / 2, D / 2 + 0.15)), ('wsl', (4, H - 3.2, 0.3), (0, 3.2 + (H - 3.2) / 2, D / 2 + 0.15))):
        p.append(gbox(nm, size, loc, CONCRETE))
    for k in range(11):
        x = -W / 2 + 2 + k * 4
        for (nm, size, loc) in (('pn', (3.6, 3.0, 0.04), (x, 3.3, -D / 2 + 0.02)),):
            if abs(x) > 11: p.append(gbox(f'{nm}{k}', size, loc, PANEL))
    for (nm, size, loc) in (('sn', (W, 0.15, 0.03), (0, 1.2, -D / 2 + 0.02)), ('sw', (0.03, 0.15, D), (-W / 2 + 0.02, 1.2, 0)), ('se', (0.03, 0.15, D), (W / 2 - 0.02, 1.2, 0)),
                            ('ss1', (W / 2 - 2, 0.15, 0.03), (-W / 4 - 1, 1.2, D / 2 - 0.02)), ('ss2', (W / 2 - 2, 0.15, 0.03), (W / 4 + 1, 1.2, D / 2 - 0.02))):
        p.append(gbox(nm, size, loc, RED))
    # ceiling: steel trusses and long light fittings
    for k in range(7):
        x = -W / 2 + 4 + k * 6
        p.append(gbox(f'truss{k}', (0.3, 0.6, D), (x, H - 0.4, 0), STEEL))
        for z in (-9, -3, 3, 9):
            p.append(gbox(f'lt{k}{z}', (0.35, 0.08, 2.6), (x + 1.6, H - 0.9, z), 'glow'))
            p.append(gbox(f'lh{k}{z}', (0.45, 0.06, 2.7), (x + 1.6, H - 0.84, z), DARK))
    # the Gamemakers' balcony on the north wall, 5 m up, glass front, a long table
    BY, BD = 5.0, 3.2
    p.append(gbox('bslab', (22, 0.4, BD), (0, BY - 0.2, -D / 2 + BD / 2), CONCRETE))
    p.append(gbox('bfascia', (22, 0.6, 0.1), (0, BY - 0.3, -D / 2 + BD + 0.05), RED))
    p.append(gbox('bglass', (22, 1.1, 0.03), (0, BY + 0.55, -D / 2 + BD), 'glass'))
    p.append(gbox('brail', (22, 0.06, 0.08), (0, BY + 1.12, -D / 2 + BD), GOLD))
    p.append(gbox('bback', (22, 3.0, 0.05), (0, BY + 1.5, -D / 2 + 0.03), 'flat:#3a1018:0.6'))
    for k in range(9):
        p.append(gbox(f'bbl{k}', (0.06, 2.6, 0.04), (-10 + k * 2.5, BY + 1.5, -D / 2 + 0.07), GOLD))
    p.append(gbox('btable', (12, 0.06, 0.9), (0, BY + 0.75, -D / 2 + 1.5), 'flat:#fbf7f2:0.4'))
    p.append(gbox('btablecloth', (12, 0.5, 0.92), (0, BY + 0.5, -D / 2 + 1.5), 'flat:#fbf7f2:0.85'))
    for k in range(10):
        x = -5.4 + k * 1.2
        p.append(lathe(f'bgl{k}', [(0.0, 0.0), (0.035, 0.0), (0.01, 0.01), (0.008, 0.09), (0.04, 0.12), (0.0, 0.12)], loc=G(x + 0.3, BY + 0.78, -D / 2 + 1.7), material='glass', segments=10))
    p.append(lathe('roast', [(0.0, 0.0), (0.3, 0.0), (0.32, 0.05), (0.0, 0.06)], loc=G(0, BY + 0.78, -D / 2 + 1.5), material=GOLD, segments=24))
    p.append(blob('pig', 0.25, (0, BY + 0.95, -D / 2 + 1.5), 'flat:#b06a3a:0.4', seed=4, squash=(1.6, 0.8, 1)))
    for sx in (-1, 1):  # stairs up to the balcony, behind a door: the stair is enclosed, only its wall shows
        p.append(gbox(f'bst{sx}', (2.0, BY, 2.0), (sx * 12.0, BY / 2, -D / 2 + 1.0), CONCRETE))
        p.append(gbox(f'bdoor{sx}', (1.0, 2.2, 0.05), (sx * 12.0, BY + 1.1, -D / 2 + 2.02), 'flat:#3a1018:0.6'))

    # painted lanes: the throwing range and the archery range (west), the obstacle lane (east)
    for (nm, size, loc, c) in (('lane_throw', (4.0, 0.004, 14.0), (-11.0, 0.003, 0.0), 'flat:#3a3d44:0.95'), ('lane_arch', (6.0, 0.004, 24.0), (-18.0, 0.003, -1.0), 'flat:#3a3d44:0.95'),
                               ('lane_obst', (4.0, 0.004, 14.0), (14.0, 0.003, 6.5), 'flat:#3a3d44:0.95')):
        p.append(gbox(nm, size, loc, c))
    for (nm, x0, x1, z) in (('tl', -13.0, -9.0, 6.0), ('al', -21.0, -15.0, 9.0)):  # shooting lines
        p.append(gbox(nm, (x1 - x0, 0.006, 0.08), ((x0 + x1) / 2, 0.005, z), 'flat:#ffffff:0.6'))
    for z in (-4.0, 0.0, 4.0):
        p.append(gbox(f'tlm{z}', (4.0, 0.005, 0.03), (-11.0, 0.004, z), 'flat:#8a8f98:0.8'))
    # a back-net behind the ranges
    p.append(gbox('net', (14.0, 4.0, 0.02), (-15.0, 2.0, -13.8), 'flat:#1a1c20:0.9'))

    # the sparring ring: a raised mat with padded corner posts and ropes
    RS = 8.0
    p.append(gbox('ring', (RS, 0.12, RS), (0, 0.06, 0), PAD, bevel=0.03))
    p.append(gbox('ringline', (RS - 0.6, 0.004, 0.08), (0, 0.123, -RS / 2 + 0.3), 'flat:#ffffff:0.6'))
    p.append(gbox('ringline2', (RS - 0.6, 0.004, 0.08), (0, 0.123, RS / 2 - 0.3), 'flat:#ffffff:0.6'))
    p.append(cylinder('ringcircle', 1.2, 0.004, loc=G(0, 0.123, 0), material=RED, verts=40))
    p.append(cylinder('ringcircle2', 1.12, 0.006, loc=G(0, 0.124, 0), material=PAD, verts=40))
    for (sx, sz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        p.append(cylinder(f'rp{sx}{sz}', 0.12, 1.3, loc=G(sx * (RS / 2 - 0.1), 0.77, sz * (RS / 2 - 0.1)), material=RED, verts=12))
    for side in ('n', 's', 'w', 'e'):
        for y in (0.6, 1.0):
            if side in 'ns':
                z = (-1 if side == 'n' else 1) * (RS / 2 - 0.1)
                if side == 's': continue  # the south side is open: that's how you get in
                p.append(tube(f'rope{side}{y}', [G(-RS / 2 + 0.1, 0.12 + y, z), G(RS / 2 - 0.1, 0.12 + y, z)], 0.02, 'flat:#f4efe6:0.8', segs=6))
            else:
                x = (-1 if side == 'w' else 1) * (RS / 2 - 0.1)
                p.append(tube(f'rope{side}{y}', [G(x, 0.12 + y, -RS / 2 + 0.1), G(x, 0.12 + y, RS / 2 - 0.1)], 0.02, 'flat:#f4efe6:0.8', segs=6))

    # the climbing tower: five 1 m blocks rising east to west, capped with a railed top at 5 m
    for k in range(5):
        x0 = 20.5 - k * 1.4
        p.append(gbox(f'tw{k}', (1.4, 1.0 * (k + 1), 3.0), (x0, 0.5 * (k + 1), -10.0), 'flat:#4a6a8a:0.7' if k % 2 else 'flat:#3f5f7f:0.7', bevel=0.02))
        for hh in range(k + 1):
            for zz in (-0.9, 0.2, 1.0):
                p.append(blob(f'hold{k}{hh}{zz}', 0.06, (x0 + 0.71, 0.35 + hh + rnd.random() * 0.3, -10.0 + zz + rnd.random() * 0.2), ['flat:#ffd34a:0.6', 'flat:#ff4fa3:0.6', 'flat:#2ee6c4:0.6'][(k + hh) % 3], seed=k * 10 + hh, rough=0.3))
    p.append(tube('twrail', [G(14.85, 6.0, -11.45), G(14.85, 6.0, -8.55)], 0.03, GOLD))
    # crash mats under the tower and the tree
    p.append(gbox('mat1', (8.0, 0.25, 5.0), (17.4, 0.0, -6.0), PAD, bevel=0.05))
    p.append(gbox('mat2', (5.0, 0.25, 5.0), (18.0, 0.0, 1.5), PAD, bevel=0.05))

    # the obstacle lane (east, running north from the entrance): a wall to vault, a bar to slide under, a gap
    OX = 14.0
    p.append(gbox('ob_wall', (3.6, 0.9, 0.4), (OX, 0.45, 11.0), 'flat:#4a6a8a:0.7', bevel=0.03))
    p.append(gbox('ob_wallcap', (3.7, 0.04, 0.45), (OX, 0.92, 11.0), RED))
    for sx in (-1, 1):
        p.append(gbox(f'ob_post{sx}', (0.12, 1.2, 0.12), (OX + sx * 1.8, 0.6, 7.5), STEEL))
    p.append(cylinder('ob_bar', 0.05, 3.6, loc=G(OX, 0.98, 7.5), material=RED, rot=(0, math.pi / 2, 0), verts=12))
    p.append(gbox('ob_skirt', (3.6, 0.22, 0.02), (OX, 0.82, 7.5), 'flat:#f4efe6:0.8'))
    for k, z in enumerate((4.3, 1.5)):  # two platforms, 1.2 m high, with a 1.4 m gap between them
        p.append(gbox(f'ob_plat{k}', (3.6, 1.2, 1.4), (OX, 0.6, z), 'flat:#3f5f7f:0.7', bevel=0.03))
        p.append(gbox(f'ob_step{k}', (3.6, 0.6, 0.7), (OX, 0.3, z + (1.05 if k == 0 else -1.05)), 'flat:#4a6a8a:0.7', bevel=0.02))

    # the camouflage bed (south-west): a raised bed of soil the game fills with long grass and shrubs
    p.append(gbox('bed', (6.0, 0.15, 4.0), (-11.0, 0.075, 12.0), 'tex:forest_floor:2.0:#8a7a62'))
    p.append(gbox('bedrim', (6.2, 0.2, 4.2), (-11.0, 0.05, 12.0), WOOD))
    # benches and water by the entrance
    for x in (-6.5, 6.5):
        p.append(gbox(f'bench{x}', (2.4, 0.08, 0.45), (x, 0.45, 13.6), WOOD))
        for sx in (-1, 1):
            p.append(gbox(f'bleg{x}{sx}', (0.06, 0.45, 0.4), (x + sx * 1.0, 0.225, 13.6), STEEL))
    p.append(cylinder('cooler', 0.2, 0.6, loc=G(-4.0, 1.0, 14.4), material='flat:#cfe8f2:0.1', verts=16))
    p.append(gbox('coolerbase', (0.5, 0.75, 0.45), (-4.0, 0.375, 14.4), WHITE))
    # station signs on the walls
    for (nm, x, z, ry) in (('sg_throw', -11.0, -14.95, 0), ('sg_arch', -18.0, -14.95, 0), ('sg_climb', 21.95, -10.0, -math.pi / 2), ('sg_obst', 21.95, 7.0, -math.pi / 2), ('sg_camo', -11.0, 14.95, math.pi)):
        s = gbox(nm, (2.4, 0.6, 0.04), (x, 3.0, z), 'flat:#1a1c20:0.5'); s.rotation_euler = (0, 0, ry); p.append(s)
    finish(p, ao=False)
    export('training_hall', p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (knife, spear, bow, arrow, dummy, target_board, archery_butt, training_tree, training_hall)}
    for k in ('knife', 'spear', 'bow'): todo['rack_' + k] = (lambda k=k: weapon_rack(k))
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
