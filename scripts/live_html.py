"""What is added to a page between the merge and the live site, taken off again, so the two can be compared byte for byte
(site-live.py, check-route-bugs.py): put BOTH sides through as_merged(). Only these: any other difference still counts.

  - the Web Analytics beacon
  - the bot check ("JavaScript detections", __CF$cv$params) before </body>. On by 22 Dec, with a new id on every request:
    a merge that changed a page waited 45 minutes and was called NOT LIVE while it was live (#420).
  - today's level census, which our own Worker puts in five pages (src/census.js: MKT_DATA's first five keys, or
    Enchants' WF_CENSUS script); the rest of those pages must match

Run: python3 scripts/live_html.py   tests it (CI, site-checks.yml)
"""
import re

BEACON = re.compile(rb'<script[^>]*static\.cloudflareinsights\.com[^>]*></script>\n?')
BOTCHECK = re.compile(rb'<script>\(function\(\)\{function c\(\)\{(?:(?!</script>).)*?window\.__CF\$cv\$params=(?:(?!</script>).)*</script>', re.S)
WF_CENSUS = re.compile(rb'<script>window\.WF_CENSUS=\{[^<]*\}</script>(?=</head>)')
MKT = re.compile(rb'const MKT_DATA = \{"snapshot":"[\d-]*","horde":\[[\d,]*\],(?:"alliance":\[[\d,]*\],)?"trend":\[[\d,[\]]*\],"trendDays":\[[^\]]*\],')


def as_merged(body):
    body = WF_CENSUS.sub(b'', BOTCHECK.sub(b'', BEACON.sub(b'', body)))
    return MKT.sub(b'const MKT_DATA = {', body)


if __name__ == '__main__':
    page = b'<html><head><script>(function(){function c(){go()}c()})();</script></head><body><p>5 gold</p>%s</body></html>\n'
    beacon = b'<script defer src="https://static.cloudflareinsights.com/beacon.min.js/v1" data-cf-beacon=\'{"token":"x"}\'></script>\n'
    bot = (b'<script>(function(){function c(){var b=a.contentDocument;if(b){var d=b.createElement(\'script\');d.innerHTML='
           b'"window.__CF$cv$params={r:\'a6de97a79ec09bcc\',t:\'MTc5NzkzNjkwNw==\'};";}}c()})();</script>')
    want = page % b''
    assert as_merged(want) == want, 'a page of ours was changed'
    assert as_merged(page % beacon) == want, 'the beacon stays'
    assert as_merged(page % bot) == want, 'the bot check stays'
    assert as_merged(page % (beacon + bot)) == want, 'both together'
    assert as_merged((page % bot).replace(b'5 gold', b'6 gold')) != want, 'an old page passed as the merged one'
    assert as_merged(page % b'<script>other()</script>') != want, 'some other script passed'
    mkt = lambda c, rest=b'"mats":[1]': page % (b'<script>const MKT_DATA = {' + c + rest + b'};</script>')
    old, new = b'"snapshot":"2026-11-15","horde":[1,2],"trend":[[1,2],[3,4]],"trendDays":["a","b"],', b'"snapshot":"2026-12-22","horde":[5,6],"alliance":[7,8],"trend":[[5,6]],"trendDays":["c"],'
    assert as_merged(mkt(old)) == as_merged(mkt(new)), "today's census counts as a difference"
    assert as_merged(mkt(old)) != as_merged(mkt(new, b'"mats":[2]')), 'other page data passed'
    assert as_merged(want.replace(b'</head>', b'<script>window.WF_CENSUS={"horde":[1]}</script></head>')) == want, "Enchants' census stays"
    # the pages in the repo still have the census in the shape this knows
    import os
    pub = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')
    for p in ('mat-timing', 'sell-spare-mats', 'profession-leveling', 'tailoring-finder'):
        assert len(MKT.findall(open(os.path.join(pub, p, 'index.html'), 'rb').read())) == 1, p + ': MKT_DATA has a new shape'
    print("live_html: Cloudflare's scripts and today's census come off, everything else counts")
