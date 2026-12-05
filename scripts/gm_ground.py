"""Gathering map, both continents (5 Dec, Jun: zooming in showed a blurred continent picture, not the real ground).

The real ground is the game's minimap tiles (public/level-route/data/maps/t/<map>_<row>_<col>.webp, 512 px, one per
533 yards). A zoomed-out continent needs hundreds of them, so this joins them into 512 px pictures at two sizes:
t16/ (16 x 16 tiles, 32 px a tile, from the first zoom step), t4/ (4 x 4 tiles, 128 px a tile, from 2.6x);
gather.js shows the full 512 px tiles from 7x. Run by hand after the tiles change: python3 scripts/gm_ground.py
"""
import os, re
import numpy
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(REPO, 'public', 'level-route', 'data', 'maps', 't')
OUT = os.path.join(REPO, 'public', 'level-route', 'data', 'maps', 't4')


def build(n):
    """n x n tiles per 512 px picture -> maps/t<n>/<map>_<row//n>_<col//n>.webp"""
    out = os.path.join(os.path.dirname(OUT), 't%d' % n); px = 512 // n
    os.makedirs(out, exist_ok=True)
    blocks = {}
    for f in os.listdir(T):
        m = re.match(r'^(\d+)_(\d+)_(\d+)\.webp$', f)
        if m: blocks.setdefault((m[1], int(m[2]) // n, int(m[3]) // n), []).append((int(m[2]), int(m[3]), f))
    size = 0
    for (mp, R, C), tiles in sorted(blocks.items()):
        im = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
        for r, c, f in tiles:
            im.paste(Image.open(os.path.join(T, f)).convert('RGBA').resize((px, px), Image.LANCZOS), ((c % n) * px, (r % n) * px))
        # the minimap's black water turns see-through, so while zooming in the painted sea shows instead of black steps
        r, g, b, a = im.split()
        lum = Image.merge('RGB', (r, g, b)).convert('L').point(lambda v: 0 if v <= 10 else 255 if v >= 30 else (v - 10) * 255 // 20)
        im.putalpha(Image.fromarray(numpy.minimum(numpy.asarray(a), numpy.asarray(lum))))
        p = os.path.join(out, f'{mp}_{R}_{C}.webp')
        im.save(p, 'WEBP', quality=86, method=6)
        size += os.path.getsize(p)
    print(f'{len(blocks)} ground pictures ({n} x {n} tiles) -> {out} ({size // 1024} KB)')


def main():
    build(16)   # the whole continent, sharp from the first zoom step (32 px a tile)
    build(4)    # closer (128 px a tile)


if __name__ == '__main__':
    main()
