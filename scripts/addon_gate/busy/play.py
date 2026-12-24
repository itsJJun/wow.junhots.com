#!/usr/bin/env python3
"""The busy moments with all jj addons on (board, 23 Dec; built by the jj Pets thread): play.py SET_DIR WxH[@1.3] OUT.json

WALK=busy (default)     level 20 orc warlock, five quests, nothing saved, tailoring and enchanting (moments.py)
WALK=orc, human         the first ten minutes of a new character (ten.py, ten.lua)
WALK=warrior, priest    the second evening of a level 60 (evening.py, evening.lua, zones.lua)
WxH = the screen in the game's own units (height 768 / UI scale). Opens each moment the way the game does (window rules and
sizes from Forever's own files: blizzard.lua) and writes every jj window with its place, layer and words, and what was said;
judge.py reads that. The stand-in is the gate's, not the game: a place marked approx in blizzard.lua is a guess.
HOVER=1 puts the mouse on every visible jj frame that listens for it at each moment, for the errors its tip gives (no places).
SHOT=folder paints each moment (only where the project's picture files are, see paint.py), MOMENT="1 3b" only those."""
import importlib, json, os, re, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'first_login')]; sys.dont_write_bytecode = True
import stage as ST
import fight as FI

# windows that stay on the screen do (SetClampedToScreen), and a window that opens comes in front with all it holds
CLAMP = '''  if w.__clamp and (w.__parent == nil or type(w.__parent) == "table") then
    local U = GAME.G.UIParent; local dx = L < 0 and -L or R > U.__w and U.__w - R or 0; local dy = B < 0 and -B or T > U.__h and U.__h - T or 0
    if L + dx < 0 then dx = -L end; if T + dy > U.__h then dy = U.__h - T end; L, R, T, B = L + dx, R + dx, T + dy, B + dy end
'''
PLACED = '  w.__l, w.__b, w.__r, w.__t = L, B, R, T\n'
LEVELS = '''function M:SetFrameLevel(l) local up, x = 0, self; while type(x) == "table" and x.__kind do if x.__raise then up = x.__raise; break end; x = x.__parent end; self.__level = (tonumber(l) or 1) - up; self.__levelSet = true end
function M:SetClampedToScreen(v) self.__clamp = v and true or false; touch() end
'''
# the mouse on each frame that shows something then, and off again (what it opened by itself stays: a menu is a frame like any)
HOVERS = '''function(GAME)
  local all = {}
  for _, f in ipairs(GAME.Frames()) do
    local o = f.__scripts and f.__scripts.OnEnter
    if o and tostring(f.__addon):find("^Junhots") or o and f.__addon == "GearSnapshot" then if GAME.Visible(f) then all[#all + 1] = f end end
  end
  for _, f in ipairs(all) do
    if GAME.Visible(f) then
      GAME.Run("OnEnter", f.__scripts.OnEnter, f, true)
      if f.__scripts.OnLeave then GAME.Run("OnLeave", f.__scripts.OnLeave, f, true) end
    end
  end
  return #all
end'''
LINE = 'M.CreateLine = child("Line")'


# walk -> (who of stage.py, level, its moments, its Lua after blizzard.lua)
WALKS = {'busy': ('twenty', 20, 'moments', ()), 'orc': ('orc', 1, 'ten', ('ten.lua',)), 'human': ('human', 1, 'ten', ('ten.lua',)),
         'warrior': ('orc', 60, 'evening', ('zones.lua', 'evening.lua')), 'priest': ('orc', 60, 'evening', ('zones.lua', 'evening.lua'))}
TOLD = ('chat', 'sound', 'red line', 'big notice', 'question window', 'help tip')


def lua_file(name):
    with open(os.path.join(HERE, name), encoding='utf-8') as f:
        return f.read()


def day_before(argv):
    """the evening before in a process of its own: the file it saved"""
    path = os.path.join(tempfile.mkdtemp(prefix='busy-saved-'), 'saved.lua')
    env = {k: v for k, v in os.environ.items() if k not in ('SHOT', 'MOMENT')}
    p = subprocess.run([sys.executable, os.path.abspath(__file__)] + argv[:2] + [os.devnull], env=dict(env, YESTERDAY=path),
                       stdin=subprocess.DEVNULL, capture_output=True, text=True)
    if p.returncode or not os.path.exists(path):
        sys.exit('the evening before did not save:\n' + p.stdout[-900:] + p.stderr[-900:])
    return path


def main():
    size, _, big = sys.argv[2].partition('@')   # 1365x768@1.3 = with every jj window at 130% (kit 21's slider)
    set_dir, (w, h), out_file = os.path.abspath(sys.argv[1]), map(int, size.split('x')), sys.argv[3]
    walk, save_to = os.environ.get('WALK', 'busy'), os.environ.get('YESTERDAY')
    who, level, module, more = WALKS[walk]
    pics, want = os.environ.get('SHOT'), os.environ.get('MOMENT', '').split()
    dirs = [os.path.join(set_dir, n) for n in sorted(os.listdir(set_dir)) if os.path.isdir(os.path.join(set_dir, n))]
    ST.swap(PLACED, CLAMP + PLACED)
    ST.swap(LINE, LEVELS + LINE)
    MO = importlib.import_module(module)
    extra, svs = lua_file('blizzard.lua'), ()
    if module == 'evening':
        extra += f'GAME.WALK = "{walk}"; GAME.NAMES = {MO.item_names(set_dir)}\n'
        if not save_to:
            svs = (day_before(sys.argv[1:]),)
    extra += ''.join(lua_file(n) for n in more)
    s = ST.Stage(dirs, who, w, h, extra=extra, painter='pictures' if pics else 'words', svs=svs)
    game, do = s.game, s.do
    s.watch()
    game.level = level
    if walk == 'busy':
        s.level20()
    elif module == 'evening':
        s.quests((), MO.quests_done(set_dir, walk, ST.REPO))
    s.load()
    s.enter('SPELLS_CHANGED', 'SKILL_LINES_CHANGED', 'QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED')
    for a in ('Blizzard_PlayerSpells', 'Blizzard_Professions', 'Blizzard_ProfessionsBook', 'Blizzard_TrainerUI', 'Blizzard_AuctionHouseUI'):
        s.fire('ADDON_LOADED', a)
    if big:
        do(f'local K = GAME.G.JunhotsKit; if K and K.SetSize then K.SetSize({float(big)}) end')
    hovers, hovered = s.lua.eval(HOVERS) if os.environ.get('HOVER') else None, [0]
    listed = s.lua.eval('function(GAME) return GAME.LIST() end')
    moments, told = [], [0]

    def play(sec):
        for _ in range(sec * 5):
            game.Timers(0.2)

    def plain(t):
        return {k: (plain(v) if hasattr(v, 'items') else v) for k, v in t.items()}

    def said():   # chat, big words, sounds and question windows since the last look
        game.Scan()
        first, told[0] = told[0], len(game.log)
        return [[str(e.kind), str(e.who), str(e.text)] for e in (game.log[i] for i in range(first + 1, told[0] + 1)) if str(e.kind) in TOLD]

    def look(name):
        if want and name.split()[0] not in want:
            return
        if hovers:
            hovered[0] += int(hovers(game))
            game.Timers(0.3)
            return moments.append({'name': name, 'boxes': [], 'said': []})
        boxes = [plain(x) for x in listed(game).values()]   # (sorted: Lua lists them in any order, a run must say the same twice)
        moments.append({'name': name, 'boxes': sorted(boxes, key=lambda b: (b['name'], b['l'], b['b'], b['r'], b['t'])), 'said': said()})
        if pics:
            do('GAME.OUTLINES(true)')
            ST.PT.shot(game, os.path.join(pics, name.replace(' ', '-') + '.png'), w, h, float(os.environ.get('ZOOM', 1)), sets=set_dir)
            do('GAME.OUTLINES(false)')

    play(8)
    if save_to:
        MO.yesterday(s, play, set_dir, walk, dirs, save_to)
        return
    MO.run(s, play, look, walk)
    errors = [[str(a), str(k)] for a, k, _ in ST.TG.errors_of(game)] + [['fight', t] for _, t in FI.blocked_of(game)]
    with open(out_file, 'w') as f:
        gd = next((os.path.join(x, 'Data.lua') for x in dirs if os.path.basename(x) == 'JunhotsGear' and os.path.exists(os.path.join(x, 'Data.lua'))), None)
        # (from jj Gear 0.2.66 a Warrior's scores hold what Hand of Justice's extra attacks are worth: its "29%" is then a real one)
        counted = bool(gd and re.search(r'\bWARRIOR=\{.*?\[11815\]=[1-9]', open(gd, encoding='utf-8').read()))
        json.dump({'effects_counted': counted, 'walk': walk, 'screen': [w, h], 'addons': [os.path.basename(x) for x in dirs], 'moments': moments, 'errors': errors}, f)
    print(f'{walk} {w}x{h}: {len(moments)} moments, {len(errors)} errors' + (f', {hovered[0]} times the mouse on something' if hovers else ''))
    for e in errors[:12]:
        print('  LUA', *e)


if __name__ == '__main__':
    main()
