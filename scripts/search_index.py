#!/usr/bin/env python3
"""Site search (4 Dec): the small list /assets/search.js needs besides the side menu and the quest index.

  public/data/search.json   {"d": [[dungeon name, its /dungeons/#slug, lowest level, highest level], ...]}

Quests and zones come from /quest/data/index.json (scripts/quest_pages.py), tools from each page's own side menu.
Run after the Dungeons data changes: python3 scripts/search_index.py   (check-site.cjs fails when this file is stale)
"""
import json, os

PUB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')


def main():
    d = json.load(open(os.path.join(PUB, 'dungeons', 'data', 'dungeons.json')))['d']
    out = {'d': [[x['n'], x['s'], x['lv'][0], x['lv'][1]] for x in d]}
    json.dump(out, open(os.path.join(PUB, 'data', 'search.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print('search.json: %d dungeons' % len(out['d']))


if __name__ == '__main__':
    main()
