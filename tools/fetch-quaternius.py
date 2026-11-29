"""Download CC0 Quaternius characters (mirrored on GitHub) into public/assets/chars/q."""
import json, os, urllib.request, urllib.parse
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'chars', 'q')
K = 'https://raw.githubusercontent.com/kirbycope/godot-3d-player-controller-v2/main/assets/'
LFS = 'https://media.githubusercontent.com/media/series-ai/jam-ready-assets/main/'
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch'}), timeout=120) as r: return r.read()
def save(data, path):
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(data); print(' ', os.path.relpath(path, ROOT), len(data) // 1024, 'KB')
def gltf(folder, name, out):
    base = K + urllib.parse.quote(folder) + '/'
    j = json.loads(get(base + name + '.gltf'))
    save(json.dumps(j).encode(), os.path.join(ROOT, out, name + '.gltf'))
    for uri in [b['uri'] for b in j.get('buffers', [])] + [i['uri'] for i in j.get('images', []) if 'uri' in i]:
        p = os.path.join(ROOT, out, uri)
        if not os.path.exists(p): save(get(base + urllib.parse.quote(uri)), p)
for n in ['Male_Peasant', 'Female_Peasant', 'Male_Ranger', 'Female_Ranger']: gltf('modular_character_outfits/Outfits', n, 'outfits')
for n in ['Superhero_Male_FullBody', 'Superhero_Female_FullBody']: gltf('universal_base_characters/Base Characters', n, 'base')
for n in ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Hair_BuzzedFemale', 'Eyebrows_Female', 'Eyebrows_Regular']: gltf('universal_base_characters/Hairstyles/Rigged', n, 'hair')
for p, n in [('quaternius-universal-animation-library/3D/characters/', 'UAL1_Standard.glb'), ('quaternius-universal-animation-library-2/3D/characters/', 'UAL2_Standard.glb')]:
    save(get(LFS + p + n), os.path.join(ROOT, 'anim', n))
