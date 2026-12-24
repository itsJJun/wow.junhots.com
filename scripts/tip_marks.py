"""The game's own marks in item tooltips (23 Dec): 51 set boxes said "|cnEPIC_PURPLE_COLOR:Slippers of the Five Thunders|r" and 55 items
a second "Sell Price: 2|TInterface\\MoneyFrame\\UI-GoldIcon:0:0:2:0|t". Colour marks go, the words stay; the sell price is the page's own line.

  python3 scripts/tip_marks.py [--check]      # public/item/data/i*.json; db_pages.py calls clean() on a rebuild"""
import glob, json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
plain = lambda t: re.sub(r'  +', ' ', re.sub(r'\|c(?:n\w+:|[0-9a-fA-F]{8})|\|r', '', t)) if isinstance(t, str) and '|' in t else t


def clean(tt):
    return [[plain(t) for t in l] for l in tt if not str(l[0]).startswith('Sell Price')]


def main(write):
    bad = []
    for f in sorted(glob.glob(os.path.join(REPO, 'public/item/data/i[0-9][0-9].json'))):
        d = json.load(open(f, encoding='utf-8')); n = len(bad)
        for x in d.values():
            c = clean(x.get('tt') or [])
            if c != (x.get('tt') or []): bad.append(x['n']); x['tt'] = c
            if '|' in json.dumps(c): print('a mark this script does not know:', x['n'], json.dumps(c)[:200]); bad.append(x['n'])
        if write and len(bad) > n: json.dump(d, open(f, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    return bad


if __name__ == '__main__':
    check = '--check' in sys.argv; bad = main(not check); print(len(bad), 'tooltips with the game\'s own marks' + ('' if check else ' cleaned'), '; '.join(bad[:4]))
    if check and bad: sys.exit(1)
