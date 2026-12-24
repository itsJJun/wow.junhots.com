#!/usr/bin/env python3
"""Quest pages: the right side, and the right one of a giver's places (23 Dec: "A Donation of Runecloth" in Mulgore said
Alliance only; the Horde Shaman's Call of Earth sent you to Dun Morogh).
- Side: Blizzard's own quest data wins where it names one (it often names none, then ours stays).
- Place: somebody who stands in several zones is shown in the zone the quest's own words name, else, when the first place is a
  home of the other side, where the quest's other end is, else in a home of your side, else on neutral ground.
- A quest the other side's quest needs is for both sides, unless Blizzard names one: crossed().
- "Leads here" never names a quest only the other side can do, unless the quest needs it.
quest_pages.py calls fix(); on its own it corrects the files that are there, the
item pages' "Used in" and the world map's quest givers too: python3 scripts/quest_sides.py (needs PROJECT_FILES)"""
import glob, gzip, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, 'public/quest/data')
HOME = {'H': {'Mulgore', 'Durotar', 'Tirisfal Glades', 'Orgrimmar', 'Thunder Bluff', 'Undercity', 'The Barrens', 'Silverpine Forest'},
        'A': {'Elwynn Forest', 'Dun Morogh', 'Teldrassil', 'Stormwind City', 'Ironforge', 'Darnassus', 'Westfall', 'Loch Modan',
              'Darkshore', 'Redridge Mountains'}}


def official(bs):
    f = ((bs or {}).get('requirements') or {}).get('faction') or {}
    return {'HORDE': 'H', 'ALLIANCE': 'A'}.get(f.get('type'))


def named(zone, text):
    return bool(re.search(r'\b' + re.escape(re.sub(r'^The | City$', '', zone)) + r'\b', text or ''))


def pick(zones, now, other, side, said, story):
    """the zone to show, or None to leave it. zones: where they stand; said: the quest's task; story: its longer text."""
    says = [z for z in zones if named(z, said)]
    foe = HOME[{'H': 'A', 'A': 'H'}[side]] if side else set()
    if now not in says and len([z for z in says if z not in foe]) == 1: return [z for z in says if z not in foe][0]
    if now not in foe or now in says: return None
    says = [z for z in zones if z not in foe and named(z, story)]
    if len(says) == 1: return says[0]
    if other in zones and other not in foe: return other
    ok = [z for z in zones if z in HOME[side]] or [z for z in zones if z not in foe]
    return ok[0] if ok else None


def crossed(recs):
    """(quest, the quest before it) where one side's quest needs one that is said to be for the other side only: both sides must be able to
    do the first one (24 Dec: Orgrul's Corrupting Tears, Horde, needs his Outcast Necromancers, "Alliance only")"""
    out = []
    for q, r in recs.items():
        foe = lambda p: r.get('f') and (recs.get(p) or {}).get('f') and recs[p]['f'] != r['f']
        one = [p[0] for p in r.get('po') or []]
        out += [(q, p[0]) for p in r.get('pa') or [] if foe(p[0])] + [(q, p) for p in one if all(foe(x) for x in one)]
    return out


def fix(recs, BS, QN, QO, TR, NPCS):
    """recs {id: page record}; BS Blizzard's quests; QN, QO QuestieDB's people and objects; TR travel.json; NPCS npcs.json.
    Returns {id: [what changed]}."""
    import npc_sea_spots as SEA
    um_of, name = {}, {}
    for z in TR['zones']: um_of.setdefault(str(z[7]), z[0]); name[z[0]] = z[6]
    for a, z in NPCS['z'].items():
        if z[1]: um_of.setdefault(str(a), z[1]); name.setdefault(z[1], z[0])

    def spots(w):
        sp = (QN if w['k'] == 'n' else QO).get(str(w['id'])) or {}
        sp = sp.get('7' if w['k'] == 'n' else '4') or {}
        if isinstance(sp, list): sp = {str(j + 1): v for j, v in enumerate(sp) if v}
        out = {}
        for a, l in sp.items():
            xy = next((p for p in l if p and p[0] is not None and p[0] >= 0), None)
            if xy and um_of.get(str(a)): out.setdefault(name[um_of[str(a)]], [um_of[str(a)], round(xy[0], 1), round(xy[1], 1)])
        return out

    def spot(um, x, y):
        b = SEA.mini().get(str(um))
        if not b: return None, None
        c, x0, y0, x1, y1 = b
        r = {'c': c, 'wx': x1 - y / 100 * (x1 - x0), 'wy': y1 - x / 100 * (y1 - y0)}
        return SEA.pins(r), SEA.fly(r, TR['taxi'])

    ch = {}
    for q, r in recs.items():
        bs = BS.get(str(q)) or {}
        f = official(bs)
        if f and f != r.get('f'): ch.setdefault(q, []).append('side %s -> %s' % (r.get('f') or '-', f)); r['f'] = f
        for a, b in (('s', 't'), ('t', 's')):
            w, o = r.get(a) or {}, r.get(b) or {}
            if not w.get('id') or w.get('k') not in ('n', 'o') or not w.get('um'): continue
            zs = spots(w)
            if len(zs) < 2: continue
            z = pick(list(zs), w.get('z'), o.get('z'), r.get('f') or '', r.get('ot'), r.get('d'))
            if z and z != w.get('z'):
                ch.setdefault(q, []).append('%s: %s -> %s' % (w['n'], w.get('z'), z))
                w['um'], w['x'], w['y'] = zs[z]; w['z'] = z; w['pin'], w['fly'] = spot(*zs[z])
    for q, p in crossed(recs):
        if official(BS.get(str(p))): continue
        ch.setdefault(p, []).append('side %s -> both (%d %s needs it)' % (recs[p]['f'], q, recs[q]['n'])); recs[p]['f'] = ''
    for q, r in recs.items():
        need = {p[0] for k in ('pa', 'po') for p in r.get(k) or []}
        keep = [p for p in r.get('pv') or [] if p[0] in need or not (r.get('f') and (recs.get(p[0]) or {}).get('f') and recs[p[0]]['f'] != r['f'])]
        if keep != (r.get('pv') or []): ch.setdefault(q, []).append('leads here: only your side'); r['pv'] = keep
    return ch


def main():
    src = os.environ.get('PROJECT_FILES', '/mnt/project-files')
    rd = lambda *p: json.load(open(os.path.join(*p), encoding='utf-8'))
    BS = json.load(gzip.open(sorted(glob.glob(os.path.join(src, 'blizzard-static/static-*.json.gz')))[-1]))['quests']
    QD = rd(src, 'level-route/qdb-28nov-questie.json')
    files = {f: rd(f) for f in sorted(glob.glob(OUT + '/q[0-9]*.json'))}
    was = {f: json.dumps(d) for f, d in files.items()}
    recs = {int(k): v for d in files.values() for k, v in d.items()}
    ch = fix(recs, BS, QD['Npc'], QD['Object'], rd(REPO, 'public/level-route/data/travel.json'), rd(REPO, 'public/data/npcs.json'))
    for q, l in sorted(ch.items()): print(q, recs[q]['n'], '|', '; '.join(l))
    if ch:
        import quest_chain, quest_mine
        quest_chain.add_chains(recs)
        idx = rd(OUT, 'index.json')
        for q in ch:
            i, r = idx['q'][str(q)], recs[q]
            i[3] = r['f']
            if not r.get('dn'): i[2] = r['s'].get('z') or i[2]
        dump = lambda o, p: json.dump(o, open(p, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
        for f, d in files.items():
            if d != json.loads(was[f]): dump(d, f)
        dump(idx, os.path.join(OUT, 'index.json'))
        quest_mine.write_mine(recs)
    print('%d quests changed' % len(ch))
    n = 0   # item pages: "Used in" names the quest's side
    for f in sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9]*.json'))):
        d, c = rd(f), 0
        for x in d.values():
            for e in (x.get('use') or {}).get('q') or []:
                r = recs.get(e[0])
                if r and len(e) == 6 and e[5] != (r.get('f') or ''): e[5] = r.get('f') or ''; c += 1
        if c: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False); n += c
    print('%d sides changed on item pages' % n)
    import world_map; world_map.quests_only()


if __name__ == '__main__':
    main()
