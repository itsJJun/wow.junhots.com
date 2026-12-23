#!/usr/bin/env python3
"""The first two minutes of a brand new character with the jj addons on and nothing saved (board, 23 Dec).
Runs the gate's stand-in (together.boot) and writes down, with the time and the addon: every chat line, every window
or box that appears or goes, every sound, tooltip, red line and minimap button.
  play.py SET_DIR [ADDON ...]     no names: all of them. SCENE=orc (default), human (Northshire), busy (twenty without them), rival (twenty with Guidelime) or twenty (level 20 at the
  Crossroads who adds all jj addons to a character in play, with Questie and TomTom on: others/, drawn stand-ins). Prints JSON lines to stdout after a readable list."""
import sys, os, json
GATE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(os.path.dirname(GATE))
sys.path.insert(0, GATE); sys.dont_write_bytecode = True
import together as TG
import fingerprint as FP
SET = sys.argv[1]; ONLY = sys.argv[2:]
dirs = [os.path.join(SET, n) for n in sorted(os.listdir(SET)) if os.path.isdir(os.path.join(SET, n)) and (not ONLY or n in ONLY)]
SCENE = os.environ.get('SCENE', 'orc')
RIVALS = {'busy': (), 'twenty': ('Questie', 'TomTom'), 'rival': ('Guidelime',)}.get(SCENE, ())   # busy, twenty and rival: one character
if SCENE in ('busy', 'rival'): SCENE = 'twenty'
OTHERS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'others')
dirs += [os.path.join(OTHERS, n) for n in RIVALS]
WHO = {'orc': '', 'human': '''
G.UnitClass = function() return "Warrior", "WARRIOR", 1 end; G.UnitRace = function() return "Human", "Human", 1 end; G.UnitFactionGroup = function() return "Alliance", "Alliance" end
G.GetBindLocation = function() return "Northshire Valley" end
GAME.spot = { name = "Northshire Valley", zone = "Elwynn Forest", map = 1429, x = 0.480, y = 0.434, wx = -8949.9, wy = -132.5, inst = 0 }
''', 'twenty': '''
G.UnitXPMax = function() return 21300 end; G.GetBindLocation = function() return "The Crossroads" end
GAME.spot = { name = "The Crossroads", zone = "The Barrens", map = 1413, x = 0.5199, y = 0.2998, wx = -456.3, wy = -2652.7, inst = 1 }
GAME.xp, GAME.money = 6000, 23450
'''}[SCENE]
PRE = r'''
local GAME = ...
local G = GAME.G
LOGGED = {}
GAME.log = LOGGED
local function add(kind, text, who) LOGGED[#LOGGED + 1] = { t = G.GetTime() - 1000, kind = kind, text = tostring(text), who = who or GAME.current } end
GAME.add = add
-- a new orc warlock in the Valley of Trials
GAME.SetPlayer({}, {}, 1)
GAME.spot = { name = "Valley of Trials", zone = "Durotar", map = 1411, x = 0.433, y = 0.686, wx = -618.5, wy = -4251.7, inst = 1 }
GAME.xp, GAME.money = 0, 0
-- (a new player's screen: 1080p, the game's own scale = 1365 x 768 units; the quest tracker under the minimap at the right)
G.UIParent.__w, G.UIParent.__h = 1365, 768
G.Minimap:SetSize(198, 198); G.Minimap:SetPoint("TOPRIGHT", G.UIParent, "TOPRIGHT", -20, -40)
G.ObjectiveTrackerFrame:SetSize(260, 90); G.ObjectiveTrackerFrame:SetPoint("TOPRIGHT", G.UIParent, "TOPRIGHT", -5, -260); G.ObjectiveTrackerFrame.__shown = true
G.PlayerFrame.__shown = true; G.PlayerFrame:SetSize(232, 100); G.PlayerFrame:SetPoint("BOTTOM", G.UIParent, "BOTTOM", -300, 200)
G.UnitXP = function() return GAME.xp end; G.UnitXPMax = function() return 400 end; G.GetMoney = function() return GAME.money end
G.UnitHealth = function() return 50 end; G.UnitHealthMax = G.UnitHealth; G.UnitPower = function() return 80 end; G.UnitPowerMax = G.UnitPower
G.GetBindLocation = function() return "Valley of Trials" end
G.IsInGuild = function() return false end
G.GetQuestLogTitle = function(i) local q = G.C_QuestLog.GetInfo(i); if q then return q.title, q.level, nil, false, false, q.isComplete, 0, q.questID end end   -- (else only an addon's own quests are read)
local gqo = G.C_QuestLog.GetQuestObjectives   -- (a quest without counts has none; the stand-in makes one up)
G.C_QuestLog.GetQuestObjectives = function(q) local t = gqo(q); if t and t[1] and t[1].text == "Thing slain: 3/10" then return {} end return t end
G.UnitIsPlayer = function(u) return u == "player" end
G.PlaySound = function(id) add("sound", id) end
G.PlaySoundFile = function(f) add("sound", f) end
G.UIErrorsFrame.AddMessage = function(_, t) add("red line", t) end
G.UIErrorsFrame.AddExternalErrorMessage = function(_, t) add("red line", t) end
G.RaidNotice_AddMessage = function(_, t) add("big notice", t) end
G.StaticPopup_Show = function(n) add("question window", n) end
G.HelpTip = { Show = function(_, _, i) add("help tip", type(i) == "table" and i.text or "?"); return true end, Hide = function() end, HideAll = function() end, IsShowing = function() return false end }
G.ActionStatus_DisplayMessage = function(t) add("big notice", t) end
'''
PRE += WHO
WATCH = r'''
return function(GAME)
  local G = GAME.G
  local chat = 0
  local on = {}
  local function own(w)   -- its words and pictures, a few levels deep
    local out, pics, seen = {}, 0, 0
    local function go(f, d)
      if d > 9 or seen > 900 or not f.__shown or (f.__alpha or 1) < 0.05 then return end
      seen = seen + 1
      if f.__kind == "FontString" and tostring(f.__text or "") ~= "" then out[#out + 1] = tostring(f.__text) end
      if (f.__kind == "Texture") and f.__layer ~= "HIGHLIGHT" then pics = pics + 1 end
      for _, c in ipairs(f.__children) do go(c, d + 1) end
    end
    go(w, 0)
    return out, pics
  end
  GAME.Scan = function()
    while chat < #GAME.chat do chat = chat + 1; GAME.add("chat", GAME.chat[chat], GAME.chatWho and GAME.chatWho[chat]) end
    local now = {}
    for _, w in ipairs(GAME.Frames()) do
      local p = w.__parent
      local k = w.__kind
      if (k == "Frame" or k == "Button" or k == "ScrollFrame" or k == "CheckButton" or k == "GameTooltip" or k == "StatusBar") and (p or w.__pts and next(w.__pts)) and w.__addon and w.__addon ~= "?" and w.__shown and (w.__alpha or 1) > 0.05 then
        local root = not p or p == G.UIParent or p == G.Minimap or p == G.MinimapCluster or p == G.WorldFrame or (type(p) == "table" and rawget(p, "__addon") ~= w.__addon and rawget(p, "__shown"))
        if root and (not p or type(p) ~= "table" or not p.IsVisible or p:IsVisible()) then
          local words, pics = own(w)
          if #words > 0 or pics > 0 then
            local l, b, r, t = GAME.Rect(w)
            if l and (r - l) > 6 and (t - b) > 6 or p == G.Minimap or #words > 0 then
              now[w] = { words = table.concat(words, " | "), l = l, b = b, r = r, t = t, where = (p == G.Minimap or p == G.MinimapCluster) and "minimap" or p and p.__name or "none", name = w.__name or w.__by or w.__at }
            end
          end
        end
      end
    end
    for w, i in pairs(now) do
      local o = on[w]
      if o and i.l and o.l and w.__kind ~= "GameTooltip" and i.where == "UIParent" and math.abs(i.l - o.l) + math.abs(i.b - o.b) > 6 then
        GAME.add("moves", ("%s [%s] %d,%d %dx%d: %s"):format(tostring(i.name), i.where, i.l, i.b, i.r - i.l, i.t - i.b, i.words), w.__addon) end
      if not o or o.words ~= i.words then
        local kind = i.where == "minimap" and "minimap button" or w.__kind == "GameTooltip" and "tooltip" or o and "changes" or "appears"
        GAME.add(kind, ("%s [%s] %s: %s"):format(tostring(i.name), i.where, i.l and ("%d,%d %dx%d"):format(i.l, i.b, i.r - i.l, i.t - i.b) or "?", i.words), w.__addon)
      end
    end
    for w, i in pairs(on) do if not now[w] then GAME.add("goes", tostring(i.name), w.__addon) end end
    on = now
  end
  GAME.Play = function(s) for i = 1, s * 5 do GAME.Timers(0.2); GAME.Scan() end end
end
'''
import loadtest as LT   # (only in this process: the gate's own files stay as they are)
for x, y in (('return 0, 0, 1920, 1080', 'return 0, 0, 1365, 768'), ('return 1920 end', 'return 1365 end'), ('return 1080 end', 'return 768 end'), ('= 1920, 1080', '= 1365, 768')):
    assert x in LT.GAME, x; LT.GAME = LT.GAME.replace(x, y)
SHOT = os.environ.get('SHOT')   # a folder: paints the screen at a few moments (paint.py)
if SHOT:
    sys.path.insert(0, os.environ.get('PAINT', '/mnt/project-files/addon-gate/tools/first-login'))   # (it needs the project's picture files)
    import paint; paint.patch(LT)
lua, game, names = TG.boot(dirs, pre=PRE, login=False, pre_fn=(lambda l, g: paint.hooks(l)) if SHOT else None)
def shot(n):
    if SHOT: paint.shot(game, os.path.join(SHOT, n + '.png'), sets=SET, bg=os.environ.get('BG') if n[0] in '12' else None)
lua.eval('function(GAME, src) local f = assert(loadstring(src))(); f(GAME) end')(game, WATCH)
# who said it: the chat list keeps only words
lua.eval('''function(GAME) local G = GAME.G; GAME.chatWho = {}; local a, p = G.DEFAULT_CHAT_FRAME.AddMessage, G.print
  G.DEFAULT_CHAT_FRAME.AddMessage = function(s, t, ...) GAME.chatWho[#GAME.chat + 1] = GAME.current; return a(s, t, ...) end
  G.print = function(...) GAME.chatWho[#GAME.chat + 1] = GAME.current; return p(...) end end''')(game)
ex = lua.eval('function(GAME, src) local f = assert(loadstring(src)); setfenv(f, setmetatable({ GAME = GAME, G = GAME.G }, { __index = GAME.G })); f() end')
def do(s): ex(game, s)
NPC = '''GAME.npc = "%s"; if not GAME.npcOn then GAME.npcOn = true; local ug, un, ue = G.UnitGUID, G.UnitName, G.UnitExists
local function it(u) return GAME.npc and (u == "npc" or u == "target" or u == "questnpc") end
G.UnitGUID = function(u) if it(u) then return "Creature-0-1-1-1-" .. GAME.npcId .. "-0000000001" end return ug(u) end
G.UnitName = function(u) if it(u) then return GAME.npc end return un(u) end; G.UnitExists = function(u) if it(u) then return true end return ue(u) end
G.GetQuestID = function() return GAME.q or 0 end; G.GetTitleText = function() return GAME.title end end; GAME.npcId = %d'''
def go(x, y, wx, wy, s=6):   # walks there in s seconds
    do('GAME.from = { GAME.spot.x, GAME.spot.y, GAME.spot.wx, GAME.spot.wy }')
    for i in range(1, s * 2 + 1):
        do('local f, k = GAME.from, %f; local sp = GAME.spot; sp.x = f[1] + (%f - f[1]) * k; sp.y = f[2] + (%f - f[2]) * k; sp.wx = f[3] + (%f - f[3]) * k; sp.wy = f[4] + (%f - f[4]) * k' % (i / (s * 2), x, y, wx, wy)); game.Play(0.5) if False else (game.Timers(0.5), game.Scan())
def talk(name, npc): do(NPC % (name, npc)); F('PLAYER_TARGET_CHANGED')
def bye(): do('G.QuestFrame:Hide(); GAME.npc = nil'); F('QUEST_FINISHED'); F('PLAYER_TARGET_CHANGED')
def log(rows, done=()):   # rows: (id, title, level, [(text, have, need), ...])
    do('GAME.SetPlayer({ %s }, { %s }, GAME.level)' % (', '.join(str(d) for d in done), ', '.join('{ id = %d, title = "%s", level = %d, obj = { %s } }' % (q, t, lv,
        ', '.join('{ text = "%s: %d/%d", type = "monster", have = %d, need = %d }' % (x, h, n, h, n) for x, h, n in ob)) for q, t, lv, ob in rows)))
def mark(s): game.add('---', s, 'player')
F = game.Fire
for an in names: F('ADDON_LOADED', an)
game.loggedIn = True
if SCENE == 'twenty':   # a character in play: the Horde quests of Durotar and the Barrens up to level 15 done, five in the log
    Q = json.load(open(os.path.join(REPO, 'public/level-route/data/quests-all.json')))['q']
    done = [int(k) for k, v in Q.items() if v[3] in ('H', 'B') and v[5] in (14, 17) and v[1] <= 15 and int(k) not in (867, 848)]
    game.level = 20
    log([(850, 'Kolkar Leaders', 16, [('Kodobane\'s Head', 0, 1)]), (881, 'Echeyakee', 16, [('Echeyakee\'s Hide', 0, 1)]), (877, 'The Stagnant Oasis', 16, [('Test the Dried Seeds', 0, 1)]),
         (867, 'Harpy Raiders', 15, [('Witchwing Talon', 3, 8)]), (905, 'The Angry Scytheclaws', 17, [('Visit Blue Raptor Nest', 0, 1), ('Visit Yellow Raptor Nest', 0, 1)])], done)
mark('logs in'); F('PLAYER_LOGIN'); F('PLAYER_ENTERING_WORLD', True, False)
for e in ('SPELLS_CHANGED', 'QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED'): F(e)
game.Scan(); game.Play(10); shot('1-login'); game.Play(10)
def orc():
    mark('points at Kaltunk beside him and opens his quest (his "!" is the nearest)')
    talk('Kaltunk', 10176); do('GAME.q, GAME.title = 4641, "Your Place In The World"; G.QuestFrame:Show()'); F('QUEST_DETAIL', 0); game.Play(3)
    bye(); game.Play(1)
    mark('walks to Ruzan, the first stop of the route'); go(0.4258, 0.69, -624.0, -4215.0); game.Play(3)
    mark('opens and takes his quest')
    talk('Ruzan', 5765); do('GAME.q, GAME.title = 1485, "Vile Familiars"; G.QuestFrame:Show()'); F('QUEST_DETAIL', 0); game.Play(3)
    do('GAME.SetPlayer({}, { { id = 1485, title = "Vile Familiars", level = 4, obj = { { text = "Vile Familiar Head: 0/6", type = "item", have = 0, need = 6 } } } }, 1)')
    F('QUEST_ACCEPTED', 1485); F('QUEST_LOG_UPDATE'); bye(); game.Play(6); shot('2-quest')
    mark('runs to the familiars'); go(0.44, 0.60, -300.0, -4280.0, 12); game.Play(3)
    mark('kills two of them, loots')
    for i in range(2):
        F('PLAYER_REGEN_DISABLED'); game.Play(5); F('PLAYER_REGEN_ENABLED'); do('GAME.xp = GAME.xp + 50; GAME.money = GAME.money + 3')
        do('GAME.heads = (GAME.heads or 0) + 1; GAME.SetPlayer({}, { { id = 1485, title = "Vile Familiars", level = 4, obj = { { text = "Vile Familiar Head: " .. GAME.heads .. "/6", type = "item", have = GAME.heads, need = 6 } } } }, 1)'); F('PLAYER_XP_UPDATE', 'player'); F('LOOT_READY'); F('LOOT_OPENED'); F('LOOT_CLOSED'); F('PLAYER_MONEY'); F('BAG_UPDATE', 0); F('BAG_UPDATE_DELAYED'); F('QUEST_LOG_UPDATE'); game.Play(3)
def human():
    mark('opens Deputy Willem beside him and takes his quest'); talk('Deputy Willem', 823); do('GAME.q, GAME.title = 783, "A Threat Within"; G.QuestFrame:Show()'); F('QUEST_DETAIL', 0); game.Play(3)
    log([(783, 'A Threat Within', 1, [])]); F('QUEST_ACCEPTED', 783); F('QUEST_LOG_UPDATE'); bye(); game.Play(6); shot('2-quest')
    mark('walks to Marshal McBride, hands it in, takes the next one'); go(0.489, 0.416, -8902.9, -162.5); talk('Marshal McBride', 197); game.Play(3)
    log([(7, 'Kobold Camp Cleanup', 2, [('Kobold Vermin slain', 0, 10)])], [783]); F('QUEST_TURNED_IN', 783, 40, 0); F('QUEST_ACCEPTED', 7); F('QUEST_LOG_UPDATE'); bye(); game.Play(6); shot('2b-second')
    mark('runs to the kobolds and kills two'); go(0.489, 0.364, -8783.2, -161.5, 12)
    for i in range(1, 3):
        F('PLAYER_REGEN_DISABLED'); game.Play(5); F('PLAYER_REGEN_ENABLED'); log([(7, 'Kobold Camp Cleanup', 2, [('Kobold Vermin slain', i, 10)])], [783]); F('QUEST_LOG_UPDATE'); game.Play(3)
def twenty():
    mark('looks around, runs toward the oasis'); go(0.545, 0.36, -800.0, -2850.0, 12); game.Play(3); shot('2-quest')
    F('PLAYER_REGEN_DISABLED'); game.Play(6); F('PLAYER_REGEN_ENABLED'); game.Play(3)
{'orc': orc, 'human': human, 'twenty': twenty}[SCENE]()
mark('opens the character window'); do('G.CharacterFrame:Show()'); game.Play(3); shot('3-character'); do('G.CharacterFrame:Hide()'); game.Play(1)
mark('opens the map'); do('G.WorldMapFrame:Show()'); game.Play(4); shot('4-map'); do('G.WorldMapFrame:Hide()'); game.Play(1)
mark('sells to a vendor'); talk(*{'orc': ('Duokna', 3158), 'human': ('Brother Danil', 152), 'twenty': ('Barg', 3481)}[SCENE]); do('G.MerchantFrame:Show()'); F('MERCHANT_SHOW'); game.Play(4); shot('5-vendor'); F('MERCHANT_CLOSED'); do('G.MerchantFrame:Hide(); GAME.npc = nil'); game.Play(1)
LV = 21 if SCENE == 'twenty' else 2
mark('reaches level %d' % LV); do('GAME.level = %d; GAME.xp = 10' % LV); F('PLAYER_LEVEL_UP', LV, 10, 10, 0, 0, 0, 0, 0, 0); F('PLAYER_XP_UPDATE', 'player'); F('SPELLS_CHANGED'); F('QUEST_LOG_UPDATE'); game.Play(15)
out = [dict(t=round(float(e.t), 1), who=str(e.who), kind=str(e.kind), text=str(e.text)) for e in (game.log[i] for i in range(1, len(game.log) + 1))]
if os.environ.get('OUT'): json.dump(out, open(os.environ['OUT'], 'w'), indent=0)
for e in out:
    if e['kind'] != 'changes' or os.environ.get('ALL'): print('%6.1f %-15s %-15s %s' % (e['t'], e['who'].replace('Junhots', ''), e['kind'], e['text'][:230].replace('\n', ' / ')))
for w, k, _ in TG.errors_of(game): print('LUA ERROR', w, k)
