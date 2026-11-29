"""
Remaining District 12 pieces: the Capitol camera scaffold, plain brick terraces that close the corners of the square,
and a pine for the forest on the hills. Run: blender-venv/bin/python tools/blender/d12_extra.py [name ...]
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector
from lib import reset, box, cylinder, lathe, finish, export, obj_from_bm, join
from d12_props import tube
from d12_buildings import sash_window, multi_cut, STONE, DARK, SASH, panelled_leaf

TIMBER = 'tex:rough_wood:1.5:#9a8670'


def camera_platform():
    """4 x 3 m timber scaffold 1.2 m high: plank deck, four legs, cross bracing, a ladder and a rail. Origin at ground centre."""
    reset()
    p = []
    W, D, H = 4.0, 3.0, 1.2
    for i in range(int(W / 0.2)):
        x = -W / 2 + 0.1 + i * 0.2
        p.append(box(f'deck{i}', (0.19, D, 0.05), loc=(x, 0, H - 0.025), material='tex:wood_planks_dirt:2.2', bevel=0.004))
    for sy in (-1, 1):
        p.append(box(f'bearer{sy}', (W, 0.1, 0.15), loc=(0, sy * (D / 2 - 0.1), H - 0.125), material=TIMBER, bevel=0.006))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(box(f'leg{sx}{sy}', (0.12, 0.12, H), loc=(sx * (W / 2 - 0.08), sy * (D / 2 - 0.08), H / 2), material=TIMBER, bevel=0.008))
    for sy in (-1, 1):  # X bracing on the long sides
        for sx in (-1, 1):
            p.append(tube(f'xb{sy}{sx}', [(-W / 2 + 0.1, sy * (D / 2 - 0.04), 0.1 if sx > 0 else H - 0.2), (W / 2 - 0.1, sy * (D / 2 - 0.04), H - 0.2 if sx > 0 else 0.1)], 0.025, TIMBER))
    for sx in (-1, 1):
        p.append(tube(f'yb{sx}', [(sx * (W / 2 - 0.04), -D / 2 + 0.1, 0.1), (sx * (W / 2 - 0.04), D / 2 - 0.1, H - 0.2)], 0.025, TIMBER))
    # ladder on the back (+Y) edge
    for sx in (-0.25, 0.25):
        p.append(box(f'lad{sx}', (0.06, 0.06, H + 0.9), loc=(sx, D / 2 + 0.25, (H + 0.9) / 2 - 0.05), material=TIMBER, rot=(-0.2, 0, 0)))
    for k in range(5):
        z = 0.25 + k * 0.3
        p.append(cylinder(f'rung{k}', 0.018, 0.5, loc=(0, D / 2 + 0.25 + 0.2 - z * 0.2, z), material=TIMBER, rot=(0, math.pi / 2, 0), verts=8))
    # a rail on three sides so nobody steps off backwards while filming
    for (a, b) in (((-W / 2 + 0.06, -D / 2 + 0.06), (W / 2 - 0.06, -D / 2 + 0.06)), ((-W / 2 + 0.06, -D / 2 + 0.06), (-W / 2 + 0.06, D / 2 - 0.06)), ((W / 2 - 0.06, -D / 2 + 0.06), (W / 2 - 0.06, D / 2 - 0.06))):
        p.append(tube(f'rail{a}{b}', [(a[0], a[1], H + 0.95), (b[0], b[1], H + 0.95)], 0.025, 'flat:#2a2b2e:0.5'))
    for (x, y) in ((-W / 2 + 0.06, -D / 2 + 0.06), (W / 2 - 0.06, -D / 2 + 0.06), (-W / 2 + 0.06, D / 2 - 0.06), (W / 2 - 0.06, D / 2 - 0.06)):
        p.append(cylinder(f'stan{x}{y}', 0.025, 0.95, loc=(x, y, H + 0.475), material='flat:#2a2b2e:0.5', verts=8))
    # Capitol bunting on the front rail and a cable reel underneath
    p.append(box('drape', (W - 0.2, 0.02, 0.45), loc=(0, -D / 2 + 0.05, H + 0.7), material='tex:velour_velvet:0.8:#8e1c22'))
    p.append(cylinder('reel', 0.3, 0.25, loc=(0.8, 0.3, 0.3), material='flat:#5a4a3a:0.8', rot=(math.pi / 2, 0, 0), verts=16))
    p.append(cylinder('cable', 0.22, 0.24, loc=(0.8, 0.3, 0.3), material='flat:#151515:0.6', rot=(math.pi / 2, 0, 0), verts=16))
    finish(p)
    export('camera_platform', p)


def terrace(name='terrace', W=10.0, D=8.0, H=6.2, brick='tex:factory_brick:3', seed=1):
    """A plain two-storey brick row house: sash windows, a door with a step, cornice. Front at -Y."""
    reset(); random.seed(seed)
    FY = -D / 2
    p = [box('core', (W - 0.8, D - 0.8, H - 0.2), loc=(0, 0, (H - 0.2) / 2), material=DARK)]
    front = box('front', (W, 0.4, H), loc=(0, FY + 0.2, H / 2), material=brick)
    cuts = []
    for x in (-3.0, 0.0, 3.0):
        for zc in (1.7, 4.4):
            if x == 0.0 and zc < 3:
                continue
            pr, c = sash_window(f'w{x}{zc}', x, zc, 1.0, 1.5, FY, keystone=False, rows=2, depth=0.18, backing='lit' if random.random() < 0.25 else DARK)
            p += pr; cuts.append(c)
            p.append(box(f'lin{x}{zc}', (1.4, 0.08, 0.24), loc=(x, FY - 0.04, zc + 0.75 + 0.22), material=STONE, bevel=0.01))
    cuts.append(box('dcut', (1.1, 2.0, 2.3), loc=(0, FY, 1.15)))
    multi_cut(front, cuts); p.append(front)
    for q in panelled_leaf('door', 1.05, 2.25, material='flat:#2e3a3a:0.6', origin=(0, FY + 0.3, 0.0)):
        p.append(q)
    p.append(box('step', (1.4, 0.4, 0.15), loc=(0, FY - 0.2, 0.075), material=STONE, bevel=0.01))
    for sx in (-1, 1):
        p.append(box(f'side{sx}', (0.4, D, H), loc=(sx * (W / 2 - 0.2), 0, H / 2), material=brick))
    p.append(box('back', (W, 0.4, H), loc=(0, -FY - 0.2, H / 2), material=brick))
    p.append(box('band', (W + 0.08, 0.12, 0.2), loc=(0, FY - 0.04, 3.05), material=STONE, bevel=0.01))
    p.append(box('corn', (W + 0.2, 0.5, 0.26), loc=(0, FY + 0.1, H - 0.1), material=STONE, bevel=0.02))
    p.append(box('parapet', (W, 0.3, 0.7), loc=(0, FY + 0.15, H + 0.3), material=brick))
    p.append(box('roof', (W - 0.4, D - 0.4, 0.1), loc=(0, 0, H - 0.1), material='tex:concrete_floor_worn_001:3'))
    p.append(box('chim', (0.9, 0.6, 1.5), loc=(W * 0.3, D * 0.2, H + 0.55), material=brick))
    finish(p, ao=False)
    export(name, p)


def pine():
    """A ragged conifer: a tapering trunk and stacked, drooping, irregular tiers of foliage (vertex-coloured light/dark)."""
    reset()
    rnd = random.Random(4)
    p = [cylinder('trunk', 0.18, 7.5, loc=(0, 0, 3.75), material='flat:#3a2d22:0.95', verts=7, r2=0.05)]
    tiers = 5
    for t in range(tiers):
        z = 2.0 + t * 1.25
        R = 2.3 * (1 - t / (tiers + 0.6)) + 0.25
        bm = bmesh.new()
        n = 8
        apex = bm.verts.new((0, 0, z + 1.4))
        ring = []
        for i in range(n):
            a = i / n * math.tau + rnd.random() * 0.3
            r = R * (0.75 + 0.45 * rnd.random())
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z - 0.15 - 0.35 * rnd.random())))
        inner = []
        for i in range(n):  # an under-skirt so tiers aren't hollow from below
            a = (i + 0.5) / n * math.tau
            inner.append(bm.verts.new((R * 0.35 * math.cos(a), R * 0.35 * math.sin(a), z + 0.25)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((apex, ring[i], ring[j]))
            bm.faces.new((ring[j], ring[i], inner[i]))
        ob = obj_from_bm(bm, f'tier{t}', 'flat:#2f3a2a:1')
        p.append(ob)
    finish(p, ao=True)
    export('pine', p)


if __name__ == '__main__':
    def terraces():
        terrace('terrace_a', 10.0, 8.0, 6.2, 'tex:factory_brick:3', 1)
        terrace('terrace_b', 10.0, 8.0, 5.6, 'tex:red_brick_03:2.4:#a88070', 2)
    todo = {f.__name__: f for f in (camera_platform, terraces, pine)}
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
