#!/usr/bin/env python3
"""The first two minutes of a brand new character with the jj addons on and nothing saved (board, 23 Dec).
Runs the gate's stand-in (together.boot) and writes down, with the time and the addon: every chat line, every window
or box that appears or goes, every sound, tooltip, red line and minimap button.
  play.py SET_DIR [ADDON ...]     no names: all of them. SCENE=orc (default), human (Northshire), busy (twenty without them), rival (twenty with Guidelime) or twenty (level 20 at the
  Crossroads who adds all jj addons to a character in play, with Questie and TomTom on: others/, drawn stand-ins). Prints JSON lines to stdout after a readable list."""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import stage as ST
TG = ST.TG
SET = sys.argv[1]; ONLY = sys.argv[2:]
dirs = [os.path.join(SET, n) for n in sorted(os.listdir(SET)) if os.path.isdir(os.path.join(SET, n)) and (not ONLY or n in ONLY)]
SCENE = os.environ.get('SCENE', 'orc')
RIVALS = {'busy': (), 'twenty': ('Questie', 'TomTom'), 'rival': ('Guidelime',)}.get(SCENE, ())   # busy, twenty and rival: one character
if SCENE in ('busy', 'rival'): SCENE = 'twenty'
OTHERS = os.path.join(HERE, 'others')
dirs += [os.path.join(OTHERS, n) for n in RIVALS]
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
SHOT = os.environ.get('SHOT')   # a folder: paints the screen at a few moments (paint.py; needs the project's picture files)
S = ST.Stage(dirs, SCENE, painter='pictures' if SHOT else None)
lua, game, F, do, talk, log = S.lua, S.game, S.fire, S.do, S.near, S.quests
def shot(n):
    if SHOT: ST.PT.shot(game, os.path.join(SHOT, n + '.png'), sets=SET, bg=os.environ.get('BG') if n[0] in '12' else None)
lua.eval('function(GAME, src) local f = assert(loadstring(src))(); f(GAME) end')(game, WATCH)
def go(x, y, wx, wy, s=6):   # walks there in s seconds
    do('GAME.from = { GAME.spot.x, GAME.spot.y, GAME.spot.wx, GAME.spot.wy }')
    for i in range(1, s * 2 + 1):
        do('local f, k = GAME.from, %f; local sp = GAME.spot; sp.x = f[1] + (%f - f[1]) * k; sp.y = f[2] + (%f - f[2]) * k; sp.wx = f[3] + (%f - f[3]) * k; sp.wy = f[4] + (%f - f[4]) * k' % (i / (s * 2), x, y, wx, wy)); game.Play(0.5) if False else (game.Timers(0.5), game.Scan())
def bye(): do('G.QuestFrame:Hide(); GAME.npc = nil'); F('QUEST_FINISHED'); F('PLAYER_TARGET_CHANGED')
def mark(s): game.add('---', s, 'player')
S.load()
if SCENE == 'twenty': S.level20()
mark('logs in'); S.enter('SPELLS_CHANGED', 'QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED')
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
