#!/usr/bin/env python3
"""
Sampled instruments for the score: single notes from the FluidR3 General MIDI soundfont (Frank Wen, CC BY 3.0),
as rendered to MP3 by github.com/gleitz/midi-js-soundfonts. Keeps every third semitone in each instrument's useful
range (the game pitches between them), written to public/assets/audio/inst/<instrument>/<note>.mp3.
Credit: see public/assets/audio/README.txt.
"""
import base64, json, os, re, sys, urllib.request

SRC = 'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM/{}-mp3.js'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'audio', 'inst')
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
# instrument: (lowest midi, highest midi)
INSTRUMENTS = {
    'acoustic_grand_piano': (33, 96), 'string_ensemble_1': (36, 88), 'cello': (36, 69), 'violin': (55, 96),
    'french_horn': (41, 77), 'trumpet': (55, 84), 'trombone': (36, 70), 'timpani': (36, 57), 'choir_aahs': (48, 79),
    'orchestral_harp': (36, 91), 'flute': (60, 96), 'oboe': (58, 91), 'celesta': (60, 96), 'tremolo_strings': (36, 84),
}

def name(n): return NAMES[n % 12] + str(n // 12 - 1)

for inst, (lo, hi) in INSTRUMENTS.items():
    if len(sys.argv) > 1 and inst not in sys.argv[1:]: continue
    d = os.path.join(OUT, inst); os.makedirs(d, exist_ok=True)
    js = urllib.request.urlopen(SRC.format(inst), timeout=60).read().decode()
    notes = dict(re.findall(r'"([A-G]b?\d)":\s*"data:audio/mp3;base64,([^"]+)"', js))
    kept = []
    for n in range(lo, hi + 1, 3):
        k = name(n)
        if k in notes:
            open(os.path.join(d, k + '.mp3'), 'wb').write(base64.b64decode(notes[k])); kept.append(n)
    json.dump(kept, open(os.path.join(d, 'notes.json'), 'w'))
    print(inst, len(kept), 'notes', sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) // 1024, 'KB')
