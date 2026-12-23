#!/usr/bin/env python3
"""One of our addons that opens another through its chat command (board 23 Dec): jj Tweaks' page of links runs
"/jmap settings" and so on. The other addon must know the word. Until jj Map 0.2.82 it did not: its help text went to
the chat as well, and no check saw it, since a chat command is no member of a shared table (contracts.py).

  in_folder(caller, folder)   every such call in one addon's code: SlashCmdList.JUNHOTSMAP("settings"), and
                              SlashCmdList[x]("settings") with the commands named in the same file.
  check(...)                  each command run in the stand-in, its addon alone. An error when the command is gone, when
                              it runs into a Lua error, when it answers just as it does a word nobody knows, when a
                              settings word prints to the chat, or when nothing happens at all.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fingerprint as FP  # noqa: E402
import contracts as CT  # noqa: E402

KEY = r'(?:JUNHOTS[A-Z]*|GEARSNAPSHOT)'
DIRECT = re.compile(r'SlashCmdList\s*(?:\.\s*(' + KEY + r')|\[\s*"(' + KEY + r')"\s*\])\s*\(\s*"([^"\n]*)"')
BY_NAME = re.compile(r'SlashCmdList\s*\[\s*[A-Za-z_][^"\n]*?\]\s*\(\s*"([^"\n]*)"')
SETTINGS = ('settings', 'options', 'config')
NOBODY = 'zzqxw'


def own_keys(folder):
    return {k for p in CT.lua_files(folder) for k in re.findall(r'\bSLASH_(' + KEY + r')1\b', FP.read(p))}


def in_folder(caller, folder):
    """[{caller, key, word, file, line}] the chat commands of other addons this addon's code runs."""
    mine, out, seen = own_keys(folder), [], set()
    for path in CT.lua_files(folder):
        src = FP.read(path)
        code = CT.blank(src).split('\n')   # (comments gone: a line that only talks about it is no call)
        rel = caller + '/' + os.path.relpath(path, folder).replace('\\', '/')
        for i, raw in enumerate(src.split('\n')):
            if 'SlashCmdList' not in (code[i] if i < len(code) else ''):
                continue
            got = [(a or b, w) for a, b, w in DIRECT.findall(raw)]
            for w in BY_NAME.findall(raw):
                got += [(k, w) for k in sorted(set(re.findall(r'"(' + KEY + r')"', src)))]
            for k, w in got:
                if k not in mine and (k, w, rel) not in seen:
                    seen.add((k, w, rel))
                    out.append(dict(caller=caller, key=k, word=w, file=rel, line=i + 1))
    return out


# what goes to the chat, and the game's Options opened at a page (both before any of our files keeps its own copy)
PRE = r'''
local GAME = ...
local G = GAME.G
GAME.said, GAME.opened = {}, 0
local function say(...) local t = {} for i = 1, select("#", ...) do t[i] = tostring((select(i, ...))) end GAME.said[#GAME.said + 1] = table.concat(t, " ") end
G.print = say
G.DEFAULT_CHAT_FRAME.AddMessage = function(_, t) say(t) end
local open = G.Settings.OpenToCategory
G.Settings.OpenToCategory = function(...) GAME.opened = GAME.opened + 1; return open(...) end
'''

RUN = r'''function(GAME, key, word)
  local f = rawget(GAME.G, "SlashCmdList")[key]
  if type(f) ~= "function" then return nil end
  GAME.said, GAME.opened = {}, 0
  local look, e = GAME.Look(), #GAME.errors
  GAME.Run("command " .. key .. " " .. word, f, word)
  GAME.Timers(0.3)
  local did = GAME.Look() ~= look
  -- (an answer worked out over some seconds, jj Travel's nearest repairer: by then a clock may have changed the look too,
  -- so only words or a page count)
  for _ = 1, 10 do
    if did or GAME.opened > 0 or #GAME.said > 0 or #GAME.errors > e then break end
    GAME.Timers(1)
  end
  local err = GAME.errors[e + 1]
  return true, table.concat(GAME.said, "\n"), did or GAME.opened > 0, err and tostring(err.err) or nil
end'''


def ask(folder, key, word):
    """What the addon in `folder`, alone and logged in, does with the word: None (no such command), or
    (what it prints, does anything open or change, the Lua error or None)."""
    import together as TG
    lua, game, _ = TG.boot([folder], pre=PRE)
    got = lua.eval(RUN)(game, key, word)
    return None if not got else tuple(got[1:]) + (None,) * (4 - len(got))


def check(rep, calls, folders, only=None):
    """calls: in_folder()'s of every caller. folders: {addon: folder} that can be asked. only: report just what this
    addon calls or answers."""
    keys = {k: (n, d) for n, d in folders.items() for k in own_keys(d)}
    todo = {}
    for c in calls:
        todo.setdefault((c['key'], c['word']), []).append(c)
    n = 0
    for (key, word), who in sorted(todo.items()):
        name, folder = keys.get(key, (None, None))
        names = sorted({c['caller'] for c in who})
        if not folder or (only and only != name and only not in names):
            continue
        n += 1
        at = f'{", ".join(names)} ({who[0]["file"]}:{who[0]["line"]}) opens {name} with its chat command "{word}"'
        got = ask(folder, key, word)
        if not got:
            rep.err(f'commands: {at}, and {name} has no such command ({key})')
            continue
        said, did, err = got
        if err:
            rep.err(f'commands: {at}: {err.splitlines()[0]}')
        elif said and word in SETTINGS:
            rep.err(f'commands: {at}, and that prints to the chat ("{said.splitlines()[0][:80]}"): open the settings and say nothing')
        elif said and (ask(folder, key, NOBODY) or ('',))[0] == said:
            rep.err(f'commands: {at}, and {name} answers as to a word it does not know ("{said.splitlines()[0][:80]}")')
        elif not said and not did:
            rep.err(f'commands: {at}, and nothing happens: {name} does not know the word')
    if n:
        rep.note(f'commands: {n} chat commands our addons open each other with, each one tried')
