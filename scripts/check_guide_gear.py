#!/usr/bin/env python3
"""The Junhots Guide download scores quest rewards with the same stat weights as the Gear upgrades page (gear thread,
5 Dec: guide 0.3.75 shipped with the 5 Dec weights after #206/#208 changed the page's, so the guide's picks no longer
matched the site's). Fails when the zip's Data_Gear.lua isn't what scripts/guide_addon.py makes from the page's data
now. Fix: rebuild the download (WF_SRC=... python3 scripts/guide_addon.py) and commit the zip.
  python3 scripts/check_guide_gear.py"""
import os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import guide_addon as G
ZIP = os.path.join(G.PUB, 'downloads', 'JunhotsGuide.zip')
db = G.gear_db()
if not db:
    print('gear check: no Gear upgrades data on the page'); sys.exit(1)
want, n = G.export_gear(db)
with zipfile.ZipFile(ZIP) as z:
    names = [x for x in z.namelist() if x.endswith('/Data_Gear.lua')]
    have = z.read(names[0]).decode('utf-8') if names else None
if have is None:
    print('gear check: the download has no Data_Gear.lua'); sys.exit(1)
if have != (want if isinstance(want, str) else want.decode('utf-8')):
    print('gear check: the download\'s stat weights/items differ from the Gear upgrades page (%s). Rebuild the guide download.' % db['meta']['weights'].get('date', '?'))
    sys.exit(1)
print('gear check: the download scores with the Gear upgrades page\'s weights (%s), %d items' % (db['meta']['weights'].get('date', '?'), n))
