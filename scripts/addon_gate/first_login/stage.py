#!/usr/bin/env python3
"""The character and the screen the first-login and busy-moments checks play on: Stage(set_dir, ...) boots every addon of
the set in the gate's stand-in (together.boot) up to the point where the game loads them. first_login/play.py and
busy/play.py do the rest."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
GATE = os.path.dirname(HERE)
REPO = os.path.dirname(os.path.dirname(GATE))
sys.path.insert(0, GATE); sys.dont_write_bytecode = True
import loadtest as LT   # (patched below, only in this process: the gate's own files stay as they are)
import paint as PT
import together as TG
WHO = {'orc': '', 'human': '''
G.UnitClass = function() return "Warrior", "WARRIOR", 1 end; G.UnitRace = function() return "Human", "Human", 1 end; G.UnitFactionGroup = function() return "Alliance", "Alliance" end
G.GetBindLocation = function() return "Northshire Valley" end
GAME.spot = { name = "Northshire Valley", zone = "Elwynn Forest", map = 1429, x = 0.480, y = 0.434, wx = -8949.9, wy = -132.5, inst = 0 }
''', 'twenty': '''
G.UnitXPMax = function() return 21300 end; G.GetBindLocation = function() return "The Crossroads" end
GAME.spot = { name = "The Crossroads", zone = "The Barrens", map = 1413, x = 0.5199, y = 0.2998, wx = -456.3, wy = -2652.7, inst = 1 }
GAME.xp, GAME.money = 6000, 23450
'''}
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
G.UIParent.__w, G.UIParent.__h = SCREENW, SCREENH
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
NPC = '''GAME.npc = "%s"; if not GAME.npcOn then GAME.npcOn = true; local ug, un, ue = G.UnitGUID, G.UnitName, G.UnitExists
local function it(u) return GAME.npc and (u == "npc" or u == "target" or u == "questnpc") end
G.UnitGUID = function(u) if it(u) then return "Creature-0-1-1-1-" .. GAME.npcId .. "-0000000001" end return ug(u) end
G.UnitName = function(u) if it(u) then return GAME.npc end return un(u) end; G.UnitExists = function(u) if it(u) then return true end return ue(u) end
G.GetQuestID = function() return GAME.q or 0 end; G.GetTitleText = function() return GAME.title end end; GAME.npcId = %d'''
LOG20 = [(850, 'Kolkar Leaders', 16, [("Kodobane's Head", 0, 1)]), (881, 'Echeyakee', 16, [("Echeyakee's Hide", 0, 1)]), (877, 'The Stagnant Oasis', 16, [('Test the Dried Seeds', 0, 1)]),
         (867, 'Harpy Raiders', 15, [('Witchwing Talon', 3, 8)]), (905, 'The Angry Scytheclaws', 17, [('Visit Blue Raptor Nest', 0, 1), ('Visit Yellow Raptor Nest', 0, 1)])]


def swap(old, new):
    assert old in LT.GAME, old
    LT.GAME = LT.GAME.replace(old, new)


class Stage:
    """game, lua, names (load order), fire(event, ...), do(lua code)."""

    def __init__(self, dirs, who, w=1365, h=768, extra='', painter=None, svs=()):   # painter: 'words' or 'pictures' (paint.py); svs: saved files to load
        for x, y in (('return 0, 0, 1920, 1080', f'return 0, 0, {w}, {h}'), ('return 1920 end', f'return {w} end'),
                     ('return 1080 end', f'return {h} end'), ('= 1920, 1080', f'= {w}, {h}')):
            swap(x, y)
        if painter:   # real letter widths, and what a picture needs
            PT.patch(LT)
        pre = PRE.replace('SCREENW, SCREENH', f'{w}, {h}') + WHO[who] + extra
        self.lua, self.game, self.names = TG.boot(dirs, pre=pre, login=False, svs=svs, pre_fn=(lambda l, g: PT.hooks(l, pictures=painter == 'pictures')) if painter else None)
        # who said it: the chat list keeps only words
        self.lua.eval('''function(GAME) local G = GAME.G; GAME.chatWho = {}; local a, p = G.DEFAULT_CHAT_FRAME.AddMessage, G.print
  G.DEFAULT_CHAT_FRAME.AddMessage = function(s, t, ...) GAME.chatWho[#GAME.chat + 1] = GAME.current; return a(s, t, ...) end
  G.print = function(...) GAME.chatWho[#GAME.chat + 1] = GAME.current; return p(...) end end''')(self.game)
        self.ex = self.lua.eval('function(GAME, src) local f = assert(loadstring(src)); setfenv(f, setmetatable({ GAME = GAME, G = GAME.G }, { __index = GAME.G })); f() end')
        self.fire = self.game.Fire

    def do(self, src):
        self.ex(self.game, src)

    def watch(self):   # game.Scan() writes down what appears, moves, goes and is said (game.log); game.Play(s) scans every tick
        self.lua.eval('function(GAME, src) local f = assert(loadstring(src))(); f(GAME) end')(self.game, WATCH)

    def near(self, name, npc):   # an NPC stands there and is the target
        self.do(NPC % (name, npc))
        self.fire('PLAYER_TARGET_CHANGED')

    def quests(self, rows, done=()):   # rows: (id, title, level, [(text, have, need), ...])
        yes = lambda v: 'true' if v else 'false'
        self.do('GAME.SetPlayer({ %s }, { %s }, GAME.level)' % (', '.join(str(d) for d in done), ', '.join(
            '{ id = %d, title = "%s", level = %d, ready = %s, obj = { %s } }' % (q, t, lv, yes(all(h >= n for _, h, n in ob)), ', '.join(
                '{ text = "%s: %d/%d", type = "monster", have = %d, need = %d, done = %s }' % (x, h, n, h, n, yes(h >= n)) for x, h, n in ob)) for q, t, lv, ob in rows)))

    def level20(self):   # a character in play: the Horde quests of Durotar and the Barrens up to level 15 done, five in the log
        q = json.load(open(os.path.join(REPO, 'public/level-route/data/quests-all.json')))['q']
        self.game.level = 20
        self.quests(LOG20, [int(k) for k, v in q.items() if v[3] in ('H', 'B') and v[5] in (14, 17) and v[1] <= 15 and int(k) not in (867, 848)])

    def load(self):
        for n in self.names:
            self.fire('ADDON_LOADED', n)
        self.game.loggedIn = True

    def enter(self, *events):
        self.fire('PLAYER_LOGIN')
        self.fire('PLAYER_ENTERING_WORLD', True, False)
        for e in events:
            self.fire(e)
