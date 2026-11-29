"""Cap texture sizes so the game downloads in a reasonable time (idempotent).
Tiling surface textures -> 1024 px; prop textures -> 1024 px, small hand props -> 512 px. JPEG quality 84."""
import os, subprocess, glob
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
SMALL = {'brass_candleholders', 'metal_trash_can', 'wooden_broom', 'wooden_bucket_01', 'wooden_bucket_02', 'wooden_stool_01', 'wooden_stool_02',
         'wicker_basket_01', 'wicker_basket_02', 'wooden_crate_01', 'wooden_crate_02', 'folding_wooden_stool', 'jug_01', 'pot_enamel_01', 'wooden_bowl_01',
         'brass_goblets', 'brass_vase_01', 'yellow_onion', 'wooden_spoon', 'wooden_cutting_board', 'vintage_oil_lamp', 'Lantern_01', 'tea_set_01',
         'mantel_clock_01', 'antique_ceramic_vase_01', 'marble_bust_01', 'wall_clock', 'croissant', 'carrot_cake', 'strawberry_chocolate_cake',
         'food_pomegranate_01', 'food_kiwi_01', 'food_lychee_01', 'food_apple_01', 'bananas', 'wine_bottles_01', 'potted_plant_01', 'potted_plant_02', 'flood_lights',
         'wooden_lantern_01', 'Megaphone_01', 'vintage_video_camera', 'brass_candleholders', 'CashRegister_01'}
def size(p):
    out = subprocess.run(['identify', '-format', '%w', p + '[0]'], capture_output=True, text=True).stdout
    return int(out or 0)
def shrink(p, cap):
    w = size(p); before = os.path.getsize(p)
    if w <= cap and (not p.endswith('.jpg') or before < 400_000): return 0
    args = ['mogrify', '-resize', f'{cap}x{cap}>']
    if p.endswith('.jpg'): args += ['-quality', '84', '-sampling-factor', '4:2:0', '-strip']
    else: args += ['-strip', '-define', 'png:compression-level=9']
    subprocess.run(args + [p], check=True)
    return before - os.path.getsize(p)
saved = 0
for p in glob.glob(os.path.join(ROOT, 'tex', '*', '*.jpg')):
    saved += shrink(p, 1024)
for p in glob.glob(os.path.join(ROOT, 'models', '*', 'textures', '*')):
    name = p.split(os.sep)[-3]
    saved += shrink(p, 512 if name in SMALL else 1024)
print('saved MB', round(saved / 1e6, 1))
