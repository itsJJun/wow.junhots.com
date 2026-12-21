#!/usr/bin/env python3
"""What an addon puts into the shared game: globals it writes, named frames, slash commands, saved variables, key
bindings, events, hooks on Blizzard frames/functions, quest/gossip actions, map and tooltip hooks.

Static only (reads the files, runs nothing), so it works on any addon, ours or another author's. The gate
(gate.py) compares our addon's fingerprint with the fingerprints of the third-party addons Jun has installed.

  python3 scripts/addon_gate/fingerprint.py <AddOns folder or one addon folder> [-o out.json]

Needs `luajit` on PATH (apt install luajit) for the exact list of global writes (GSET in its bytecode listing).
"""
import json, os, re, subprocess, sys

ALLCAPS = re.compile(r'^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$')
# quest / gossip actions an addon can take for you (auto-accept, auto turn-in, auto-pick)
QUEST_ACTIONS = ['AcceptQuest', 'CompleteQuest', 'GetQuestReward', 'DeclineQuest', 'CloseQuest', 'SelectActiveQuest',
                 'SelectAvailableQuest', 'SelectGossipOption', 'SelectGossipActiveQuest', 'SelectGossipAvailableQuest',
                 'AcknowledgeAutoAcceptQuest', 'C_GossipInfo.SelectOption', 'C_GossipInfo.SelectActiveQuest',
                 'C_GossipInfo.SelectAvailableQuest', 'C_GossipInfo.CloseGossip', 'CloseGossip', 'QuestDetailAcceptButton_OnClick',
                 'C_QuestLog.AbandonQuest', 'TakeTaxiNode']
# Blizzard frames whose look or behaviour two addons can fight over
BLIZZ_FRAMES = ['UIParent', 'WorldFrame', 'WorldMapFrame', 'Minimap', 'MinimapCluster', 'QuestFrame', 'GossipFrame',
                'QuestFrameRewardPanel', 'QuestFrameDetailPanel', 'QuestFrameProgressPanel', 'QuestFrameGreetingPanel',
                'QuestInfoFrame', 'QuestInfoRewardsFrame', 'ObjectiveTrackerFrame', 'QuestLogFrame', 'GameTooltip',
                'ItemRefTooltip', 'TaxiFrame', 'FlightMapFrame', 'MerchantFrame', 'MailFrame', 'AuctionHouseFrame',
                'ClassTrainerFrame', 'SettingsPanel', 'BattlefieldMapFrame', 'ChatFrame1', 'DEFAULT_CHAT_FRAME',
                'PlayerFrame', 'TargetFrame', 'ContainerFrameCombinedBags', 'CharacterFrame', 'SpellBookFrame',
                'PlayerSpellsFrame', 'StaticPopup1', 'QuestMapFrame', 'SuperTrackedFrame', 'MainMenuBar']
FRAME_WRITE = ('SetScript', 'SetAttribute', 'SetPoint', 'ClearAllPoints', 'SetParent', 'Hide', 'Show', 'SetFrameStrata',
               'SetScale', 'SetAlpha', 'SetShown', 'EnableMouse', 'SetSize', 'SetWidth', 'SetHeight', 'UnregisterAllEvents',
               'UnregisterEvent', 'SetMovable', 'SetUserPlaced')


def strip_comments(src):
    # long comments, then line comments (a "--" inside a string on the same line is rare enough in WoW code)
    src = re.sub(r'--\[(=*)\[.*?\]\1\]', lambda m: '\n' * m.group(0).count('\n'), src, flags=re.S)
    return '\n'.join(re.sub(r'--(?!\[\[).*$', '', ln) if '--' in ln else ln for ln in src.split('\n'))


def read(p):
    with open(p, encoding='utf-8', errors='replace') as f:
        return f.read()


def toc_files(addon_dir, toc):
    """Lua and XML files the .toc loads, in order, following XML <Script file>/<Include file>."""
    out, meta = [], {'SavedVariables': [], 'SavedVariablesPerCharacter': []}
    for raw in read(toc).splitlines():
        ln = raw.strip()
        if ln.startswith('##'):
            k, _, v = ln[2:].partition(':')
            k, v = k.strip(), v.strip()
            if k in ('SavedVariables', 'SavedVariablesPerCharacter'):
                meta[k] = [x.strip() for x in v.split(',') if x.strip()]
            elif k in ('Title', 'Version', 'Interface', 'OptionalDeps', 'Dependencies', 'RequiredDeps', 'X-License'):
                meta[k] = v
            continue
        if not ln or ln.startswith('#'):
            continue
        ln = re.sub(r'\s*\[[^\]]*\]\s*$', '', ln)  # "[AllowLoadTextLocale deDE]" etc.
        out.append(os.path.join(addon_dir, *ln.replace('\\', '/').split('/')))
    seen, files = set(), []
    meta['missing'] = []

    def add(p):
        p = os.path.normpath(p)
        if p in seen:
            return
        if not os.path.exists(p):
            meta['missing'].append(os.path.relpath(p, addon_dir).replace('\\', '/'))
            return
        seen.add(p)
        if p.lower().endswith('.xml'):
            files.append(p)
            for m in re.finditer(r'<(?:Script|Include)\s+file\s*=\s*"([^"]+)"', read(p), flags=re.I):
                add(os.path.join(os.path.dirname(p), *m.group(1).replace('\\', '/').split('/')))
        elif p.lower().endswith('.lua'):
            files.append(p)
    for p in out:
        add(p)
    return files, meta


_luajit = None


def gsets(path):
    """Global names a Lua file writes (LuaJIT bytecode GSET), or None if luajit is missing / can't parse it."""
    global _luajit
    if _luajit is None:
        _luajit = subprocess.run(['which', 'luajit'], capture_output=True, text=True).stdout.strip() or ''
    if not _luajit:
        return None
    r = subprocess.run([_luajit, '-bl', path], capture_output=True, text=True, errors='replace')
    if r.returncode != 0:
        return None
    return sorted(set(re.findall(r'GSET\s+\d+\s+\d+\s+;\s*"([^"]+)"', r.stdout)))


def scan_addon(addon_dir, big_data_kb=400):
    name = os.path.basename(os.path.normpath(addon_dir))
    toc = os.path.join(addon_dir, name + '.toc')
    if not os.path.exists(toc):
        cands = [f for f in os.listdir(addon_dir) if f.lower().endswith('.toc')]
        if not cands:
            return None
        toc = os.path.join(addon_dir, sorted(cands)[0])
    files, meta = toc_files(addon_dir, toc)
    fp = {'addon': name, 'title': re.sub(r'\|c\w{8}|\|r', '', meta.get('Title', name)), 'version': meta.get('Version', ''),
          'savedvars': meta['SavedVariables'] + meta['SavedVariablesPerCharacter'], 'files': len(files),
          'globals': {}, 'frames': {}, 'slash': {}, 'bindings': [], 'events': {}, 'hooks': {}, 'blizzard_writes': {},
          'quest_actions': {}, 'map': {}, 'tooltip': {}, 'libs': [], 'unparsed': [], 'missing': meta['missing']}

    def note(table, key, where):
        table.setdefault(key, [])
        if len(table[key]) < 5:
            table[key].append(where)

    for p in files:
        rel = os.path.relpath(p, addon_dir).replace('\\', '/')
        src = read(p)
        if p.lower().endswith('.xml'):
            for m in re.finditer(r'<(Frame|Button|CheckButton|ScrollFrame|EditBox|StatusBar|Slider|GameTooltip|Cooldown|Model|'
                                 r'PlayerModel|MessageFrame|SimpleHTML|ColorSelect)\b([^>]*)>', src):
                attrs = m.group(2)
                if re.search(r'\bvirtual\s*=\s*"true"', attrs):
                    continue
                nm = re.search(r'\bname\s*=\s*"([^"$]+)"', attrs)
                if nm:
                    note(fp['frames'], nm.group(1), rel)
            for m in re.finditer(r'<Binding\s+[^>]*name\s*=\s*"([^"]+)"', src):
                fp['bindings'].append(m.group(1))
            continue
        if len(src) > big_data_kb * 1024 and src.count('function') < len(src) / 20000:
            # a data file (a big table): its globals are all that matter
            g = gsets(p)
            for x in g or []:
                note(fp['globals'], x, rel)
            continue
        g = gsets(p)
        if g is None:
            fp['unparsed'].append(rel)
            for m in re.finditer(r'^\s*([A-Za-z_]\w*)\s*=[^=]', src, flags=re.M):
                note(fp['globals'], m.group(1), rel + ' (guess)')
        else:
            for x in g:
                note(fp['globals'], x, rel)
        code = strip_comments(src)
        lines = code.split('\n')
        for n, ln in enumerate(lines, 1):
            where = f'{rel}:{n}'
            for m in re.finditer(r'CreateFrame\s*\(\s*"(\w+)"\s*,\s*"([A-Za-z_]\w*)"', ln):
                note(fp['frames'], m.group(2), where)
            for m in re.finditer(r'\bSLASH_(\w+?)(\d+)\s*=\s*"(/[^"]+)"', ln):
                note(fp['slash'], m.group(3).lower(), where)
            for m in re.finditer(r'_G\[\s*"SLASH_\w+?\d+"\s*\]\s*=\s*"(/[^"]+)"', ln):
                note(fp['slash'], m.group(1).lower(), where)
            if re.search(r'RegisterEvent|RegisterUnitEvent|RegisterFrameForEvents|\.On\s*\(|:On\s*\(|ipairs\s*\(\s*\{', ln) or \
                    any('RegisterEvent' in x or 'RegisterUnitEvent' in x for x in lines[n:n + 3]):
                for ev in re.findall(r'"([A-Z][A-Z0-9_]+)"', ln):
                    if ALLCAPS.match(ev) and not ev.startswith(('SLASH_', 'BINDING_')):
                        note(fp['events'], ev, where)
            for m in re.finditer(r'hooksecurefunc\s*\(\s*(?:([\w.]+)\s*,\s*)?"(\w+)"', ln):
                tgt = (m.group(1) + '.' if m.group(1) else '') + m.group(2)
                note(fp['hooks'], tgt, where)
            for m in re.finditer(r'\b([A-Za-z_][\w.]*)\s*:\s*HookScript\s*\(\s*"(\w+)"', ln):
                note(fp['hooks'], f'{m.group(1)}:{m.group(2)}', where)
            for fr in BLIZZ_FRAMES:
                for m in re.finditer(r'(?:\b_G\.|(?<![\w.]))' + fr + r'((?:\.\w+)*)\s*:\s*(\w+)\s*\(', ln):
                    if m.group(2) in FRAME_WRITE:
                        note(fp['blizzard_writes'], f'{fr}{m.group(1)}:{m.group(2)}', where)
                if re.search(r'(?<![\w.])' + fr + r'(\.\w+)+\s*=[^=]', ln):
                    note(fp['blizzard_writes'], f'{fr}.<field> =', where)
            for qa in QUEST_ACTIONS:
                if re.search(r'(?<![\w."])' + re.escape(qa) + r'\s*\(', ln):
                    note(fp['quest_actions'], qa, where)
            for m in re.finditer(r'\b(AddDataProvider|AddCanvasClickHandler|AcquirePin|AddWorldMapPinTemplate|SetUserWaypoint|'
                                 r'C_SuperTrack\.SetSuperTracked\w+|RegisterMapPin\w*)\b', ln):
                note(fp['map'], m.group(1), where)
            for m in re.finditer(r'TooltipDataProcessor\.AddTooltipPostCall\s*\(\s*([\w.]+)', ln):
                note(fp['tooltip'], 'PostCall ' + m.group(1).split('.')[-1], where)
            for m in re.finditer(r'(\w*Tooltip\w*)\s*:\s*HookScript\s*\(\s*"(\w+)"', ln):
                note(fp['tooltip'], f'{m.group(1)}:{m.group(2)}', where)
            for m in re.finditer(r'LibStub\s*[:.]\s*NewLibrary\s*\(\s*"([^"]+)"', ln):
                fp['libs'].append(m.group(1))
    # Bindings.xml is loaded by the game without a .toc line: its bindings and headers (a header two addons name clashes)
    bx = os.path.join(addon_dir, 'Bindings.xml')
    if os.path.exists(bx):
        src = read(bx)
        fp['bindings'] += re.findall(r'<Binding\s+[^>]*name\s*=\s*"([^"]+)"', src)
        fp['bindheaders'] = {h: ['Bindings.xml'] for h in re.findall(r'<Binding\b[^>]*\bheader\s*=\s*"([^"]+)"', src)}
    fp['libs'] = sorted(set(fp['libs']))
    fp['bindings'] = sorted(set(fp['bindings']))
    return fp


def scan(path):
    """One addon folder, or an AddOns folder (every addon in it)."""
    path = os.path.normpath(path)
    name = os.path.basename(path)
    if any(f.lower() == name.lower() + '.toc' for f in os.listdir(path)):
        fp = scan_addon(path)
        return {fp['addon']: fp} if fp else {}
    out = {}
    for d in sorted(os.listdir(path)):
        full = os.path.join(path, d)
        if os.path.isdir(full) and '.bak' not in d.lower() and not d.lower().startswith('_'):
            fp = scan_addon(full)
            if fp:
                out[d] = fp
    return out


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('path')
    ap.add_argument('-o', '--out')
    a = ap.parse_args()
    res = scan(a.path)
    js = json.dumps(res, indent=1, sort_keys=True)
    if a.out:
        with open(a.out, 'w') as f:
            f.write(js + '\n')
        print(f'{len(res)} addons -> {a.out}')
    else:
        print(js)
