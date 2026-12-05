"""Is the merge live? (idea 37, 5 Dec: #222/#223 took ~25 min to reach wow.junhots.com while Cloudflare's deploy queue
waited behind PR previews, and only the Level route had an "is it live" job.)

After a push to main: the public/ files that push changed must be served byte for byte by the live site. Polls every
30 s for up to 45 minutes (a newer push cancels this run, see .github/workflows/site-live.yml), then the workflow runs
scripts/check-site.cjs against the live site.

Run: python3 scripts/site-live.py [<base commit>]   (default HEAD^; LIVE_BASE=<url> to check another site)
"""
import hashlib, os, re, subprocess, sys, time, urllib.request

SITE = os.environ.get('LIVE_BASE', 'https://wow.junhots.com/').rstrip('/') + '/'
WAIT, EVERY, MOST = int(os.environ.get('LIVE_WAIT', 45 * 60)), 30, 12


def git(*a):
    return subprocess.run(['git', *a], capture_output=True, text=True, check=True).stdout


# Cloudflare Web Analytics adds its beacon to HTML it serves to browsers: not part of what we merged
BEACON = re.compile(rb'<script[^>]*static\.cloudflareinsights\.com[^>]*></script>\n?')


def same(body):
    return hashlib.sha256(BEACON.sub(b'', body)).hexdigest()


def url(path):   # public/x/index.html -> /x/   public/a/b.js -> /a/b.js
    p = path[len('public/'):]
    if p == 'index.html': p = ''
    elif p.endswith('/index.html'): p = p[:-len('index.html')]
    return SITE + p


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else 'HEAD^'
    head = git('rev-parse', 'HEAD').strip()
    changed = [l.split('\t')[-1] for l in git('diff', '--name-status', '--no-renames', base, 'HEAD', '--', 'public/').splitlines() if l and not l.startswith('D')]
    # text files first (small, and they say most about a deploy), at most MOST of them
    changed.sort(key=lambda p: (not p.endswith(('.html', '.js', '.css', '.json')), p))
    want = {p: same(subprocess.run(['git', 'show', 'HEAD:' + p], capture_output=True, check=True).stdout) for p in changed[:MOST]}
    if not want:
        print('this push changed nothing under public/: nothing to wait for'); return 0
    print(f'waiting for {len(want)} of {len(changed)} changed files on {SITE} (commit {head[:8]})')
    start, left = time.time(), dict(want)
    while True:
        for p in list(left):
            try:
                req = urllib.request.Request(url(p) + ('&' if '?' in url(p) else '?') + 'live=' + head[:12] + str(int(time.time())), headers={'User-Agent': 'site-live-check', 'Accept': '*/*'})
                with urllib.request.urlopen(req, timeout=30) as r:
                    if same(r.read()) == left[p]: del left[p]
            except Exception:
                pass   # a network hiccup: try again next round
        mins = (time.time() - start) / 60
        if not left:
            print(f'LIVE after {mins:.1f} min: every changed file is served as merged'); return 0
        if time.time() - start > WAIT:
            print(f'NOT LIVE after {mins:.0f} min. Still the old version on the site:')
            for p in left: print('  ' + url(p))
            return 1
        print(f'  {mins:4.1f} min: {len(left)} file(s) not live yet ({url(next(iter(left)))})', flush=True)
        time.sleep(EVERY)


if __name__ == '__main__':
    sys.exit(main())
