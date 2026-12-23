"""The website's address, from one place: site.json in the repo's top folder. No slash at the end.

Python:    from site_url import SITE
Workflows: BASE="$(python3 scripts/site_url.py)/"
wrangler.jsonc can't read it, so its route is checked against it (check-site.cjs, "address").
"""
import json, os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site.json'), encoding='utf-8') as f:
    SITE = json.load(f)['url'].rstrip('/')

if __name__ == '__main__':
    print(SITE)
