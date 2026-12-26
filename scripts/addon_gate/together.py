#!/usr/bin/env python3
"""Together and alone (board 21 Dec): each Junhots addon must work with every partner loaded, with no partner,
and with an older partner.

The contracts (who reads which other addon's global, and which member) come from contracts.py. Then in the stand-in:

  alone    the addon with no other Junhots addon. No Lua error (the load test checks that), and no button of
           ours that points at a missing partner: one whose label or tooltip names it, or one whose click reads a
           partner's global and then changes nothing (a dead button). A feature that needs a partner hides, or says
           one plain line.
  older    each partner it uses replaced by an older one: first a bare table (a partner from before any of these
           members), then one with every member the addon uses but answering nothing (functions return nil,
           numbers 0, tables empty). Login, the world walk and every press must run without a Lua error.
  together all the addons of a set at once (--set DIR, one folder per addon, the newest builds). No Lua error in
           any of them; every member a caller uses is there in the partner (a call to a member the partner does not
           have is a feature that never works); every call across addons is recorded, and a call that errors in
           the partner is named with both sides. Live contract checks (CHECKS below) run on top.

Plus commands.py: one addon opening another with its chat command ("/jmap settings") must be understood there.

  python3 scripts/addon_gate/together.py ADDON_DIR [--set DIR]          # what gate.py runs for one addon
  python3 scripts/addon_gate/together.py --all DIR                       # every addon of DIR, all three tests
  python3 scripts/addon_gate/together.py --refresh DIR                   # rewrite contracts.json from DIR

contracts.json (in the repo) keeps the contracts and each partner's members as the newest builds had them, so the
gate on CI (which has only the zip it checks) still tests "older" and still knows what the other addons call.
"""
import argparse, json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fingerprint as FP  # noqa: E402
import contracts as CT  # noqa: E402
import commands as CMD  # noqa: E402
import lod as LOD  # noqa: E402

CONTRACTS = os.path.join(HERE, 'contracts.json')
# every Junhots addon (a partner when it is not the one under test); dev-only helpers are no one's partner
OURS = ('GearSnapshot', 'JunhotsAuctionLog', 'JunhotsGear', 'JunhotsGuide', 'JunhotsMap', 'JunhotsMarket',
        'JunhotsPets', 'JunhotsRecipes', 'JunhotsTravel')
DEV_ONLY = ('JunhotsProbe', 'JunhotsSpots', '!JunhotsLagCheck')


def is_ours(name):
    return (name.startswith('Junhots') or name == 'GearSnapshot') and name not in DEV_ONLY and name != 'JunhotsKit'


# the words a player sees for a partner: "Junhots Travel", "jj Travel", "Travel" alone is too common to count
def shown_names(addon):
    bare = re.sub(r'^Junhots', '', addon)
    if addon == 'GearSnapshot':
        return ['Gear Snapshot']
    return ['Junhots ' + bare, 'jj ' + bare]


def _lupa():
    try:
        import lupa.luajit21 as L
    except ImportError:
        import lupa as L  # noqa
    return L


def game_order(dirs):
    """The game's load order: dependencies first, then by folder name."""
    info = {}
    for d in dirs:
        n = os.path.basename(os.path.normpath(d))
        _, meta = CT.toc_of(d)
        deps = []
        for k in ('Dependencies', 'RequiredDeps', 'OptionalDeps'):
            deps += [x.strip() for x in (meta.get(k) or '').split(',') if x.strip()]
        info[n] = (d, deps)
    out, seen = [], set()

    def visit(n):
        if n in seen or n not in info:
            return
        seen.add(n)
        for x in info[n][1]:
            visit(x)
        out.append(info[n][0])
    for n in sorted(info, key=str.lower):
        visit(n)
    return out


BOOT_LUA = r'''
local GAME, fakes = ...
-- chat lines, so a press that only says something still counts as doing something
GAME.chat = {}
local G = GAME.G
-- the addons' own stopwatch counts how often it is read, not real time: Travel plans its trips in slices of a few ms, so
-- on a busy machine fewer were done in the same pretended seconds, and the answers changed from run to run (22 Dec)
do
  local ms = 0
  G.debugprofilestop = function() ms = ms + 0.01; return ms end
  G.GetTimePreciseSec = function() ms = ms + 0.01; return ms / 1000 end
end
-- (the game's map types: the Map compares a map's type with these, and a stub never equals 3)
if type(rawget(G, "Enum")) ~= "table" or GAME.IsStub(rawget(G, "Enum")) then rawset(G, "Enum", setmetatable({}, { __index = function(t, k) local s = GAME.Stub("Enum." .. k); rawset(t, k, s); return s end })) end
rawset(G.Enum, "UIMapType", { Cosmic = 0, World = 1, Continent = 2, Zone = 3, Dungeon = 4, Micro = 5, Orphan = 6 })
G.DEFAULT_CHAT_FRAME.AddMessage = function(_, t) GAME.chat[#GAME.chat + 1] = tostring(t) end
-- (the minimap's zoom: a number in the game; Travel compares it)
GAME.mmZoom = 0
G.Minimap.GetZoom = function() return GAME.mmZoom end
G.Minimap.SetZoom = function(_, z) GAME.mmZoom = tonumber(z) or 0 end
G.Minimap.GetZoomLevels = function() return 6 end
-- errors our addons catch themselves (pcall, then "something went wrong" in chat): a Lua mistake in our own code
-- that the gate never saw as an error (Map's ns.Safe, Travel's guarded redraws)
GAME.caught = {}
local function caught(ok, ...)
  if not ok then
    local e = tostring((...))
    if e:find("AddOns/Junhots") and (e:find(":%d+: attempt to ") or e:find(":%d+: bad argument #") or e:find("out of range", 1, true)) then GAME.caught[#GAME.caught + 1] = e end
  end
  return ok, ...
end
local rawpcall, rawxpcall = G.pcall, G.xpcall
G.pcall = function(f, ...) return caught(rawpcall(f, ...)) end
G.xpcall = function(f, h, ...)
  local seen
  local function h2(e) seen = e; return h(e) end
  local r = { rawxpcall(f, h2, ...) }
  if not r[1] and seen then caught(false, seen) end
  return unpack(r, 1, table.maxn(r))
end
local oldPrint = G.print
G.print = function(...) local t = {}; for i = 1, select("#", ...) do t[i] = tostring(select(i, ...)) end; GAME.chat[#GAME.chat + 1] = table.concat(t, " ") end
-- an older partner: the global is there, shaped as an older build had it
function GAME.Fake(glob, shape, members)
  local t = {}
  if shape == "mute" then
    for m, kind in pairs(members) do
      if kind == "function" then t[m] = function() return nil end
      elseif kind == "number" then t[m] = 0
      elseif kind == "string" then t[m] = ""
      elseif kind == "boolean" then t[m] = false
      else t[m] = {} end
    end
  end
  rawset(G, glob, t)
  return t
end
-- record every call across addons: who called which member, and whether it errored in the partner
GAME.xcalls, GAME.xwrapped = {}, {}
local function callerOf()
  for lv = 3, 8 do
    local i = debug.getinfo(lv, "S")
    if not i then break end
    local a = i.source and i.source:match("/AddOns/([^/]+)/")
    if a then return a end
  end
end
function GAME.Wrap(glob, provider)
  local t = rawget(G, glob)
  if type(t) ~= "table" or rawget(t, "__kind") then return end   -- (a frame: its methods are the game's)
  for k, f in pairs(t) do
    if type(f) == "function" and not GAME.xwrapped[f] then
      local key = glob .. "." .. tostring(k)
      local w = function(...)
        local by = callerOf()
        if by and by ~= provider then
          local c = GAME.xcalls[key]; if not c then c = {}; GAME.xcalls[key] = c end
          c[by] = (c[by] or 0) + 1
          local r = { pcall(f, ...) }
          if not r[1] then
            GAME.errors[#GAME.errors + 1] = { what = "call " .. key .. " from " .. by, err = tostring(r[2]) }
            error(r[2], 0)
          end
          return select(2, unpack(r, 1, table.maxn(r)))
        end
        return f(...)
      end
      GAME.xwrapped[w] = true
      rawset(t, k, w)
    end
  end
end
-- the shape of a global as a partner sees it: member -> Lua type
function GAME.Surface(glob)
  local t = rawget(G, glob)
  if type(t) ~= "table" then return nil end
  local out = {}
  for k, v in pairs(t) do if type(k) == "string" and k:sub(1, 2) ~= "__" then out[k] = type(v) end end
  return out
end
function GAME.Has(glob, m)
  local t = rawget(G, glob)
  if type(t) ~= "table" then return nil end
  local ok, v = pcall(function() return t[m] end)
  return ok and v ~= nil
end
-- what the player sees on a button: its text, its children's text, what its tooltip said when hovered
function GAME.Label(f)
  local out = { tostring(f.__text or "") }
  for _, c in ipairs(f.__children or {}) do if c.__kind == "FontString" and GAME.Visible(c) then out[#out + 1] = tostring(c.__text or "") end end
  return table.concat(out, " ")
end
function GAME.Tip(f)
  local tip = G.GameTooltip
  local lines = {}
  local old = tip.AddLine
  tip.AddLine = function(_, t) lines[#lines + 1] = tostring(t) end
  local old2 = tip.SetText
  tip.SetText = function(_, t) lines[#lines + 1] = tostring(t) end
  local os_ = f.__scripts and f.__scripts.OnEnter
  if os_ then GAME.Run("OnEnter", os_, f) end
  local ol = f.__scripts and f.__scripts.OnLeave
  if ol then GAME.Run("OnLeave", ol, f) end
  tip.AddLine, tip.SetText = old, old2
  return table.concat(lines, " | ")
end
-- everything a press can change that a player would notice: shown frames, their text, ticks, chat, menus, popups,
-- the game's map pin, and GAME.seen (red notices, quest watches, the tracked quest or pin, the world map's zone)
function GAME.Look()
  local n, h = 0, 0
  for _, w in ipairs(GAME.Frames()) do
    if GAME.Visible(w) then
      n = n + 1
      local t = tostring(w.__text or "") .. (w.__checked and "x" or "") .. tostring(w.__tex or "")
      for i = 1, #t, 7 do h = (h * 31 + t:byte(i)) % 2147483647 end
    end
  end
  local wp = GAME.waypoint
  local pin = type(wp) == "table" and type(wp.position) == "table" and (tostring(wp.uiMapID) .. "/" .. tostring(wp.position.x) .. "/" .. tostring(wp.position.y)) or ""
  local SN, w = GAME.seen or { watch = {} }, {}
  for q in pairs(SN.watch) do w[#w + 1] = tostring(q) end
  table.sort(w)
  local seen = tostring(SN.notices) .. "/" .. table.concat(w, ",") .. "/" .. tostring(SN.superQ) .. "/" .. tostring(SN.superWp) .. "/" .. tostring(SN.mapID)
  return n .. ":" .. h .. ":" .. #GAME.chat .. ":" .. #(GAME.menus or {}) .. ":" .. tostring(GAME.popups and #GAME.popups or 0) .. ":" .. pin .. ":" .. seen
end
'''


def boot(dirs, fakes=(), svs=(), player=None, wrap=None, rep=None, drop=(), pre=None, pre_fn=None, login=True):
    """The stand-in with these addon folders loaded in the game's order, logged in. fakes: [(glob, shape, members)]
    made before any file loads (an older partner). wrap: {glob: provider} recorded across addons."""
    import loadtest as LT, clicks, anchors, saveddata
    L = _lupa()
    lua = L.LuaRuntime(unpack_returned_tuples=True)
    lua.execute('if jit then jit.off() end')
    game = lua.execute(LT.GAME)
    dep = os.path.join(HERE, 'deprecated_globals.txt')
    if os.path.exists(dep):
        game.DEPRECATED = lua.table_from({ln.strip(): True for ln in open(dep) if ln.strip() and not ln.startswith('#')})
        lua.eval('function(G, D) for k in pairs(D) do rawset(G, k, nil) end end')(game.G, game.DEPRECATED)
    clicks.build(lua, game)
    anchors.build(lua, game)
    saveddata.build(lua, game)
    lua.execute(BOOT_LUA, game, None)
    if player and rep is not None:
        LT.set_player(lua, game, player, rep)
    for glob, shape, mem in fakes:
        game.Fake(glob, shape, lua.table_from(mem or {}))
    if pre:
        lua.execute(pre, game)
    if pre_fn:
        pre_fn(lua, game)
    load_chunk = lua.eval('''function(game, src, chunkname, addon, ns)
      local f, err = loadstring(src, "@" .. chunkname)
      if not f then return false, err end
      setfenv(f, game.Env(addon))
      game.current = addon
      local ok, e = xpcall(function() return f(addon, ns) end, debug.traceback)
      if not ok then game.errors[#game.errors + 1] = { what = "load " .. chunkname, err = tostring(e) } end
      return ok, e
    end''')
    dirs, demand = LOD.split(dirs)   # (folders the game reads only when an addon asks: C_AddOns.LoadAddOn answers from them)
    LOD.serve(lua, game, demand)
    dropf = lua.eval('function(G, g, m) local t = rawget(G, g); if type(t) == "table" then rawset(t, m, nil) end end')

    def apply_drop():
        for g, m in drop:
            dropf(game.G, g, m)
    names = []
    for d in game_order(dirs):
        an = os.path.basename(os.path.normpath(d))
        names.append(an)
        files, meta = CT.toc_of(d)
        game.meta[an] = lua.table_from({'Version': meta.get('Version', ''), 'Title': meta.get('Title', an)})
        ns = lua.table()
        for p in files:
            if p.lower().endswith('.lua'):
                load_chunk(game, FP.read(p), 'Interface/AddOns/' + an + '/' + os.path.relpath(p, d).replace('\\', '/'), an, ns)
        game.loaded[an] = True
        apply_drop()
    for sv in svs:
        lua.eval('function(game, src) local f = loadstring(src); if not f then return false end; '
                 'setfenv(f, game.Env("SavedVariables")); return (pcall(f)) end')(game, FP.read(sv))

    def rewrap():
        apply_drop()
        for g, prov in (wrap or {}).items():
            game.Wrap(g, prov)
    rewrap()
    if not login:   # (logout.py logs in itself, once per scenario)
        return lua, game, names
    for an in names:
        game.Fire('ADDON_LOADED', an)
    game.loggedIn = True
    game.Fire('PLAYER_LOGIN')
    game.Fire('PLAYER_ENTERING_WORLD', True, False)
    rewrap()
    for e in ('QUEST_LOG_UPDATE', 'BAG_UPDATE_DELAYED', 'ZONE_CHANGED_NEW_AREA', 'UPDATE_FACTION', 'PLAYER_TARGET_CHANGED'):
        game.Fire(e)
    game.Timers(5)
    rewrap()
    return lua, game, names


def caught_of(game, since=0):
    """[first line] Lua mistakes in our own code that our addon caught itself (pcall): once each."""
    import loadtest as LT
    out = []
    for i in range(since + 1, len(game.caught) + 1):
        k = LT.first_line(str(game.caught[i]))
        if k not in out:
            out.append(k)
    return out


def errors_of(game, name=None, since=0, first=False):
    """[(what, first line, whole)] Lua errors naming one of our addons (or `name`), once each. first: only errors
    raised in `name`'s own code (its file on the error's first line)."""
    import loadtest as LT
    out, seen = [], set()
    for i in range(since + 1, len(game.errors) + 1):
        e = game.errors[i]
        err = str(e.err)
        if name and f'AddOns/{name}/' not in err:
            continue
        if not name and '/AddOns/' not in err:
            continue
        k = LT.first_line(err)
        if first and name and f'AddOns/{name}/' not in err.split('\n')[0]:
            continue
        if k in seen:
            continue
        seen.add(k)
        out.append((str(e.what), k, err))
    return out


def walk_and_press(lua, game, names):
    """The world walk, then each addon's slash commands and buttons (as a player would, one addon after another)."""
    import loadtest as LT
    # (Travel's goal as it was before any button: one of them is "stop the trip", and the check at the end read an empty
    # goal as a break, 22 Dec)
    goal = lua.eval('function(GAME, G) local T = rawget(G, "JunhotsTravel"); if type(T) == "table" and type(T.Goal) == "function" '
                    'then local ok, g = pcall(T.Goal); if ok and g then GAME.goalSeen = g end end end')
    goal(game, game.G)
    LT.world(lua, game)
    goal(game, game.G)
    press(lua, game, names)


def press(lua, game, names):
    """Each addon's slash commands and buttons, then each game window open in turn and every addon's buttons on it."""
    import clicks
    for n in names:
        game.Explore(n)
    # each game window open in turn, every addon's buttons on it pressed (the map's bar, the merchant's buttons...)
    for w in clicks.WINDOWS:
        win = game.G[w['name']]
        game.merchant = lua.table_from(list(w.get('stock', ())))
        win.Show(win)
        for ev in w['events']:
            game.Fire(ev)
        game.Timers(1)
        for n in names:
            bs = game.OurButtonsOn(win, n)
            for i in range(1, min(len(bs), 12) + 1):
                b = bs[i]
                if b.__scripts.OnClick and game.Visible(b):
                    game.Run('OnClick', b.__scripts.OnClick, b, 'LeftButton', False)
                    game.Timers(0.3)
        if win.__shown:
            win.__close()
        game.Timers(0.3)
        game.merchant = lua.table()


def load_contracts():
    return json.load(open(CONTRACTS)) if os.path.exists(CONTRACTS) else {'addons': {}, 'uses': [], 'surface': {}}


def uses_of(res, caller):
    """{glob: {member: kind-or-None}} what `caller` reads of each partner."""
    out = {}
    for u in res['uses']:
        if u['caller'] == caller:
            out.setdefault(u['glob'], {})
            if u['member']:
                out[u['glob']][u['member']] = None
    return out


def provider_of(res, glob):
    for u in res['uses']:
        if u['glob'] == glob:
            return u['provider']
    return None


# ---------------------------------------------------------------- alone
def alone(addon_dir, rep, res, svs=(), player=None):
    name = os.path.basename(os.path.normpath(addon_dir))
    want = uses_of(res, name)
    partners = sorted({provider_of(res, g) for g in want} - {None})
    lua, game, names = boot([addon_dir], svs=svs, player=player, rep=rep)
    n0 = len(game.errors)
    import loadtest as LT
    LT.world(lua, game)
    # press each button of ours: what it reads of a missing partner, and whether anything changed
    press = lua.eval(r'''function(GAME, name, partners, pressed, out, slash)
      local list = slash and rawget(GAME.G, "SlashCmdList")
      if type(list) == "table" then
        local cmds = {}
        for k, f in pairs(list) do
          local i = type(f) == "function" and debug.getinfo(f, "S")
          if i and i.source and i.source:find("/AddOns/" .. name .. "/", 1, true) then cmds[#cmds + 1] = { k, f } end
        end
        table.sort(cmds, function(a, b) return tostring(a[1]) < tostring(b[1]) end)
        for _, c in ipairs(cmds) do GAME.Run("/" .. tostring(c[1]):lower(), c[2], ""); GAME.Timers(0.3) end
      end
      for round = 1, 3 do
        local todo = {}
        for _, f in ipairs(GAME.Frames()) do
          if not pressed[f] and f.__addon == name and f.__scripts and f.__scripts.OnClick and GAME.Visible(f) then todo[#todo + 1] = f end
        end
        for _, f in ipairs(todo) do
          if #out >= 120 then break end
          if GAME.Visible(f) then
            pressed[f] = true
            local label, tip = GAME.Label(f), GAME.Tip(f)
            local m0 = {}
            for _, g in ipairs(partners) do m0[g] = GAME.missing[g] or 0 end
            local look0, e0 = GAME.Look(), #GAME.errors
            GAME.Run("OnClick", f.__scripts.OnClick, f, "LeftButton", false)
            -- (only what the click itself read: timers that run after it read partners on their own)
            local read = {}
            for _, g in ipairs(partners) do if (GAME.missing[g] or 0) > m0[g] then read[#read + 1] = g end end
            GAME.Timers(0.2)
            out[#out + 1] = { at = f.__by or f.__at or f.__name or "?", name = f.__name, label = label, tip = tip,
              read = table.concat(read, ","), same = GAME.Look() == look0, err = #GAME.errors > e0 }
          end
        end
      end
      return out
    end''')
    globs = lua.table_from(sorted(want))
    pressed, got = lua.table(), lua.table()
    press(game, name, globs, pressed, got, True)
    # and with each game window open (the map, the merchant, the auction house...): our buttons on them
    import clicks
    for w in clicks.WINDOWS:
        win = game.G[w['name']]
        game.merchant = lua.table_from(list(w.get('stock', ())))
        win.Show(win)
        for ev in w['events']:
            game.Fire(ev)
        game.Timers(1)
        press(game, name, globs, pressed, got, False)
        if win.__shown:
            win.__close()
        game.Timers(0.3)
        game.merchant = lua.table()
    pnames = {p: shown_names(p) for p in partners}
    dead, says, seen = [], [], set()
    for i in range(1, len(got) + 1):
        b = got[i]
        if str(b['at']) in seen:
            continue
        seen.add(str(b['at']))
        text = f'{b.label} {b.tip}'
        for p, words in pnames.items():
            if any(w.lower() in text.lower() for w in words):
                says.append((str(b['at']), p, str(b.label).strip()[:40] or str(b.tip)[:60]))
        # dead: it read a missing partner, nothing changed, and it offers a plain click (its hover says "Click", or
        # it is a labelled button with no hover saying otherwise). A row whose hover leaves the click out is fine.
        offers = re.search(r'(^|[^-\w])Click\b', str(b.tip)) or (str(b.label).strip() and not str(b.tip).strip())
        if str(b.read) and b.same and not b.err and offers:
            dead.append((str(b['at']), str(b.read), str(b.label).strip()[:40], str(b.tip)[:120]))
    for at, p, lab in says[:6]:
        rep.err(f'alone: the button at {at} ("{lab}") names {p}, which is not loaded: hide it when {p} is missing, '
                f'or say one plain line instead')
    for at, g, lab, tip in dead[:6]:
        rep.err(f'alone: the button at {at}' + (f' ("{lab}")' if lab else '') + (f' [hover: {tip}]' if tip else '')
                + f' reads {g} and does nothing when that addon is missing (a dead button): hide it then, or say one plain line')
    for what, k, _ in errors_of(game, name, n0):
        rep.err(f'alone ({what}): {k}')
    rep.note(f'alone: loaded with no other Junhots addon, {len(got)} buttons pressed'
             + (f', partners it can use: {", ".join(partners)}' if partners else ', it uses no other addon'))


# ---------------------------------------------------------------- older
def older(addon_dir, rep, res, svs=(), player=None, set_dir=None):
    """Each partner shaped as an older build. bare (error): the global with none of the members this addon uses.
    mute (warning): every member there, answering nothing. one short (error, needs the real partner: --set): the
    real partner with one member gone, for each member this addon uses (a partner from before that member came)."""
    name = os.path.basename(os.path.normpath(addon_dir))
    want = uses_of(res, name)
    surf = res.get('surface', {})
    saved = set(res.get('saved', ()))
    partners = CT.addons_in(set_dir) if set_dir else {}
    nruns, short = 0, 0
    told = [e for e in rep.errors if not e.startswith('older partner')]   # (one that comes with today's partners too: said once)
    fresh = lambda game, **kw: [e for e in errors_of(game, name, **kw) if not any(e[1] in t for t in told)]
    for glob in sorted(want):
        prov = provider_of(res, glob)
        kinds = surf.get(glob) or {}
        if kinds.get('__frame'):
            continue   # a frame of the partner: the game's methods, nothing older about it
        mem = {m: kinds.get(m, 'function') for m in want[glob]}
        for shape in ('bare', 'mute'):
            if shape == 'mute' and (not mem or glob in saved):
                continue
            lua, game, names = boot([addon_dir], fakes=[(glob, shape, mem)], svs=svs, player=player, rep=rep)
            walk_and_press(lua, game, [name])
            nruns += 1
            what = {'bare': f'an older {prov} whose {glob} has none of {", ".join(sorted(mem)) or "it"}',
                    'mute': f'an older {prov} whose {glob} has {", ".join(sorted(mem))} but answers nothing'}[shape]
            for w, k, _ in fresh(game)[:4]:
                (rep.err if shape == 'bare' else rep.warn)(
                    f'older partner: with {what}: ({w}) {k}. Check each member before using it '
                    f'(type(x.F) == "function", a version number) and treat nil answers as "not known"')
        # one member short, with the real partner
        if prov in partners and glob not in saved:
            for m in sorted(mem):
                lua, game, names = boot([partners[prov], addon_dir], svs=svs, player=player, rep=rep, drop=[(glob, m)])
                walk_and_press(lua, game, [name])
                nruns += 1
                short += 1
                for w, k, _ in fresh(game, first=True)[:3]:
                    rep.err(f'older partner: with {prov} from before {glob}.{m} (the rest as now): ({w}) {k}. '
                            f'Check {m} itself before using it, not only the global or another member')
    if want:
        rep.note(f'older partner: {nruns} runs with {len(want)} partner globals shaped as older builds'
                 + (f' ({short} with the real partner one member short)' if short else ''))


# ---------------------------------------------------------------- together
# live checks for named contracts: (caller, glob.member, what must hold) run after the full-set login and presses
def login_order(dirs, rep, wrap, known, involved, svs=(), player=None):
    """The same login with the addons hearing each event the other way round. The game promises no order between
    addons, so one that calls a partner at login must cope with a partner that has not logged in yet."""
    _, game, _ = boot(dirs, svs=svs, player=player, wrap=wrap, rep=rep, pre='local GAME = ...; GAME.lastFirst = true')
    for what, k, err in errors_of(game):
        whose = re.match(r'([^/]+)/', k)   # (only the addon whose own line breaks: its owner has the fix)
        if k not in known and whose and involved(whose.group(1)):
            rep.warn(f'login order ({what}): {k}  [only when the addons log in the other way round: the partner calls it '
                     f'before this addon\'s own PLAYER_LOGIN. Make your saved tables at ADDON_LOADED, or answer nil until then]')


def full(set_dir, rep, res, only=None, svs=(), player=None):
    """All addons of set_dir at once. only: report only what involves this addon (gate.py's view)."""
    dirs = [d for d in CT.addons_in(set_dir).values() if is_ours(os.path.basename(d))]
    wrap = {}
    for u in res['uses']:
        wrap[u['glob']] = u['provider']
    lua, game, names = boot(dirs, svs=svs, player=player, wrap=wrap, rep=rep)
    walk_and_press(lua, game, names)
    for g, p in wrap.items():
        game.Wrap(g, p)
    involved = lambda *xs: only is None or only in xs
    # 1. Lua errors anywhere in our addons
    for what, k, err in errors_of(game):
        sides = sorted(set(re.findall(r'/AddOns/([^/]+)/', err)))
        if involved(*sides):
            rep.err(f'together ({what}): {k}' + (f'  [crosses {" and ".join(sides)}]' if len(sides) > 1 else ''))
    for k in caught_of(game):
        sides = sorted(set(re.findall(r'AddOns/([^/:]+)/', k)))
        if involved(*sides):
            rep.err(f'together (caught by the addon itself, so the player only sees "something went wrong"): {k}')
    # 2. every member a caller uses is there in the partner
    login_order(dirs, rep, wrap, {k for _, k, _ in errors_of(game)}, involved, svs, player)
    surface = {}
    for g in wrap:
        s = game.Surface(g)
        surface[g] = {str(k): str(v) for k, v in s.items()} if s is not None else None
    ver = {n: str(game.meta[n].Version) for n in names}
    missing = missing_members(lua, game, names, res, surface)
    for (c, g, m), locs in low_versions(lua, game, names, res).items():
        if involved(c, provider_of(res, g)):
            p = provider_of(res, g)
            rep.err(f'together: {c} needs {g}.{m.split(" ")[0]} ({", ".join(locs[:2])}), but {p} {ver.get(p, "")} '
                    f'{m.split(" ", 1)[1].strip("()")}: the feature is off with both addons there. Raise the number where {p} '
                    f'adds what {c} needs, or lower what {c} asks for')
    for (c, g, m), locs in sorted(missing.items()):
        if involved(c):   # (the partner's own gate says so only when it took a member away: provider_side)
            p = provider_of(res, g)
            if not_yet(g, m, ver.get(p, '')):
                rep.note(f'together: {c} uses {g}.{m}, which {p} has from {SINCE[g + "." + m]} on; this set has {p} '
                         f'{ver.get(p, "")}, so that part waits for it')
                continue
            rep.err(f'together: {c} uses {g}.{m} ({", ".join(locs[:3])}), but {p} {ver.get(p, "")} has no {m}: '
                    f'that feature never works. Rename it to what {p} has, or ask {p}\'s owner to add it')
    # 3. calls across addons: how many, and which contracts never ran
    calls = {}
    for k, by in game.xcalls.items():
        calls[str(k)] = {str(a): int(n) for a, n in by.items()}
    ran = sum(sum(v.values()) for v in calls.values())
    rep.note(f'together: {len(names)} addons loaded at once ({", ".join(f"{n} {ver[n]}" for n in names)}); '
             f'{ran} calls across addons over {len(calls)} members')
    for chk in CHECKS:
        if involved(*chk['who']):
            try:
                chk['fn'](lua, game, names, rep, calls)
            except Exception as e:
                rep.warn(f'together check "{chk["name"]}" could not run in the stand-in: {e}')
    return surface, calls, ver


FRAME_METHODS = {'Show', 'Hide', 'IsShown', 'IsVisible', 'HookScript', 'SetScript', 'GetScript', 'SetPoint',
                 'ClearAllPoints', 'SetAlpha', 'SetSize', 'GetWidth', 'GetHeight'}


def missing_members(lua, game, names, res, surface=None):
    """{(caller, glob, member): [file:line]} members a loaded caller uses that the loaded partner does not have."""
    missing = {}
    for u in res['uses']:
        g, m = u['glob'], u['member']
        if u['provider'] not in names or not m or u['caller'] not in names:
            continue
        if g in res.get('saved', ()) or m in FRAME_METHODS:
            continue   # (saved variables are data: a key there comes and goes with what the player did)
        if game.G[g] is None or game.Has(g, m) or is_frame(lua, game, g):
            continue
        missing.setdefault((u['caller'], g, m), []).append(f"{u['file']}:{u['line']}")
    return missing


def _since():
    p = os.environ.get('JUNHOTS_MEMBER_SINCE') or os.path.join(HERE, 'member_since.json')
    return json.load(open(p))['since'] if os.path.exists(p) else {}


SINCE = _since()


def not_yet(glob, member, ver):
    """The partner in this set is older than the version that brings the member (member_since.json)."""
    nums = lambda v: [int(x) for x in re.findall(r'\d+', str(v))]
    want = SINCE.get(f'{glob}.{member}')
    return bool(want and nums(ver) and nums(ver) < nums(want))


def contracts_check(set_dir, known=()):
    """Load and log in the whole set (no walk): every member a caller uses must be in its partner. Returns the
    breaks not in `known` ("Caller>glob.member")."""
    res = CT.scan(set_dir)
    dirs = [d for d in CT.addons_in(set_dir).values() if is_ours(os.path.basename(d))]
    lua, game, names = boot(dirs)
    miss = missing_members(lua, game, names, res)
    miss.update(low_versions(lua, game, names, res))
    late = lambda g, m: not_yet(g, m, str(game.meta[provider_of(res, g)].Version)) if provider_of(res, g) in names else False
    return {k: v for k, v in miss.items() if f'{k[0]}>{k[1]}.{k[2]}' not in set(known) and not late(k[1], k[2])}


def low_versions(lua, game, names, res):
    """{(caller, glob, 'version>=N'): [file:line]} a caller that needs a partner's API version N or more, where the
    loaded partner says less: the feature is switched off with both addons there (Gear's Shop needs Market API 5)."""
    out = {}
    get = lua.eval('function(G, g, m) local t = rawget(G, g); if type(t) == "table" then return tonumber(t[m]) end end')
    for u in res['uses']:
        if 'min' not in u or u['provider'] not in names or u['caller'] not in names:
            continue
        have = get(game.G, u['glob'], u['member'])
        if have is not None and have < u['min']:
            out.setdefault((u['caller'], u['glob'], f"{u['member']}>={u['min']} (it says {have:g})"), []).append(f"{u['file']}:{u['line']}")
    return out


def mutations(set_dir, test):
    """One change per contract, in the partner: the member a caller uses renamed where the partner makes it. The
    contracts check must fail on each (mutrun.py counts it CAUGHT)."""
    res = CT.scan(set_dir)
    adds = CT.addons_in(set_dir)
    want = {}
    for u in res['uses']:
        if u['member'] and u['glob'] not in res.get('saved', ()) and u['member'] not in FRAME_METHODS:
            want.setdefault((u['provider'], u['glob']), set()).add(u['member'])
    out, none = [], []
    for (prov, glob), mems in sorted(want.items()):
        folder = adds.get(prov)
        if not folder:
            continue
        files = CT.lua_files(folder)
        srcs = {p: FP.read(p) for p in files}
        names = {glob}
        for src in srcs.values():
            for m in re.finditer(r'(?<![\w.])' + re.escape(glob) + r'\s*=\s*([A-Za-z_]\w*)\s*$', src, re.M):
                names.add(m.group(1))
            for m in re.finditer(r'(?:local\s+)?([A-Za-z_]\w*)\s*=\s*(?:_G\.)?' + re.escape(glob) + r'\b', src):
                names.add(m.group(1))
        al = '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True))
        for mem in sorted(mems):
            pats = [r'function\s+(?:_G\.)?(?:' + al + r')[.:]' + mem + r'\s*\(',
                    r'(?<![\w.])(?:_G\.)?(?:' + al + r')\.' + mem + r'\s*=(?!=)(?!\s*nil\b)']
            hit = None
            for p, src in srcs.items():
                for pat in pats:
                    for m in re.finditer(pat, src):
                        line = src[src.rfind('\n', 0, m.start()) + 1: src.find('\n', m.end()) if src.find('\n', m.end()) >= 0 else len(src)]
                        before = src[max(0, m.start() - 300): m.start()]
                        if re.search(r'=\s*(?:_G\.)?(?:' + al + r')\.' + mem + r'\s*$', before.split('\n', 1)[-1] if False else before, re.M):
                            continue   # (a wrapper of the member made elsewhere: local clear = T.Clear; T.Clear = function)
                        if src.count(line) == 1:
                            hit = (p, line); break
                    if hit: break
                if hit: break
            if not hit:   # a key in the table it is made from: glob = { ... Mem = ...
                for p, src in srcs.items():
                    t = re.search(r'(?<![\w.])(?:_G\.)?(?:' + al + r')\s*=\s*\{', src)
                    if not t:
                        continue
                    end = re.search(r'^\}', src[t.end():], re.M)
                    body = src[t.end(): t.end() + (end.start() if end else 4000)]
                    k = re.search(r'^[ \t]*' + mem + r'\s*=(?!=)[^\n]*', body, re.M)
                    if k and src.count(k.group(0)) == 1:
                        hit = (p, k.group(0)); break
            if not hit:   # a key of a local table the global is filled from (local API = { ... }; for k, f in pairs(API))
                for p, src in srcs.items():
                    if glob not in src:
                        continue
                    # (a table key: the line ends its entry with a comma, or opens a function)
                    for k in re.finditer(r'^[ \t]*' + mem + r'\s*=(?!=)(?!\s*nil\b)[^\n]*', src, re.M):
                        ln = k.group(0)
                        if (re.search(r',\s*(--.*)?$', ln) or re.search(r'=\s*function\s*\(', ln)) and src.count(ln) == 1:
                            hit = (p, ln); break
                    if hit:
                        break
            if not hit:
                none.append(f'{glob}.{mem}')
                continue
            p, line = hit
            new = re.sub(r'(?<=[.:\s])' + mem + r'(?=\s*[=(])', mem + '_gone', line, count=1)
            if new == line:
                new = re.sub(r'^(\s*)' + mem + r'\b', r'\1' + mem + '_gone', line, count=1)
            out.append({'file': os.path.relpath(p, set_dir), 'old': line, 'new': new, 'test': test,
                        'contract': f'{prov}: {glob}.{mem}'})
    # and one per version a caller needs: the partner's number set one below it
    for u in res['uses']:
        if 'min' not in u or u['provider'] not in adds:
            continue
        key = f"{u['provider']}: {u['glob']}.{u['member']}>={u['min']}"
        if any(x['contract'] == key for x in out):
            continue
        for p in CT.lua_files(adds[u['provider']]):
            src = FP.read(p)
            m = re.search(r'^[^\n]*?(?<![\w.])(?:' + re.escape(u['glob']) + r'\.)?' + re.escape(u['member']) + r'\s*=\s*(\d+)(?![\w.])(?:\s*,)?[ \t]*(?:--[^\n]*)?$', src, re.M)
            if m and int(m.group(1)) >= u['min'] and src.count(m.group(0)) == 1:
                line = m.group(0)
                new = line[:m.start(1) - m.start(0)] + str(u['min'] - 1) + line[m.end(1) - m.start(0):]
                out.append({'file': os.path.relpath(p, set_dir), 'old': line, 'new': new, 'test': test, 'contract': key})
                break
    return out, none


def is_frame(lua, game, g):
    t = game.G[g]
    return bool(lua.eval('function(t) return type(t) == "table" and rawget(t, "__kind") ~= nil end')(t))


# ---- named live checks (the board's examples): each looks at both sides after the full-set login and presses
def _chk_market_buy(lua, game, names, rep, calls):
    """Gear's "Shop N BoEs" lands on Market's Buy list: AddToBuy with real items grows the list Market shows."""
    if not {'JunhotsGear', 'JunhotsMarket'} <= set(names):
        return
    api = game.G.JunhotsMarketAPI
    if not api or not api.AddToBuy:
        rep.err('together: Gear\'s "Shop" button needs JunhotsMarketAPI.AddToBuy, and Market does not have it')
        return
    call = lua.eval('function(f, ids) return pcall(f, ids, "Junhots Gear") end')
    items = lua.table_from([lua.table_from({'id': 2589, 'n': 1}), lua.table_from({'id': 2592, 'n': 1})])
    ok, got = call(api.AddToBuy, items)
    ok2, again = call(api.AddToBuy, items)
    if not ok or not ok2:
        rep.err(f'together: JunhotsMarketAPI.AddToBuy errored in Market: {got if not ok else again}')
    elif not isinstance(got, (int, float)) or isinstance(got, bool) or got < 1:
        rep.err(f'together: JunhotsMarketAPI.AddToBuy({{{{id = 2589}}, {{id = 2592}}}}, "Junhots Gear") answered {got!r}, '
                f'not how many went on the Buy list: Gear\'s "Shop N BoEs" would land nowhere')
    elif again != 0:
        rep.err(f'together: a second AddToBuy of the same items answered {again!r}, not 0 (Gear then says the wrong thing)')
    else:
        rep.note(f'together: Gear -> Market Buy list: AddToBuy put {got:.0f} items on it, a second press added none')


def _chk_guide_goal(lua, game, names, rep, calls):
    """The Guide's current step is Travel's goal, and the Map reads that same goal."""
    if not {'JunhotsGuide', 'JunhotsTravel'} <= set(names):
        return
    sg = sum(calls.get('JunhotsTravel.' + m, {}).get('JunhotsGuide', 0) for m in ('SetGoal', 'RouteAsync'))
    goal = lua.eval('function(T) if type(T) == "table" and type(T.Goal) == "function" then local ok, g = pcall(T.Goal); '
                    'if ok then return g end end end')(game.G.JunhotsTravel)
    goal = goal if goal is not None else game.goalSeen
    if not sg:
        rep.note('together: the Guide never asked Travel for its step in the stand-in run (no route step reached)')
    elif goal is None:
        rep.err('together: the Guide set its step as the Travel goal, but JunhotsTravel.Goal() is empty after it')
    elif 'JunhotsMap' in names and not calls.get('JunhotsTravel.Goal', {}).get('JunhotsMap'):
        rep.note('together: the Map never read JunhotsTravel.Goal in the stand-in run (its bar was not drawn)')
    else:
        rep.note('together: Guide -> Travel goal -> Map: set, read back, and read by the Map')


CHECKS = [
    {'name': 'Gear Shop -> Market Buy list', 'who': ('JunhotsGear', 'JunhotsMarket'), 'fn': _chk_market_buy},
    {'name': 'Guide step -> Travel goal -> Map', 'who': ('JunhotsGuide', 'JunhotsTravel', 'JunhotsMap'), 'fn': _chk_guide_goal},
]


# ---------------------------------------------------------------- the Guide's step on the Map (board 21 Dec)
# Jun's own example of "together": the map shows the next step of the guide by itself. Three set-ups:
#   Guide + Map + Travel: the Map's green "you are here" glow (qhere) on the step's spot, Travel's path ends there;
#                         after the step is done both follow the next step.
#   Guide + Map:          the glow is there without Travel, and follows too.
#   Map alone:            no glow, no Lua error.
#   A step that is no quest (buy from a vendor, board 22 Dec): no glow, but the Guide's own numbered pin on its spot,
#                         with and without Travel.
# (The stand-in's map positions all sit on the player's spot; here every map spot is worked out from yards on a
# straight scale round the player, Winterspring's 7100 x 4733 yd, so a step somewhere else is somewhere else on the
# map too.)
STOP_PRE = r"""
local GAME = ...
local G = GAME.G
local V = G.CreateVector2D
local function xy(v) if v and v.GetXY then return v:GetXY() end; return v and v.x, v and v.y end
G.C_Map.GetMapPosFromWorldPos = function(c, v, id)
  local sp, wx, wy = GAME.spot, xy(v)
  if not (wx and wy) then return nil end
  if c and c ~= sp.inst then return nil end   -- (another continent has no spot on this zone's map, 26 Dec)
  return id or sp.map, V(sp.x - (wy - sp.wy) / 7100, sp.y - (wx - sp.wx) / 4733)
end
do local c = G.WorldMapFrame:GetCanvas(); if not ((c:GetWidth() or 0) > 0) then c:SetSize(998, 640) end end
G.C_Map.GetWorldPosFromMapPos = function(id, p)
  local sp, x, y = GAME.spot, xy(p)
  if not (x and y) then return nil end
  return sp.inst, V(sp.wx - (y - sp.y) * 4733, sp.wy - (x - sp.x) * 7100)
end
do   -- the map under them, for jj Map's wide view (0.2.70): Kalimdor (1414) and the Eastern Kingdoms (1415) as the game has them, in world yards: left, right, top, bottom
  local C = { [1414] = { 17066.6, -19733.2, 12799.9, -11733.3, 1 }, [1415] = { 18171.97, -22569.21, 11176.34, -15973.34, 0 } }
  local V = G.CreateVector2D
  local zp, zw = G.C_Map.GetMapPosFromWorldPos, G.C_Map.GetWorldPosFromMapPos
  local function xy(v) if v and v.GetXY then return v:GetXY() end; return v and v.x, v and v.y end
  G.C_Map.GetMapPosFromWorldPos = function(c, v, id)
    local k = C[id]
    if not k then return zp(c, v, id) end
    if c ~= k[5] then return nil end
    local wx, wy = xy(v); return id, V((k[1] - wy) / (k[1] - k[2]), (k[3] - wx) / (k[3] - k[4]))
  end
  G.C_Map.GetWorldPosFromMapPos = function(id, p)
    local k = C[id]
    if not k then return zw(id, p) end
    local x, y = xy(p); return k[5], V(k[3] - y * (k[3] - k[4]), k[1] - x * (k[1] - k[2]))
  end
  local cont = function() return GAME.spot.inst == 0 and 1415 or 1414 end
  G.C_Map.GetMapInfo = function(id)
    if C[id] then return { mapID = id, name = id == 1414 and "Kalimdor" or "Eastern Kingdoms", mapType = 2, parentMapID = 947 } end
    if id == 947 then return { mapID = 947, name = "Azeroth", mapType = 1, parentMapID = 946 } end
    return { mapID = id, name = "Map " .. tostring(id), mapType = 3, parentMapID = id == GAME.spot.map and cont() or 0 }
  end
  G.C_Map.GetMapRectOnMap = function(id, on)
    if id == on then return 0, 1, 0, 1 end
    local k = C[on]
    if not k or id ~= GAME.spot.map or on ~= cont() then return nil end
    local _, a = zw(id, V(0, 0)); local _, b = zw(id, V(1, 1))
    local ax, ay = xy(a); local bx, by = xy(b)
    return (k[1] - ay) / (k[1] - k[2]), (k[1] - by) / (k[1] - k[2]), (k[3] - ax) / (k[3] - k[4]), (k[3] - bx) / (k[3] - k[4])
  end
  G.C_Map.GetMapArtLayers = function() return { { layerWidth = 1002, layerHeight = 668, tileWidth = 256, tileHeight = 256, minScale = 1, maxScale = 3, additionalZoomSteps = 1 } } end
  G.C_Map.GetMapArtLayerTextures = function() return {} end
end
"""
STOP_LOOK = r"""function(GAME, G)
  local out = { pins = {} }
  local g = rawget(G, "JunhotsGuide")
  if type(g) == "table" and type(g.QuestPins) == "function" then
    pcall(g.QuestPins); GAME.Timers(0.5)   -- (from jj Guide 0.3.170 the first call gives the list of before, and the new one is made over some frames)
    local ok, pins = pcall(g.QuestPins)
    if ok and type(pins) == "table" then
      for _, p in ipairs(pins) do
        if p.here and not out.hereAny then out.hereAny = { q = p.q, kind = tostring(p.kind) } end
        if p.here and p.mapID and p.x and p.y and not out.here then
          out.here = { q = p.q, kind = tostring(p.kind), map = p.mapID, x = p.x, y = p.y, wx = p.wx, wy = p.wy }
        end
        if p.wx and p.wy and p.q then out.pins[#out.pins + 1] = { q = p.q, kind = tostring(p.kind), wx = p.wx, wy = p.wy } end
      end
    end
  end
  local T = rawget(G, "JunhotsTravel")
  if type(T) == "table" and type(T.Goal) == "function" then
    local ok, goal = pcall(T.Goal)
    if ok and type(goal) == "table" then out.goal = { x = goal.x, y = goal.y, map = goal.map, name = tostring(goal.name) } end
  out.inst = GAME.spot.inst
    local ok2, plan = pcall(T.Plan or function() end)
    local l = ok2 and type(plan) == "table" and plan.legs and plan.legs[#plan.legs]
    local e = l and l.path and l.path[#l.path]
    if e then out.pathEnd = { x = e.x, y = e.y } end
  end
  local wm = G.WorldMapFrame
  local function under(f) local x = f; while type(x) == "table" and x.__kind do if x == wm then return true end; x = x.__parent end; return false end
  out.marks, out.travel = {}, 0
  local nowW   -- the Guide's numbered pins on the world map (buttons that carry their stop): the stop you are at is the widest
  for _, f in ipairs(GAME.Frames()) do
    if GAME.Visible(f) then
      if f.jkind == "qhere" and f.jx and f.jy then out.marks[#out.marks + 1] = { x = f.jx, y = f.jy } end
      local st = f.__addon == "JunhotsGuide" and f.__kind == "Button" and rawget(f, "st")
      if type(st) == "table" and type(st.place) == "table" and st.place.wx and under(f) and (not nowW or f:GetWidth() > nowW) then
        local pt = (f.__pts or {}).CENTER
        nowW = f:GetWidth()
        out.num = { wx = st.place.wx, wy = st.place.wy, x = pt and tonumber(pt[3]) or -1, y = pt and -(tonumber(pt[4]) or 1) or -1 }
      end
      -- (the path: lines and dots on Travel's map layer; its place pins are buttons, with their own art)
      if f.__addon == "JunhotsTravel" and (f.__kind == "Texture" or f.__kind == "Line") and not (f.__parent and f.__parent.__kind == "Button")
        and under(f) then out.travel = out.travel + 1 end
    end
  end
  local c = wm:GetCanvas()
  out.W, out.H = c:GetWidth(), c:GetHeight()
  return out
end"""
STOP_DO = r"""function(GAME, G, q)
  local Q = G.C_QuestLog
  local function up(f, name) local i = 1; while true do local n, v = debug.getupvalue(f, i); if not n then return nil end; if n == name then return v end; i = i + 1 end end
  local LOG, DONE, isDone = up(Q.GetInfo, "LOG"), up(Q.GetAllCompletedQuestIDs, "DONE"), up(Q.IsQuestFlaggedCompleted, "isDone")
  if not (LOG and DONE and isDone) then return "no quest log in the stand-in" end
  local at
  for i, r in ipairs(LOG) do if r.id == q then at = i end end
  if at then
    table.remove(LOG, at); DONE[#DONE + 1] = q; isDone[q] = true
    GAME.Fire("QUEST_TURNED_IN", q, 100, 0); GAME.Fire("QUEST_REMOVED", q)
  else
    LOG[#LOG + 1] = { id = q, title = "Quest " .. q, level = GAME.level, ready = true }
    GAME.Fire("QUEST_ACCEPTED", q)
  end
  GAME.Fire("QUEST_LOG_UPDATE")
  GAME.Timers(6)
end"""
def _stop_beside(g):
    """STOP_PRE with the character 200 yards from the step g (Travel's goal), on its continent: a step on the other one has no
    spot on the map the stand-in stands on, and what the addons draw for it was measured on the wrong land (26 Dec, the routes
    whose first step for the usual character is in the Eastern Kingdoms)."""
    return STOP_PRE.replace('local G = GAME.G', 'GAME.spot = { name = "Here", zone = "Here", map = %d, x = 0.45, y = 0.55, wx = %f, wy = %f, inst = %d }\nlocal G = GAME.G'
                            % (1435 if g['map'] == 0 else 1413, g['x'] + 150, g['y'] + 150, g['map']), 1)


STOP_SETUPS = [('JunhotsGuide', 'JunhotsMap', 'JunhotsTravel'), ('JunhotsGuide', 'JunhotsMap'), ('JunhotsMap',)]


def _stop_show(lua, game, mapID):
    lua.eval('function(wm, m) wm.GetMapID = function() return m end; wm:Show() end')(game.G.WorldMapFrame, mapID)
    game.Timers(3)


def _stop_look(lua, game):
    t = lua.eval(STOP_LOOK)(game, game.G)
    py = lambda v: {str(k): py(x) for k, x in v.items()} if lupa_table(v) else v
    return py(t)


def lupa_table(v):
    return type(v).__name__ == '_LuaTable'


def _stop_mark(o, here):
    """The Map's glow nearest the step's spot: (distance in map pixels, mark) or (None, None)."""
    if not (here and o.get('marks') and o.get('W')):
        return None, None
    W, H = o['W'], o['H']
    best = None
    for m in o['marks'].values():
        d = ((m['x'] - here['x'] * W) ** 2 + (m['y'] - here['y'] * H) ** 2) ** 0.5
        if best is None or d < best[0]:
            best = (d, m)
    return best


WIDE_OPEN = r"""function(GAME, G, delta)
  -- one notch of the wheel over the map, as the game sends it: jj Map's hook opens its wide view
  local sc = G.WorldMapFrame.ScrollContainer
  local f = sc:GetScript("OnMouseWheel")
  if f then GAME.current = "Blizzard"; GAME.Run("OnMouseWheel", f, sc, delta) end
  GAME.Timers(3)
  local M = rawget(G, "JunhotsMap")
  local ok, w = pcall(function() return M.WideView() end)
  return ok and type(w) == "table" and type(w.frame) == "table" or false
end"""
WIDE_LOOK = r"""function(GAME, G, wx, wy)
  local w = G.JunhotsMap.WideView()
  local h = w.frame
  local inst = GAME.spot.inst
  local _, v = G.C_Map.GetMapPosFromWorldPos(inst, G.CreateVector2D(wx, wy), w.map)
  local x, y = v:GetXY()
  local l, b, r, t = GAME.Rect(h)
  local X, Y = l + x * (r - l), t - y * (t - b)   -- where the step is on screen
  local function under(f) while type(f) == "table" and f.__kind do if f == h then return true end; f = f.__parent end; return false end
  local out = {}
  local function near(k, f)
    local fl, fb, fr, ft = GAME.Rect(f)
    if not fl then return end
    local d = math.sqrt(((fl + fr) / 2 - X) ^ 2 + ((fb + ft) / 2 - Y) ^ 2)
    if not out[k] or d < out[k] then out[k] = d end
  end
  for _, f in ipairs(GAME.Frames()) do
    if f.__shown and GAME.Visible(f) and under(f) then
      if f.jkind == "qhere" then near("mark", f)
      elseif f.__addon == "JunhotsGuide" and f.__kind == "Button" and type(rawget(f, "st")) == "table" then near("mark", f)
      elseif f.__addon == "JunhotsTravel" and (f.__kind == "Texture" or f.__kind == "Line") and not (f.__parent and f.__parent.__kind == "Button") then near("line", f) end
    end
  end
  return out.mark, out.line
end"""


def _stop_wide(lua, game, say, rep, step, travel, again=False):
    """jj Map's wide view (0.2.70) lies over the game's map page from the first scroll or drag: the Guide's step and
    Travel's way must be drawn on it too, on the step's spot. step: {'x', 'y'} in world yards."""
    if lua.eval('function(G) local M = rawget(G, "JunhotsMap"); return not (type(M) == "table" and type(M.WideView) == "function") end')(game.G):
        return   # (a Map with no wide view to draw on)
    look, opened = lua.eval(WIDE_LOOK), lua.eval(WIDE_OPEN)
    for delta, how in ((1, 'in'), (-1, 'out')):
        if not opened(game, game.G, delta):
            rep.note(say + ': the Map\'s wide view did not open on a scroll in the stand-in; not checked')
            return
        mark, line = look(game, game.G, step['x'], step['y'])
        for d, what, who in ((mark, 'neither the Map\'s glow nor the Guide\'s numbered pin is', 'JunhotsGuide'),) + (
                ((line, 'Travel draws nothing', 'JunhotsTravel'),) if travel else ()):
            if d is None:
                rep.err(say + f': on the Map\'s wide view (a scroll {how}) {what} there for the step: it stays on the page '
                        f'under it and vanishes. Fix in {who}: while JunhotsMap.WideView() answers, draw on its frame. '
                        f'An older {who} beside this Map: ship {who} first')
            elif d > 12:
                rep.err(say + f': on the Map\'s wide view (a scroll {how}) the nearest mark of {who} is {d:.0f} px from the '
                        f'step. Fix in {who}: place it at x, y of WideView().map on its frame')
        if delta > 0:   # (as far in as it goes: what it lays down then must not be too much for the game, Jun's save 24 Dec)
            for _ in range(5):
                opened(game, game.G, 1)
        lua.eval('function(G, GAME) G.WorldMapFrame:Hide(); GAME.Timers(1); G.WorldMapFrame:Show(); GAME.Timers(2) end')(game.G, game)
    if not again and not [e for e in rep.errors if say in e]:
        rep.note(say + ': on the Map\'s wide view too, scrolled in and out: the step is marked'
                 + (' and Travel\'s way ends there' if travel else ''))


def _stop_number(lua, game, say, rep, step):
    """A step with no quest pin: the Guide's own numbered pin must sit on it. step: {'name', 'x', 'y'} in world yards,
    as Travel's goal gave it."""
    _stop_show(lua, game, lua.eval('function(G) return G.C_Map.GetBestMapForUnit("player") end')(game.G))
    o = _stop_look(lua, game)
    num = o.get('num')
    at = lua.eval('function(GAME, G, x, y) local _, v = G.C_Map.GetMapPosFromWorldPos(GAME.spot.inst, G.CreateVector2D(x, y)); return v:GetXY() end')(
        game, game.G, step['x'], step['y'])
    if not (0 <= at[0] <= 1 and 0 <= at[1] <= 1):
        rep.note(say + f': the Guide\'s step "{step["name"]}" is no quest and off the map the stand-in character stands on; not checked')
        return
    if not num:
        rep.err(say + f': the Guide\'s step "{step["name"]}" is no quest, so it has no glow, and the Guide draws no numbered pin '
                'for it on the world map either: the map does not show where to go. Fix in JunhotsGuide (its map layer), or in '
                'JunhotsMap if that hides the pin')
        return
    off = ((num['x'] - at[0] * o['W']) ** 2 + (num['y'] - at[1] * o['H']) ** 2) ** 0.5
    if off > max(4, 0.01 * o['W']):
        rep.err(say + f': the Guide\'s numbered pin is {off:.0f} px from its step "{step["name"]}" on the world map. '
                'Fix in JunhotsGuide: its map layer')
        return
    rep.note(say + f': the step "{step["name"]}" is no quest: no glow, and the Guide\'s numbered pin is on its spot')


def stop_on_map(set_dir, rep, only=None, svs=(), player=None):
    """The three set-ups above. Errors name the addon that has to change; a step the stand-in can't reach is a note."""
    adds = {n: d for n, d in CT.addons_in(set_dir).items() if is_ours(n)}
    say = lambda s: f'together (map shows the guide\'s step, {s})'
    pre = STOP_PRE
    plain = None     # the step the first set-up found when it is no quest (where Travel's goal is)
    stepped = None   # the step the first set-up found (the same character must have it in the next)

    def lua_errors(name, game):
        errs = errors_of(game) + [('caught by the addon itself', k, k) for k in caught_of(game)]
        for what, k, _ in errs:
            rep.err(say(name) + f': Lua error ({what}): {k}')
        return errs
    for setup in STOP_SETUPS:
        if not set(setup) <= set(adds):
            continue
        if only is not None and only not in setup:
            continue
        name = ' + '.join(n.replace('Junhots', '') for n in setup) + (' alone' if len(setup) == 1 else '')
        lua, game, names = boot([adds[n] for n in setup], svs=svs, player=player, rep=rep, pre=pre)
        game.Timers(3)
        if 'JunhotsTravel' in setup:
            o = _stop_look(lua, game)
            g = o.get('goal')
            if g and g.get('map') in (0, 1) and g['map'] != o['inst']:   # (stand beside it, and stay there for the set-ups without Travel)
                pre = _stop_beside(g)
                lua, game, names = boot([adds[n] for n in setup], svs=svs, player=player, rep=rep, pre=pre)
                game.Timers(3)
                rep.note(say(' + '.join(n.replace('Junhots', '') for n in setup)) + f': the step "{g["name"]}" is on the other continent; the character stands beside it')
        if setup == ('JunhotsMap',):
            _stop_show(lua, game, lua.eval('function(G) return G.C_Map.GetBestMapForUnit("player") end')(game.G))
            o = _stop_look(lua, game)
            if o['marks']:
                rep.err(say(name) + ': the Map draws a "you are here" step mark with no Guide loaded')
            errs = lua_errors(name, game)
            if not o['marks'] and not errs:
                rep.note(say(name) + ': no step mark, no error')
            continue
        o = _stop_look(lua, game)
        here = o.get('here')
        if not here and o.get('hereAny'):
            h = o['hereAny']
            rep.note(say(name) + f': the Guide\'s step (quest {h["q"]}, {h["kind"]}) is marked here, but too far from where '
                     'the stand-in character stands to have a spot on its map; not checked' + ('' if player else ' (give --player)'))
            stepped = stepped or {'q': h['q']}
            continue
        if not here:
            g = o.get('goal')
            near = [p for p in o.get('pins', {}).values() if g and p.get('wx') is not None
                    and ((p['wx'] - g['x']) ** 2 + (p['wy'] - g['y']) ** 2) ** 0.5 <= 5]
            if near:   # the step has a quest pin, and the Guide did not say it is the step
                p = near[0]
                rep.err(say(name) + f': the Guide\'s step (Travel goal "{g["name"]}") has a quest pin (quest {p["q"]}, '
                        f'{p["kind"]}), but QuestPins does not mark it here = true: the Map cannot show it. Fix in JunhotsGuide')
            elif g:
                plain = g
                _stop_number(lua, game, say(name), rep, g)
                _stop_wide(lua, game, say(name), rep, g, 'JunhotsTravel' in setup)
            elif plain:   # (the same character: with Travel there the step was no quest)
                _stop_number(lua, game, say(name), rep, plain)
                _stop_wide(lua, game, say(name), rep, plain, 'JunhotsTravel' in setup)
            elif stepped:
                rep.err(say(name) + f': with Travel there the Guide marked its step (quest {stepped["q"]}); without it, '
                        'no QuestPins pin is marked here = true. Fix in JunhotsGuide: the step must not need Travel')
            else:
                rep.note(say(name) + ': the Guide has no step with a map spot for this character in the stand-in; not checked'
                         + ('' if player else ' (give --player for a real character)'))
            lua_errors(name, game)
            continue
        stepped = stepped or here
        travel = 'JunhotsTravel' in setup
        moved = False
        for turn in range(5):   # the step now, then the next ones it moves to
            _stop_show(lua, game, here['map'])
            o = _stop_look(lua, game)
            here = o.get('here') or here
            spot = f"quest {here['q']} ({here['kind']}) on map {here['map']} at {here['x']:.3f},{here['y']:.3f}"
            when = 'the step now' if turn == 0 else 'after the step before was done'
            d, m = _stop_mark(o, here)
            if d is None:
                rep.err(say(name) + f': no green "you are here" mark on the world map for the Guide\'s step ({spot}, '
                        f'{when}). Fix in JunhotsMap: its quest layer draws the glow at every QuestPins pin with here = true')
                break
            if d > max(4, 0.01 * o['W']):
                rep.err(say(name) + f': the step mark is at {m["x"]:.0f},{m["y"]:.0f} on the map, {d:.0f} px from the '
                        f'Guide\'s step ({spot}, {when}). Fix in JunhotsMap: place the glow at the pin\'s x, y')
                break
            if travel:
                g, e = o.get('goal'), o.get('pathEnd')
                far = lambda a: ((a['x'] - here['wx']) ** 2 + (a['y'] - here['wy']) ** 2) ** 0.5
                if not g:
                    rep.err(say(name) + f': Travel has no goal for the Guide\'s step ({spot}, {when}). Fix in JunhotsGuide '
                            '(it calls JunhotsTravel.SetGoal with the step) or JunhotsTravel (SetGoal keeps it)')
                    break
                if far(g) > 5:
                    rep.err(say(name) + f': Travel\'s goal "{g["name"]}" is {far(g):.0f} yd from the Guide\'s step ({spot}, '
                            f'{when}). Fix in JunhotsGuide: send the step\'s own spot')
                    break
                if not e or far(e) > 5:
                    rep.err(say(name) + f': Travel\'s path does not end at the Guide\'s step ({spot}, {when}). Fix in JunhotsTravel')
                    break
                if not o['travel']:
                    rep.err(say(name) + f': Travel draws nothing on the world map for the path to the step ({spot}, {when}). '
                            'Fix in JunhotsTravel: its map layer')
                    break
            if turn and (here['wx'], here['wy']) != first:
                moved = True
                break
            if turn == 0:
                first, spot0 = (here['wx'], here['wy']), spot
                _stop_wide(lua, game, say(name), rep, {'x': here['wx'], 'y': here['wy']}, travel)   # (before it is done: the next may have no spot near here)
                _stop_show(lua, game, here['map'])
            r = lua.eval(STOP_DO)(game, game.G, here['q'])
            if r:
                rep.note(say(name) + f': {r}; only the step now was checked')
                moved = None
                break
            nxt = _stop_look(lua, game).get('here')
            if not nxt:
                rep.note(say(name) + ': the Guide has no next step with a map spot in the stand-in; only the step now was checked')
                moved = None
                break
            here = nxt
        else:
            rep.warn(say(name) + ': the Guide\'s step stayed on the same spot after doing 4 steps; the mark could not be seen move')
            moved = None
        if moved and o.get('here'):   # (the step it moved to, there too)
            _stop_wide(lua, game, say(name), rep, {'x': here['wx'], 'y': here['wy']}, travel, again=True)
        lua_errors(name, game)
        if moved:
            rep.note(say(name) + ': the mark' + (' and Travel\'s path are' if travel else ' is') + f' on the Guide\'s step ({spot0}) '
                     f'and moved with it to the next one ({spot})')


# one change per part of "the map shows the guide's step": the stop check must fail on each
STOP_MUTATIONS = [
    ('JunhotsGuide', 'QuestPins marks the step (here = true)', r'p\.here = true', 'p.here = nil'),
    ('JunhotsMap', 'draws the glow at each here pin', r'for _, p in ipairs\(HereOn\(mapID\)\) do(?=\s*\n\s*if not IsHidden\(p\.q\) then\s*\n\s*local f = ns\.Get\("qhere")', 'for _, p in ipairs({}) do'),
    ('JunhotsMap', 'puts the glow on the pin\'s spot', r'ns\.Place\(f, p\.x, p\.y\)(?=\s*\n\s*end\s*\n\s*end\s*\n\s*end\s*\nns\.DrawQuestsZone)', 'ns.Place(f, p.y, p.x)'),
    ('JunhotsMap', 'reads the Guide again when its pins change', r'if list\.ver ~= nil and list\.ver == guideVer then return byMap end', 'if guideVer then return byMap end'),
    ('JunhotsMap', 'no Guide: no glow and no error', r'(?<=local function HereOn\(mapID\)\n\tif not Guide\(\) then return )\{\}', 'JunhotsGuide.QuestPins()'),
    ('JunhotsTravel', 'keeps the goal it is given', r'SetGoal = function\(map, x, y, name, opts\)', 'SetGoal = function(map, x, y, name, opts) do return end'),
    ('JunhotsTravel', 'draws the path on the world map', r'if not \(plan and S\.goal and view\) then return none\(\) end', 'if true then return none() end'),
]


def stop_mutations(set_dir, test):
    """mutrun changes for STOP_MUTATIONS, found in the set's own files. Returns (changes, the ones with no place)."""
    adds = CT.addons_in(set_dir)
    out, none = [], []
    for prov, what, pat, rep_ in STOP_MUTATIONS:
        hit = None
        for p in CT.lua_files(adds[prov]) if prov in adds else []:
            src = FP.read(p)
            ms = list(re.finditer(pat, src))
            if len(ms) == 1:
                m = ms[0]
                a = src.rfind('\n', 0, m.start()) + 1
                b = src.find('\n', m.end())
                for _ in range(4):   # (a line that is there twice: with the lines after it)
                    line = src[a: b if b >= 0 else len(src)]
                    if src.count(line) == 1 or b < 0:
                        break
                    b = src.find('\n', b + 1)
                if src.count(line) == 1:
                    hit = (p, line, line[:m.start() - a] + rep_ + line[m.end() - a:])
                    break
        if not hit:
            none.append(f'{prov}: {what}')
            continue
        out.append({'file': os.path.relpath(hit[0], set_dir), 'old': hit[1], 'new': hit[2], 'test': test,
                    'contract': f'{prov}: {what} (map shows the guide\'s step)'})
    return out, none


# ---------------------------------------------------------------- provider side (no set needed)
def provider_side(addon_dir, rep, res, surface_now):
    """This addon's globals against what the other addons (as contracts.json last saw them) call on them."""
    name = os.path.basename(os.path.normpath(addon_dir))
    gone = {}
    for u in res['uses']:
        if u['provider'] != name or not u['member'] or u['caller'] == name:
            continue
        s = surface_now.get(u['glob'])
        if s is None or u['member'] in s or u['member'] in FRAME_METHODS or u['glob'] in res.get('saved', ()):
            continue
        if res.get('surface', {}).get(u['glob'], {}).get(u['member']) is None:
            continue   # it was not there before either: the caller's problem (together reports it)
        gone.setdefault((u['glob'], u['member']), set()).add(u['caller'])
    # a version the callers need: this build must say at least that much
    get = None
    for u in res['uses']:
        if u['provider'] != name or 'min' not in u or u['caller'] == name:
            continue
        have = (surface_now.get('__values') or {}).get(f"{u['glob']}.{u['member']}")
        if have is not None and have < u['min']:
            gone.setdefault((u['glob'], f"{u['member']} >= {u['min']} (this build says {have:g})"), set()).add(u['caller'])
    for (g, m), who in sorted(gone.items()):
        if '>=' in m:
            rep.err(f'contracts: {", ".join(sorted(who))} need {g}.{m}: they switch the feature off with this build')
        else:
            rep.err(f'contracts: {g}.{m} is gone from this build, and {", ".join(sorted(who))} still call it '
                    f'(contracts.json): keep it (or a stand-in that answers nil) until they move off it')


def surface_alone(addon_dir, res):
    name = os.path.basename(os.path.normpath(addon_dir))
    globs = sorted({u['glob'] for u in res['uses'] if u['provider'] == name})
    if not globs:
        return {}
    lua, game, names = boot([addon_dir])
    out = {'__values': {}}
    get = lua.eval('function(G, g, m) local t = rawget(G, g); if type(t) == "table" and not rawget(t, "__kind") then return tonumber(t[m]) end end')
    for u in res['uses']:
        if u['provider'] == name and 'min' in u:
            v = get(game.G, u['glob'], u['member'])
            if v is not None:
                out['__values'][f"{u['glob']}.{u['member']}"] = v
    for g in globs:
        s = game.Surface(g)
        out[g] = {str(k): str(v) for k, v in s.items()} if s is not None else None
        if s is not None and is_frame(lua, game, g):
            out[g] = {'__frame': 'yes'}
    return out


def check(addon_dir, rep, set_dir=None, svs=(), player=None):
    """gate.py's entry: alone, older, provider side; together when a set is given."""
    import fight as FI
    name = os.path.basename(os.path.normpath(addon_dir))
    if not is_ours(name):
        return
    res = load_contracts()
    if set_dir:   # the set's own contracts are newer than the file's
        fresh = CT.scan(set_dir)
        others = [u for u in fresh['uses'] if u['caller'] != name]
        mine = CT.scan_one(addon_dir, set(fresh['addons']) | set(OURS))
        res = dict(res, uses=others + mine)
    else:
        mine = CT.scan_one(addon_dir, set(res['addons']) | set(OURS))
        res = dict(res, uses=[u for u in res['uses'] if u['caller'] != name] + mine)
    alone(addon_dir, rep, res, svs, player)
    older(addon_dir, rep, res, svs, player, set_dir)
    provider_side(addon_dir, rep, res, surface_alone(addon_dir, res))
    # one addon opening another with its chat command
    folders = {n: d for n, d in (CT.addons_in(set_dir) if set_dir else {}).items() if is_ours(n) and n != name}
    calls = [c for n, d in folders.items() for c in CMD.in_folder(n, d)] if set_dir else \
        [c for c in res.get('commands', ()) if c['caller'] != name]
    CMD.check(rep, calls + CMD.in_folder(name, addon_dir), dict(folders, **{name: addon_dir}), only=name)
    if set_dir:
        # the addon under test in place of the set's copy of it
        import tempfile, shutil
        tmp = tempfile.mkdtemp(prefix='together-')
        try:
            for n, d in CT.addons_in(set_dir).items():
                if n != name:
                    os.symlink(os.path.abspath(d), os.path.join(tmp, n))
            os.symlink(os.path.abspath(addon_dir), os.path.join(tmp, name))
            full(tmp, rep, res, only=name, svs=svs, player=player)
            stop_on_map(tmp, rep, only=name, svs=svs, player=player)
            FI.check(rep, [d for n, d in CT.addons_in(tmp).items() if is_ours(n)], name, svs, player)
            from first_login import check as FL
            FL.gate(rep, tmp, name)
            from busy import check as BM
            BM.gate(rep, tmp, name)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    else:
        FI.check(rep, [addon_dir], name, svs, player)


def refresh(set_dir):
    """contracts.json from a set of the newest builds: the contracts and each partner global's members."""
    res = CT.scan(set_dir)
    from gate import Report
    r = Report('set')
    surface, calls, ver = full(set_dir, r, res)
    for g in list(surface):
        prov = provider_of(res, g)
        d = CT.addons_in(set_dir).get(prov)
        if d and surface[g] is None:
            surface[g] = surface_alone(d, res).get(g)
    lua, game, _ = boot([])
    res['surface'] = surface
    res['versions'] = ver
    res['commands'] = [c for n, d in CT.addons_in(set_dir).items() if is_ours(n) for c in CMD.in_folder(n, d)]
    for u in res['uses']:
        u.pop('code', None)
    json.dump(res, open(CONTRACTS, 'w'), indent=0, sort_keys=True)
    print(r.text())
    print(f'wrote {CONTRACTS}: {len(res["uses"])} uses, {len(surface)} partner globals')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('addon', nargs='?')
    ap.add_argument('--set')
    ap.add_argument('--all')
    ap.add_argument('--refresh')
    ap.add_argument('--contracts', help='set DIR: load it whole, fail on a member a caller uses that its partner lacks')
    ap.add_argument('--known', help='JSON list of "Caller>glob.member" breaks already sent to their owners')
    ap.add_argument('--mutations', help='set DIR: write one mutrun change per contract (to --out)')
    ap.add_argument('--out')
    ap.add_argument('--stop-on-map', help='set DIR: the Guide\'s step on the Map (Guide+Map+Travel, Guide+Map, Map alone)')
    ap.add_argument('--sv', action='append', default=[])
    ap.add_argument('--player')
    a = ap.parse_args()
    from gate import Report
    if a.refresh:
        refresh(a.refresh)
        return 0
    known = json.load(open(a.known)) if a.known else []
    if a.contracts:
        bad = contracts_check(a.contracts, known)
        for (c, g, m), locs in sorted(bad.items()):
            print(f'FAIL contract: {c} ' + (f'needs {g}.{m}' if '>=' in m else f'uses {g}.{m}, not in its partner')
              + f' ({", ".join(locs[:2])})')
        print(f'contracts: {len(bad)} broken' + (f' (besides {len(known)} known)' if known else ''))
        return 1 if bad else 0
    if a.stop_on_map:
        r = Report('stop on map')
        stop_on_map(a.stop_on_map, r, svs=a.sv, player=a.player)
        print(r.text())
        return 1 if r.errors else 0
    if a.mutations:
        test = f'python3 {os.path.abspath(__file__)} --contracts . ' + (f'--known {os.path.abspath(a.known)}' if a.known else '')
        muts, none = mutations(a.mutations, test.strip())
        st = f'python3 {os.path.abspath(__file__)} --stop-on-map . ' + (f'--player {os.path.abspath(a.player)}' if a.player else '')
        m2, n2 = stop_mutations(a.mutations, st.strip())
        muts, none = muts + m2, none + n2
        json.dump(muts, open(a.out, 'w'), indent=1)
        print(f'{len(muts)} changes, one per contract, written to {a.out}' + (f'; no place found for {", ".join(none)}' if none else ''))
        return 0
    if a.all:
        bad = 0
        for n, d in CT.addons_in(a.all).items():
            if not is_ours(n):
                continue
            r = Report(n)
            t0 = time.time()
            check(d, r, set_dir=a.all)
            print(r.text())
            print(f'  ({time.time() - t0:.0f} s)')
            bad += bool(r.errors)
        return 1 if bad else 0
    r = Report(os.path.basename(os.path.normpath(a.addon)))
    check(a.addon, r, set_dir=a.set, svs=a.sv, player=a.player)
    print(r.text())
    return 1 if r.errors else 0


if __name__ == '__main__':
    sys.exit(main())
