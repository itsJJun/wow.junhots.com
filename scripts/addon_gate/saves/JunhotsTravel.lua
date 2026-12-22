-- logout.py: what a player's jj Travel save holds after some weeks (made up, not a real player's)
JunhotsTravelDB = { places = { { map = 1, x = 1600, y = -4400, name = "My bank" }, { map = 1, x = -440, y = -2600, name = "Crossroads" } }, arrow = { "CENTER", "CENTER", 40, 120 }, panelPos = { 300, 700 } }
JunhotsTravelCharDB = { known = { [23] = true, [25] = true, [22] = true, [30] = true, [77] = true }, bind = { name = "Orgrimmar", map = 1, x = 1633, y = -4439 },
  goal = { map = 1, x = -440, y = -2600, name = "Crossroads", source = "map" }, stops = { { map = 1, x = -1277, y = 124, name = "Thunder Bluff" } }, stopsDone = 1, stopsMine = true,
  mount = 11.2, flyRate = 1.1, avoid = { zeppelin = true },
  stats = { since = 1794000000, foot = 120000, mount = 340000, flights = 41, air = 9000, boat = 2, zeppelin = 6, tram = 1, lift = 12, ports = 3, hearths = 22, trips = 57, routes = { ["23>25"] = 9 } } }
