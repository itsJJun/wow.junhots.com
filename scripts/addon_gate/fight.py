#!/usr/bin/env python3
"""In a fight the game locks every secure button, and every frame such a button sits in or is anchored to (23 Dec: five of
our addons have such buttons, and no check knew). An addon that then shows, hides, moves or sizes one of them gets nothing
done, and the player reads "jj ... has been blocked from an action". The rule itself is in loadtest.py (GAME.LockedBy) and
holds in every run of the stand-in; this file plays the fights, all addons on:

  1. the walk through the hubs, attacked at each place: quests, targets, bags, loot and maps change during the fight
  2. attacked in a dungeon with its map open, the mouse on a boss
  3. every chat command, button and game window tried in one long fight

  fight.py SET_DIR [ADDON]     what each addon tries on a locked frame; exit 1 when there is any
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fingerprint as FP  # noqa: E402

MADE = re.compile(r'CreateFrame\([^,]*,\s*"(\w+)".*Secure\w+Template')


def blocked_of(game, name=None):
    """[(addon, text)] what the addons tried on locked frames in this run of the stand-in, one line a place in the code"""
    out = []
    for k in sorted(str(k) for k in game.blocked.keys()):
        b = game.blocked[k]
        who = str(b.at).split('/')[0]
        if name and who != name:
            continue
        why = f'which the secure button {b.by} sits in or is anchored to' if b.by else 'a secure button'
        out.append((who, f'{b.at} calls {b.call}() on {b.frame} in a fight ({why}'
                         + (f'; at {b.event}' if b.event else '') + '): the game blocks it and says so. Wait for PLAYER_REGEN_ENABLED '
                         '(InCombatLockdown), or keep the button off your window: UIParent as parent and anchor'))
    return out


# what brings the secure buttons up: a free talent point, the group finder, the game's words for macros
OFFER = r'''
G.TalentMicroButton = G.CreateFrame("Button", "TalentMicroButton", G.UIParent)
G.LFGMicroButton = G.CreateFrame("Button", "LFGMicroButton", G.UIParent)
G.C_ClassTalents = { HasUnspentTalentPoints = function() return true end, GetActiveConfigID = function() return 1 end }
G.C_Traits = { GetConfigInfo = function() return { treeIDs = { 1 } } end, GetTreeCurrencyInfo = function() return { { quantity = 1, traitCurrencyID = 1 } } end,
  GetNodeInfo = function() return { ranksPurchased = 0, maxRanks = 5, canPurchaseRank = true, entryIDs = {} } end }
G.C_LFGList = { GetAvailableCategories = function() return { 2 } end, GetAvailableActivities = function() return { 11 } end,
  GetActivityInfoTable = function() return { mapID = 43, fullName = "Wailing Caverns" } end }
G.SLASH_TARGET_EXACT1, G.SLASH_TARGET_MARKER1 = "/targetexact", "/tm"
G.SlashCmdList.TARGET_EXACT, G.SlashCmdList.TARGET_MARKER = function() end, function() end
GAME.Fire("PLAYER_LEVEL_UP", 41); GAME.Timers(7)
'''
IN = r'''
GAME.out = { G.IsInInstance, G.GetInstanceInfo }
G.IsInInstance = function() return true, "party" end
G.GetInstanceInfo = function() return "Wailing Caverns", "party", 1, "Normal", 5, 0, false, 43, 5 end
GAME.Fire("PLAYER_ENTERING_WORLD", false, false); GAME.Timers(1); G.WorldMapFrame:Hide(); G.WorldMapFrame:Show()
'''
OUT = r'''G.WorldMapFrame:Hide(); G.IsInInstance, G.GetInstanceInfo = GAME.out[1], GAME.out[2]; GAME.Fire("PLAYER_ENTERING_WORLD", false, false)'''
HOVER = r'''   -- the mouse over everything on the map until a boss has it
local on
for _, f in ipairs(GAME.Frames()) do
  if f.__addon == "JunhotsMap" and f.__scripts.OnEnter and GAME.Visible(f) then
    if on and on.__scripts.OnLeave then GAME.Run("OnLeave", on.__scripts.OnLeave, on) end
    on = f; GAME.Run("OnEnter", f.__scripts.OnEnter, f); GAME.Timers(0.1)
    if GAME.Seen("JunhotsMapSkull") then break end
  end
end
'''
BUSY = r'''for _, e in ipairs({ "QUEST_LOG_UPDATE", "PLAYER_TARGET_CHANGED", "ZONE_CHANGED", "BAG_UPDATE_DELAYED", "UI_SCALE_CHANGED", "DISPLAY_SIZE_CHANGED" }) do GAME.Fire(e); GAME.Timers(0.6) end'''


def fights(dirs, svs=(), player=None):
    import loadtest as LT, together as TG
    lua, game, names = TG.boot(dirs, svs=svs, player=player)
    lua.execute('local GAME = ...; GAME.Seen = function(n) local f = rawget(GAME.G, n); return f ~= nil and GAME.Visible(f) end', game)

    def do(src):
        game.Run('fight.py', lua.eval('function(GAME, G) return function() ' + src + '\nend end')(game, game.G))
    fire, wait = game.Fire, game.Timers
    LT.world(lua, game)
    before = len(game.errors)
    do(OFFER)
    LT.world(lua, game, fight=True)
    game.Spot(lua.table_from({k: v for k, v in LT.SPOTS[1].items() if k != 'fm'}))
    do(IN)
    wait(3)
    do(HOVER)
    fire('PLAYER_REGEN_DISABLED')
    wait(1)
    do('G.WorldMapFrame:Hide(); G.WorldMapFrame:Show() ' + HOVER + BUSY)
    fire('PLAYER_REGEN_ENABLED')
    do(OUT)
    wait(2)
    fire('PLAYER_REGEN_DISABLED')
    TG.press(lua, game, names)
    fire('PLAYER_REGEN_ENABLED')
    wait(3)
    return game, before


def never_shown(game, dirs):
    """{addon: [secure buttons its code can make and the play never showed]}: a pass says nothing about those"""
    seen = {str(f.__name) for f in game.secure.values() if f.__seen or game.Visible(f)}
    out = {}
    for d in dirs:
        for r, _, fs in os.walk(d):
            for f in sorted(fs):
                if f.lower().endswith('.lua') and 'Libs' not in os.path.relpath(r, d).split(os.sep):
                    for i, ln in enumerate(FP.read(os.path.join(r, f)).split('\n')):
                        m = MADE.search(ln.split('--')[0])
                        if m and not any(n.startswith(m[1]) for n in seen):
                            out.setdefault(os.path.basename(os.path.normpath(d)), []).append(f'{m[1]} ({f}:{i + 1})')
    return out


def report(rep, game, dirs, before, only=None):
    """gate.py's view: what the addon under test tries in a fight, and the Lua errors that only a fight brings"""
    import loadtest as LT, together as TG
    for _, t in blocked_of(game, only):
        rep.err('fight: ' + t)
    old = {LT.first_line(str(game.errors[i].err)) for i in range(1, before + 1)}
    for what, k, err in TG.errors_of(game, since=before):
        if k not in old and (only is None or f'/AddOns/{only}/' in err):
            rep.err(f'fight ({what}): {k}')
    for n, l in never_shown(game, dirs).items():
        if only in (None, n):
            rep.note(f'fight: secure buttons that never came up in the test, so nothing is known of them: {", ".join(l)}')


def check(rep, dirs, only=None, svs=(), player=None):
    game, before = fights(dirs, svs, player)
    report(rep, game, dirs, before, only)


def folders(set_dir):
    return [os.path.join(set_dir, n) for n in sorted(os.listdir(set_dir)) if os.path.isdir(os.path.join(set_dir, n))]


def main():
    from gate import Report
    dirs, rep = folders(sys.argv[1]), Report('fights')
    check(rep, dirs, sys.argv[2] if len(sys.argv) > 2 else None)
    for t in rep.errors:
        print('FAIL', t)
    for t in rep.notes:
        print('note', t)
    print(f'fights: {"PASS" if not rep.errors else str(len(rep.errors)) + " to fix"}   ({len(dirs)} addons)')
    return 1 if rep.errors else 0


if __name__ == '__main__':
    sys.exit(main())
