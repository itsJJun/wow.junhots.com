#!/usr/bin/env python3
"""Twins for effects.py: every item with an effect a second time in the engine's item files, id + 9,000,000, same numbers, no effect.

The engine ties a proc, a chance on hit or a Use to the item's id, and Forever's own ones to the row's item_effects: a copy under
another id without that field is the same item with nothing on it. Run it in a second copy of the engine, then build that one:
  python3 twins.py <engine copy>;  cargo build --release ...  (README "What an effect is worth")
Then swap in twins only for measuring effects: the normal engine stays as it is."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); TWIN = 9000000
FILES = ('items', 'forever-live-items', 'forever-client-items')


def main(eng):
    ids = set(json.load(open(os.path.join(os.path.dirname(HERE), 'data/effect_items.json'))))
    for f in FILES:
        p = os.path.join(eng, 'data', f + '.jsonl')
        rows = [l for l in open(p, encoding='utf-8').read().split('\n') if l.strip() and json.loads(l)['id'] < TWIN]
        tw = []
        for l in rows:
            r = json.loads(l)
            if r['id'] in ids: r['id'] += TWIN; r.pop('item_effects', None); tw.append(json.dumps(r, separators=(',', ':'), ensure_ascii=False))
        open(p, 'w', encoding='utf-8').write('\n'.join(rows + tw) + '\n'); print(f, len(tw), 'twins')


if __name__ == '__main__': main(sys.argv[1])
