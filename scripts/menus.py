#!/usr/bin/env python3
"""The site's menus stand in every page's HTML: the side panel, and on phones the sections and the pages of the section under them.
One page is built elsewhere (/level-route/) and missed new pages (28 Dec: its phone row had two of seven). This compares all pages with
each other: what most pages of a section show is right, the rest is put right.  menus.py = write, menus.py --check = only look."""
import collections, glob, os, re, sys

PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
CUR, IND = ' aria-current="page"', '<i class="ws-tab" aria-hidden="true"></i>'
ROWS = {'sections': r'<div class="ws-tabs" [^>]*>.*?</div>', 'section': r'<div class="ws-sub" [^>]*>.*?</div></div>'}
links = lambda s: [(h, re.sub(r'<[^>]*>', '', t).strip()) for h, t in re.findall(r'<a [^>]*?href="([^"]*)"[^>]*>(.*?)</a>', s, re.S)]


def pages():
    for f in sorted(glob.glob(PUB + '/*/index.html')) + [PUB + '/index.html', PUB + '/404.html']:
        s = open(f, encoding='utf-8').read()
        if '<div class="ws-tabs"' in s:
            yield f, s


def bare(row):
    return row.replace(CUR, '').replace(IND, '')


def main(check):
    P = dict(pages()); out = []; votes = collections.defaultdict(collections.Counter)
    key = lambda kind, row: kind + ' ' + re.search(r'aria-label="([^"]*)"', row)[1]
    for s in P.values():
        for kind, rx in ROWS.items():
            m = re.search(rx, s, re.S)
            if m: votes[key(kind, m[0])][bare(m[0])] += 1
        side = re.search(r'<aside class="ws-side".*?</aside>', s, re.S)
        if side: votes['side panel'][str(links(side[0]))] += 1
    right = {k: c.most_common(1)[0][0] for k, c in votes.items()}
    for f, s in P.items():
        name, new = f[len(PUB):].replace('index.html', ''), s
        for kind, rx in ROWS.items():
            m = re.search(rx, s, re.S)
            if not m or bare(m[0]) == right[key(kind, m[0])]: continue
            row = right[key(kind, m[0])]; here = re.search(r'href="([^"]*)"' + CUR, m[0])
            if here:
                if 'href="%s"' % here[1] not in row: sys.exit('%s: %s is not in the row most pages show' % (name, here[1]))
                row = re.sub(r'(<a href="%s")(.*?)(</a>)' % re.escape(here[1]), lambda x: x[1] + CUR + x[2] + (IND if kind == 'sections' else '') + x[3], row, count=1)
            have, want = links(m[0]), links(row)
            out.append('%s, %s: %s' % (name, key(kind, row), ', '.join(['lacks ' + t for h, t in want if (h, t) not in have] + ['has ' + t + ' ' + h for h, t in have if (h, t) not in want]) or 'written differently'))
            new = new.replace(m[0], row)
        side = re.search(r'<aside class="ws-side".*?</aside>', s, re.S)
        if side and str(links(side[0])) != right['side panel']: out.append(name + ': its side panel is not the one most pages show (put right by hand)')
        if new != s and not check: open(f, 'w', encoding='utf-8').write(new)
    if out and check: sys.exit('\n'.join(out))
    print('\n'.join(out) if out else 'menus: %d pages, every section has one and the same row' % len(P))


if __name__ == '__main__':
    main('--check' in sys.argv)
