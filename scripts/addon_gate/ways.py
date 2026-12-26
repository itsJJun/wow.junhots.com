"""Ways across the sea when two of jj Travel's jobs want the same land at once (26 Dec, jj Travel 1.12.81: the login's own job and a plan both
built it, the second time over the first; the links of its flight masters, boats and lifts went to the copy that was thrown away, and until the
next /reload no way used one of them. Two of four logins with real saves; no error, and every other check passed).
jj Travel alone: log in on one land, then in the same frame set a goal on the other and ask for a way there. Then ask for the way there and
back. RULE: each is answered, and each has a leg that is not on foot (between the lands only a ship, a zeppelin or a portal goes)."""
import os

SPOTS = (   # name, zone, its map, x, y, then the game's own place: continent, x, y
    ('Brill', 'Tirisfal Glades', 1420, 0.61, 0.52, 0, 2256, 294),
    ('Razor Hill', 'Durotar', 1411, 0.521, 0.434, 1, -4.2, -4752.1))
# (0.03 ms on the stopwatch each time it is read: the work is cut into as many slices as in the game, and the same ones at every run)
PRE = '''local GAME = ...
GAME.spot = { name = "%s", zone = "%s", map = %d, x = %g, y = %g, inst = %d, wx = %g, wy = %g }
local ms = 0
GAME.G.debugprofilestop = function() ms = ms + 0.03; return ms end
GAME.WAYS = {}'''
ASK = '''function(GAME, k, c1, x1, y1, c2, x2, y2)
  return GAME.G.JunhotsTravel.RouteAsync(c1, x1, y1, c2, x2, y2, function(r)
    local o, ride = {}, false
    for i, h in ipairs(r and r.hops or {}) do o[i] = tostring(h.kind); ride = ride or h.kind ~= "walk" end
    GAME.WAYS[k] = { ride = ride, text = r and table.concat(o, ", ") or "no way" }
  end)
end'''


def check(d, rep, spots=SPOTS):
    if os.path.basename(os.path.normpath(d)) != 'JunhotsTravel':
        return
    import together as TG
    for here in spots:
        there = next(s for s in SPOTS if s is not here)
        lua, game, _ = TG.boot([d], pre=PRE % here)
        if not lua.eval('function(GAME) local T = rawget(GAME.G, "JunhotsTravel"); return type(T) == "table" and type(T.RouteAsync) == "function" and type(T.SetGoal) == "function" end')(game):
            return rep.err('ways: JunhotsTravel.RouteAsync or SetGoal is gone')
        game.tick, game.worldBudget = 1 / 60, 1e9   # (how long a step takes is the load test's)
        ask = lua.eval(ASK)

        def way(k, a, b, sec):
            ask(game, k, *a[5:], *b[5:])
            for _ in range(sec * 2):
                if game.WAYS[k]:
                    break
                game.Timers(0.5)
            return game.WAYS[k]
        lua.eval('function(GAME, c, x, y) GAME.G.JunhotsTravel.SetGoal(c, x, y, "Gate", { panel = false }) end')(game, *there[5:])
        way('first', here, there, 30)
        for k, a, b in (('there', here, there), ('back', there, here)):
            w, say = way(k, a, b, 30), f'ways: logged in at {here[0]}, from {a[0]} to {b[0]}'
            if not w:
                rep.err(f'{say}: no answer in 30 s')
            elif not w.ride:
                rep.err(f'{say}: "{w.text}", no ship or zeppelin. A land built twice at once loses the links of its flight masters, boats and lifts: '
                        'whoever comes second takes the one that is there')
        for _, first, _ in TG.errors_of(game):
            rep.err(f'ways: {first}')
