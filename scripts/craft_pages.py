"""Profession leveling + Craft finder: put new data from the project folder (scripts/craft_extra.py) on the site pages.

  python3 scripts/craft_pages.py

Only the pages' data lines change (DATA, ICONS, BUILTIN files under public/data/, and the finder's PATSRC line): the
site pages carry edits made on the site since the tools were last built, which a full tool rebuild would undo."""
import json, os, re, sys
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(REPO)
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
sys.path.insert(0, os.path.join(REPO, 'scripts')); import build_site as b
sys.path.insert(0, os.path.join(SRC, 'tailoring-finder')); import patsrc
def swap(page, slug, name, value):
    s = open(page).read()
    old = re.search(r'<script src="/data/%s-%s-[0-9a-f]+\.js"></script>' % (slug, name), s).group(0)
    tag = re.search(r'<script src="[^"]+"></script>', b.externalize_consts(b.externalize_images('const %s = %s;\n' % (name, value)), slug)).group(0)
    open(page, 'w').write(s.replace(old, tag)); print(page, old, '->', tag)
PL = os.path.join(SRC, 'profession-leveling') + '/'
swap('public/profession-leveling/index.html', 'profession-leveling', 'DATA', open(PL + 'data.json').read())
swap('public/profession-leveling/index.html', 'profession-leveling', 'ICONS', open(PL + 'icons.json').read())
fd = json.load(open(os.path.join(SRC, 'tailoring-finder/data.json')))
swap('public/tailoring-finder/index.html', 'tailoring-finder', 'BUILTIN', json.dumps(fd, separators=(',', ':')))
p = 'public/tailoring-finder/index.html'; s = open(p).read()
new = b.externalize_images(patsrc.js({r['id'] for r in fd['recipes']}))
m = re.search(r'const PATSRC=.*?;$', s, re.M); assert m and s.count('const PATSRC=') == 1
open(p, 'w').write(s[:m.start()] + new + s[m.end():]); print('PATSRC', len(m.group(0)), '->', len(new))
