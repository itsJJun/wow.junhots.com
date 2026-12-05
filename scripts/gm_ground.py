"""Gathering map, both continents (5 Dec, Jun: zooming in showed a blurred continent picture, not the real ground).

The real ground is the game's minimap tiles (public/level-route/data/maps/t/<map>_<row>_<col>.webp, 512 px, one per
533 yards). A zoomed-out continent needs hundreds of them, so this joins them into 512 px pictures at two sizes:
t16/ (16 x 16 tiles, 32 px a tile, from the first zoom step), t4/ (4 x 4 tiles, 128 px a tile, from 2.6x).
From 7x gather.js shows the full tiles; those that touch water or the coast are copied to tw/ (list in tw/index.json).

In all three the minimap's black water is see-through (the page's sea colour shows) and the ground fades out over about
half a tile where the game has no tile next to it, so coasts end soft instead of in tile-sized stair steps (board review).
Run by hand after the tiles change: python3 scripts/gm_ground.py
"""
import json, os, re
import numpy
from PIL import Image, ImageFilter

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = os.path.join(REPO, 'public', 'level-route', 'data', 'maps')
T = os.path.join(MAPS, 't')
TILES = {}   # map -> set of (row, col)
for f in os.listdir(T):
    m = re.match(r'^(\d+)_(\d+)_(\d+)\.webp$', f)
    if m: TILES.setdefault(m[1], set()).add((int(m[2]), int(m[3])))


def edge(mp, r0, c0, n, px):
    """0-1 per pixel for the n x n tiles from (r0, c0), px pixels a tile: 1 inside the game's tiles, easing to 0 over about
    half a tile where no tile is next to it (the corners round off). Worked out at up to 64 px a tile, then smoothed up."""
    if px > 64: return numpy.asarray(Image.fromarray((edge(mp, r0, c0, n, 64) * 255).astype(numpy.uint8)).resize((n * px, n * px), Image.BILINEAR)).astype(float) / 255
    pad = 2; g = numpy.zeros((n + 2 * pad, n + 2 * pad), numpy.uint8)
    for r in range(n + 2 * pad):
        for c in range(n + 2 * pad):
            if (r0 + r - pad, c0 + c - pad) in TILES[mp]: g[r, c] = 255
    big = Image.fromarray(g).resize(((n + 2 * pad) * px, (n + 2 * pad) * px), Image.NEAREST).filter(ImageFilter.GaussianBlur(px * .3))
    a = numpy.asarray(big).astype(float)[pad * px:(pad + n) * px, pad * px:(pad + n) * px] / 255
    return numpy.clip((a - .5) / .42, 0, 1)


def seethrough(im, mult):
    """black water -> see-through, then the coast fade"""
    rgb = numpy.asarray(im.convert('RGB')).astype(float)
    lum = rgb @ [.299, .587, .114]
    w = numpy.clip((lum - 10) / 20, 0, 1)
    a = numpy.asarray(im.getchannel('A')).astype(float) / 255
    out = im.copy(); out.putalpha(Image.fromarray((numpy.minimum(a, w) * mult * 255).round().astype(numpy.uint8)))
    return out


def build(n):
    """n x n tiles per 512 px picture -> maps/t<n>/<map>_<row//n>_<col//n>.webp"""
    out = os.path.join(MAPS, 't%d' % n); px = 512 // n
    os.makedirs(out, exist_ok=True)
    blocks = {}
    for mp, ts in TILES.items():
        for r, c in ts: blocks.setdefault((mp, r // n, c // n), []).append((r, c))
    size = 0
    for (mp, R, C), tiles in sorted(blocks.items()):
        im = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
        for r, c in tiles:
            im.paste(Image.open(os.path.join(T, f'{mp}_{r}_{c}.webp')).convert('RGBA').resize((px, px), Image.LANCZOS), ((c % n) * px, (r % n) * px))
        im = seethrough(im, edge(mp, R * n, C * n, n, px))
        p = os.path.join(out, f'{mp}_{R}_{C}.webp')
        im.save(p, 'WEBP', quality=86, method=6)
        size += os.path.getsize(p)
    print(f'{len(blocks)} ground pictures ({n} x {n} tiles) -> {out} ({size // 1024} KB)')


def build_full():
    """the game's own 512 px tiles where they touch water or the coast -> tw/<map>_<row>_<col>.webp (+ index.json)"""
    out = os.path.join(MAPS, 'tw'); os.makedirs(out, exist_ok=True)
    idx, size = {}, 0
    for mp, ts in sorted(TILES.items()):
        for r, c in sorted(ts):
            im = Image.open(os.path.join(T, f'{mp}_{r}_{c}.webp')).convert('RGBA')
            lum = numpy.asarray(im.convert('L'))
            coast = any((r + dr, c + dc) not in ts for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if (lum <= 10).mean() < .01 and not coast: continue
            mult = edge(mp, r, c, 1, 512) if coast else 1
            p = os.path.join(out, f'{mp}_{r}_{c}.webp')
            seethrough(im, mult).save(p, 'WEBP', quality=80, alpha_quality=40, method=4)
            size += os.path.getsize(p); idx.setdefault(mp, []).append(f'{r}_{c}')
    json.dump(idx, open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))
    print(f'{sum(map(len, idx.values()))} full tiles with water or coast -> {out} ({size // 1024} KB)')


def main():
    import sys
    if 'full' not in sys.argv[1:]:
        build(16)   # the whole continent, sharp from the first zoom step (32 px a tile)
        build(4)    # closer (128 px a tile)
    build_full()


if __name__ == '__main__':
    main()
