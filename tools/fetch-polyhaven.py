"""Download CC0 assets from Poly Haven into public/assets. Usage: python3 tools/fetch-polyhaven.py"""
import json, os, sys, urllib.request
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
API = 'https://api.polyhaven.com/files/'
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 asset-fetch'})
    with urllib.request.urlopen(req, timeout=120) as r: return r.read()
def save(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url); open(path, 'wb').write(data); print('  ', os.path.relpath(path, ROOT), len(data)//1024, 'KB')

HDRIS = {'bell_park_dawn': '2k', 'kloofendal_48d_partly_cloudy_puresky': '2k', 'aarfontein_dawn_2': '2k'}
TEXTURES = ['cobblestone_floor_04', 'brown_mud_dry', 'old_planks_02', 'distressed_painted_planks', 'corrugated_iron_02',
            'large_red_bricks', 'factory_brick', 'grey_plaster', 'old_wooden_floor_01', 'concrete_floor_worn_001',
            'dark_wood', 'forest_floor', 'gravel_road', 'rusty_metal_02', 'red_brick_03', 'wood_planks_dirt',
            'black_walnut_veneer_02', 'velour_velvet', 'quatrefoil_jacquard_fabric', 'marble_01', 'marble_tiles', 'terrazzo_tiles',
            'rectangular_facade_tiles', 'concrete_tile_facade', 'metal_plate', 'leather_white', 'brushed_concrete', 'coast_sand_rocks_02',
            'weathered_plank_siding', 'wood_peeling_paint_weathered', 'weathered_peeling_timber', 'rough_wood', 'raw_plank_wall', 'peeling_painted_wall', 'wood_table_worn', 'weathered_planks']
MODELS = ['WoodenTable_01', 'WoodenChair_01', 'wooden_crate_01', 'Barrel_01', 'street_lamp_01', 'Lantern_01',
          'wooden_bucket_01', 'metal_trash_can', 'painted_wooden_bench', 'old_bed_frame', 'vintage_suitcase',
          'wicker_basket_01', 'wooden_stool_01', 'Megaphone_01', 'vintage_video_camera', 'flood_lights',
          'hanging_industrial_lamp', 'barrel_stove', 'shrub_01', 'grass_medium_01',
          'rock_moss_set_01', 'tree_stump_01', 'painted_wooden_cabinet', 'Rockingchair_01', 'pot_enamel_01',
          'wooden_bowl_01', 'jug_01', 'ArmChair_01', 'ornate_mirror_01', 'GreenChair_01', 'dead_tree_trunk',
          'modular_electricity_poles', 'wooden_lantern_01', 'painted_wooden_shelves', 'stone_fire_pit',
          'WoodenTable_03', 'wooden_stool_02', 'wooden_table_02', 'small_wooden_table_01', 'folding_wooden_stool', 'wooden_crate_02',
          'Chandelier_01', 'Chandelier_02', 'Sofa_01', 'sofa_03', 'coffee_table_round_01', 'wine_bottles_01', 'brass_goblets', 'tea_set_01',
          'croissant', 'strawberry_chocolate_cake', 'carrot_cake', 'food_pomegranate_01', 'food_kiwi_01', 'food_lychee_01', 'food_apple_01', 'bananas',
          'side_table_01', 'mid_century_lounge_chair', 'modern_arm_chair_01', 'potted_plant_01', 'potted_plant_02', 'round_wooden_table_01',
          'dining_chair_02', 'GothicBed_01', 'throw_pillows_01', 'ClassicNightstand_01', 'brass_candleholders', 'lantern_chandelier_01', 'brass_vase_01',
          'vintage_grandfather_clock_01', 'ClassicConsole_01', 'Ottoman_01', 'fancy_picture_frame_01', 'fancy_picture_frame_02', 'mantel_clock_01',
          'marble_bust_01', 'decorative_book_set_01', 'antique_ceramic_vase_01', 'Chandelier_03', 'sofa_02', 'vintage_cabinet_01', 'side_table_tall_01',
          'GothicCommode_01', 'vintage_oil_lamp', 'wooden_cutting_board', 'wooden_spoon', 'yellow_onion', 'wooden_broom', 'wooden_bucket_02',
          'wicker_basket_02', 'CashRegister_01', 'wooden_barrels_01', 'street_lamp_02', 'standing_chalkboard_01', 'wooden_ladder', 'wall_clock',
          'vintage_day_bed', 'desk_lamp_arm_01', 'wooden_display_shelves_01', 'painted_wooden_nightstand',
          'BarberShopChair_01', 'CoffeeCart_01', 'modern_coffee_table_01',
          'modern_ceiling_lamp_01', 'calathea_orbifolia_01', 'pachira_aquatica_01', 'potted_plant_04', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'brass_vase_02', 'brass_vase_03', 'standing_picture_frame_01', 'modern_coffee_table_02', 'modern_wooden_cabinet', 'bronze_whale_statue', 'gothic_statue', 'chinese_screen_panels', 'marble_bust_01', 'book_encyclopedia_set_01']

def hdri(name, res):
    f = json.loads(get(API + name))['hdri'][res]['hdr']
    save(f['url'], os.path.join(ROOT, 'hdri', f'{name}_{res}.hdr'))

def texture(name, res='2k'):
    f = json.loads(get(API + name))
    maps = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'AO': 'ao', 'Displacement': 'disp'}
    for key, short in maps.items():
        if key in f and res in f[key]:
            fmt = 'jpg' if 'jpg' in f[key][res] else 'png'
            save(f[key][res][fmt]['url'], os.path.join(ROOT, 'tex', name, f'{short}.{fmt}'))

def model(name, res='1k'):
    f = json.loads(get(API + name))['gltf'][res]['gltf']
    d = os.path.join(ROOT, 'models', name)
    save(f['url'], os.path.join(d, f'{name}.gltf'))
    for rel, inc in f.get('include', {}).items():
        save(inc['url'], os.path.join(d, rel))

only = sys.argv[1:]
for kind, items in (('hdri', HDRIS.items()), ('tex', TEXTURES), ('model', MODELS)):
    if only and kind not in only: continue
    for it in items:
        try:
            if kind == 'hdri': hdri(*it)
            elif kind == 'tex': texture(it)
            else: model(it)
        except Exception as e: print('FAILED', kind, it, e, file=sys.stderr)
