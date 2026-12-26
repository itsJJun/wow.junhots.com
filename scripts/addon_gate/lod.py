"""Folders the game reads on demand ("## LoadOnDemand: 1", jj Travel's walking maps since 1.12.81): never read at login, only when an addon
calls C_AddOns.LoadAddOn("name"). The stand-in answers that call from the folders beside the addons under test, as the game does: true, or
false and why. Everything else a gate test does with a list of folders leaves them out."""
import os, re
import fingerprint as FP


def _toc(folder):
    n = os.path.basename(os.path.normpath(folder)).lower() + '.toc'
    return next((os.path.join(folder, f) for f in os.listdir(folder) if f.lower() == n), None) if os.path.isdir(folder) else None


def on_demand(folder):
    t = _toc(folder)
    return bool(t and re.search(r'^##\s*LoadOnDemand:\s*1', FP.read(t), re.M | re.I))


def needs(folder):
    """The addons a folder asks for (## Dependencies)."""
    m = re.search(r'^##\s*(?:Dependencies|RequiredDeps):\s*(.+)', FP.read(_toc(folder)), re.M | re.I)
    return [x.strip() for x in m[1].split(',') if x.strip()] if m else []


def split(dirs):
    """(the folders read at login, {name: folder} of those read on demand: the ones in the list and the ones beside an addon in it that belong to it)"""
    main, demand = [d for d in dirs if not on_demand(d)], {}
    names = {os.path.basename(os.path.normpath(d)) for d in main}
    for d in dirs:
        if on_demand(d):
            demand[os.path.basename(os.path.normpath(d))] = d
    for d in main:   # (a set of links: the ones beside the real folder win, they came with it)
        own = {}
        for at in dict.fromkeys((os.path.dirname(os.path.realpath(d)), os.path.dirname(os.path.abspath(d)))):
            for n in sorted(os.listdir(at)):
                p = os.path.join(at, n)
                if n not in own and n not in names and n.startswith(os.path.basename(os.path.normpath(d)) + '_') and on_demand(p) and set(needs(p)) & names:
                    own[n] = p
        demand.update(own)
    return main, demand


def serve(lua, game, demand):
    """C_AddOns.LoadAddOn in the stand-in: reads a folder once and fires ADDON_LOADED. game.read: { name, ms, fight, screen (behind a loading screen) } of each,
    a read in a fight is one of game.errors too,
    game.readMs: all of them together."""
    info = lua.table()
    for n, d in demand.items():
        files, meta = FP.toc_files(d, _toc(d))
        files = [p for p in files if p.lower().endswith('.lua')]
        info[n] = lua.table_from({'version': meta.get('Version', ''), 'title': meta.get('Title', n), 'needs': lua.table_from(needs(d)), 'paths': lua.table_from(files),
                                  'names': lua.table_from(['Interface/AddOns/' + n + '/' + os.path.relpath(p, d).replace('\\', '/') for p in files])})
    # (the Python side only hands over a file's text: an addon may ask from inside a coroutine, where nothing of Lua's may be touched from here)
    lua.eval('''function(GAME, info, text)
      GAME.read = {}
      local C = GAME.G.C_AddOns
      local ex = C.DoesAddOnExist
      C.IsAddOnLoadOnDemand = function(n) return info[n] ~= nil end
      C.DoesAddOnExist = function(n) return info[n] ~= nil or ex(n) end
      C.LoadAddOn = function(n)
        if GAME.loaded[n] then return true end
        local a = info[n]
        if not a then return false, "MISSING" end
        for _, x in ipairs(a.needs) do if not GAME.loaded[x] then return false, "DEP_MISSING" end end
        GAME.meta[n] = { Version = a.version, Title = a.title }
        local was, ns, t, ev = GAME.current, {}, os.clock(), GAME.firing
        for i, p in ipairs(a.paths) do
          local name = a.names[i]
          local f, err = loadstring(text(p), "@" .. name)
          if f then
            setfenv(f, GAME.Env(n)); GAME.current = n
            local ok, e = xpcall(function() return f(n, ns) end, debug.traceback)
            if not ok then err = e end
          end
          if err then GAME.errors[#GAME.errors + 1] = { what = "load " .. name, err = tostring(err) } end
        end
        GAME.loaded[n] = true
        local ms = (os.clock() - t) * 1000
        -- (ADDON_LOADED comes while you play too, for the game's own windows and for this very folder: a loading screen only before PLAYER_LOGIN)
        local screen = ev == "PLAYER_LOGIN" or ev == "PLAYER_ENTERING_WORLD" or ev == "ADDON_LOADED" and not GAME.loggedIn or nil
        local fight = not screen and GAME.G.InCombatLockdown() == true or nil
        GAME.read[#GAME.read + 1] = { name = n, ms = ms, fight = fight, screen = screen }
        -- (an error, so that every kind of play that has a fight in it fails on it, whatever it reports)
        if fight then GAME.errors[#GAME.errors + 1] = { what = "read " .. n, err = ("%s was read in a fight (%.0f ms in one step): wait for PLAYER_REGEN_ENABLED"):format(n, ms) } end
        GAME.readMs = (GAME.readMs or 0) + ms
        GAME.Fire("ADDON_LOADED", n)
        GAME.current = was
        return true
      end
    end''')(game, info, lambda p: FP.read(p))
