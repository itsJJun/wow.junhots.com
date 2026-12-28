#!/usr/bin/env python3
"""The thin line at the top of every page that links Jun's sites, and what it took the place of (27 Dec 2026).

  python3 scripts/top_bar.py            # puts scripts/data/jj-bar.html and its two files into every page in public/
  python3 scripts/top_bar.py --check    # changes nothing, lists the pages that differ and exits 1 (site-checks)

The look belongs to the itsjjun.com project and is the same on all of Jun's sites: public/assets/jj-bar.* are its files, unchanged.
A new site or name comes as a new jj-bar.html: put it in scripts/data/ (only WoW is marked as current) and run this.
The page builder (build_site.py header(), head_tags(), footer()) writes the same pieces, taken from here: this file must run
where the project's shared folder isn't (GitHub), so it never loads build_site.py."""
import glob, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(os.path.dirname(HERE), 'public')
JJBAR = open(os.path.join(HERE, 'data/jj-bar.html'), encoding='utf-8').read()
BAR_HEAD = '<link rel="stylesheet" href="/assets/jj-bar.css">\n<script src="/assets/jj-bar.js" defer></script>'
SISTERS = '<span class="ws-sites"><a href="https://poe2.junhots.com">jjPoE2</a><a href="https://junhots.com">JunHotS</a><a href="https://itsjjun.com">itsjjun.com</a></span>'
CSS = '<link rel="stylesheet" href="/assets/site.css">'


def page(s):
    s = re.sub(r'<link rel="stylesheet" href="/assets/jj-bar\.css">\n<script src="/assets/jj-bar\.js" defer></script>\n', '', s)
    s = s.replace(CSS, BAR_HEAD + '\n' + CSS, 1)
    s = re.sub(r'<nav id="jjbar".*?</nav>\n', '', s, count=1, flags=re.S)
    s = re.sub(r'(<body[^>]*>\n)', lambda m: m[1] + JJBAR, s, count=1)
    # the links to the HotS site alone: the side menu's, the phone head's, the foot's
    s = re.sub(r'</div><div class="ws-srow"><a href="https://junhots\.com"[^>]*>HotS site ↗</a>', '', s, count=1)
    s = re.sub(r'<a class="ws-btn" href="https://junhots\.com"[^>]*>HotS</a>', '', s, count=1)
    return re.sub(r'<a href="https://junhots\.com">Heroes of the Storm site</a>|<span class="ws-sites">.*?</span>', lambda m: SISTERS, s, count=1)


def main(write=False):
    bad, n = [], 0
    for f in sorted(glob.glob(PUB + '/**/*.html', recursive=True)):
        s = open(f, encoding='utf-8', newline='').read()
        if '<html' not in s or CSS not in s: continue
        n += 1; t = page(s)
        if t != s or t.count('id="jjbar"') != 1 or t.count('class="ws-sites"') != 1:
            bad.append(os.path.relpath(f, PUB))
            if write: open(f, 'w', encoding='utf-8', newline='').write(t)
    print('top bar:', n, 'pages,', len(bad), 'written' if write else 'differ', bad[:6]); return bad


if __name__ == '__main__': sys.exit(1 if main('--check' not in sys.argv) and '--check' in sys.argv else 0)
