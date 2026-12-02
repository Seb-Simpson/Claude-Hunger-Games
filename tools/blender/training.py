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


# ── Chapter IV additions ───────────────────────────────────────────────────────────────────────────────────
def tc_lobby():
    """The lift lobby behind the hall's south opening (hall coordinates: the opening is x -2..2 at z 15..15.3).
    Two lifts down from the tribute floors in the back wall; benches along the side walls where tributes wait to be
    called for their private sessions. Each lift is a closed car behind gold doors (separate leaves the game slides).
    Bounds: hall wall in front, solid walls on three sides, cars closed behind their doors: nothing opens onto nothing."""
    reset(); p = []
    Z0, Z1, X, LH = 15.3, 20.3, 4.0, 3.4
    STONE = 'tex:marble_01:1.0:#2a2226'
    PEARL = 'flat:#f4f0ec:0.45'
    p.append(gbox('lfloor', (2 * X, 0.05, Z1 - Z0), (0, -0.025, (Z0 + Z1) / 2), STONE))
    p.append(gbox('lceil', (2 * X, 0.1, Z1 - Z0), (0, LH + 0.05, (Z0 + Z1) / 2), PEARL))
    for k in range(3):
        p.append(gbox(f'lglow{k}', (2 * X - 1.2, 0.03, 0.18), (0, LH - 0.01, Z0 + 1.0 + k * 1.5), 'glow'))
    for sx in (-1, 1):
        p.append(gbox(f'lside{sx}', (0.2, LH, Z1 - Z0 + 0.2), (sx * (X + 0.1), LH / 2, (Z0 + Z1) / 2), PEARL))
        p.append(gbox(f'ldado{sx}', (0.02, 0.06, Z1 - Z0), (sx * (X - 0.01), 0.9, (Z0 + Z1) / 2), GOLD))
        p.append(gbox(f'lskirt{sx}', (0.03, 0.12, Z1 - Z0), (sx * (X - 0.015), 0.06, (Z0 + Z1) / 2), 'flat:#1a1618:0.4'))
        # two upholstered benches on each side wall
        for bz in (16.6, 19.0):
            p.append(gbox(f'bseat{sx}{bz}', (0.5, 0.12, 1.8), (sx * (X - 0.3), 0.42, bz), 'flat:#f2ede6:0.85', bevel=0.03))
            p.append(gbox(f'bbase{sx}{bz}', (0.44, 0.36, 1.7), (sx * (X - 0.3), 0.18, bz), 'flat:#1a1618:0.4'))
    # the hall-side face of the lobby's front wall is the hall's own wall; the lobby side gets a lining round the opening
    for sx in (-1, 1):
        p.append(gbox(f'lfront{sx}', (X - 2.0, LH, 0.05), (sx * (2.0 + (X - 2.0) / 2), LH / 2, Z0 + 0.025), PEARL))
    p.append(gbox('lfrontl', (4.0, LH - 3.2, 0.05), (0, 3.2 + (LH - 3.2) / 2, Z0 + 0.025), PEARL))
    # back wall with two lift openings (1.2 x 2.4) at x = -2 and +2
    BZ = Z1 + 0.1
    for (x0, x1) in ((-X, -2.6), (-1.4, 1.4), (2.6, X)):
        p.append(gbox(f'lback{x0}', (x1 - x0, LH, 0.2), ((x0 + x1) / 2, LH / 2, BZ), PEARL))
    for cx in (-2.0, 2.0):
        p.append(gbox(f'lhead{cx}', (1.2, LH - 2.4, 0.2), (cx, 2.4 + (LH - 2.4) / 2, BZ), PEARL))
        for jx in (-0.67, 0.67):
            p.append(gbox(f'ljamb{cx}{jx}', (0.14, 2.55, 0.26), (cx + jx, 1.275, BZ - 0.02), 'tex:marble_01:1.0:#ffffff', bevel=0.02))
        p.append(gbox(f'llint{cx}', (1.48, 0.16, 0.26), (cx, 2.48, BZ - 0.02), 'tex:marble_01:1.0:#ffffff', bevel=0.02))
        p.append(gbox(f'lind{cx}', (0.6, 0.14, 0.03), (cx, 2.75, BZ - 0.12), 'glow'))
        p.append(gbox(f'lcall{cx}', (0.1, 0.24, 0.03), (cx + 0.9, 1.2, BZ - 0.11), GOLD))
        tag = 'a' if cx < 0 else 'b'
        for k, dx in enumerate((-0.3, 0.3)):
            # inside the wall's thickness: opening, the leaves slide into pockets behind the jambs
            leaf = gbox(f'lift{tag}_{"l" if k == 0 else "r"}', (0.6, 2.4, 0.05), (cx + dx, 1.2, BZ), GOLD, bevel=0.008)
            leaf['separate'] = True; p.append(leaf)
        # the car: closed on its three other sides, a glowing ceiling, a gold rail, a mirror back
        C0, C1 = Z1 + 0.2, Z1 + 2.2
        p.append(gbox(f'cfloor{tag}', (1.9, 0.05, C1 - C0), (cx, -0.025, (C0 + C1) / 2), STONE))
        p.append(gbox(f'cceil{tag}', (1.9, 0.06, C1 - C0), (cx, 2.6, (C0 + C1) / 2), 'glow'))
        p.append(gbox(f'cback{tag}', (1.9, 2.6, 0.05), (cx, 1.3, C1), 'flat:#d9dde2:0.05'))
        for sx in (-1, 1):
            p.append(gbox(f'cside{tag}{sx}', (0.05, 2.6, C1 - C0), (cx + sx * 0.95, 1.3, (C0 + C1) / 2), 'flat:#e7d2a0:0.25'))
            p.append(gbox(f'crail{tag}{sx}', (0.04, 0.04, C1 - C0 - 0.3), (cx + sx * 0.88, 0.95, (C0 + C1) / 2), GOLD))
    # a plaque between the lifts (the game letters it)
    p.append(gbox('plaque', (1.5, 0.42, 0.04), (0, 2.75, BZ - 0.12), 'flat:#1a1618:0.4', bevel=0.01))
    finish(p, ao=False); export('tc_lobby', p)


def snare_station():
    """The snares station: a trestle table of wire, cord and stakes, and on the floor beside it a working spring snare
    set over a log (a sapling bent down to a trigger, a wire noose hanging over the run). Front faces +z; table centre at
    the origin; the demo snare 1.6 m to the right (+x)."""
    reset(); p = []
    rnd = random.Random(11)
    p.append(gbox('top', (2.0, 0.05, 0.85), (0, 0.76, 0), WOOD))
    for sx in (-1, 1):
        for sz in (-1, 1):
            l = gbox(f'tleg{sx}{sz}', (0.05, 0.75, 0.05), (sx * 0.9, 0.37, sz * 0.36), STEEL); p.append(l)
    # coils of cord and wire
    for k, (x, z, r, c) in enumerate(((-0.65, -0.15, 0.11, 'flat:#c9b48a:0.9'), (-0.38, 0.12, 0.09, 'flat:#c9b48a:0.9'), (0.55, -0.2, 0.08, 'flat:#9aa0a6:0.35'))):
        for t in range(4):
            pts = [G(x + math.cos(a) * (r - t * 0.006), 0.795 + t * 0.008, z + math.sin(a) * (r - t * 0.006)) for a in [i / 24 * math.tau for i in range(25)]]
            p.append(tube(f'coil{k}{t}', pts, 0.006 if c.startswith('flat:#c9') else 0.003, c, segs=5))
    # a row of sharpened stakes
    for k in range(6):
        st = cylinder(f'stake{k}', 0.014, 0.32, loc=G(0.05 + k * 0.06, 0.8, 0.22), material='tex:old_planks_02:0.6:#c9a479', rot=(0, math.pi / 2, 0.1 * (rnd.random() - 0.5)), verts=6)
        p.append(st)
    # three finished nooses laid out to learn from
    for k in range(3):
        cx, cz = -0.1 + k * 0.22, -0.2
        pts = [G(cx + math.cos(a) * 0.06, 0.785, cz + math.sin(a) * 0.075) for a in [i / 20 * math.tau for i in range(21)]]
        p.append(tube(f'noose{k}', pts, 0.0025, 'flat:#9aa0a6:0.35', segs=4))
        p.append(tube(f'tail{k}', [G(cx, 0.785, cz + 0.075), G(cx + 0.02, 0.785, cz + 0.2)], 0.0025, 'flat:#9aa0a6:0.35', segs=4))
    # the demo spring snare on the floor to the right
    DX = 1.6
    p.append(cylinder('anchor', 0.03, 0.5, loc=G(DX - 0.5, 0.2, -0.25), material='tex:old_planks_02:0.6:#c9a479', verts=6))
    # a quadratic bend from the stake up and over to the trigger, the way a held-down sapling curves
    A, B, C = (DX - 0.5, 0.0, -0.25), (DX - 0.35, 1.35, -0.2), (DX + 0.32, 0.45, 0.0)
    sap = [G(*[(1 - t) ** 2 * A[i] + 2 * (1 - t) * t * B[i] + t * t * C[i] for i in range(3)]) for t in [j / 14 for j in range(15)]]
    p.append(tube('sapling', sap, 0.02, 'tex:old_planks_02:0.6:#8a6a48', segs=6))
    for k, (x, z) in enumerate(((DX + 0.22, 0.05), (DX + 0.42, 0.05))):
        p.append(cylinder(f'trig{k}', 0.015, 0.3, loc=G(x, 0.12, z), material='tex:old_planks_02:0.6:#c9a479', verts=6))
    p.append(cylinder('trigbar', 0.012, 0.26, loc=G(DX + 0.32, 0.22, 0.05), material='tex:old_planks_02:0.6:#c9a479', rot=(0, 0, math.pi / 2), verts=6))
    p.append(tube('cord', [G(DX + 0.32, 0.45, 0.0), G(DX + 0.32, 0.23, 0.05)], 0.003, 'flat:#c9b48a:0.9', segs=4))
    pts = [G(DX + 0.32 + math.cos(a) * 0.07, 0.15 + math.sin(a) * 0.08, 0.12) for a in [i / 20 * math.tau for i in range(21)]]
    p.append(tube('demonoose', pts, 0.0025, 'flat:#9aa0a6:0.35', segs=4))
    finish(p, ao=False); export('snare_station', p)


def plants_station():
    """The edible plants station: a white counter with four numbered trays of specimens (the quiz), and a touchscreen
    on a stand behind it (separate object 'kiosk_screen', the game draws on it). Front (where you stand) faces +z."""
    reset(); p = []
    rnd = random.Random(7)
    p.append(gbox('counter', (2.6, 0.9, 0.7), (0, 0.45, 0), 'flat:#f4f0ec:0.45', bevel=0.02))
    p.append(gbox('countertop', (2.7, 0.04, 0.76), (0, 0.92, 0), 'tex:marble_01:1.0:#ffffff'))
    for k in range(4):
        x = -0.96 + k * 0.64
        p.append(gbox(f'tray{k}', (0.5, 0.05, 0.4), (x, 0.965, 0.05), 'flat:#2a2622:0.9'))
        for side in (-1, 1):
            p.append(gbox(f'tray_side{k}_{side}', (0.018, 0.045, 0.42), (x + side * 0.26, 0.99, 0.05), STEEL, bevel=0.004))
            p.append(gbox(f'tray_end{k}_{side}', (0.52, 0.045, 0.018), (x, 0.99, 0.05 + side * 0.207), STEEL, bevel=0.004))
        p.append(gbox(f'num{k}', (0.1, 0.06, 0.005), (x, 0.97, 0.351), 'flat:#e2b24c:0.3'))
        if k == 0:  # 1: dark blue-black berries on a sprig (poison)
            for i in range(14):
                p.append(blob(f'b{i}', 0.016, (x + (rnd.random() - 0.5) * 0.22, 1.01, 0.05 + (rnd.random() - 0.5) * 0.18), 'flat:#1d1f3a:0.25', seed=i, rough=0.05))
            p.append(tube('sprig', [G(x - 0.14, 0.995, 0.1), G(x, 1.0, 0.04), G(x + 0.15, 0.995, -0.04)], 0.004, 'flat:#4a5a2a:0.8', segs=4))
        if k == 1:  # 2: arrowhead-leaved tubers, washed (food)
            for i in range(5):
                p.append(blob(f't{i}', 0.03, (x + (rnd.random() - 0.5) * 0.25, 1.01, 0.05 + (rnd.random() - 0.5) * 0.15), 'flat:#d8cdb0:0.7', seed=20 + i, squash=(1.6, 0.8, 1)))
            for i in range(3):
                lf = gbox(f'lf{i}', (0.06, 0.004, 0.14), (x - 0.12 + i * 0.12, 1.0, -0.035), 'flat:#4f7a3a:0.6'); lf.rotation_euler = (0, 0, i - 1); p.append(lf)
        if k == 2:  # 3: pale mushrooms with white gills and a ring (poison)
            for i in range(4):
                cx, cz = x + (rnd.random() - 0.5) * 0.25, 0.05 + (rnd.random() - 0.5) * 0.15
                p.append(cylinder(f'ms{i}', 0.012, 0.08, loc=G(cx, 1.03, cz), material='flat:#f2efe6:0.7', verts=8))
                p.append(lathe(f'mc{i}', [(0.0, 0.0), (0.05, 0.0), (0.045, 0.02), (0.0, 0.035)], loc=G(cx, 1.065, cz), material='flat:#e6e2c8:0.6', segments=12))
        if k == 3:  # 4: pine bark strips (food, if you're desperate)
            for i in range(5):
                b = gbox(f'pb{i}', (0.05, 0.012, 0.22), (x - 0.12 + i * 0.06, 0.995, 0.05), 'tex:old_planks_02:0.6:#8a6a48'); b.rotation_euler = (0, 0, (rnd.random() - 0.5) * 0.4); p.append(b)
    # the touchscreen on its stand, behind the counter (facing +z)
    p.append(gbox('kpost', (0.08, 1.2, 0.08), (0, 0.6, -0.55), STEEL))
    p.append(gbox('kfoot', (0.5, 0.03, 0.4), (0, 0.015, -0.55), STEEL))
    p.append(gbox('kbezel', (1.0, 0.64, 0.05), (0, 1.62, -0.55), 'flat:#121214:0.25', bevel=0.01))
    scr = gbox('kiosk_screen', (0.92, 0.56, 0.005), (0, 1.62, -0.522), 'glow'); scr['separate'] = True; p.append(scr)
    finish(p, ao=False); export('plants_station', p)


def fire_kit():
    """The fire station's kit, laid on the floor by a stone fire pit: a hearth board with notches, a spindle, a bow,
    a bundle of tinder and a heap of kindling. Front faces +z; origin at the board."""
    reset(); p = []
    rnd = random.Random(3)
    p.append(gbox('hearth', (0.4, 0.025, 0.09), (0, 0.0125, 0), 'tex:old_planks_02:0.6:#c9a479'))
    for k in range(3):
        p.append(cylinder(f'notch{k}', 0.012, 0.004, loc=G(-0.12 + k * 0.1, 0.026, 0.0), material='flat:#2a1a10:0.9', verts=8))
    p.append(cylinder('spindle', 0.01, 0.32, loc=G(0.05, 0.03, 0.18), material='tex:old_planks_02:0.6:#b08a62', rot=(0, math.pi / 2, 0.3), verts=6))
    bowp = [G(-0.25 + i / 10 * 0.5, 0.012, 0.32 + 0.05 * (1 - ((i - 5) / 5) ** 2)) for i in range(11)]
    p.append(tube('bow', bowp, 0.008, 'tex:old_planks_02:0.6:#8a6a48', segs=5))
    p.append(tube('bowcord', [bowp[0], bowp[-1]], 0.002, 'flat:#c9b48a:0.9', segs=4))
    p.append(blob('tinder', 0.06, (-0.3, 0.03, 0.12), 'flat:#b89a6a:0.95', seed=5, rough=0.35, squash=(1.2, 0.5, 1)))
    for k in range(9):
        a = rnd.random() * math.tau
        st = cylinder(f'kin{k}', 0.012 + rnd.random() * 0.008, 0.35 + rnd.random() * 0.2, loc=G(0.42 + (rnd.random() - 0.5) * 0.15, 0.02 + k * 0.012, -0.1 + (rnd.random() - 0.5) * 0.15), material='tex:old_planks_02:0.6:#8a6a48', rot=(0, math.pi / 2, a), verts=6)
        p.append(st)
    finish(p, ao=False); export('fire_kit', p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (knife, spear, bow, arrow, dummy, target_board, archery_butt, training_tree, training_hall, tc_lobby, snare_station, plants_station, fire_kit)}
    for k in ('knife', 'spear', 'bow'): todo['rack_' + k] = (lambda k=k: weapon_rack(k))
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
