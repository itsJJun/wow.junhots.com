#!/usr/bin/env python3
"""The Dungeons page's boss pictures: the game's own Dungeon Journal portraits (interface/encounterjournal/ui-ej-boss-<name>.blp).

  python3 scripts/dungeon_boss_portraits.py     (run again after the dungeon data is rebuilt)

The Forever client ships these files (wago.tools serves them from build WF_BUILD). A boss gets a picture only when the
file's name is the boss's own name (letters and digits, any case), or one of the few spellings in ALIAS that we checked
by hand. Bosses in the dungeons Forever added are never matched: their names are new, so a file with the same name is
some other creature from a later expansion (City of Dalaran's "Mana Devourer" would get Karazhan's).

Writes:
  public/dungeons/boss/<file id>.webp   128x64, shown at 64x32 (sharp on 2x screens)
  public/dungeons/boss/files.json       {"f": {file id: the game's file name}, "alike": [[name, name], ...]}: the checks test every
                                        match, and every pair of pictures that look alike (Blizzard drew some bosses from the
                                        same model: the Gordok ogres, Omokk and Urok) must be on their reviewed list
  dungeons.json boss "pt" = file id
"""
import io, itertools, json, os, re, sys, urllib.request
from PIL import Image, ImageChops, ImageStat

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(REPO, 'public/dungeons/data/dungeons.json')
OUT = os.path.join(REPO, 'public/dungeons/boss')
BUILD = os.environ.get('WF_BUILD', '1.60.1.71309')
CACHE = os.environ.get('WF_CASC', os.path.expanduser('~/.cache/wowf-casc/' + BUILD))
FOREVER_ONLY = {'hall-of-thanes', 'ruins-of-lordaeron', 'excavation-site-wetlands', 'city-of-dalaran', 'the-drowned-city',
                'kroldok-stronghold', 'alcaz-prison', 'blackmaw-hold', 'shapers-terrace'}
ALIAS = {"Shadowpriest Sezz'ziz": 'shadowpriest sezzizz', 'Emperor Dagran Thaurissan': 'emperor thaurissan'}
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'wow-junhots-site-build'})
    return urllib.request.urlopen(req, timeout=60).read()


def blp(fid):
    f = os.path.join(CACHE, '%d.blp' % fid)
    if not os.path.exists(f):
        os.makedirs(CACHE, exist_ok=True)
        open(f + '.part', 'wb').write(get('https://wago.tools/api/casc/%d?version=%s' % (fid, BUILD)))
        os.replace(f + '.part', f)
    im = Image.open(f).convert('RGBA')
    if im.size != (128, 64): sys.exit('%d: %r, not 128x64' % (fid, im.size))
    return im


def main():
    files = {}
    for fid, path in sorted(json.loads(get('https://wago.tools/api/files?search=ui-ej-boss-')).items(), key=lambda x: int(x[0])):
        m = re.search(r'/ui-ej-boss-(.+)\.blp$', path)
        if m: files.setdefault(norm(m.group(1)), (int(fid), m.group(1)))   # the oldest file of a name (Ghamoo-ra has two)
    D = json.load(open(P))
    os.makedirs(OUT, exist_ok=True)
    names, n, tot = {}, 0, 0
    for d in D['d']:
        for b in d['b']:
            b.pop('pt', None)
            if b.get('tr') or b.get('ch'): continue
            tot += 1
            hit = None if d['s'] in FOREVER_ONLY else files.get(norm(ALIAS.get(b['n'], b['n'])))
            if not hit: continue
            fid, fname = hit
            b['pt'] = fid; n += 1; names[fid] = fname
            out = os.path.join(OUT, '%d.webp' % fid)
            if not os.path.exists(out): blp(fid).save(out, 'WEBP', quality=88, method=6)
    keep = {'%d.webp' % f for f in names} | {'files.json'}
    for f in os.listdir(OUT):
        if f not in keep: os.remove(os.path.join(OUT, f))
    # pictures that look alike: on black, grey, 32x16, mean difference under 7 (of 255)
    def small(f):
        bg = Image.new('RGBA', (128, 64), (0, 0, 0, 255)); bg.alpha_composite(blp(f)); return bg.convert('L').resize((32, 16))
    sm = {f: small(f) for f in names}
    alike = sorted(sorted([names[a], names[b]]) for a, b in itertools.combinations(sorted(sm), 2) if ImageStat.Stat(ImageChops.difference(sm[a], sm[b])).mean[0] < 7)
    json.dump({'f': {str(k): v for k, v in sorted(names.items())}, 'alike': alike}, open(os.path.join(OUT, 'files.json'), 'w'), indent=0, ensure_ascii=False)
    json.dump(D, open(P, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('boss pictures: %d of %d bosses, %d files, %d KB' % (n, tot, len(names), sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024))


if __name__ == '__main__':
    main()
