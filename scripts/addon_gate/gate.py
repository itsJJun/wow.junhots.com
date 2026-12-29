#!/usr/bin/env python3
"""Junhots addon release gate (Jun 5 Dec: "a quality check with every update, and is it compatible with other addons?").

Every release of every Junhots addon runs this before it ships or is installed on Jun's PC:

  python3 scripts/addon_gate/gate.py <addon folder or .zip> [--log General.log] [--sv SavedVariables.lua ...]

It checks, against the third-party addons Jun has installed (thirdparty.json, from fingerprint.py) and our other addons:
  1. Clashes:   globals, named frames, slash commands, saved variables, key bindings that another addon also uses.
  2. Forever:   events WoW Forever refuses to addons (the "blocked from an action" popup), the combat log, protected
                calls, ReloadUI, Hide/SetAlpha on UIParent, writes on Blizzard frames, old global APIs Forever
                removed (known_missing.json: a bare call is an error, a guarded one is fine).
  3. Load test: every file of the addon runs in a stand-in game (loadtest.py, LuaJIT): no Lua error while loading or in
                ADDON_LOADED / PLAYER_LOGIN / PLAYER_ENTERING_WORLD, every handler under the time budget (Jun 5 Dec:
                Junhots Guide's login ran past the game's script time limit and every addon stopped working).
                Each window it opens (slash commands, its buttons) must fit 1024 x 768 at UI scale 1 or scroll inside
                itself (anchors.py; board 19 Dec: Gear's settings were 802 tall, the game's screen is 768).
  4. Game log:  with --log, any Lua error from this addon in Jun's Logs/General.log since its files were installed.
  5. Overlaps:  what it shares with DialogueUI, OpenMap and the rest (quest-window events, map hooks, tooltip hooks):
                not errors, but the list the reviewer pass (REVIEW.md) must look at.

Exit code 0 = pass. A line can say it is fine on purpose: "-- gate: ok <why>" on that line or the one above; a global
the addon means to own: "-- gate-allow-global: Name <why>" anywhere in its files.
"""
import faulthandler, hashlib, json, os, re, shutil, struct, sys, tempfile, time, zipfile
faulthandler.enable()   # (22 Dec: one run in some 190 died with a bare "Segmentation fault"; the next one says where it was)

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apinames as APN  # noqa: E402
import nsnames as NSN  # noqa: E402
import fingerprint as FP  # noqa: E402

OURS = re.compile(r'^(Junhots|!Junhots|GearSnapshot)')
# names every addon may write without owning them (shared embeddable libraries carry their own versioning)
SHARED = {'LibStub', 'BINDING_HEADER_OTHER'}
# WoW Forever runs the newer ("Midnight") addon rules: these events are refused (DBM's own Forever list + every combat
# log sub-event). Asking for one shows "<addon> has been blocked from an action only available to the Blizzard UI".
FORBIDDEN_EVENTS = {'COMBAT_LOG_EVENT_UNFILTERED', 'COMBAT_LOG_EVENT', 'INSTANCE_ENCOUNTER_ENGAGE_UNIT', 'CHAT_MSG_MONSTER_YELL',
                    'CHAT_MSG_MONSTER_SAY', 'CHAT_MSG_MONSTER_EMOTE', 'CHAT_MSG_MONSTER_WHISPER', 'CHAT_MSG_RAID_BOSS_EMOTE',
                    'CHAT_MSG_RAID_BOSS_WHISPER', 'RAID_BOSS_EMOTE', 'RAID_BOSS_WHISPER', 'UNIT_DIED', 'UNIT_DESTROYED',
                    'PARTY_KILL'}
FORBIDDEN_PREFIX = ('SPELL_', 'SWING_', 'RANGE_', 'DAMAGE_SHIELD', 'ENVIRONMENTAL_')
# events proven fine in game from an addon (wow-forever-restricted-api memory)
UNIT_OK = {'UNIT_SPELLCAST_SUCCEEDED', 'UNIT_INVENTORY_CHANGED', 'UNIT_PET', 'UNIT_NAME_UPDATE', 'UNIT_QUEST_LOG_CHANGED',
           'UNIT_AURA', 'UNIT_LEVEL', 'UNIT_MODEL_CHANGED', 'UNIT_PORTRAIT_UPDATE', 'UNIT_SPELLCAST_START',
           'UNIT_SPELLCAST_STOP', 'UNIT_SPELLCAST_CHANNEL_START', 'UNIT_SPELLCAST_CHANNEL_STOP', 'UNIT_SPELLCAST_INTERRUPTED',
           'UNIT_SPELLCAST_FAILED', 'UNIT_ENTERED_VEHICLE', 'UNIT_EXITED_VEHICLE', 'UNIT_FACTION', 'UNIT_FLAGS',
           'UNIT_TARGET', 'UNIT_STATS', 'UNIT_RESISTANCES', 'UNIT_ATTACK_POWER', 'UNIT_RANGEDDAMAGE', 'UNIT_DAMAGE',
           'UNIT_MAXHEALTH', 'UNIT_HEALTH', 'UNIT_POWER_UPDATE', 'UNIT_MAXPOWER', 'UNIT_DISPLAYPOWER', 'UNIT_PET_EXPERIENCE',
           'UNIT_PET_TRAINING_POINTS', 'UNIT_HAPPINESS', 'UNIT_SPELL_HASTE', 'UNIT_ATTACK_SPEED'}
PROTECTED = ['CastSpellByName', 'CastSpellByID', 'CastSpell', 'UseContainerItem', 'UseAction', 'UseInventoryItem', 'UseItemByName',
             'TargetUnit', 'TargetNearest', 'TargetNearestEnemy', 'TargetLastTarget', 'AssistUnit', 'ClearTarget', 'FocusUnit',
             'ClearFocus', 'RunMacro', 'RunMacroText', 'SpellStopCasting', 'SpellTargetUnit', 'StartAttack', 'StopAttack',
             'AttackTarget', 'PetAttack', 'InteractUnit', 'JumpOrAscendStart', 'MoveForwardStart', 'ToggleAutoRun', 'ToggleRun',
             'CameraOrSelectOrMoveStart', 'SetBinding', 'SetBindingClick', 'SetBindingSpell', 'SetBindingItem',
             'SetBindingMacro', 'SetOverrideBinding', 'SetOverrideBindingClick', 'ClearOverrideBindings', 'CancelUnitBuff',
             'CancelShapeshiftForm', 'PickupContainerItem', 'HideUIPanel', 'ShowUIPanel', 'ToggleFrame', 'ToggleGameMenu',
             'CloseAllWindows', 'TakeTaxiNode', 'ReloadUI']
# old global APIs that newer clients moved into C_ namespaces. Forever is a newer client: calling one bare can be
# "attempt to call a nil value". VERIFIED_MISSING were seen missing in Jun's own game log; the rest must be guarded.
LEGACY = {'GetItemInfo': 'C_Item.GetItemInfo', 'GetItemInfoInstant': 'C_Item.GetItemInfoInstant', 'GetItemIcon': 'C_Item.GetItemIconByID',
          'GetItemCount': 'C_Item.GetItemCount', 'GetItemSpell': 'C_Item.GetItemSpell', 'GetItemCooldown': 'C_Item.GetItemCooldown',
          'IsEquippableItem': 'C_Item.IsEquippableItem', 'GetItemQualityColor': 'C_Item.GetItemQualityColor',
          'GetDetailedItemLevelInfo': 'C_Item.GetDetailedItemLevelInfo', 'IsUsableItem': 'C_Item.IsUsableItem',
          'GetContainerNumSlots': 'C_Container.GetContainerNumSlots', 'GetContainerItemInfo': 'C_Container.GetContainerItemInfo',
          'GetContainerItemLink': 'C_Container.GetContainerItemLink', 'GetContainerItemID': 'C_Container.GetContainerItemID',
          'GetContainerNumFreeSlots': 'C_Container.GetContainerNumFreeSlots', 'GetSpellInfo': 'C_Spell.GetSpellInfo',
          'GetSpellTexture': 'C_Spell.GetSpellTexture', 'GetSpellCooldown': 'C_Spell.GetSpellCooldown',
          'GetSpellLink': 'C_Spell.GetSpellLink', 'GetSpellDescription': 'C_Spell.GetSpellDescription',
          'IsUsableSpell': 'C_Spell.IsSpellUsable', 'GetAddOnMetadata': 'C_AddOns.GetAddOnMetadata',
          'IsAddOnLoaded': 'C_AddOns.IsAddOnLoaded', 'GetAddOnInfo': 'C_AddOns.GetAddOnInfo', 'GetNumAddOns': 'C_AddOns.GetNumAddOns',
          'LoadAddOn': 'C_AddOns.LoadAddOn', 'EnableAddOn': 'C_AddOns.EnableAddOn', 'DisableAddOn': 'C_AddOns.DisableAddOn',
          'GetMouseFocus': 'GetMouseFoci', 'UnitAura': 'C_UnitAuras.GetAuraDataByIndex', 'UnitBuff': 'C_UnitAuras.GetBuffDataByIndex',
          'UnitDebuff': 'C_UnitAuras.GetDebuffDataByIndex', 'GetNumQuestLogEntries': 'C_QuestLog.GetNumQuestLogEntries',
          'GetQuestLogTitle': 'C_QuestLog.GetInfo', 'SelectQuestLogEntry': 'C_QuestLog.SetSelectedQuest',
          'GetQuestLogIndexByID': 'C_QuestLog.GetLogIndexForQuestID', 'IsQuestFlaggedCompleted': 'C_QuestLog.IsQuestFlaggedCompleted',
          'GetNumGossipOptions': 'C_GossipInfo.GetOptions', 'GetGossipOptions': 'C_GossipInfo.GetOptions',
          'EasyMenu': 'MenuUtil', 'UIDropDownMenu_Initialize': 'MenuUtil', 'InterfaceOptions_AddCategory': 'Settings.RegisterCanvasLayoutCategory'}
# another addon's function that does heavy work in one go: other addons must use the sliced one (Jun 5 Dec: Junhots
# Guide called JunhotsTravel.Route up to 24 times in one handler, 15 ms-1.5 s each -> 27-33 s frozen at Camp Mojache,
# every addon stopped, NPCs not clickable; Travel 1.12.38 adds RouteAsync). Any reference counts (an alias is a call).
SLICED_ONLY = {'JunhotsTravel.Route': ('JunhotsTravel', 'JunhotsTravel.RouteAsync(..., callback)')}
PANELS = {'ShowUIPanel', 'HideUIPanel', 'ToggleFrame', 'CloseAllWindows', 'ToggleGameMenu'}
KNOWN_FILE = os.path.join(HERE, 'known_missing.json')
# every event Forever's own client knows (events_extract.py). 16 Dec: Junhots Gear 0.2.26 asked for LEARNED_SPELL_IN_TAB
# (gone in 12.0): RegisterEvent raised an error, the window's build stopped, four of its five pages opened blank.
EVENTS_FILE = os.path.join(HERE, 'forever_events.txt')
GONE_FILE = os.path.join(HERE, 'gone_events.txt')
# what replaced an event that is gone (said in the error)
EVENT_NOW = {'LEARNED_SPELL_IN_TAB': 'LEARNED_SPELL_IN_SKILL_LINE', 'PLAYERREAGENTBANKSLOTS_CHANGED': 'PLAYERBANKSLOTS_CHANGED',
             'TRADE_SKILL_UPDATE': 'TRADE_SKILL_LIST_UPDATE'}



# a registration call's own event argument: f:RegisterEvent("X"), RegisterEvent "X", pcall(f.RegisterEvent, f, "X"),
# f:RegisterUnitEvent("X", "player"), EventRegistry:RegisterFrameEventAndCallback("X", fn)
DIRECT_EVENT = re.compile(r'(?:Register(?:Unit)?Event|RegisterFrameEventAndCallback)(?:\s*[(,]\s*(?:[\w.]+\s*,\s*)?|\s+)'
                          r'["\']([A-Z][A-Z0-9_]+)["\']')
QUOTED = re.compile(r'["\']([A-Z][A-Z0-9]*_[A-Z0-9_]+)["\']')
TABLE_KEY = re.compile(r'(?<![\w.:])([A-Z][A-Z0-9]*_[A-Z0-9_]+)\s*=(?!=)')


def event_names(ln, game_events, gone):
    """(name, asked) for each event a code line asks for or names that WoW Forever's client lacks.
    asked: a registration call's own argument that isn't in Forever's list (any name: a typo or a Retail-only event).
    Named anywhere else (an ipairs list, ns.On("X"), a list made far above, ev == "X", an { X = fn } handler table):
    only names from gone_events.txt, which are events of other clients, so TOPLEFT, GlobalStrings (LOOT_ITEM_SELF),
    chat types (MONSTER_PARTY) and setting keys never count. A line that asks C_EventUtils.IsEventValid is a guard."""
    if 'IsEventValid' in ln:
        return []
    asked = [e for e in DIRECT_EVENT.findall(ln) if e not in game_events]
    named = [e for e in QUOTED.findall(ln) + TABLE_KEY.findall(ln) if e in gone and e not in asked]
    return [(e, True) for e in dict.fromkeys(asked)] + [(e, False) for e in dict.fromkeys(named)]


def load_events(path=EVENTS_FILE):
    try:
        with open(path) as f:
            return {ln.strip() for ln in f if ln.strip() and not ln.startswith('#')}
    except OSError:
        return set()


def load_json(p, default):
    try:
        with open(p) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


class Report:
    def __init__(self, addon):
        self.addon, self.errors, self.warns, self.overlaps, self.notes = addon, [], [], [], []

    def err(self, s): self.errors.append(s)
    def warn(self, s): self.warns.append(s)
    def overlap(self, s): self.overlaps.append(s)
    def note(self, s): self.notes.append(s)

    def text(self):
        out = [f'== Addon gate: {self.addon}  ->  {"PASS" if not self.errors else "FAIL"}  '
               f'({len(self.errors)} errors, {len(self.warns)} warnings, {len(self.overlaps)} overlaps for the reviewer)']
        for title, rows in (('ERRORS (fix before shipping)', self.errors), ('Warnings', self.warns),
                            ('Overlaps with other addons (reviewer pass: REVIEW.md)', self.overlaps), ('Notes', self.notes)):
            if rows:
                out.append(f'-- {title}')
                out += ['  ' + r for r in rows]
        return '\n'.join(out)


def addon_dir_from(path, tmp):
    if path.lower().endswith('.zip'):
        with zipfile.ZipFile(path) as z:
            z.extractall(tmp)
        tops = [d for d in os.listdir(tmp) if os.path.isdir(os.path.join(tmp, d))]
        # (a zip may bring folders the game reads on demand beside its addon: jj Travel's walking maps)
        import lod
        main, demand = lod.split([os.path.join(tmp, d) for d in tops])
        if len(main) != 1:
            sys.exit(f'{path}: expected one addon folder in the zip, found {tops}')
        return main[0]
    return os.path.normpath(path)


def lua_files(d):
    for root, _, fs in os.walk(d):
        for f in fs:
            if f.lower().endswith('.lua'):
                yield os.path.join(root, f)


def yes_for_alpha(ln):
    """:SetText(<text>, r, g, b, true): true or false as the fifth value (AddLine has no alpha, there it is right)"""
    ln = _blank_strings(ln)
    for m in re.finditer(r':SetText\(', ln):
        args, depth, i = [''], 0, m.end()
        while i < len(ln) and (depth or ln[i] != ')'):
            depth += (ln[i] in '([{') - (ln[i] in ')]}')
            if ln[i] == ',' and not depth:
                args.append('')
            else:
                args[-1] += ln[i]
            i += 1
        if len(args) > 4 and args[4].strip() in ('true', 'false'):
            return True
    return False


def suppressed(lines, n):
    """'-- gate: ok' on line n (1-based) or the line above."""
    return any('gate: ok' in lines[i] for i in (n - 1, n - 2) if 0 <= i < len(lines))



def _func_spans(lines):
    """(start, end) line numbers (1-based) of each function, by indentation: "function" ... the "end" at its indent."""
    spans = []
    for i, ln in enumerate(lines):
        m = re.match(r'^(\s*)(?:local\s+)?(?:function\b|[\w.:\[\]"]+\s*=\s*function\b)', ln)
        if not m or re.search(r'\bend\b[\s,)]*$', ln):
            continue
        ind = m.group(1)
        for j in range(i + 1, len(lines)):
            if re.match('^' + ind + r'end\b', lines[j]):
                spans.append((i + 1, j + 1))
                break
    return spans


def _inner(spans, n):
    best = None
    for a, b in spans:
        if a <= n <= b and (best is None or b - a < best[1] - best[0]):
            best = (a, b)
    return best


COUNT_RE = re.compile('["\'][^"\'\n]*\u00d7\\s*["\']\\s*\\.\\.')          # a text ending in the stack sign, then the count
MONEY_RE = re.compile(r'\b(?:[mM]oney\w*|GetMoneyString|GetCoinTextureString|GetCoinText)\s*\(')
STR_RE = re.compile(r'"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'')
WORD_RE = re.compile(r'each|total|per item|apiece', re.I)


def _said(body):
    return re.search(r'Stack(?:Words|Sub)\s*\(', body) or any(WORD_RE.search(t) for t in STR_RE.findall(body))


def stack_unlabelled(lines):
    """Lines that put a stack count (×N) on screen inside a function that also shows a price, where nothing in that
    function says "each" or "total"."""
    spans = _func_spans(lines)
    out = []
    for i, ln in enumerate(lines, 1):
        if not COUNT_RE.search(ln):
            continue
        sp = _inner(spans, i)
        body = '\n'.join(lines[sp[0] - 1:sp[1]]) if sp else ln
        if MONEY_RE.search(body) and not _said(body):
            out.append(i)
    return out


ROLL_RE = re.compile(r'([A-Za-z_][\w.]*)\s*=\s*math\.floor\(\s*\(*\s*([A-Za-z_][\w.]*)\s*\+\s*[^\n]*?\b(?:dt|el|elapsed|elapsedTime)\b')


def rounds_own_place(lines):
    """(Jun 6 Dec, Market 0.9.75 ticker "freezes and lags a lot") lines where a running place is rounded and fed back
    each frame: "x = math.floor((x + dt * speed) * 2 + 0.5) / 2". At a high frame rate a frame's move rounds back to
    nothing, so it stands still, then lurches when the frame rate dips."""
    return [i for i, ln in enumerate(lines, 1) for m in [ROLL_RE.search(ln)] if m and m.group(1) == m.group(2)]


LOADED_RE = re.compile(r'(?:IsAddOnLoaded|IsLoaded)\s*\(\s*"([^"]+)"\s*\)')


def defers_to(lines):
    """Lines where a feature returns early because another (not Junhots) addon is loaded: "if X then return",
    X being IsAddOnLoaded("Other") or a local set from it in the same function."""
    spans = _func_spans(lines)
    out = []
    for i, ln in enumerate(lines, 1):
        for m in LOADED_RE.finditer(ln):
            other = m.group(1)
            if re.match(r'!?Junhots', other, re.I):
                continue
            sp = _inner(spans, i) or (i, min(len(lines), i + 3))
            var = re.search(r'local\s+(\w+)\s*=\s*[^\n]*$', ln[:m.end()])
            names = [re.escape(var.group(1))] if var else []
            for j in range(i, sp[1] + 1):
                t = lines[j - 1]
                hit = re.search(r'\bif\s+(?!not\b)[^\n]*?(?:' + '|'.join(names + [r'IsAddOnLoaded\s*\(\s*"' + re.escape(other) + '"',
                                r'IsLoaded\s*\(\s*"' + re.escape(other) + '"']) + r')[^\n]*?\bthen\s+return\b', t)
                if hit and not re.search(r'\bnot\s*\(?[^\n]*' + re.escape(other), t[:hit.end()]):
                    out.append((j, other))
                    break
    return out


def load_deprecated():
    p = os.path.join(HERE, 'deprecated_globals.txt')
    if not os.path.exists(p):
        return set()
    return {ln.strip() for ln in open(p) if ln.strip() and not ln.startswith('#')}


def _blank_strings(ln):
    return re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', '""', ln)


def deprecated_uses(src, deprecated):
    """[(line, name)]: a deprecated-only global used anywhere but as the fallback after the current call. A guard alone
    ("if ChatEdit_InsertLink then ...") is not enough: with the cvar off the feature silently does nothing (Travel
    1.12.52 banners). Fine: "(Current) or OldName", "OldName or (Current)", an "elseif"/"else" branch after the current
    call, a local or a function of the same name."""
    if not deprecated:
        return []
    code = FP.strip_comments(src)
    lines = [_blank_strings(x) for x in code.split('\n')]
    pat = re.compile(r'(?<![\w.:])(' + '|'.join(sorted(map(re.escape, deprecated), key=len, reverse=True)) + r')\b(?!\s*=[^=])')
    out = []
    for n, ln in enumerate(lines, 1):
        for m in pat.finditer(ln):
            name, before = m.group(1), ln[:m.start()]
            if re.search(r'\blocal\s+(?:[\w,\s]*,\s*)?' + name + r'\b', code) or re.search(r'\bfunction\s+' + name + r'\b', code):
                continue
            if re.search(r'\bor\s*\(?\s*$', before) or re.search(r'\belseif\b|\belse\b', before):
                continue
            # a later alternative after the current call: "(SB.IsSpellKnown(id)) or (IsPlayerSpell and IsPlayerSpell(id))"
            if re.search(r'\b\w+\s*\.\s*\w+\s*\(.*\bor\b', before):
                continue
            # first in an "or" chain that also holds the current call: "IsPlayerSpell or (C_SpellBook and ...) or ..."
            if re.match(r'\s*\)?\s*or\b', ln[m.end():]) and re.search(r'\bC_\w+\s*\.\s*\w+|\b[A-Z]\w*Util\s*\.\s*\w+', ln[m.end():]):
                continue
            prev = [x.strip() for x in lines[max(0, n - 4):n - 1] if x.strip()]
            if prev and (prev[-1] == 'else' or prev[-1].startswith('elseif')) and not re.match(r'\s*(if|elseif)\b', ln):
                continue
            if (n, name) not in out:
                out.append((n, name))
    return out


PLUS_CAT = re.compile(r'\+\s*["\']\s*\.\.\s*(?P<expr>(?:(?!\.\.).)+?)\s*\.\.\s*["\'](?P<next>.?)')
PLUS_FMT = re.compile(r'\+\s*%[0-9.]*[ds](?!%)\s+(?!xp\b|exp\b|rep\b|reputation\b|skill\b|stamina\b)[A-Za-z]')
PLUS_LIT = re.compile(r'\+\s*\d+\s+(?:more|later|others?|items?|quests?|bosses|upgrades?)\b')
PLUS_NAME = re.compile(r'\(?\s*(?:[\w.]*\.)?(more|left|rest|later|count|extra|others|n|hidden|num)\b')
PLUS_WORD = re.compile(r'\s+(?!xp\b|exp\b|rep\b|reputation\b|skill\b|stamina\b)[A-Za-z]')


def plus_count(ln):
    """A count written as "+N" on screen ("+3 more", "+" .. n .. " later", "+%d quests"; with spaces too: "+ 13 more",
    "+ %d more", "+ " .. n .. " more": board 19 Dec, Market 0.9.106), or None. A gain stays: a
    percent ("+" .. p .. "%"), money ("+" .. money(x) .. "|r") or an amount with a unit ("+250 xp")."""
    for m in PLUS_CAT.finditer(ln):
        e = m.group('expr').strip()
        if m.group('next') == '%':
            continue
        if '#' in e or PLUS_NAME.match(e) or PLUS_WORD.match(ln[m.start('next'):m.start('next') + 14]):
            return m.group(0)[:40]
    for s in re.finditer(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'', ln):
        if PLUS_FMT.search(s.group(0)) or PLUS_LIT.search(s.group(0)):
            return s.group(0)[:40]
    return None


def odd_pictures(d):
    """'media/a.tga (32 x 20)' for each .tga / .blp of the addon whose width or height is no power of two."""
    out = []
    for root, _, files in os.walk(d):
        for f in files:
            tga = f.lower().endswith('.tga')
            if not tga and not f.lower().endswith('.blp'):
                continue
            p = os.path.join(root, f)
            with open(p, 'rb') as fh:
                head = fh.read(20)
            if len(head) < (16 if tga else 20):
                continue
            w, h = struct.unpack('<HH', head[12:16]) if tga else struct.unpack('<II', head[12:20])
            if w < 1 or h < 1 or w & (w - 1) or h & (h - 1):
                out.append(f'{os.path.relpath(p, d)} ({w} x {h})'.replace('\\', '/'))
    return sorted(out)


def check_static(d, fp, rep, others):
    name = fp['addon']
    allow_globals = set(SHARED)
    srcs = {}
    for p in lua_files(d):
        s = FP.read(p)
        srcs[os.path.relpath(p, d).replace('\\', '/')] = s
        for m in re.finditer(r'gate-allow-global:\s*([\w.]+)', s):
            allow_globals.add(m.group(1))
    prefix = re.sub(r'^!', '', name)
    own_re = re.compile(r'^(_?' + re.escape(prefix) + r'|SLASH_' + re.escape(prefix.upper()) + r'|BINDING_(HEADER|NAME)_.*'
                        + re.escape(prefix.upper()) + r'|' + re.escape(prefix) + r'|JunhotsKit)', re.I)

    # 1. clashes
    def owners(kind, key):
        return sorted(o['addon'] for o in others.values() if key in o.get(kind, {}) and o['addon'] != name)
    for g, where in sorted(fp['globals'].items()):
        if g in fp['savedvars']:
            continue
        clash = [o for o in owners('globals', g) if not (g == 'JunhotsKit' and OURS.match(o))]
        if clash and g not in allow_globals:
            rep.err(f'global {g} is also written by {", ".join(clash)} ({where[0]})')
        elif not own_re.match(g) and g not in allow_globals:
            rep.warn(f'global {g} is not named after the addon ({where[0]}): another addon could take it; '
                     f'make it local, or add "-- gate-allow-global: {g} <why>"')
    for fr, where in sorted(fp['frames'].items()):
        clash = owners('frames', fr)
        if clash:
            rep.err(f'frame name {fr} is also used by {", ".join(clash)} ({where[0]})')
    for sl, where in sorted(fp['slash'].items()):
        clash = owners('slash', sl)
        if clash and not any('gate: ok' in srcs.get(w.split(':')[0], '').split('\n')[int(w.split(':')[1]) - 1]
                             for w in where if ':' in w and w.split(':')[1].isdigit()):
            rep.err(f'slash command {sl} is also registered by {", ".join(clash)} ({where[0]}); the one loaded last wins')
    for sv in fp['savedvars']:
        clash = sorted(o['addon'] for o in others.values() if sv in o.get('savedvars', []) and o['addon'] != name)
        if clash:
            rep.err(f'saved variable {sv} is also saved by {", ".join(clash)}: they overwrite each other')
    for b in fp['bindings']:
        clash = sorted(o['addon'] for o in others.values() if b in o.get('bindings', []) and o['addon'] != name)
        if clash:
            rep.err(f'key binding {b} also defined by {", ".join(clash)}')

    # 1b. the shared kit: an addon must not ship a JunhotsKit older than the current one (its fixes would be missing; in
    # game the newest copy wins, so an old one only shows when it is the only Junhots addon, but it must never ship)
    kit = load_json(os.path.join(HERE, 'kit_minor.json'), {})
    need = int(kit.get('minor') or 0)
    canon = os.environ.get('JUNHOTS_KIT_CANONICAL') or kit.get('canonical')
    canon_src, canon_minor = None, None
    if canon and os.path.exists(canon):   # on a machine with the project files: the newest kit sets the bar
        canon_src = FP.read(canon)
        m = re.search(r'local MINOR\s*=\s*(\d+)', canon_src)
        canon_minor = int(m.group(1)) if m else None
        if canon_minor is not None and canon_minor != need:
            rep.warn(f'kit_minor.json says JunhotsKit MINOR {need}, the canonical kit is {canon_minor}: '
                     f'{"raise" if canon_minor > need else "correct"} kit_minor.json to {canon_minor} (they must match)')
            need = max(need, canon_minor)
    norm = lambda t: t.replace('\r\n', '\n').strip()
    for rel, s in sorted(srcs.items()):
        if rel.replace('\\', '/').endswith('JunhotsKit/JunhotsKit.lua'):
            m = re.search(r'local MINOR\s*=\s*(\d+)', s)
            have = int(m.group(1)) if m else 0
            if have < need:
                rep.err(f'{rel}: bundles JunhotsKit MINOR {have}, the current kit is MINOR {need}: copy the current kit '
                        f'(design-language/core/JunhotsKit) into the addon before shipping')
            elif canon_src is not None and have == canon_minor and norm(s) != norm(canon_src):
                # (in game the copies with the same MINOR are all one kit: the first loaded wins, so an edited copy
                # changes the other addons' look depending on load order. 23 Dec: two threads each made a kit 20)
                rep.err(f'{rel}: says JunhotsKit MINOR {have} but differs from the canonical kit with that number: copy '
                         f'design-language/core/JunhotsKit again (never edit a bundled copy; raise MINOR in the canonical kit)')
            elif canon_src is not None and have > canon_minor:
                rep.warn(f'{rel}: bundles JunhotsKit MINOR {have}, the canonical kit is still {canon_minor}: copy yours to '
                         f'design-language/core/JunhotsKit as it ships, so nobody else makes another {have}')

    # 2. layout: anchors that set a size nobody meant (also checked at run time in the stand-in, anchors.py)
    import anchors as AN
    AN.static({r: s for r, s in srcs.items() if not ('/Libs/' in '/' + r and 'JunhotsKit' not in r)}, rep)

    # 3. Forever rules + taint
    known = load_json(KNOWN_FILE, {})
    game_events, gone_events = load_events(), load_events(GONE_FILE)
    game_api, api_ok = APN.load(), {x for s in srcs.values() for x in APN.ALLOW.findall(s)}
    own = {r: s for r, s in srcs.items() if '/Libs/' not in '/' + r}   # (jj Travel 1.12.90's "Ready in 0 min": ns.P, which is ns.Planner)
    for name, at in sorted(NSN.never_set(own, {r for r, s in own.items() if len(s) > 400 * 1024 and s.count('function') < len(s) / 20000}).items()):
        rep.warn(NSN.said(name, at))
    for rel, s in sorted(srcs.items()):
        if '/Libs/' in '/' + rel and 'JunhotsKit' not in rel:
            continue  # third-party libraries embedded as-is (their authors' code)
        if len(s) > 400 * 1024 and s.count('function') < len(s) / 20000:
            continue  # data tables
        code = FP.strip_comments(s)
        lines, raw = code.split('\n'), s.split('\n')
        for n, full, kind, use in APN.problems(code, game_api, api_ok):   # (jj Market 0.9.202, Jun's play 25 Dec)
            if not suppressed(raw, n):
                rep.err(f'{rel}:{n}: ' + APN.said(full, kind, use))
        for n, ln in enumerate(lines, 1):
            if suppressed(raw, n):
                continue
            at = f'{rel}:{n}'
            near_reg = re.search(r'Register|ipairs\s*\(\s*\{|\.On\s*\(', ln) or any('RegisterEvent' in x for x in lines[n:n + 3])
            if near_reg:
                for ev in re.findall(r'"([A-Z][A-Z0-9_]+)"', ln):
                    if ev in FORBIDDEN_EVENTS or ev.startswith(FORBIDDEN_PREFIX) or \
                            (ev.startswith('UNIT_') and ev not in UNIT_OK and 'RegisterUnitEvent' not in ln):
                        rep.err(f'{at}: asks for the event {ev}, which WoW Forever refuses to addons (login popup)')
            if game_events:
                for ev, asked in event_names(ln, game_events, gone_events):
                    if ev in FORBIDDEN_EVENTS or ev.startswith(FORBIDDEN_PREFIX) or \
                            (ev.startswith('UNIT_') and ev not in UNIT_OK and 'RegisterUnitEvent' not in ln):
                        continue  # (already reported above as refused)
                    now = EVENT_NOW.get(ev)
                    rep.err(f'{at}: {"asks for" if asked else "names"} the event {ev}, which WoW Forever\'s client does not have'
                            + (f' (it is {now} now)' if now else '') + ': registering it raises an error and the rest of that '
                            'code never runs; inside pcall it never fires, so code waiting for it never runs')
            for api, (owner, use) in SLICED_ONLY.items():
                if fp['addon'] != owner and re.search(r'\b' + re.escape(api) + r'\b', ln):
                    rep.err(f'{at}: uses {api}, which can take over a second per call and freezes the game when called '
                            f'from an event or tick (Jun 5 Dec, Camp Mojache); use {use}')
            # (5 Dec, Junhots Map: the zone level "1–5" showed as "1·5": the game's font has no en or em dash)
            for mm in re.finditer(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'', ln):
                if '\u2013' in mm.group(0) or '\u2014' in mm.group(0) or re.search(r'\\226\\128\\14[78]', mm.group(0)):
                    rep.err(f'{at}: puts an en/em dash on screen ({mm.group(0)[:40]}); the game\'s font draws it as a dot '
                            f'("1\u20135" reads "1\u00b75"): use a plain "-"')
                    break
            # (board 19 Dec, Gear 0.2.28: "+3 more", "+2 later" read like a stat bonus; Jun's rule: a count says
            # "and 3 more" / "3 later". "+12%", "+250 xp" and "+1g" are gains and stay.)
            pc = plus_count(ln)
            if pc:
                rep.err(f'{at}: writes a count as "+N" ({pc}); it reads like a stat bonus: say "and N more" or "N later"')
            # (Jun's log 24 Dec, jj Guide 0.3.166: the header's hover gave an error instead of its tip)
            if yes_for_alpha(ln):
                rep.err(f'{at}: gives a tooltip\'s SetText true or false where its alpha belongs: an error in the game instead of the tip. '
                        'The order is text, r, g, b, alpha, wrap: SetText(t, 1, 1, 1, 1, true)')
            if re.search(r'\bCombatLogGetCurrentEventInfo\s*\(', ln):
                rep.err(f'{at}: reads the combat log (refused on Forever)')
            for p in PROTECTED:
                if re.search(r'(?<![\w.:"\'])' + p + r'\s*\(', ln):
                    if p.startswith('SetBinding') and any('InCombatLockdown()' in x for x in lines[max(0, n - 13):n]):
                        continue
                    if p in PANELS:
                        rep.warn(f'{at}: calls {p}() (the game\'s window manager; from addon code it can taint the panel '
                                 f'layout in combat). Fine on a click out of combat: mark "-- gate: ok <why>"')
                    elif p == 'ReloadUI':
                        rep.err(f'{at}: calls ReloadUI(), which WoW Forever ignores from addon code; use a secure macro button with /reload')
                    else:
                        rep.err(f'{at}: calls the protected {p}() (taint: "blocked from an action"); use a secure button/macro '
                                f'or mark "-- gate: ok <why>"')
            # (the shared GameTooltip for hover tips is what every addon does; the 29 Nov "taint" was the combat log event,
            # proven 30 Nov, so it is not checked)
            m = re.search(r'(?<![\w.])(UIParent|WorldFrame)\s*:\s*(Hide|Show|SetAlpha|SetScale|EnableMouse|SetShown)\s*\(', ln)
            if m:
                rep.err(f'{at}: changes {m.group(1)}:{m.group(2)} (every addon and the game\'s own UI sit on it)')
            for old, new in LEGACY.items():
                for mm in re.finditer(r'(?<![\w.:"\'])' + old + r'\s*\(', ln):
                    before = ln[:mm.start()]
                    near = '\n'.join(lines[max(0, n - 5):n - 1] + [before])
                    guarded = (re.search(r'\b' + old + r'\s+(and|then)\b', near)            # "X and X(...)", "if ... X then"
                               or re.search(r'\bif\b[^\n]*\b' + old + r'\b', near)
                               or re.search(r'\bC_\w+\s+and\s+C_\w+\.\w+\)?\s*or\b', before)  # fallback after the C_ API
                               or re.search(r'\blocal\s+' + old + r'\s*=', srcs[rel]))        # a local of the same name
                    if guarded:
                        continue
                    if old in known:
                        rep.err(f'{at}: calls {old}(), which WoW Forever does not have ({known[old]}); use {new}')
                    else:
                        rep.warn(f'{at}: calls the old global {old}() unguarded; newer clients moved it to {new}. Use '
                                 f'"({new.split(".")[0]} and {new}) or {old}" or guard it')
    # 2c. (21 Dec) jjWoW rename: no player-visible "Junhots X" left (rename.py)
    import rename as RN
    RN.check(d, fp, srcs, rep)
    # 3a. (6 Dec, Travel 1.12.53 banners never showed) globals Forever has only with cvar loadDeprecationFallbacks
    deprecated = load_deprecated()
    for rel, s in sorted(srcs.items()):
        if '/Libs/' in '/' + rel and 'JunhotsKit' not in rel:
            continue
        if len(s) > 400 * 1024 and s.count('function') < len(s) / 20000:
            continue
        for n, name in deprecated_uses(s, deprecated):
            if not suppressed(s.split('\n'), n):
                rep.err(f'{rel}:{n}: uses {name}, which WoW Forever only has when the cvar loadDeprecationFallbacks is on '
                        f'(off by default), so this does nothing for most players, guarded or not (Travel 1.12.52 banners). '
                        f'Call the current API first and keep {name} only as the fallback after it '
                        f'("(Current) or {name}" / "elseif {name} then"), or mark "-- gate: ok <why>"')
    # 3b. (Jun 6 Dec) two Market bugs, as classes: checked in every addon's code
    for rel, s in sorted(srcs.items()):
        if '/Libs/' in '/' + rel or (len(s) > 400 * 1024 and s.count('function') < len(s) / 20000):
            continue
        code = FP.strip_comments(s)
        lines, raw = code.split('\n'), s.split('\n')
        for n in stack_unlabelled(lines):
            if not suppressed(raw, n):
                rep.err(f'{rel}:{n}: shows a stack count (×N) next to a price without saying which it is: say "each" or '
                        f'"total" (Jun 5 Dec, Bags full "Shed Lizard Skin ×2  vendor 4s 4c": "if it\'s x2 it should say how '
                        f'much total"), or mark "-- gate: ok <why>"')
        for n in rounds_own_place(lines):
            if not suppressed(raw, n):
                rep.err(f'{rel}:{n}: rounds a moving place and keeps the rounded value, each frame: at a high frame rate '
                        f'the move rounds to nothing and it stands still, then jumps (Jun 6 Dec, Market ticker "freezes '
                        f'and lags a lot"). Keep the exact place and round only where it is drawn, or mark "-- gate: ok <why>"')
        for n, other in defers_to(lines):
            if not suppressed(raw, n):
                rep.err(f'{rel}:{n}: hides its own feature when {other} is loaded. Another addon\'s data can be gone (Jun '
                        f'6 Dec: Disenchantry needs Auctionator, which was off: "Expected disenchant value: No data", and '
                        f'Market showed nothing). Show ours, or mark "-- gate: ok <why>"')

    # a Blizzard frame we change (not hooks: hooks are fine)
    for k, where in sorted(fp['blizzard_writes'].items()):
        if k.split(':')[0].split('.')[0] in ('UIParent', 'WorldFrame', 'GameTooltip'):
            continue  # reported above line by line
        rep.warn(f'changes the Blizzard frame {k} ({where[0]}): check it with DialogueUI/OpenMap shown (REVIEW.md)')
    for m in fp.get('missing', []):
        rep.err(f'the .toc lists {m}, which is not in the addon (the game shows "Error loading" and skips it)')
    if fp['unparsed']:
        rep.warn('LuaJIT could not read ' + ', '.join(fp['unparsed'][:5]) + ' (syntax error?)')
    # Bindings.xml (Guide 0.3.152, Jun's FrameXML.log 21 Dec: "Binding header JUNHOTSGUIDE was attempted to be loaded
    # more than once"): a header is named once, on the first binding of its group; the ones after it fall under it.
    # A header another addon of ours names clashes the same way. Keys are the player's: no default key.
    bx = os.path.join(d, 'Bindings.xml')
    if os.path.exists(bx):
        xml = FP.read(bx)
        heads = re.findall(r'<Binding\b[^>]*\bheader="([^"]+)"', xml)
        for h in sorted({h for h in heads if heads.count(h) > 1}):
            rep.err(f'Bindings.xml names the binding header {h} {heads.count(h)} times (the game logs "attempted to be '
                    f'loaded more than once"): name it on the first binding only')
        for h in sorted(set(heads)):
            clash = owners('bindheaders', h)
            if clash:
                rep.err(f'binding header {h} is also named by {", ".join(clash)}')
        for m in re.finditer(r'<Binding\b[^>]*\bdefault="([^"]*)"', xml):
            rep.err(f'Bindings.xml sets a default key ({m.group(1)}): keys are the player\'s to set')

    # 4b. pictures: old game clients draw one whose width or height is no power of two as solid green
    odd = odd_pictures(d)
    if odd:
        rep.warn(f'{len(odd)} picture(s) with a side that is no power of two (16, 32, 64 ...): {", ".join(odd[:6])}'
                 + (' ...' if len(odd) > 6 else '') + ': the game may draw them solid green. Save them on the next such size '
                 'with empty space around, and show only the drawn part (SetTexCoord)')

    # 5. overlaps
    QUESTUI = {'QUEST_DETAIL', 'QUEST_PROGRESS', 'QUEST_COMPLETE', 'QUEST_GREETING', 'QUEST_FINISHED', 'GOSSIP_SHOW',
               'GOSSIP_CLOSED', 'QUEST_ACCEPT_CONFIRM', 'QUEST_AUTOCOMPLETE', 'PLAYER_INTERACTION_MANAGER_FRAME_SHOW',
               'MERCHANT_SHOW', 'TAXIMAP_OPENED', 'TRAINER_SHOW', 'MAIL_SHOW', 'AUCTION_HOUSE_SHOW'}
    for ev in sorted(set(fp['events']) & QUESTUI):
        who = [o['addon'] for o in others.values() if ev in o.get('events', {}) and o['addon'] != name]
        acts = [o['addon'] for o in others.values() if o['addon'] in who and o.get('quest_actions')
                and (ev.startswith('QUEST_') or ev.startswith('GOSSIP_'))]
        if who:
            rep.overlap(f'{ev}: also handled by {", ".join(sorted(who))}' + (f'; {", ".join(sorted(acts))} also accept/turn in '
                        f'quests or pick gossip for you' if acts else '') + f'  (ours: {fp["events"][ev][0]})')
    for h, where in sorted(fp['hooks'].items()):
        root = h.split(':')[0].split('.')[0].replace('_G', '')
        if not root or root[0].islower():
            continue  # a frame of our own
        who = [o['addon'] for o in others.values() if o['addon'] != name and any(
            x.replace('_G.', '') == h.replace('_G.', '') for x in o.get('hooks', {}))]
        if who:
            rep.overlap(f'hook {h}: also hooked by {", ".join(sorted(who))} ({where[0]})')
    for k, where in sorted(fp['map'].items()):
        who = [o['addon'] for o in others.values() if k in o.get('map', {}) and o['addon'] != name]
        if who:
            rep.overlap(f'map {k}: also used by {", ".join(sorted(who))} ({where[0]})')
    for k, where in sorted(fp['tooltip'].items()):
        who = [o['addon'] for o in others.values() if k in o.get('tooltip', {}) and o['addon'] != name]
        if who:
            rep.overlap(f'tooltip {k}: also used by {", ".join(sorted(who))} ({where[0]})')
    if fp['quest_actions']:
        rep.overlap('takes quest/gossip actions itself: ' + ', '.join(f'{k} ({v[0]})' for k, v in sorted(fp['quest_actions'].items()))
                    + '  -> must not double up with DialogueUI\'s auto-select / auto-complete')


def check_log(d, fp, rep, log, since=None):
    """Lua errors from this addon in Jun's Logs/General.log written after the addon's files were installed."""
    if not log or not os.path.exists(log):
        return
    name = fp['addon']
    if since is None:
        since = max(os.path.getmtime(p) for p in lua_files(d))
    # General.log lines: "12/5 09:05:28.904  [E][Lua] Lua Error: Interface/AddOns/<Addon>/File.lua:756: msg"
    yr = time.gmtime(os.path.getmtime(log)).tm_year
    seen, timeouts = {}, 0
    for ln in open(log, encoding='utf-8', errors='replace'):
        m = re.match(r'(\d+)/(\d+) (\d+):(\d+):(\d+)\.\d+\s+\[E\]\[Lua\] Lua Error: (.*)', ln)
        if not m:
            continue
        mo, dy, hh, mi, ss, msg = m.groups()
        msg = msg.strip()
        # (General.log times are the PC's local time; compare loosely: within the same day after install)
        t = time.mktime((yr, int(mo), int(dy), int(hh), int(mi), int(ss), 0, 0, -1))
        if 'AddOns/' + name + '/' not in msg and f'"{name}"' not in msg:
            continue
        if t + 14 * 3600 < since:
            continue
        if 'exceeded its execution time limit' in msg:
            timeouts += 1
            continue
        key = re.sub(r'^Interface/AddOns/', '', msg)
        seen[key] = seen.get(key, 0) + 1
    for k, c in sorted(seen.items(), key=lambda x: -x[1]):
        rep.err(f'game log: {k}' + (f'  (x{c})' if c > 1 else ''))
    if timeouts:
        rep.warn(f'game log: {timeouts} "exceeded its execution time limit" lines name {name} (the game stopped every '
                 f'addon\'s scripts; the first "script ran too long" line names the addon that caused it)')


def _ver(v):
    return tuple(int(x) for x in re.findall(r'\d+', v or ''))


def _toc_version(text):
    m = re.search(r'^##\s*Version:\s*(\S+)', text, re.M)
    return m.group(1) if m else ''


def check_on_demand(d, fp, rep, others):
    """The folders the game reads on demand that belong to this addon: the same static checks, and the addon's own version."""
    import lod
    for n, p in lod.split([d])[1].items():
        f = FP.scan_addon(p)
        r = Report(n)
        check_static(p, f, r, others)
        rep.errors += [f'{n}: {x}' for x in r.errors]
        rep.warns += [f'{n}: {x}' for x in r.warns]
        rep.overlaps += [f'{n}: {x}' for x in r.overlaps]
        if f['version'] != fp['version']:
            rep.err(f'{n} is version {f["version"]}, {fp["addon"]} is {fp["version"]}: they ship together')
        rep.note(f'{n}: read on demand, {len(f["globals"])} globals')


def check_stale(arg, d, fp, rep):
    """A source folder older than a build of the same addon next to it (5 Dec: junhots-map/src stayed 0.2.4 while
    work/ held 0.2.8 with the new kit; gating src failed on fixes that had already shipped)."""
    if arg.lower().endswith('.zip') or not os.path.isdir(arg):
        return
    here, area = os.path.abspath(d), os.path.dirname(os.path.abspath(d))
    parts = here.split(os.sep)
    srcs = [i for i, x in enumerate(parts[:-1]) if x == 'src']
    if srcs:
        area = os.sep.join(parts[:srcs[-1]])
    name, mine, best = fp['addon'], _ver(fp['version']), None
    toc = f'{name}/{name}.toc'
    for root, dirs, files in os.walk(area):
        if os.path.abspath(root).startswith(here) or root[len(area):].count(os.sep) >= 3:
            dirs[:] = []
            continue
        for f in files:
            p, v = os.path.join(root, f), ''
            try:
                if f.lower().endswith('.zip'):
                    with zipfile.ZipFile(p) as z:
                        if toc in z.namelist():
                            v = _toc_version(z.read(toc).decode('utf-8', 'replace'))
                elif f == name + '.toc':
                    v = _toc_version(open(p, encoding='utf-8', errors='replace').read())
            except Exception:
                continue
            if v and _ver(v) > mine and (not best or _ver(v) > _ver(best[0])):
                best = (v, p)
    if best:
        rep.warn(f'this folder is {fp["version"]} but {best[1]} holds {best[0]}: gate the newest build, and copy it '
                 f'back into this folder so other threads and the gate see the shipped code')


def main():
    import argparse
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('addon', help='addon folder or .zip')
    ap.add_argument('--thirdparty', default=os.path.join(HERE, 'thirdparty.json'))
    ap.add_argument('--ours', help='folder with our other addons (default: our fingerprints in thirdparty.json)')
    ap.add_argument('--log', help="Jun's Logs/General.log (staged)")
    ap.add_argument('--sv', action='append', default=[], help='SavedVariables .lua files to load before ADDON_LOADED')
    ap.add_argument('--budget-ms', type=float, default=None, help='per-handler time budget for the load test')
    ap.add_argument('--no-load', action='store_true', help='skip the load test')
    ap.add_argument('--player', help="a real character for the load test: Gear Snapshot's per-character saved file "
                                     "(WTF/Account/<acct>/<realm>/<char>/SavedVariables/GearSnapshot.lua): done quests, log, level")
    ap.add_argument('--with', dest='others', action='append', default=[],
                    help='another addon folder to load first in the stand-in (e.g. JunhotsTravel for the Guide: '
                         'their cross-calls run in the in-world test too)')
    ap.add_argument('--set', help='a folder with the newest build of every Junhots addon (one folder each): the together '
                                  'test loads them all with this one (board 21 Dec; without it: alone and older only)')
    ap.add_argument('--json', help='write the result here')
    a = ap.parse_args()
    tmp = tempfile.mkdtemp()
    try:
        d = addon_dir_from(a.addon, tmp)
        fp = FP.scan_addon(d)
        if not fp:
            sys.exit(f'{a.addon}: no .toc')
        rep = Report(f'{fp["title"]} {fp["version"]}')
        others = load_json(a.thirdparty, {})
        others = {k: v for k, v in others.items() if v.get('addon') != fp['addon']}
        if a.ours:
            for k, v in FP.scan(a.ours).items():
                if v['addon'] != fp['addon']:
                    others[k] = v
        if not others:
            rep.warn('no third-party fingerprints loaded (thirdparty.json): clash checks ran against nothing')
        else:
            rep.note(f'compared with {len(others)} other addons: ' + ', '.join(sorted(others)))
        check_static(d, fp, rep, others)
        check_on_demand(d, fp, rep, others)
        check_stale(a.addon, d, fp, rep)
        if not a.no_load:
            import loadtest
            loadtest.run(d, rep, svs=a.sv, budget_ms=a.budget_ms, others=a.others, player=a.player)
            loadtest.memory_check(d, rep, svs=a.sv, player=a.player)
            # together and alone (board 21 Dec): no partner, older partners, and with --set every partner at once
            import together
            together.check(d, rep, set_dir=a.set, svs=a.sv, player=a.player)
            # font glyphs (board 21 Dec): every character shown is in its font, in every game language
            import glyphs
            glyphs.check(d, rep, svs=a.sv, player=a.player)
            # saved data (board 22 Dec): kept when the game does not answer at logout or in the first seconds
            import logout
            logout.check(d, rep, svs=a.sv, player=a.player)
            # ways across the sea when two jobs want the same land at once (26 Dec, jj Travel)
            import ways
            ways.check(d, rep)
        check_log(d, fp, rep, a.log)
        print(rep.text())
        if a.json:
            h = hashlib.sha256()
            for p in sorted(lua_files(d)):
                h.update(open(p, 'rb').read())
            with open(a.json, 'w') as f:
                json.dump({'addon': fp['addon'], 'version': fp['version'], 'pass': not rep.errors, 'sha256': h.hexdigest(),
                           'errors': rep.errors, 'warnings': rep.warns, 'overlaps': rep.overlaps,
                           'time': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}, f, indent=1)
        return 1 if rep.errors else 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())
