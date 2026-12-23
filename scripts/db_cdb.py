#!/usr/bin/env python3
"""CMaNGOS classic-db (GPL-3.0) tables the item and recipe pages need, parsed once and cached (scripts/db_pages.py).

Classic 1.12 data: drop chances, vendor stock and trainer prices on Forever can differ, so the pages mark what comes
only from here as "Classic data". Source: <SRC>/farm-finder/src/cdb.sql.gz.
  load() -> {'C': {npc: [name, sub, minlvl, maxlvl, rank, faction]}, 'G': {obj: name},
             'L': {item: [[kind, who, chance %, min, max, quest 0/1]]}   kind n npc, o object, i container item, s skinning
             'V': {item: [[npc, max count]]}, 'T': {spell: [[npc, cost, req skill, req skill value, req level]]}}
"""
import collections, gzip, json, os, re

SRC = os.environ.get('WF_SRC', '/mnt/project-files')
CACHE = os.environ.get('DB_CDB_CACHE', '/tmp/db-pages-cdb.json')
TOK = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")


def _tables(sql, name, want):
    m = re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S)
    if not m: return []
    cols = re.findall(r"^\s+`(\w+)`", m.group(1), re.M)
    idx = [cols.index(w) for w in want]
    rows = []
    for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
        r = None
        for t in TOK.finditer(mm.group(1)):
            s = t.group(0)
            if s == '(': r = []
            elif s == ')':
                if r is not None: rows.append([r[i] for i in idx])
                r = None
            elif r is not None:
                if s.startswith("'"): r.append(t.group(1).replace("\\'", "'"))
                elif s == 'NULL': r.append(None)
                else: r.append(float(s) if re.search(r'[.eE]', s) else int(s))
    return rows


def _group_chances(rows):
    """loot rows [entry, item, chance, group, min, max] -> {entry: [[item, chance %, min, max, quest]]}; references expanded
    one level ([entry, -ref] = every item of reference table ref, at that row's chance x the item's chance).
    Grouped rows with chance 0 share what the group's explicit chances leave (the game's own rule)."""
    by = collections.defaultdict(list)
    for e, it, ch, g, mn, mx in rows: by[e].append((it, ch, g, mn, mx))
    out = {}
    for e, l in by.items():
        grp = collections.defaultdict(list)
        for x in l:
            if x[2]: grp[x[2]].append(x)
        share = {}
        for g, xs in grp.items():
            fixed = sum(abs(x[1]) for x in xs if x[1]); zero = [x for x in xs if not x[1]]
            if zero: share[g] = max(0.0, 100.0 - fixed) / len(zero)
        res = []
        for it, ch, g, mn, mx in l:
            c = abs(ch) if ch else share.get(g, 100.0 if not g else 0.0)
            res.append([it, round(c, 3), mn, mx, 1 if ch < 0 else 0])
        out[e] = res
    return out


def load():
    src = os.path.join(SRC, 'farm-finder/src/cdb.sql.gz')
    st = os.stat(src)
    key = 'db7-%d-%d' % (st.st_size, int(st.st_mtime))
    if os.path.exists(CACHE):
        try:
            c = json.load(open(CACHE))
            if c.get('key') == key: return c
        except Exception: pass
    sql = gzip.open(src, 'rt', encoding='utf-8', errors='replace').read()
    C, lootid, skinid, trn, vtmp = {}, collections.defaultdict(list), collections.defaultdict(list), {}, {}
    for e, n, sub, lo, hi, rank, fac, lid, sid, tt, vt in _tables(sql, 'creature_template', ['Entry', 'Name', 'SubName', 'MinLevel', 'MaxLevel', 'Rank', 'Faction', 'LootId', 'SkinningLootId', 'TrainerTemplateId', 'VendorTemplateId']):
        C[e] = [n, sub or '', lo, hi, rank, fac]
        if lid: lootid[lid].append(e)
        if sid: skinid[sid].append(e)
        if tt: trn[e] = tt
        if vt: vtmp[e] = vt
    G, gloot = {}, collections.defaultdict(list)
    for e, n, ty, d1 in _tables(sql, 'gameobject_template', ['entry', 'name', 'type', 'data1']):
        if re.match(r'(Solid |Heavy )?(Fel Iron|Adamantite|Felsteel)( Bound)? Chest$', n): continue   # Outland's chests: not in this world (23 Dec: on 429 item pages)
        G[e] = n
        if ty in (3, 25) and d1: gloot[d1].append(e)
    cols = ['entry', 'item', 'ChanceOrQuestChance', 'groupid', 'mincountOrRef', 'maxcount']
    ref = _group_chances(_tables(sql, 'reference_loot_template', cols))
    L = collections.defaultdict(list)
    def add(tab, kind, owners):
        for e, rows in _group_chances(_tables(sql, tab, cols)).items():
            whos = owners(e)
            if not whos: continue
            for it, ch, mn, mx, q in rows:
                if mn < 0:   # a reference: its items at this row's chance x theirs (world drop tables: only if small)
                    sub = ref.get(-mn) or []
                    if len(sub) > 40: continue
                    for it2, ch2, mn2, mx2, q2 in sub:
                        if mn2 < 0: continue
                        for w in whos: L[it2].append([kind, w, round(ch * ch2 / 100.0, 3), mn2, max(mn2, mx2), q2])
                    continue
                for w in whos: L[it].append([kind, w, ch, mn, max(mn, mx), q])
    add('creature_loot_template', 'n', lambda e: lootid.get(e))
    add('skinning_loot_template', 's', lambda e: skinid.get(e))
    add('gameobject_loot_template', 'o', lambda e: gloot.get(e))
    add('item_loot_template', 'i', lambda e: [e])
    V = collections.defaultdict(list)
    vt_items = collections.defaultdict(list)
    for e, it, mc in _tables(sql, 'npc_vendor_template', ['entry', 'item', 'maxcount']): vt_items[e].append((it, mc))
    for e, it, mc in _tables(sql, 'npc_vendor', ['entry', 'item', 'maxcount']): V[it].append([e, mc])
    for npc, t in vtmp.items():
        for it, mc in vt_items.get(t, []): V[it].append([npc, mc])
    T = collections.defaultdict(list)
    tt_sp = collections.defaultdict(list)
    tc = ['entry', 'spell', 'spellcost', 'reqskill', 'reqskillvalue', 'reqlevel']
    for e, sp, cost, rs, rv, rl in _tables(sql, 'npc_trainer_template', tc): tt_sp[e].append([sp, cost, rs, rv, rl])
    for e, sp, cost, rs, rv, rl in _tables(sql, 'npc_trainer', tc): T[sp].append([e, cost, rs, rv, rl])
    for npc, t in trn.items():
        for sp, cost, rs, rv, rl in tt_sp.get(t, []): T[sp].append([npc, cost, rs, rv, rl])
    M = {}   # npc -> the map it stands on (dungeon maps name the dungeon)
    for e, mp in _tables(sql, 'creature', ['id', 'map']): M.setdefault(e, mp)
    # spell cooldowns (ms): crafts you can only make once a day or so (transmutes); Classic data
    SCD = {sp: max(rt, crt) for sp, rt, crt in _tables(sql, 'spell_template', ['Id', 'RecoveryTime', 'CategoryRecoveryTime']) if rt or crt}
    # the skill a recipe item asks for in Classic (to show when Forever's files say another number)
    IRS = {e: rk for e, cl, rk in _tables(sql, 'item_template', ['entry', 'class', 'RequiredSkillRank']) if cl == 9 and rk}
    # how a recipe is learned besides trainers and recipe items (board 5 Dec): a "learn spell" (effect 36) teaches it,
    # a quest gives it (RewSpell / RewSpellCast), or an NPC teaches it when you talk to them (gossip script: cast spell)
    LRN, SPN = {}, {}
    stc = ['Id', 'SpellName'] + ['Effect%d' % j for j in (1, 2, 3)] + ['EffectTriggerSpell%d' % j for j in (1, 2, 3)]
    for r in _tables(sql, 'spell_template', stc):
        SPN[r[0]] = r[1]
        for j in range(3):
            if r[2 + j] == 36 and r[5 + j]: LRN.setdefault(r[0], r[5 + j])
    QRS, QT = collections.defaultdict(list), {}
    for e, t, rs, rc in _tables(sql, 'quest_template', ['entry', 'Title', 'RewSpell', 'RewSpellCast']):
        QT[e] = t
        for x in {rs, rc} - {0, None}: QRS[x].append([e, t])
    COND = {r[0]: r[1:] for r in _tables(sql, 'conditions', ['condition_entry', 'type', 'value1', 'value2'])}
    def needs(c, depth=0):
        """what the gossip option asks first: [['s', skill line, value] | ['q', quest, title] | ['k', spell, name]];
        None when we can't say it plainly (an OR, or a condition type we don't read)"""
        if not c: return []
        r = COND.get(c)
        if not r or depth > 6: return None
        t, a, b = r
        if t == -1:
            x, y = needs(a, depth + 1), needs(b, depth + 1)
            return None if x is None or y is None else x + y
        if t == 7: return [['s', a, b]]                              # skill at least b
        if t == 8: return [['q', a, QT.get(a, '')]]                  # quest turned in
        if t == 17: return [['k', a, SPN.get(a, '')]] if b == 0 else []   # knows a spell (b 1 = must not know it yet: the recipe itself)
        return None
    scr = collections.defaultdict(set)
    for i, cmd, d in _tables(sql, 'dbscripts_on_gossip', ['id', 'command', 'datalong']):
        if cmd == 15 and d: scr[i].add(d)
    menu = collections.defaultdict(list)
    for m, a, cid in _tables(sql, 'gossip_menu_option', ['menu_id', 'action_script_id', 'condition_id']):
        for d in scr.get(a, ()): menu[m].append([d, needs(cid)])
    GSP = collections.defaultdict(list)   # spell -> [[npc, needs or None]]
    for e, g in _tables(sql, 'creature_template', ['Entry', 'GossipMenuId']):
        for d, nd in menu.get(g, ()): GSP[d].append([e, nd])
    c = {'key': key, 'C': C, 'G': G, 'L': L, 'V': V, 'T': T, 'M': M, 'SCD': SCD, 'IRS': IRS, 'LRN': LRN, 'QRS': QRS, 'GSP': GSP}
    try: json.dump(c, open(CACHE, 'w'))
    except Exception: pass
    return json.loads(json.dumps(c))


if __name__ == '__main__':
    import time
    t = time.time(); d = load()
    print('%.1f s: %d npcs, %d objects, %d items with loot, %d vendor items, %d trainer spells' % (
        time.time() - t, len(d['C']), len(d['G']), len(d['L']), len(d['V']), len(d['T'])))
    for i in ('2589', '4306', '5771', '2318'): print(i, (d['L'].get(i) or [])[:4], d['V'].get(i, [])[:3])
