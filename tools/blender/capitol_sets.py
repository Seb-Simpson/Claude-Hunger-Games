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


def remake_room():
    """A clinical, glossy salon: tiled walls, a mirror wall ringed with bulbs, pink lacquer, a ring light above the chair."""
    reset()
    p = []
    W, D, H = 7.0, 7.0, 3.4
    p.append(gbox('floor', (W, 0.05, D), (0, -0.025, 0), TERRAZZO))
    p.append(gbox('ceil', (W, 0.1, D), (0, H + 0.05, 0), WHITE))
    for (nm, size, loc) in (('wl', (0.15, H, D), (-W / 2 - 0.075, H / 2, 0)), ('wr', (0.15, H, D), (W / 2 + 0.075, H / 2, 0)), ('wb', (W, H, 0.15), (0, H / 2, -D / 2 - 0.075))):
        p.append(gbox(nm, size, loc, TILE))
    # front wall with a doorway on the right
    p.append(gbox('wf1', (W - 1.6, H, 0.15), (-0.8, H / 2, D / 2 + 0.075), TILE))
    p.append(gbox('wf2', (0.4, H, 0.15), (W / 2 - 0.2, H / 2, D / 2 + 0.075), TILE))
    p.append(gbox('wfl', (1.2, H - 2.3, 0.15), (W / 2 - 1.0, 2.3 + (H - 2.3) / 2, D / 2 + 0.075), TILE))
    # pink lacquer band at dado height and a gold rail
    for (nm, size, loc) in (('bl', (0.03, 1.0, D), (-W / 2 + 0.015, 0.5, 0)), ('br', (0.03, 1.0, D), (W / 2 - 0.015, 0.5, 0)), ('bb', (W, 1.0, 0.03), (0, 0.5, -D / 2 + 0.015))):
        p.append(gbox(nm, size, loc, PINK, bevel=0.005))
    for (nm, size, loc) in (('rl', (0.05, 0.04, D), (-W / 2 + 0.03, 1.02, 0)), ('rr', (0.05, 0.04, D), (W / 2 - 0.03, 1.02, 0)), ('rb', (W, 0.04, 0.05), (0, 1.02, -D / 2 + 0.03))):
        p.append(gbox(nm, size, loc, GOLD))
    # the mirror wall: three tall mirrors ringed with round bulbs, a vanity shelf of pots and bottles
    for i, x in enumerate((-2.0, 0.0, 2.0)):
        p.append(gbox(f'mir{i}', (1.4, 1.8, 0.02), (x, 1.85, -D / 2 + 0.02), 'flat:#d6dde2:0.03'))
        p.append(gbox(f'mframe{i}', (1.5, 1.9, 0.02), (x, 1.85, -D / 2 + 0.01), LACQ))
        for k in range(9):
            t = k / 8
            for sx in (-1, 1):
                p.append(blob(f'bulb{i}{k}{sx}', 0.045, (x + sx * 0.78, 0.95 + t * 1.8, -D / 2 + 0.06), 'glow', seed=k, rough=0.0))
            p.append(blob(f'bulbt{i}{k}', 0.045, (x - 0.7 + t * 1.4, 2.85, -D / 2 + 0.06), 'glow', seed=k, rough=0.0))
    p.append(gbox('vanity', (6.2, 0.05, 0.45), (0, 0.88, -D / 2 + 0.25), 'flat:#fbf7f2:0.1', bevel=0.01))
    p.append(gbox('vanity_front', (6.2, 0.86, 0.04), (0, 0.43, -D / 2 + 0.47), PINK, bevel=0.01))
    rnd = random.Random(4)
    cols = ['flat:#ff4fa3:0.1', 'flat:#2ee6c4:0.1', 'flat:#ffd34a:0.1', 'flat:#a77cff:0.1', 'flat:#ffffff:0.1', GOLD]
    for k in range(26):
        x = -2.9 + k * 0.23 + rnd.random() * 0.05
        h = 0.06 + rnd.random() * 0.16
        prof = [(0.0, 0.0), (0.03, 0.0), (0.03, h * 0.7), (0.012, h * 0.85), (0.012, h), (0.0, h)] if k % 3 else [(0.0, 0.0), (0.04, 0.0), (0.045, h * 0.4), (0.04, h * 0.5), (0.0, h * 0.5)]
        p.append(lathe(f'pot{k}', prof, loc=G(x, 0.905, -D / 2 + 0.2 + rnd.random() * 0.15), material=rnd.choice(cols), segments=12))
    # a ring light over the treatment chair, hung on gold rods
    ring = bpy.data.objects.new('ring', bpy.data.meshes.new('ring')); bpy.context.collection.objects.link(ring)
    bm = bmesh.new(); R, r, n1, n2 = 0.75, 0.05, 48, 8
    rings = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [j / n2 * math.tau for j in range(n2)]] for a in [i / n1 * math.tau for i in range(n1)]]
    for i in range(n1):
        for j in range(n2):
            bm.faces.new((rings[i][j], rings[(i + 1) % n1][j], rings[(i + 1) % n1][(j + 1) % n2], rings[i][(j + 1) % n2]))
    bm.to_mesh(ring.data); bm.free(); ring.location = G(0, 2.75, 0.4); ring.data.materials.append(bpy.data.materials.get('glow') or bpy.data.materials.new('glow')); p.append(ring)
    for a in (0, 2.1, 4.2):
        p.append(tube(f'rod{a}', [G(math.cos(a) * 0.75, 2.75, 0.4 + math.sin(a) * 0.75), G(math.cos(a) * 0.4, H, 0.4 + math.sin(a) * 0.4)], 0.012, GOLD))
    # a white door standing open into the corridor
    p.append(gbox('door', (0.05, 2.25, 1.0), (W / 2 - 1.55, 1.13, D / 2 + 0.6), 'flat:#fbf7f2:0.2', bevel=0.01))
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
    shell = obj_from_bm(bm, 'shell', GOLD)
    shell.modifiers.new('t', 'SOLIDIFY').thickness = 0.03
    for f in shell.data.polygons: f.use_smooth = True
    p.append(shell)
    p.append(tube('rim', [G(math.cos(math.pi * i / 24) * 0.82, 0.62 + 0.55 + 0.4 * math.sin(math.pi * i / 24), -math.sin(math.pi * i / 24) * 0.66 + 0.05) for i in range(25)], 0.025, GOLD))
    # a Capitol seal on the prow
    p.append(cylinder('seal', 0.2, 0.03, loc=G(0, 1.15, -0.62), material='flat:#ffffff:0.15', rot=(math.pi / 2 - 0.3, 0, 0), verts=24))
    # wheels: rim, hub, twelve spokes
    for sx in (-1, 1):
        x = sx * 0.85
        bm = bmesh.new(); R, rr, n1, n2 = 0.62, 0.04, 40, 6
        rings = [[bm.verts.new(G(x + rr * math.sin(b), 0.66 + (R + rr * math.cos(b)) * math.sin(a), (R + rr * math.cos(b)) * math.cos(a))) for b in [j / n2 * math.tau for j in range(n2)]] for a in [i / n1 * math.tau for i in range(n1)]]
        for i in range(n1):
            for j in range(n2):
                bm.faces.new((rings[i][j], rings[(i + 1) % n1][j], rings[(i + 1) % n1][(j + 1) % n2], rings[i][(j + 1) % n2]))
        p.append(obj_from_bm(bm, f'wheel{sx}', GOLD))
        p.append(cylinder(f'hub{sx}', 0.09, 0.16, loc=G(x, 0.66, 0), material=GOLD, rot=(0, math.pi / 2, 0), verts=14))
        for k in range(12):
            a = k / 12 * math.tau
            p.append(tube(f'spoke{sx}{k}', [G(x, 0.66, 0), G(x, 0.66 + math.sin(a) * 0.6, math.cos(a) * 0.6)], 0.014, GOLD))
    p.append(cylinder('axle', 0.035, 1.8, loc=G(0, 0.66, 0), material='flat:#2a2b2e:0.4', rot=(0, math.pi / 2, 0), verts=10))
    # the pole runs forward to the horses' yoke
    p.append(tube('pole', [G(0, 0.6, -0.5), G(0, 0.9, -2.6), G(0, 1.0, -3.4)], 0.035, GOLD))
    p.append(tube('yoke', [G(-0.7, 1.05, -3.3), G(0, 1.1, -3.35), G(0.7, 1.05, -3.3)], 0.03, GOLD))
    finish(p, ao=False)
    export('chariot', p)


def avenue():
    """The City Circle: a 300 m avenue between tiered stands, lamp masts with banners, the President's mansion
    across the far end with its balcony. Origin at the centre of the avenue's start; the parade runs toward -z."""
    reset()
    p = []
    L, Wd = 300.0, 26.0
    p.append(gbox('road', (Wd, 0.1, L), (0, -0.05, -L / 2), 'tex:marble_tiles:3.0:#f2e8ee'))
    p.append(gbox('stripe', (1.0, 0.02, L), (0, 0.01, -L / 2), GOLD))
    for sx in (-1, 1):
        # stands: eight tiers of seating, a gold rail, the front barrier
        for k in range(8):
            p.append(gbox(f'tier{sx}{k}', (1.2, 0.5 + k * 0.6, L - 20), (sx * (Wd / 2 + 1.6 + k * 1.2), (0.5 + k * 0.6) / 2, -L / 2), 'flat:#e9dde4:0.7'))
        p.append(gbox(f'barrier{sx}', (0.25, 1.1, L - 20), (sx * (Wd / 2 + 0.8), 0.55, -L / 2), PINK, bevel=0.03))
        p.append(gbox(f'brail{sx}', (0.3, 0.08, L - 20), (sx * (Wd / 2 + 0.8), 1.12, -L / 2), GOLD))
        p.append(gbox(f'back{sx}', (0.6, 7, L - 20), (sx * (Wd / 2 + 11.5), 3.5, -L / 2), 'flat:#ffb3d1:0.3'))
        # masts with long banners every 24 m
        for z in range(-12, -int(L) + 12, -24):
            p.append(cylinder(f'mast{sx}{z}', 0.18, 16, loc=G(sx * (Wd / 2 - 0.5), 8, z), material=GOLD, verts=10))
            ban = pleats(f'ban{sx}{z}', 2.2, 9, (0, 0, 0), ['flat:#ff2e88:0.6', 'flat:#2ee6c4:0.6', 'flat:#ffd34a:0.6', 'flat:#a77cff:0.6'][(z // 24) % 4], axis='x', depth=0.08)
            ban.location = G(sx * (Wd / 2 - 0.5), 15.2, z - 0.25)
            p.append(ban)
            p.append(lathe(f'fin{sx}{z}', [(0.0, 0.0), (0.3, 0.1), (0.35, 0.3), (0.0, 0.8)], loc=G(sx * (Wd / 2 - 0.5), 16, z), material=GOLD, segments=12))
    # the President's mansion closes the avenue: white stone, a colonnade, the balcony with its gold balustrade
    MZ = -L - 6
    p.append(gbox('mansion', (90, 34, 24), (0, 17, MZ - 12), WHITE))
    p.append(gbox('mcorn', (92, 2, 26), (0, 34.5, MZ - 12), GOLD))
    for i in range(14):
        x = -39 + i * 6
        p.append(cylinder(f'mcol{i}', 1.1, 22, loc=G(x, 12, MZ + 1.5), material=WHITE, verts=16))
        p.append(gbox(f'mcap{i}', (2.6, 0.8, 2.6), (x, 23.3, MZ + 1.5), GOLD))
    p.append(gbox('entab', (88, 2.5, 4), (0, 25, MZ + 1.5), WHITE))
    p.append(gbox('balcony', (16, 0.6, 5), (0, 14, MZ + 3.5), WHITE, bevel=0.1))
    for k in range(24):
        p.append(lathe(f'bal{k}', [(0.0, 0.0), (0.14, 0.0), (0.09, 0.2), (0.13, 0.55), (0.08, 0.9), (0.14, 1.0), (0.0, 1.05)], loc=G(-7.6 + k * 0.66, 14.3, MZ + 5.8), material=GOLD, segments=10))
    p.append(gbox('balrail', (16, 0.2, 0.4), (0, 15.4, MZ + 5.8), GOLD))
    p.append(gbox('baldoor', (4, 6, 0.2), (0, 17.3, MZ + 0.05), 'tex:velour_velvet:0.8:#7a0f1e'))  # deep red behind him, so he stands out
    p.append(cylinder('mdome', 14, 6, loc=G(0, 37, MZ - 12), material=GOLD, verts=32, r2=4))
    finish(p, ao=False)
    export('city_circle', p)


def apartment():
    """The District 12 floor of the Training Center: a long room, one wall all glass over the city, polished
    floors, a dining table for the team, a lounge, and a corridor to the bedrooms. Origin at the room's centre."""
    reset()
    p = []
    W, D, H = 14.0, 9.0, 3.6
    p.append(gbox('floor', (W, 0.05, D), (0, -0.025, 0), 'tex:marble_01:3.0:#fff4fa'))
    p.append(gbox('ceil', (W, 0.1, D), (0, H + 0.05, 0), WHITE))
    # a slim cove of light round the ceiling's edge (not a ceiling-sized lamp)
    for (nm, size, loc) in (('cv1', (W - 0.6, 0.03, 0.12), (0, H - 0.02, -D / 2 + 0.4)), ('cv2', (W - 0.6, 0.03, 0.12), (0, H - 0.02, D / 2 - 0.4)),
                            ('cv3', (0.12, 0.03, D - 0.8), (-W / 2 + 0.4, H - 0.02, 0)), ('cv4', (0.12, 0.03, D - 0.8), (W / 2 - 0.4, H - 0.02, 0))):
        p.append(gbox(nm, size, loc, 'glow'))
    # the glass wall (-z): floor-to-ceiling panes between slim gold mullions, looking over the city
    for k in range(8):
        x = -W / 2 + (k + 0.5) * W / 8
        p.append(gbox(f'pane{k}', (W / 8 - 0.08, H, 0.02), (x, H / 2, -D / 2), 'glass'))
        p.append(gbox(f'mull{k}', (0.06, H, 0.12), (-W / 2 + k * W / 8, H / 2, -D / 2), GOLD))
    p.append(gbox('mullend', (0.06, H, 0.12), (W / 2, H / 2, -D / 2), GOLD))
    # solid walls: pearl lacquer with gold reveals; a doorway to the bedrooms (left) and the lift (right)
    p.append(gbox('wl', (0.2, H, D), (-W / 2 - 0.1, H / 2, 0), 'flat:#f4eef3:0.15'))
    p.append(gbox('wr', (0.2, H, D), (W / 2 + 0.1, H / 2, 0), 'flat:#f4eef3:0.15'))
    p.append(gbox('wb1', (W / 2 - 1.0, H, 0.2), (-W / 4 - 0.5, H / 2, D / 2 + 0.1), 'flat:#f4eef3:0.15'))
    p.append(gbox('wb2', (W / 2 - 1.0, H, 0.2), (W / 4 + 0.5, H / 2, D / 2 + 0.1), 'flat:#f4eef3:0.15'))
    p.append(gbox('wblint', (2.0, H - 2.4, 0.2), (0, 2.4 + (H - 2.4) / 2, D / 2 + 0.1), 'flat:#f4eef3:0.15'))
    p.append(gbox('lift', (2.0, 2.6, 0.08), (W / 2 - 0.05, 1.3, 1.5), GOLD, bevel=0.02))
    p.append(gbox('liftseam', (0.02, 2.6, 0.1), (W / 2 - 0.05, 1.3, 1.5), 'flat:#8a6a2a:0.3'))
    # a sunken lounge rug, a long table (the game brings chairs and the meal), a floating sideboard
    p.append(gbox('rug', (5.0, 0.012, 3.6), (-3.2, 0.006, -1.2), 'tex:quatrefoil_jacquard_fabric:1.0:#c94a8a'))
    p.append(gbox('table', (1.2, 0.06, 3.4), (3.8, 0.75, -0.6), 'flat:#f6f0ec:0.38', bevel=0.02))  # satin lacquer: no mirror hot-spots
    for (x, z) in ((3.8, -1.9), (3.8, 0.7)):
        p.append(gbox(f'tleg{z}', (0.9, 0.72, 0.12), (x, 0.36, z), GOLD, bevel=0.02))
    p.append(gbox('side', (3.2, 0.5, 0.5), (3.6, 0.6, D / 2 - 0.35), 'flat:#1a1418:0.1', bevel=0.02))
    for k in range(5):
        p.append(lathe(f'vase{k}', [(0.0, 0.0), (0.08, 0.0), (0.12, 0.15), (0.06, 0.32), (0.08, 0.4), (0.0, 0.4)], loc=G(2.3 + k * 0.65, 0.85, D / 2 - 0.35), material=['flat:#ff4fa3:0.1', 'flat:#2ee6c4:0.1', GOLD, 'flat:#a77cff:0.1', 'flat:#ffd34a:0.1'][k], segments=16))
    finish(p, ao=False)
    export('tc_apartment', p)


def plume():
    """A tall dyed plume for a horse's headstall."""
    reset()
    p = [lathe('quill', [(0.0, 0.0), (0.03, 0.0), (0.09, 0.15), (0.1, 0.35), (0.06, 0.55), (0.0, 0.7)], material='flat:#ffffff:0.6', segments=14)]
    finish(p, ao=False)
    export('plume', p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (remake_room, chariot, avenue, apartment, plume)}
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
