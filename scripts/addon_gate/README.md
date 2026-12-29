# Addon release gate

Jun, 5 Dec: "can we have a quality check with every update, and is it compatible with other addons?"
The same day a slow Guide login made the game stop every addon's scripts, and NPC turn-ins did nothing.

**Rule for every thread that ships a Junhots addon (Guide, Travel, Market, Gear, Pets, Gear Snapshot, Auction Log,
Jun-only dev tools):** no zip is installed on Jun's PC or committed to `public/downloads/` until all three steps pass.

## 1. Gate (automatic, about 10 s)

```
pip install lupa            # once; also: apt-get install -y luajit (for the global-write scan)
python3 scripts/addon_gate/gate.py path/to/MyAddon.zip --json gate-result.json
```

Before a release, also give it the newest build of every other Junhots addon (one folder each, e.g. unzipped into one folder): `--set path/to/newest-set`. That adds the together test and the "older partner, one member short" runs (about 30 s more). CI has no set: it runs alone and older only.

Exit code 0 = pass. It checks, against Jun's other enabled addons (`thirdparty.json`) and our own:

| Check | Error when |
|---|---|
| Clashes | a global, named frame, slash command, saved variable or key binding another addon also uses |
| WoW Forever rules | a refused event (combat log, boss emotes, most `UNIT_*`), `CombatLogGetCurrentEventInfo`, protected calls, `ReloadUI()`, hiding `UIParent`, an API Forever lacks (`known_missing.json`, e.g. bare `GetItemInfo`) |
| Sliced calls only | another addon references `JunhotsTravel.Route` (seconds per call, froze the game 27-33 s at Camp Mojache, 5 Dec): use `JunhotsTravel.RouteAsync` (`SLICED_ONLY` in gate.py) |
| Folders read on demand (26 Dec) | a `## LoadOnDemand: 1` folder beside an addon that needs it (`lod.py`): never read at login, only when the addon calls `C_AddOns.LoadAddOn`; any static fault or Lua error in it, another version than the main folder, a read in a fight, one read over 250 ms behind a loading screen or 200 ms while you play |
| Ways after login (26 Dec) | jj Travel alone (`ways.py`): a goal and a question for the same land in one frame, then a way across the sea there and back: no answer, or one all on foot |
| Load test | any Lua error while the files load or in `ADDON_LOADED` / `PLAYER_LOGIN` / `PLAYER_ENTERING_WORLD` / first timers in a stand-in game (LuaJIT); any single run over 250 ms; objects over 80% of Forever's per-addon caps |
| In-world test | after login the player walks real quest hubs and flight masters (Camp Mojache, Kargath, Orgrimmar, Crossroads, Thunder Bluff, Tarren Mill) through arrive / target / gossip / quest / loot / merchant / flight-map events and 3 s of timers + OnUpdate at each: any single run over **50 ms** fails, with the code it spent the time in; a run that never ends is stopped after 3 s and fails (Jun 5 Dec: Guide froze 27-33 s at Camp Mojache) |
| Blocked clicks | the game's windows our addons dock to (spellbook, class trainer, merchant with a demon trainer's grimoires, auction house, quest, gossip, professions, world map) are built with their real buttons (tabs, close, search, accept, page arrows, contents). Each is opened, our buttons on it pressed, and each of its tabs clicked. Fails: (A) a game button under a mouse-taking frame of ours that sits above it; (B) a game tab click that leaves our frame over the window, so the tab seems to do nothing (Jun 5 Dec, spellbook tabs under Pets' "Spells to learn"); (C) a frame of ours at alpha 0 that still takes the mouse, or a game window we made invisible (`SetAlpha(0)`) whose buttons nothing of ours covers. Covering on purpose (rule A only): `-- gate-allow-cover: PlayerSpellsFrame.Pages <why, at least two words>` anywhere in the addon (a prefix: `PlayerSpellsFrame` allows the whole window). B and C can never be allowed: Jun's spellbook-tab case stays a failure whatever the addon says (`spellbook_tabs_allowed` test). Sizes are in `clicks.py` |
| Anchor mix | a frame or texture pinned by an edge (TOP/BOTTOM, LEFT/RIGHT corner) and a middle point on the same axis, or two same-edge anchors pointing at different places: the game takes its size from the anchors, not SetHeight/SetWidth (Gear 0.2.5: dividers through text, a box over half a window that caught clicks). Checked twice: in the stand-in at every step (after login, in each game window, after each slash command and button press of the addon) and in the code (each SetPoint against the same object's next ones, if/else aware, closures included: JunhotsKit K.Glint). The run check cannot be allowed; a code line that is fine through its branches takes `-- gate: ok <why>` |
| Stack price | a stack count (`×N`) shown in a function that also shows a price, with nothing there saying "each" or "total" (Market 0.9.47 Bags full: "Shed Lizard Skin ×2  vendor 4s 4c", Jun: "if it's x2 it should say how much total"). A list whose column titles say it takes `-- gate: ok <why>` |
| Hides behind another addon | `if <other addon> loaded then return`: our own feature steps aside for a third-party addon whose data can be gone (Market's disenchant value stepped aside for Disenchantry, whose value needs Auctionator: with Auctionator off, "No data" and nothing from us). `if not loaded then return` (only when the other is missing) is fine |
| Kit version | the addon bundles a JunhotsKit older than `kit_minor.json` (raise it with each kit release; on a machine with the project files the canonical kit's MINOR sets the bar, a json number that differs warns, and the regression suite fails until they match). A bundled copy with the canonical number but other text warns (copies with one number are one kit in game: never edit a bundled copy) |
| jjWoW rename | (21 Dec, Jun approved) a Lua string that still shows "Junhots " plus a capital word (chat prefix, Options name, tooltip, help, locale text, a mention of our other addons), or a .toc whose Title/Notes still say Junhots or that lacks `## Category: jjWoW`. A jjWoW .toc Title must colour "jj" with the one logo accent (the kit's `K.JJ`, read from the canonical kit; `rename.ACCENT_FALLBACK` for CI must equal it; 4fa8e2 since Jun picked the final logo 22 Dec; a warning while addons catch up, `ACCENT_STRICT` turns it into an error). Names with no space stay (frame globals, paths, SavedVariables, API tables, IsAddOnLoaded names); comments are skipped; dev-only addons (JunhotsProbe, JunhotsSpots, !JunhotsLagCheck) too. A warning until the addon ships its rename (its .toc has the jjWoW category, or it is in `rename_done.json`), then it fails. Keep one on purpose: `-- gate: ok <why>` (rename.py; rules /mnt/project-files/rename-jjwow/BRIEF.md) |
| Old globals (cvar only) | the code uses one of the 223 globals WoW Forever defines only when the cvar `loadDeprecationFallbacks` is on (off by default; `deprecated_globals.txt`): with it off the call is nil, so the feature silently does nothing, guarded or not (Travel 1.12.52 banners via `RaidNotice_AddMessage` never showed). Allowed only as the fallback after the current call: `(ChatFrameUtil and ChatFrameUtil.InsertLink) or ChatEdit_InsertLink`, `elseif RaidNotice_AddMessage then`. The stand-in treats these names as missing too (C_SpellBook.IsSpellKnown is the current call). Rebuild the list with `deprecated_extract.py` (top-level and indented definitions) |
| Saved data | options and resets must never wipe saved data (Map 0.2.10: a setting key was also the pins table; Guide 0.3.98: "Reset to defaults" listed the tracker's saved spot). In the stand-in the player moves every window of the addon, then every check box, choice and right-click menu option is turned and turned back and every reset button pressed ("Are you sure?" accepted); the saved tables are counted around each press and any table that goes or shrinks fails, naming the control (saveddata.py). Settings tables (opt/setting/config/pref/default in the name) and plain values at the top level may change. Saved window spots are data. Meant: `-- gate-allow-wipe: <table> <why>`. Run with `--sv` to guard real saved data |
| Stale source (warning) | gating a source folder when a newer build of the same addon sits next to it (another .toc or a zip up to 3 folders under the area folder, the parent of `src/`): Map's `src/` stayed 0.2.4 with the old kit after 0.2.8 shipped from `work/`. Gate the newest build and copy it back into the source folder |
| Font glyphs | board 21 Dec (Market: the ruRU Friz has no "·"): `glyphs.py`. Every letter and sign shown must be in the font that draws it, in enUS, ruRU, koKR, zhCN, zhTW and each other language the addon has lines for. The game's own font map (each font object's file per alphabet, STANDARD_TEXT_FONT per language, from Blizzard_Fonts_Shared) and each game font's characters are in `glyphs.json` (never the fonts). Live: the addon runs in the stand-in in each language and every SetText, button text, tooltip and chat line is checked against its font file (bundled fonts read from the addon); a SetFont to a file nobody has fails too. Code: each string past ASCII must fit the tooltip font (tooltip lines), the chat font (print), or one of the addon's fonts; a translation file only for its language; gsub/match patterns, other languages' words and lines that pick by language are left out. Rebuild: `glyphs.py --fetch DIR` then `glyphs.py --build DIR DIR/game` |
| Saved data at logout | board 22 Dec (Gear 0.2.55: a real logout emptied the 17 saved gear links; Market's gold log got a 0): `logout.py`. At a real logout the game stops answering some calls (seen: worn gear, gold); a /reload hides it. A stand-in character with everything fills the save (plus a made-up save of some weeks in `saves/<Addon>.lua`), then gear, bags, gold, experience, professions, spells, talents, quest log and finished quests go silent at logout, and for 3 s after a login, a /reload and a loading screen. A saved value that is gone or emptied fails. The other way round, gear taken off, a dropped profession, sold items, gold spent and quests that left the log must leave the save by the next login. Warnings: lost only when one kind of answer is missing, lost only if the player leaves within the 3 s, or turned wrong. Where an addon keeps something only in a state the usual stand-in is never in, `saves/<Addon>.player.lua` is a second character and all of it runs once more as them (jj Guide 0.3.160: the kept step moved back while the quest log read empty; only a character below 60 with the route's quests in the log shows it). Meant: `-- gate-allow-silent: <saved path or its end> <why>`; `-- gate-allow-wrong: ...` for a value that may be off for a moment because every save writes it new, but may never be lost. Alone: `logout.py ADDON_DIR [--sv FILE] [--player FILE] --verbose` |
| Together and alone | board 21 Dec: every Junhots addon works with no partner, with an older partner, and with all of them. `contracts.py` finds each place one addon reads another's global (API tables, saved variables, frames; local aliases too; contracts.json keeps them). In the stand-in (`together.py`): **alone** (no other Junhots addon; its slash commands, then its buttons with each game window open: a button whose label or hover names a missing partner, or that reads one and changes nothing while its hover offers a click, fails), **older** (each partner global bare, then answering nothing (a warning), then with `--set` the real partner one member short, for every member it uses), **together** (`--set DIR`: all addons at once; a member a caller uses that the partner lacks, a version it needs that the partner is below (`(tonumber(M.version) or 0) >= 5`), any Lua error, also one our addon caught itself and only told the player "something went wrong" about, Gear's Shop reaching Market's Buy list, and **the Guide's step on the Map**: with Guide + Map + Travel the Map's green step glow sits on the Guide's step and Travel's path ends there, and both follow when the step is done; with Guide + Map the glow is there and follows without Travel; a step that is no quest (buy from a vendor) has no glow, so there the Guide's own numbered pin must be on its spot, with and without Travel; with the Map alone no glow and no error. Real character: `--player`; alone run: `together.py --stop-on-map SET --player FILE`), and on the partner's own gate a member other addons call that this build dropped. List: /mnt/project-files/addon-gate/CONTRACTS.md |
| Chat commands | jj Map 0.2.81, 23 Dec: jj Tweaks' link ran "/jmap settings", a word the Map did not know, so its help text went to the chat as well. `commands.py` finds every place one addon runs another's chat command and tries it in that addon: the command is gone, a Lua error, the same answer as to a word nobody knows, a settings word that prints to the chat, or nothing happening within 10 s fails, on both addons' own gates (contracts.json keeps the calls) |
| Fights | jj Market 0.9.160, 23 Dec: its Disenchant button hangs on the item card, so in a fight the game locked the whole window, and a first look at the card during a fight made the button too late. `fight.py`: in a fight a secure button is locked, and so is every frame it sits in or is anchored to; showing, hiding, moving or sizing one is an error (the calls are the game's own list). Played at the hubs, in a dungeon with its map open, and with every command and button pressed in one long fight; the busy moments' fights count too. A note names the secure buttons that never came up: a pass says nothing about those, test them in your own sim. |
| First login | board 23 Dec: jj Pets 0.2.32's minimap button came to lie on jj Travel's; each addon alone was fine. `first_login/` (built by the jj Pets thread) plays the first minutes of a character with nothing saved, with all addons of `--set` on: an Orc, a Human, a level 20 with quests in the log, the same with Questie and TomTom, and with Guidelime (small drawn stand-ins, no code of theirs). A jj window over another window, two minimap buttons on one spot, more than two chat lines in all, or a sound, tip, question, red line or Lua error by itself fails. The game's own quest list and minimap stand where we guess, so it finds overlaps between addons, not exact spots. Alone: `first_login/check.py SET_DIR`; pictures: `SHOT=folder SCENE=orc first_login/play.py SET_DIR` (only where the game picture files are: the jj Pets thread; `paint.py`). Faults their owner knows of, each with the version it must be gone in (`?` = none set yet, `stays` = agreed): /mnt/project-files/addon-gate/tools/first-login/known.txt |
| Busy moments | board 23 Dec: at a vendor, a trainer or the auction house several of our windows and the game's own are open at once, on small screens too. `busy/` (built by the jj Pets thread) opens 28 such moments with all addons of `--set` on (auction house, trainers, vendor, mailbox, bags, character, spellbook, talents, professions, world map, a dungeon fight, also at low health) on six screens: 16:9 and 4:3 at UI scale 100%, 65% and 115%. A jj window over another window or a piece of the game's screen, off the screen, words that do not fit, two addons saying the same words or the same count, or no arrow while the Guide says how far to go fails (the Guide's title under Travel's arrow is meant). For jj Guide, jj Travel and jj Gear, the ones that lead the player, it also plays the first ten minutes of an Orc and a Human (`ten.py`: first quest, loot, death, level, reward, trainer, vendor) and the second evening of a level 60 with every quest done (`evening.py`, saved data of the evening before loaded): a window that came up at your death and stays, the arrow pointing away from the Guide's first line, or advice that contradicts itself fails too. `blizzard.lua` holds the sizes and places of the game's windows (facts from its files, no code of theirs; `approx` = a guess), `letter_widths.json` how wide its letters are. Alone: `busy/check.py SET_DIR [walk ...]` (about 45 s for all five walks, 10 s for `busy`). Known faults, as above, also `stays on 4:3, 1080p at 115%` for some screens only: /mnt/project-files/addon-gate/tools/busy/known.txt Since kit 21 (one window size for every jj window, 80 to 130%) the level 20 moments are also played with every window at 130%, on 1080p and 4:3. On 24 Dec jj Travel's and jj Guide's settings turned out higher than a 1080p screen at UI scale 115% (668 high), so every window that a chat command or a button opens is opened there once (`busy/play.py`, OPEN), at 100% and 130% and in German and Russian: one that does not fit fails as `big`. There each window of the kit is also opened again while it still opens, closed and opened at once, and resized meanwhile: kit 21 let it come to rest a few px lower each time (`wanders`; kit 22 mends it). Keep a window at 620 high or less and scroll inside. The first eight seconds are played at 60 frames a second (26 Dec): work cut into slices of a few ms needs the game's frames, or its result comes long after them. The answers are kept for a day by what is in the addons, the gate and the quest file (`jj-busy-cache` in the temp folder; `JUNHOTS_BUSY_CACHE=` switches it off), so three gates over the same set play it once |
| Zoomed in far | Jun's save 24 Dec, jj Map 0.2.88: scrolled far in, the wide view laid its 8 px strokes over the whole continent, and the game refused so many repeats ("TexCoord out of range"); the Map caught it itself, ten times. The stand-in refuses a picture repeated more than 600 times (our guess, a 4K screen of such strokes is 480; the game's own limit stands nowhere), the wide view is scrolled in as far as it goes, and such an error fails also when the addon catches it (`together.py`) |
| Tips | Jun's log 24 Dec, jj Guide 0.3.166: the mouse on the window's header gave a Lua error instead of its tip (`SetText(text, 1, 1, 1, true)`: true lands in alpha's place; the order is text, r, g, b, alpha, wrap). jj Gear and jj Travel had it too, all three past every check, because nothing put the mouse on things. The code is read for it, the stand-in refuses a wrong kind of value in tooltip lines, colours, sizes and alpha as the game does, and the mouse is put on everything with a tip: when the addon is opened and pressed (`anchors.py`) and at each busy moment (`busy/play.py`, HOVER) |
| Login order | jj Gear 0.2.58, 22 Dec: jj Guide asked it for upgrades at login; on a character with no save yet, Gear made its saved table only at its own login, so it broke if the Guide logged in first. The stand-in used to call addons in a random order, so the gate said so once in four runs. Now whoever asked for an event first hears it first, every run, and the full-set login (`--set`) is played a second time with the addons the other way round: an error that shows only then is a warning for the addon it is raised in. Make saved tables at ADDON_LOADED, or answer nil until then |
| Map's wide view | jj Map 0.2.70, 22 Dec: the first scroll opens the Map's own view over the game's page; the stops of jj Guide 0.3.157 and the route line of jj Travel 1.12.71 stayed on the page under it. `--stop-on-map` now opens it by a scroll in and out: the step must be marked there (the Map's glow or the Guide's number), and Travel's way must end there. An older partner beside the new Map fails: ship the partner first A step on the other continent: the character is put beside it (26 Dec; it was measured on the wrong land) |
| Names of the game's calls | Jun's play, 25 Dec: at the bank jj Market 0.9.202 gave `C_Item.GetItemMaxStackSize` an item number, the game wants a bag slot (ItemLocation) there: "Put away" stopped with an error. Two more names it used do not exist, and their guards hid it. `apinames.py`: a call in a C_ table that Forever lacks is an error even behind a guard, and so is an item number, link or name where an ItemLocation belongs; the stand-in game refuses it too. Meant: `-- gate-allow-api: C_Item.Name <why>`. After a new game build rebuild `forever_api.txt` (how: top of `apinames.py`) |
| Names nothing sets (warning) | jj Travel 1.12.90, 29 Dec: a tip said "Ready in 0 min" for 30 seconds. It asked for `ns.P`, the table is `ns.Planner`, and its guard hid that for good. `nsnames.py`: a name the addon asks its own table for and no file of it sets. A wrong name, or a leftover to take out; meant: `-- gate: ok <why>` on the line |
| Played with a full bank | the logout check plays a session with things in the bags, bank, mailbox and auction house. It heard the errors in it and told nobody; now each one fails the addon (the bank error above is one) |
| Calls that come later | `member_since.json`: a shared call and the version that brings it. With an older partner in the set its absence is a note; from that version on it is an error |
| Counted stopwatch | in the together, map and logout checks `debugprofilestop` goes on 0.01 ms each time it is read, not by real time: on a busy machine Travel planned fewer trips in the same pretended seconds and answers changed from run to run |
| Picture size (warning) | jj Map, 22 Dec: a .tga or .blp with a side that is no power of two (32 x 20). Modders' forums say the game draws it solid green; not seen on Forever, and free to avoid |
| Files | the .toc lists a file the zip does not have |

For the addons that work together, load the partner first and use the real character:

```
python3 scripts/addon_gate/gate.py JunhotsGuide.zip --with path/to/JunhotsTravel \
  --player WTF/Account/<acct>/<realm>/<char>/SavedVariables/GearSnapshot.lua \
  --sv WTF/Account/<acct>/SavedVariables/JunhotsGuide.lua --sv WTF/Account/<acct>/<realm>/<char>/SavedVariables/JunhotsGuide.lua
```

`--player` takes Gear Snapshot's per-character file (done quests, quest log, level, where they stood) so the stand-in
plays the real character's route position instead of a made-up level-40 one. The game's Lua is an interpreter, so the
stand-in runs with LuaJIT's compiler off.

Warnings (old global APIs called unguarded, Blizzard frames changed, `ShowUIPanel`) do not block, but the reviewer
must look at them. A line can be marked fine on purpose with `-- gate: ok <why>` on it or the line above; a global
the addon means to share: `-- gate-allow-global: Name <why>`.

## 2. After installing on Jun's PC: game log

Stage `Logs/General.log` from `_forever_` a few minutes after Jun's next /reload and run the gate again with it:

```
python3 scripts/addon_gate/gate.py MyAddon.zip --log /mnt/user-data/uploads/_forever_/Logs/General.log
```

Any `Lua Error` naming the addon after its install time, and any `script ran too long` or `exceeded its execution
time limit` line, is an error: fix it in the next version (and add a case to `tests/test_gate.py`, see below).

## 3. Reviewer pass

A fresh reviewer (a subagent that did not write the change) reads the diff and the gate report with
[REVIEW.md](REVIEW.md). It looks at every overlap the gate lists (quest window, map, tooltip, merchant) for what a
script cannot judge: two addons doing the same job on one screen, one undoing the other, a login that does too much.

## Every bug becomes a check

Jun's rule: "every fix we do, find every related situation so it never happens again." When Jun hits an addon bug:
1. Fix it in every addon that has the same pattern (search all of them, not only the one that broke).
2. Add a tiny addon to `tests/test_gate.py` that reproduces the class, and a gate check that fails it.
3. If it is a missing game API, add it to `known_missing.json` with where it was seen.

`python3 scripts/addon_gate/tests/test_gate.py` must stay all-pass (CI: `.github/workflows/addon-gate.yml`).

Every regression test is mutation-checked: break the line the fix touched and the test must fail. Run those checks
with `mutrun.py`, never a runner of your own that counts any error as a catch (19 Dec: a test name that did not
exist made python exit with "can't open file", the runner read that as "caught", and three Gear releases' checks
were never run). It refuses a test that does not pass on the unchanged code, a test that cannot run after the change,
and a change that is not in the file exactly once; it always puts the line back.

```
python3 scripts/addon_gate/mutrun.py --root path/to/addon-dev --test "python3 tests/x_test.py" src/X/File.lua "old" "new"
python3 scripts/addon_gate/mutrun.py --root path/to/addon-dev --list muts.json   # [{"file", "old", "new", "test"}]
```

## Refreshing thirdparty.json

`thirdparty.json` holds names only (globals, frames, slash commands, events, hooks), never third-party code. Refresh
it when Jun installs, removes or updates an addon (enabled list: `WTF/Account/<acct>/<realm>/<char>/AddOns.txt`):
1. Stage each enabled addon's `.toc`, `.xml` and code `.lua` files (skip `Libs/`, locales and big data files) from
   `_forever_/Interface/AddOns/` and our own addons the same way.
2. `python3 scripts/addon_gate/fingerprint.py <staged AddOns folder> -o thirdparty.json`
   (it skips `.bak` and `_` folders).

Last refresh: 5 Dec 2026 — DialogueUI, OpenMap, ForeverLevelingBiS, ForeverDungeonJournal, LayerSwap, Myslot,
Disenchantry, and our 9 addons.

## Files

- `gate.py` — the gate (static checks, load test, game log, report)
- `fingerprint.py` — what an addon owns and touches, from its files (uses `luajit -bl` for global writes)
- `anchors.py` — the anchor-mix check (stand-in run + code scan) and the addon explorer (slash commands, buttons)
- `saveddata.py` — options and resets must not wipe saved data (windows moved, every option/menu choice turned and back, resets pressed; saved tables counted around each press)
- `clicks.py` — the blocked-clicks check: game windows with their buttons, and rules A/B/C
- `glyphs.py`, `glyphs.json`: the font glyph check and the game's font map.
- `fight.py`: the fights; the lock itself is in `loadtest.py` (`GAME.LockedBy`), so every run of the stand-in has it. Alone: `python3 scripts/addon_gate/fight.py SET_DIR [ADDON]`.
- `logout.py`, `saves/`: the saved data check for logout and login, and made-up player saves that fill what one stand-in session does not. An addon that saves a new kind of player data gets it added to its file in `saves/`. `<Addon>.player.lua` there: a second made-up character (Gear Snapshot's form).
- `contracts.py`, `together.py`, `contracts.json` — the together and alone test; `together.py --refresh <set>` after a contract changes, `--mutations <set> --out m.json` then `mutrun.py --list m.json` (one partner member renamed per contract: 47 of 47 caught on 21 Dec)
- `mutrun.py` — the mutation check for addon tests (refuses missing or failing tests; `mutrun_*` cases in test_gate.py)
- `loadtest.py` — the stand-in game (lupa LuaJIT); also runs alone: `loadtest.py <addon> --with <other addon>`
- `memory_budget.json` — each addon's memory line (board 15 Dec, Guide 0.3.138): `loadtest.memory_check` loads the addon alone and fails the gate when it holds more than its line after its files or after login
- `known_missing.json` — game APIs proven missing on WoW Forever
- `kit_minor.json` — the oldest JunhotsKit MINOR an addon may ship
- `REVIEW.md` — reviewer checklist and prompt
- `tests/test_gate.py` — one tiny addon per bug class Jun hit
