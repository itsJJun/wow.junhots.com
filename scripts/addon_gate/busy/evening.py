"""The first login of the evening at level 60, every quest done: run() as in moments.py. The evening before is played first,
in a process of its own; what yesterday() saves is loaded today. warrior: Alliance, the Dungeon Set 2 quests still to do.
priest: Horde, those done too (SET2=todo or done changes it). Item names, flight points and the Dungeon Set 2 quests come
from the set's own data files (jj Gear, jj Travel, jj Guide); without them the evening has none."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))


def data(set_dir, addon, name):
    p = os.path.join(set_dir, addon, name)
    if not os.path.exists(p):
        return ''
    with open(p, encoding='utf-8') as f:
        return f.read()


def item_names(set_dir):
    with open(os.path.join(HERE, 'evening.lua'), encoding='utf-8') as f:
        ids = set(re.findall(r'= (\d{5})\b', f.read()))
    rows = re.findall(r'^\[(\d+)\]=\{"((?:[^"\\]|\\.)*)"', data(set_dir, 'JunhotsGear', 'BestData.lua'), re.M)
    return '{%s}' % ', '.join('[%s] = "%s"' % (i, n) for i, n in rows if i in ids)


def flights(set_dir, walk):
    """every flight point of their side"""
    t = data(set_dir, 'JunhotsTravel', 'Data.lua')
    if 'D.taxi = {' not in t:
        return []
    t = t[t.index('D.taxi = {'):]
    side = 'A' if walk == 'warrior' else 'H'
    return [i for i, f in re.findall(r'^\t\[(\d+)\] = \{ [^"]*"[^"]*", "(\w)", z', t[:t.index('\n}')], re.M) if f in (side, 'N')]


def quests_done(set_dir, walk, repo):
    """every quest of this class, race and side"""
    cls, race, side, row = (1, 1, 'AB', 'A-Warrior\t') if walk == 'warrior' else (16, 16, 'HB', 'H-Priest\t')
    left = set()
    if os.environ.get('SET2', 'done' if walk == 'priest' else 'todo') != 'done':
        t = data(set_dir, 'JunhotsGuide', 'Data_L60.lua')
        if row in t:
            left = set(re.findall(r'\{"[adt]",(\d+)', t[t.index(row):].split('\n', 1)[0]))
    with open(os.path.join(repo, 'public/level-route/data/quests-all.json')) as f:
        q = json.load(f)['q']
    return [k for k, v in q.items() if (v[3] == '' or v[3] in side) and (not v[14] or v[14] & cls) and (not v[15] or v[15] & race) and k not in left]


def yesterday(s, play, set_dir, walk, dirs, path):
    s.do('local c = G.JunhotsTravelCharDB; if c then c.known = c.known or {}; for _, i in ipairs({ %s }) do c.known[i] = true end end' % ', '.join(flights(set_dir, walk)))
    play(60)
    for e in ('PLAYER_LEAVING_WORLD', 'PLAYER_LOGOUT', 'ADDONS_UNLOADING'):
        s.fire(e)
    import contracts as CT
    import logout as LO
    names = [n for d in dirs for k in ('SavedVariables', 'SavedVariablesPerCharacter') for n in CT.toc_of(d)[1][k]]
    s.lua.execute('local GAME = ...; local G = GAME.G; ' + LO.WORLD[LO.WORLD.index('function GAME.SaveText'):], s.game)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(str(s.game.SaveText(s.lua.table_from(names))))


def run(s, play, look, walk):
    do, F, near = s.do, s.fire, s.near
    def away(): do('GAME.npc = nil; for k in pairs(GAME.AT) do GAME.AT[k] = nil end'); F('PLAYER_TARGET_CHANGED')
    do('G.TargetFrame.__shown = false')
    look('0 logs in'); play(20); look('0b half a minute later'); play(60); look('0c a minute later')
    do('G.ShowUIPanel(G.CharacterFrame)'); play(2); look('1 character'); do('G.HideUIPanel(G.CharacterFrame)'); play(1)
    do('G.OpenAllBags()'); F('BAG_OPEN', 0); play(2); look('2 bags'); do('G.CloseAllBags()'); F('BAG_CLOSED', 0); play(1)
    do('GAME.AT.mail = true; G.ShowUIPanel(G.MailFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', 17); F('MAIL_SHOW'); F('MAIL_INBOX_UPDATE'); play(4); look('3 mailbox'); do('G.HideUIPanel(G.MailFrame)'); F('MAIL_CLOSED'); away(); play(1)
    near('Auctioneer Redmuse' if walk == 'warrior' else 'Auctioneer Thathung', 8720 if walk == 'warrior' else 8673); do('G.ShowUIPanel(G.AuctionHouseFrame)'); F('PLAYER_INTERACTION_MANAGER_FRAME_SHOW', 21); F('AUCTION_HOUSE_SHOW'); play(4); look('4 auction house')
    do('G.HideUIPanel(G.AuctionHouseFrame)'); F('AUCTION_HOUSE_CLOSED'); F('PLAYER_INTERACTION_MANAGER_FRAME_HIDE', 21); away(); play(1)
    do('G.ShowUIPanel(G.WorldMapFrame)'); play(4); look('5 world map'); do('G.HideUIPanel(G.WorldMapFrame)'); play(2)
    do('G.PlayerSpellsFrame.SpellBookFrame.__shown = true; G.ShowUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Show()'); play(2); look('6 spellbook'); do('G.HideUIPanel(G.PlayerSpellsFrame); G.PlayerSpellsFrame.SpellBookFrame:Hide()'); play(2)
    do('G.ShowUIPanel(G.ProfessionsFrame)'); F('TRADE_SKILL_SHOW'); F('TRADE_SKILL_LIST_UPDATE'); play(2); look('6b profession'); do('G.HideUIPanel(G.ProfessionsFrame)'); F('TRADE_SKILL_CLOSE'); play(2)
    look('7 everything closed again')
    dun, uid, inst, xy, boss, npc = ('Blackrock Spire', 1428, 229, (0.35, 0.33), 'General Drakkisath', 10363) if walk == 'warrior' else ('Stratholme', 1423, 329, (0.31, 0.12), 'Baron Rivendare', 10440)
    do('GAME.AT.group, GAME.AT.inst = true, true; G.PartyFrame.__shown = true; GAME.Go(%s, %s, %d); GAME.spot.name, GAME.spot.zone, GAME.spot.inst = "%s", "%s", %d' % (*xy, uid, dun, dun, inst))
    do('G.GetInstanceInfo = function() return "%s", "party", 1, "Normal", 5, 0, false, %d, 5 end; G.GetRealZoneText = function() return "%s" end' % (dun, inst, dun))
    for e in ('GROUP_ROSTER_UPDATE', 'GROUP_JOINED', 'ZONE_CHANGED_NEW_AREA'): F(e)
    F('PLAYER_ENTERING_WORLD', False, False); play(5); look('8 dungeon')
    do('GAME.AT.fight = true; G.TargetFrame.__shown = true; G.PlayerCastingBarFrame.__shown = true'); near(boss, npc); F('PLAYER_REGEN_DISABLED'); F('ENCOUNTER_START', 1, boss, 1, 5); play(4); look('8b boss fight')
    do('GAME.Low(true)'); F('BAG_UPDATE_DELAYED'); F('UNIT_HEALTH', 'player'); play(1); look('8b2 low health in the fight'); do('GAME.Low(false)'); F('BAG_UPDATE_DELAYED'); F('UNIT_HEALTH', 'player'); play(1)
    F('ENCOUNTER_END', 1, boss, 1, 5, 1); do('GAME.AT.fight = nil; GAME.npc = nil; G.TargetFrame.__shown = false; G.PlayerCastingBarFrame.__shown = false'); F('PLAYER_REGEN_ENABLED'); play(3); F('START_LOOT_ROLL', 1, 60000); play(1); look('8c after the fight')
