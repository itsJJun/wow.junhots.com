#!/usr/bin/env python3
"""The busy moments with all jj addons on (board, 23 Dec; built by the jj Pets thread): play.py SET_DIR WxH OUT.json

WxH = the screen in the game's own units (height 768 / UI scale). Level 20 orc warlock, five quests, nothing saved, tailoring
and enchanting. Opens each moment the way the game does (moments.py; window rules and sizes from Forever's own files:
blizzard.lua) and writes every jj window with its place, layer and words; judge.py reads that. The stand-in is the gate's,
not the game: a place marked approx in blizzard.lua is a guess.
SHOT=folder paints each moment (only where the project's picture files are, see paint.py), MOMENT="1 3b" only those."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'first_login')); sys.dont_write_bytecode = True
import stage as ST

# windows that stay on the screen do (SetClampedToScreen), and a window that opens comes in front with all it holds
CLAMP = '''  if w.__clamp and (w.__parent == nil or type(w.__parent) == "table") then
    local U = GAME.G.UIParent; local dx = L < 0 and -L or R > U.__w and U.__w - R or 0; local dy = B < 0 and -B or T > U.__h and U.__h - T or 0
    if L + dx < 0 then dx = -L end; if T + dy > U.__h then dy = U.__h - T end; L, R, T, B = L + dx, R + dx, T + dy, B + dy end
'''
PLACED = '  w.__l, w.__b, w.__r, w.__t = L, B, R, T\n'
LEVELS = '''function M:SetFrameLevel(l) local up, x = 0, self; while type(x) == "table" and x.__kind do if x.__raise then up = x.__raise; break end; x = x.__parent end; self.__level = (tonumber(l) or 1) - up; self.__levelSet = true end
function M:SetClampedToScreen(v) self.__clamp = v and true or false; touch() end
'''
LINE = 'M.CreateLine = child("Line")'


def main():
    set_dir, (w, h), out_file = sys.argv[1], map(int, sys.argv[2].split('x')), sys.argv[3]
    pics, want = os.environ.get('SHOT'), os.environ.get('MOMENT', '').split()
    dirs = [os.path.join(set_dir, n) for n in sorted(os.listdir(set_dir)) if os.path.isdir(os.path.join(set_dir, n))]
    ST.swap(PLACED, CLAMP + PLACED)
    ST.swap(LINE, LEVELS + LINE)
    with open(os.path.join(HERE, 'blizzard.lua'), encoding='utf-8') as f:
        game_windows = f.read()
    s = ST.Stage(dirs, 'twenty', w, h, extra=game_windows, painter='pictures' if pics else 'words')
    game, do = s.game, s.do
    s.level20()
    s.load()
    s.enter('SPELLS_CHANGED', 'SKILL_LINES_CHANGED', 'QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED')
    for a in ('Blizzard_PlayerSpells', 'Blizzard_Professions', 'Blizzard_ProfessionsBook', 'Blizzard_TrainerUI', 'Blizzard_AuctionHouseUI'):
        s.fire('ADDON_LOADED', a)
    listed = s.lua.eval('function(GAME) return GAME.LIST() end')
    moments = []

    def play(sec):
        for _ in range(sec * 5):
            game.Timers(0.2)

    def plain(t):
        return {k: (plain(v) if hasattr(v, 'items') else v) for k, v in t.items()}

    def look(name):
        if want and name.split()[0] not in want:
            return
        boxes = [plain(x) for x in listed(game).values()]   # (sorted: Lua lists them in any order, a run must say the same twice)
        moments.append({'name': name, 'boxes': sorted(boxes, key=lambda b: (b['name'], b['l'], b['b'], b['r'], b['t']))})
        if pics:
            do('GAME.OUTLINES(true)')
            ST.PT.shot(game, os.path.join(pics, name.replace(' ', '-') + '.png'), w, h, float(os.environ.get('ZOOM', 1)), sets=set_dir)
            do('GAME.OUTLINES(false)')

    play(8)
    import moments as MO
    MO.run(do, s.fire, s.near, play, look)
    errors = [[str(a), str(k)] for a, k, _ in ST.TG.errors_of(game)]
    with open(out_file, 'w') as f:
        json.dump({'screen': [w, h], 'moments': moments, 'errors': errors}, f)
    print(f'{w}x{h}: {len(moments)} moments, {len(errors)} errors')
    for e in errors[:12]:
        print('  LUA', *e)


if __name__ == '__main__':
    main()
