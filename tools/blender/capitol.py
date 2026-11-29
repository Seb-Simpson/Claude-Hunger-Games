"""
Capitol landmarks: a few hero buildings that make the skyline unmistakable from the train.
Everything is glossy, candy-coloured and gilded: the Capitol as processed food. Run:
  blender-venv/bin/python tools/blender/capitol.py [name ...]
Origins at ground centre; heights in metres (these are 150-320 m towers).
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from lib import reset, box, cylinder, lathe, finish, export, obj_from_bm, join
from d12_props import tube

GOLD = 'flat:#e2b24c:0.18'
PINK = 'flat:#ff5fa8:0.16'
MINT = 'flat:#46e0b8:0.16'
LEMON = 'flat:#ffe14a:0.18'
LILAC = 'flat:#b98cff:0.16'
TANGERINE = 'flat:#ff8a2e:0.18'
WHITE = 'flat:#fff8f2:0.14'
GLASS_PINK = 'flat:#ff9ccc:0.06'
GLASS_TEAL = 'flat:#7ff0e4:0.06'


def twisted_tower():
    """A twisting glass shaft: square floor plates rotating as they rise, with gold slab edges every few floors."""
    reset()
    p = []
    H, n = 240, 60
    bm = bmesh.new()
    rings = []
    for i in range(n + 1):
        t = i / n
        z = t * H
        a = t * math.radians(110)
        s = 16 * (1 - 0.35 * t)
        rings.append([bm.verts.new((s * math.cos(a + k * math.pi / 2 + math.pi / 4) * 1.414, s * math.sin(a + k * math.pi / 2 + math.pi / 4) * 1.414, z)) for k in range(4)])
    for i in range(n):
        for k in range(4):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    p.append(obj_from_bm(bm, 'shaft', GLASS_PINK))
    for i in range(0, n + 1, 4):  # gold floor bands
        t = i / n
        s = 16 * (1 - 0.35 * t) + 0.6
        b = box(f'band{i}', (2 * s, 2 * s, 1.0), loc=(0, 0, t * H), material=GOLD, rot=(0, 0, t * math.radians(110)))
        p.append(b)
    p.append(lathe('crown', [(0.0, 0.0), (10.5, 0.0), (8, 6), (3, 14), (0.6, 40), (0.0, 42)], loc=(0, 0, H), material=GOLD, segments=24))
    finish(p, ao=False)
    export('capitol_twist', p)


def dome():
    """A ribbed dome on a colonnaded drum: the Training Center, where the tributes will live."""
    reset()
    p = []
    p.append(cylinder('drum', 70, 30, loc=(0, 0, 15), material=WHITE, verts=48))
    for k in range(36):
        a = k / 36 * math.tau
        p.append(cylinder(f'col{k}', 2.2, 28, loc=(math.cos(a) * 72, math.sin(a) * 72, 14), material=WHITE, verts=12))
    p.append(cylinder('entab', 75, 4, loc=(0, 0, 30), material=GOLD, verts=48))
    prof = [(0.0, 0.0)] + [(72 * math.cos(t * math.pi / 2), 60 * math.sin(t * math.pi / 2)) for t in [i / 16 for i in range(17)]]
    prof = [(r, z) for (r, z) in reversed(prof)]
    prof = [(72, 0)] + [(72 * math.cos(t * math.pi / 2), 60 * math.sin(t * math.pi / 2)) for t in [i / 16 for i in range(1, 17)]]
    d = lathe('shell', [(r, z) for (r, z) in prof] + [(0.0, 60)], loc=(0, 0, 32), material=GLASS_TEAL, segments=64)
    p.append(d)
    for k in range(24):  # gold ribs over the glass
        a = k / 24 * math.tau
        pts = [(73 * math.cos(t * math.pi / 2) * math.cos(a), 73 * math.cos(t * math.pi / 2) * math.sin(a), 32 + 61 * math.sin(t * math.pi / 2)) for t in [i / 16 for i in range(17)]]
        p.append(tube(f'rib{k}', pts, 1.2, GOLD))
    p.append(lathe('lantern', [(0.0, 0.0), (9, 0.0), (9, 10), (12, 11), (3, 22), (0.5, 38), (0.0, 40)], loc=(0, 0, 92), material=GOLD, segments=24))
    finish(p, ao=False)
    export('capitol_dome', p)


def spire():
    """The President's tower: white stone shaft with set-backs, gold rings, a crown and a needle."""
    reset()
    p = []
    z, r = 0, 22
    for k, (h, col) in enumerate(((70, WHITE), (60, LILAC), (55, WHITE), (45, PINK), (35, WHITE))):
        p.append(cylinder(f'seg{k}', r, h, loc=(0, 0, z + h / 2), material=col, verts=32, r2=r * 0.9))
        p.append(cylinder(f'ring{k}', r + 1.5, 2.4, loc=(0, 0, z + h), material=GOLD, verts=32))
        for j in range(16):  # vertical fins
            a = j / 16 * math.tau
            p.append(box(f'fin{k}{j}', (0.8, 2.2, h * 0.92), loc=(math.cos(a) * r * 0.97, math.sin(a) * r * 0.97, z + h / 2), material=GOLD, rot=(0, 0, a)))
        z += h; r *= 0.78
    for j in range(8):  # the crown
        a = j / 8 * math.tau
        p.append(tube(f'crown{j}', [(math.cos(a) * r, math.sin(a) * r, z), (math.cos(a) * r * 1.5, math.sin(a) * r * 1.5, z + 18), (math.cos(a) * r * 0.4, math.sin(a) * r * 0.4, z + 34)], 1.0, GOLD))
    p.append(cylinder('needle', 0.4, 70, loc=(0, 0, z + 50), material=GOLD, verts=8, r2=0.05))
    p.append(lathe('orb', [(0.0, 0.0), (3.5, 1.5), (4, 4), (3.5, 6.5), (0.0, 8)], loc=(0, 0, z + 18), material=PINK, segments=20))
    finish(p, ao=False)
    export('capitol_spire', p)


def ziggurat():
    """Stepped terraces with hanging gardens spilling over each level, in sugared colours."""
    reset()
    p = []
    cols = [TANGERINE, LEMON, MINT, PINK, LILAC, WHITE]
    z, w = 0, 120
    for k in range(6):
        h = 18
        p.append(box(f'step{k}', (w, w * 0.8, h), loc=(0, 0, z + h / 2), material=cols[k], bevel=1.2, segs=2))
        p.append(box(f'garden{k}', (w - 3, w * 0.8 - 3, 2.5), loc=(0, 0, z + h + 1.2), material='flat:#3ccf5a:0.6'))
        rnd = random.Random(k)
        for j in range(int(w / 6)):  # vines spilling over the edge
            x = -w / 2 + 3 + j * 6
            p.append(box(f'vine{k}{j}', (3.5, 1.2, 6 + rnd.random() * 9), loc=(x, -w * 0.4 - 0.4, z + h - 3), material='flat:#2fb54e:0.7'))
        p.append(box(f'glaze{k}', (w * 0.9, 0.4, h * 0.55), loc=(0, -w * 0.4 - 0.1, z + h * 0.45), material=GLASS_TEAL))
        z += h + 2.5; w *= 0.8
    p.append(lathe('cap', [(0.0, 0.0), (14, 0.0), (10, 10), (0.0, 26)], loc=(0, 0, z), material=GOLD, segments=24))
    finish(p, ao=False)
    export('capitol_ziggurat', p)


if __name__ == '__main__':
    todo = {f.__name__: f for f in (twisted_tower, dome, spire, ziggurat)}
    for n in (sys.argv[1:] or list(todo)):
        try:
            todo[n]()
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e)
