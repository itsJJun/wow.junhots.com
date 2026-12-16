#!/usr/bin/env python3
"""Rebuild forever_events.txt: every event WoW Forever's own client knows (16 Dec: Junhots Gear 0.2.26's Crafting page
asked for LEARNED_SPELL_IN_TAB, which Forever's client no longer has (removed in 12.0): the error stopped the window's
build and Best gear, Crafting, Quests and Dungeon Set 2 opened blank).

The list comes from the game itself: Resources/Events.lua of the "forever" branch of
github.com/Ketho/BlizzardInterfaceResources (dumped in game from the client's API documentation), or the client's own
Blizzard_APIDocumentationGenerated folder (each event's LiteralName). Only the names are kept.

  python3 events_extract.py <Events.lua | Blizzard_APIDocumentationGenerated folder> [build] > forever_events.txt

gone_events.txt: events other clients have that Forever's lacks (the gate fails these wherever they are named, so a list
that also holds layout words or GlobalStrings is never misread). Built from the same repo's classic_era, classic and live
branches, plus events checked by hand as removed before this client (KNOWN_GONE):

  python3 events_extract.py --gone forever_events.txt <other Events.lua>... > gone_events.txt
"""
import glob, os, re, sys


def names(path):
    if os.path.isdir(path):
        out = set()
        for f in glob.glob(os.path.join(path, '*.lua')):
            out |= set(re.findall(r'LiteralName\s*=\s*"([A-Z][A-Z0-9_]+)"', open(f, encoding='utf-8', errors='replace').read()))
        return out
    return set(re.findall(r'"([A-Z][A-Z0-9_]+)"', open(path, encoding='utf-8', errors='replace').read()))


KNOWN_GONE = {'LEARNED_SPELL_IN_TAB',            # removed in 12.0 (now LEARNED_SPELL_IN_SKILL_LINE)
              'PLAYERREAGENTBANKSLOTS_CHANGED'}  # the reagent bank went in 11.2 (PLAYERBANKSLOTS_CHANGED)


def main():
    if sys.argv[1] == '--gone':
        have = {ln.strip() for ln in open(sys.argv[2]) if ln.strip() and not ln.startswith('#')}
        other = set().union(*(names(p) for p in sys.argv[3:]))
        gone = sorted((other | KNOWN_GONE) - have)
        print(f'# Events other WoW clients have that WoW Forever\'s lacks ({len(gone)}). Rebuild: events_extract.py --gone')
        for n in gone:
            print(n)
        return
    found = names(sys.argv[1])
    build = sys.argv[2] if len(sys.argv) > 2 else '?'
    print(f'# Events WoW Forever\'s client knows (build {build}, {len(found)} events). Rebuild: events_extract.py')
    for n in sorted(found):
        print(n)


if __name__ == '__main__':
    main()
