#!/usr/bin/env python3
"""Class spells (5 Dec, wowf.io idea #13): every class's trainer spells on WoW Forever, each rank's tooltip text as the
game files write it, and what changed from Classic.

  public/class-spells/data/<class>.json
    {c: class, n: spells, s: [[name, tree, icon, status, [[id, level, cost, fText, cText, facts, cFacts, rankStatus, classicLevel, rankName, classicRankName when another id], ...]], ...]}
    status: 'n' new in Forever, 'c' changed, '' same. facts: [cost, cast, cooldown, range, duration] as short text.

Sources (WF_SRC, default /mnt/project-files):
  website/spells/wowf/*.csv   WoW Forever's game files (wago.tools, build 1.60.1.71619; older ones in wowf-<build>): spells, ranks, levels, text, numbers
  website/spells/era/*.csv    Classic Era game files (build 1.15.9.70576): the Classic text (its numbers are blank in the client)
  farm-finder/src/cdb.sql.gz  CMaNGOS classic-db spell_template: the Classic numbers
  pet-spells/src/JunhotsPets/Data.lua   usual Forever trainer prices (What's Training Forever data, MIT)
Numbers are shown at the level you learn the rank, with no gear (spell power adds on top in the game).

Run: python3 scripts/class_spells.py, then python3 scripts/spell_source.py   (where it comes from; both need the project files; CI does not run them)
"""
import collections, csv, difflib, glob, gzip, json, math, os, re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('WF_SRC', '/mnt/project-files')
OUT = os.path.join(REPO, 'public', 'class-spells', 'data')
F, E = os.path.join(SRC, 'website/spells/wowf'), os.path.join(SRC, 'website/spells/era')
LINES = {'WARRIOR': (26, 256, 257), 'PALADIN': (184, 267, 594), 'HUNTER': (50, 51, 163), 'ROGUE': (38, 39, 253),
         'PRIEST': (56, 78, 613), 'SHAMAN': (373, 374, 375), 'MAGE': (6, 8, 237), 'WARLOCK': (354, 355, 593), 'DRUID': (134, 573, 574)}
CLASSIC_MAX_ID = 40000   # 1.12 spells; higher ids in the Era files are Season of Discovery runes, not Classic


def rd(d, f):
    return list(csv.DictReader(open(os.path.join(d, f), encoding='utf-8-sig')))


def num(x, d=0.0):
    try: return float(x)
    except (TypeError, ValueError): return d


class Book:
    """One build's spell data, enough to write a tooltip the way the game does."""
    def __init__(self, d, classic_numbers=None):
        self.name = {r['ID']: r['Name_lang'] for r in rd(d, 'SpellName.csv')}
        self.desc = {r['ID']: (r['NameSubtext_lang'], r['Description_lang'], r['AuraDescription_lang']) for r in rd(d, 'Spell.csv')}
        self.lvl = {r['SpellID']: int(num(r['SpellLevel'])) for r in rd(d, 'SpellLevels.csv') if r.get('DifficultyID', '0') == '0'}
        # numbers grow with your level from BaseLevel or SpellLevel, the higher one (23 Dec: Conjure Water rank 8 made "140 bottles", not 20), up to MaxLevel (EffectRealPointsPerLevel): shown at the most they reach by 60,
        # like the game's tooltip once you are past it (Classic Shadow Bolt rank 1: 13 to 18 at level 5 and up)
        self.grow = {r['SpellID']: max(0, min(int(num(r['MaxLevel'])), 60) - max(int(num(r['BaseLevel'])), int(num(r['SpellLevel'])))) for r in rd(d, 'SpellLevels.csv')
                     if r.get('DifficultyID', '0') == '0' and int(num(r['MaxLevel'])) > int(num(r['BaseLevel']))}
        self.eff = collections.defaultdict(dict)
        for r in rd(d, 'SpellEffect.csv'):
            if r.get('DifficultyID', '0') != '0': continue
            self.eff[r['SpellID']][int(r['EffectIndex'])] = r
        self.misc = {r['SpellID']: r for r in rd(d, 'SpellMisc.csv') if r.get('DifficultyID', '0') == '0'}
        self.cast = {r['ID']: int(num(r['Base'])) for r in rd(d, 'SpellCastTimes.csv')}
        self.dur = {r['ID']: int(num(r['Duration'])) for r in rd(d, 'SpellDuration.csv')}
        self.rng = {r['ID']: (num(r['RangeMax_0']), r['DisplayName_lang']) for r in rd(d, 'SpellRange.csv')}
        self.rad = {r['ID']: num(r['Radius']) for r in rd(d, 'SpellRadius.csv')}
        self.cd = {r['SpellID']: max(int(num(r['RecoveryTime'])), int(num(r['CategoryRecoveryTime']))) for r in rd(d, 'SpellCooldowns.csv') if r.get('DifficultyID', '0') == '0'}
        self.pow = {}
        for r in rd(d, 'SpellPower.csv'):
            if r['OrderIndex'] == '0': self.pow[r['SpellID']] = (int(num(r['ManaCost'])), num(r['PowerCostPct']), int(num(r['PowerType'])))
        self.aura = {r['SpellID']: r for r in rd(d, 'SpellAuraOptions.csv') if r.get('DifficultyID', '0') == '0'}
        self.maxt = {r['SpellID']: int(num(r['MaxTargets'])) for r in rd(d, 'SpellTargetRestrictions.csv') if r.get('DifficultyID', '0') == '0'} if os.path.exists(os.path.join(d, 'SpellTargetRestrictions.csv')) else {}
        self.maxl = {r['SpellID']: int(num(r['MaxTargetLevel'])) for r in rd(d, 'SpellTargetRestrictions.csv') if r.get('DifficultyID', '0') == '0'} if os.path.exists(os.path.join(d, 'SpellTargetRestrictions.csv')) else {}
        dv = {r['ID']: r['Variables'] for r in rd(d, 'SpellDescriptionVariables.csv')}
        self.dvars = {r['SpellID']: dv.get(r['SpellDescriptionVariablesID'], '') for r in rd(d, 'SpellXDescriptionVariables.csv')}
        self.cn = classic_numbers
        self.talents, self.cur = set(), 0   # CMaNGOS rows by spell id (Classic): replaces the blank numbers of the Era files

    # ---- the numbers of one effect
    def e(self, sid, i):
        if self.talents and int(sid) in self.talents and int(sid) != self.cur:
            return {'lo': 0, 'hi': 0, 'per': 0, 'rad': '', 'chain': 0, 'misc': 0, 'combo': 0, 'mult': 0}   # a talent you may not have
        if self.cn is not None:
            r = self.cn.get(int(sid))
            if not r or not 0 <= i <= 2: return None
            k = str(i + 1)
            if not int(r['Effect' + k]): return None
            bp, die = int(r['EffectBasePoints' + k]), int(r['EffectDieSides' + k])
            er = self.eff.get(str(sid), {}).get(i)   # the Era file has the per-level growth (the server adds int(levels x growth))
            if er and self.grow.get(str(sid)): bp += int(num(er['EffectRealPointsPerLevel']) * self.grow[str(sid)])
            lo, hi = bp + 1, bp + max(die, 1)
            return {'lo': lo, 'hi': hi, 'per': int(r['EffectAmplitude' + k]), 'rad': str(r['EffectRadiusIndex' + k]), 'chain': int(r['EffectChainTarget' + k]),
                    'misc': int(r['EffectMiscValue' + k]), 'combo': num(r['EffectPointsPerComboPoint' + k]), 'mult': num(r['EffectMultipleValue' + k])}
        r = self.eff.get(str(sid), {}).get(i)
        if not r: return None
        bp, var = num(r['EffectBasePointsF']) + num(r['EffectRealPointsPerLevel']) * self.grow.get(str(sid), 0), num(r['Variance'])
        lo, hi = bp, bp
        if var: lo, hi = bp * (1 - var / 2), bp * (1 + var / 2)
        return {'lo': lo, 'hi': hi, 'per': int(num(r['EffectAuraPeriod'])), 'rad': r['EffectRadiusIndex_0'] if r['EffectRadiusIndex_0'] != '0' else r['EffectRadiusIndex_1'], 'chain': int(num(r['EffectChainTargets'])),
                'misc': int(num(r['EffectMiscValue_0'])), 'combo': num(r['EffectPointsPerResource']), 'mult': num(r['EffectAmplitude'])}

    def sp(self, sid):
        """[spell power share, school mask, 1 = heal, base low, base high] for a direct hit or heal the game adds spell power to; None for the rest.
        Measured 5 Dec (Jun, level 57 Demonology): Shadow Bolt Rank 8's tooltip 567-596 = (188-210 + 0.857 x his gear's 289 shadow damage) x ~1.30
        (talents/buffs). So the files' numbers are the base, and the game's tooltip adds your spell power and talents."""
        for i in range(3):
            r = self.eff.get(str(sid), {}).get(i)
            if not r or r['Effect'] not in ('2', '10'): continue
            c = num(r['EffectBonusCoefficient'])
            if c <= 0: return None
            e = self.e(sid, i)
            return [round(c, 3), int(num((self.misc.get(str(sid)) or {}).get('SchoolMask'))), int(r['Effect'] == '10'), round(abs(e['lo'])), round(abs(e['hi']))]
        return None

    def m(self, sid):
        if self.cn is not None:
            r = self.cn.get(int(sid))
            return r and {'CastingTimeIndex': str(r['CastingTimeIndex']), 'DurationIndex': str(r['DurationIndex']), 'RangeIndex': str(r['RangeIndex'])}
        return self.misc.get(str(sid))

    def duration(self, sid):
        m = self.m(sid)
        return self.dur.get(m['DurationIndex'], 0) if m else 0

    def proc(self, sid):
        if self.cn is not None:
            r = self.cn.get(int(sid)) or {}
            return int(r.get('ProcChance') or 0), int(r.get('ProcCharges') or 0), int(r.get('StackAmount') or 0)
        a = self.aura.get(str(sid)) or {}
        return int(num(a.get('ProcChance'))), int(num(a.get('ProcCharges'))), int(num(a.get('CumulativeAura')))

    def facts(self, sid):
        """cost, cast, cooldown, range, duration as the tooltip writes them"""
        sid = str(sid)
        if self.cn is not None:
            r = self.cn.get(int(sid)) or {}
            mana, pct, ptype = int(r.get('ManaCost') or 0), num(r.get('ManaCostPercentage')), int(r.get('PowerType') or 0)
            cd = max(int(r.get('RecoveryTime') or 0), int(r.get('CategoryRecoveryTime') or 0))
        else:
            mana, pct, ptype = self.pow.get(sid, (0, 0, 0))
            cd = self.cd.get(sid, 0)
        m = self.m(sid) or {}
        cast = self.cast.get(m.get('CastingTimeIndex'), 0)
        rng = self.rng.get(m.get('RangeIndex'), (0, ''))[0]
        if ptype in (4294967294, -2): ptype = -2
        unit = {0: 'Mana', 1: 'Rage', 3: 'Energy', -2: 'Health'}.get(ptype, '')
        cost = ('%d%% of base mana' % pct if pct else '%d %s' % (mana // 10 if ptype == 1 else mana, unit) if mana else '')
        return [cost, ('%s sec cast' % fmt(cast / 1000) if cast > 0 else 'Instant'), (dur_txt(cd) + ' cooldown' if cd >= 1500 else ''),
                ('%s yd range' % fmt(rng) if rng > 5 else 'Melee range' if 0 < rng <= 5 else ''), dur_txt(self.duration(sid)) if self.duration(sid) > 0 else '']

    # ---- the tooltip text
    def text(self, sid, level):
        sub, d, aura = self.desc.get(str(sid), ('', '', ''))
        if not d: return '', 0
        self.miss, self.cur = 0, int(sid)
        d = re.sub(r'\s*\$@spelltooltip\d+', '', d).replace('$z', 'your home')
        out = self.render(d, str(sid), level, 0)
        out = re.sub(r'\|c[0-9a-fA-F]{8}(.*?)\|r', r'\1', out, flags=re.I)   # game colour codes
        out = re.sub(r'(\w)\s*\n\s*(?=[A-Z])', r'\1. ', out)   # "Requires Bear Form" is a line of its own
        return re.sub(r'\s+', ' ', out).strip(), self.miss

    def val(self, sid, letter, i, level):
        """one $-token's number (or text): s m M o t a h n u x b q e d"""
        if letter == 'd':
            return dur_txt(self.duration(sid))
        if letter in 'hnu':
            p = self.proc(sid)
            return p['hnu'.index(letter)]
        if letter == 'i':
            v = int((self.cn.get(int(sid)) or {}).get('MaxAffectedTargets') or 0) if self.cn is not None else self.maxt.get(str(sid), 0)
            return v or None
        if letter == 'v': return (int((self.cn.get(int(sid)) or {}).get('MaxTargetLevel') or 0) if self.cn is not None else self.maxl.get(str(sid))) or None   # Mind Soothe: "level 40 or lower"
        if letter == 'F':   # Execute: so much for each point of rage
            r = self.eff.get(str(sid), {}).get(i - 1); return round(num(r['EffectChainAmplitude']), 3) if r else None
        if letter == 'r':
            m = self.m(sid) or {}
            return self.rng.get(m.get('RangeIndex'), (0, ''))[0]
        e = self.e(sid, i - 1)
        if e is None and self.cn is None and list(self.eff.get(str(sid), {})) == [0]: e = self.e(sid, 0)   # (Contingency Plan's text asks for the second effect of a spell that has one)
        if e is None: return None
        if letter in 'sw':
            lo, hi = abs(e['lo']), abs(e['hi'])
            return (round(lo), round(hi)) if round(lo) != round(hi) else round(lo)
        if letter == 'm': return abs(e['lo'])
        if letter == 'M': return abs(e['hi'])
        if letter == 'S': return abs((e['lo'] + e['hi']) / 2)
        if letter == 'o':
            if not e['per']: return None
            ticks = self.duration(sid) // e['per']
            lo, hi = abs(e['lo']) * ticks, abs(e['hi']) * ticks
            return (round(lo), round(hi)) if round(lo) != round(hi) else round(lo)
        if letter == 't': return e['per'] / 1000
        if letter in 'aA': return self.rad.get(e['rad'], 0)
        if letter == 'x': return e['chain']
        if letter == 'b': return abs(e['combo'])
        if letter == 'q': return e['misc']
        if letter in 'ef': return round(e['mult'], 2)
        return None

    def render(self, s, sid, level, depth):
        if depth > 4: return s
        vars_ = {}
        for line in (self.dvars.get(sid, '') or '').split('\n'):
            m = re.match(r'\s*\$(\w+)\s*=\s*(.*)$', line)
            if m: vars_[m.group(1).lower()] = m.group(2).strip()
        last = [1]
        used = set()

        def number(sid2, letter, i):
            v = self.val(sid2, letter, i, level)
            if v is None: self.miss += 1; return 0
            return v

        def evaluate(expr):
            # replace tokens with numbers, then do the sum
            def tok(m):
                if m.group(0).upper() == '$PL': return str(level)
                sp, letter, i = m.group(1) or sid, m.group(2), int(m.group(3) or 1)
                v = number(sp, letter, i)
                if isinstance(v, tuple): v = (v[0] + v[1]) / 2
                if isinstance(v, str): self.miss += 1; return '0'
                return repr(float(v))
            expr = re.sub(r'\$<(\w+)>', lambda m: '(' + str(var(m.group(1))) + ')', expr)
            for st in re.findall(r'\$(?!PL\b|pl\b)([A-Za-z]{2,})\b', expr):
                k = st.lower()
                used.add('attack power' if k in ('ap', 'rap', 'apm', 'rapm') else 'spell power' if k.startswith('sp') and k != 'spi' else '')
            expr = re.sub(r'\$(?!PL\b|pl\b)[A-Za-z]{2,}\b', '0', expr)   # stats (attack power, spell power, Spirit ...): shown with no gear
            expr = re.sub(r'\$(\d*)d\b', lambda m: repr(self.duration(m.group(1) or sid) / 1000), expr)   # $d in a sum = seconds
            expr = re.sub(r'\$(?:PL|pl)\b|\$(\d*)([smMoStahnuxbqer])(\d?)', tok, expr)
            expr = expr.replace('$*', '*').replace('$/', '/')
            if re.search(r'[^0-9.+\-*/() <>=e]', expr): self.miss += 1; return 0
            try: return eval(expr, {'__builtins__': {}})
            except Exception: self.miss += 1; return 0

        def cond(c):
            c = c.strip()
            m = re.match(r'\$PL\s*(>=|<=|>|<|==)\s*(\d+)$', c, re.I)
            if m: return eval('%d %s %s' % (level, m.group(1), m.group(2)))
            return False   # $?s123 / $?a123: a talent or aura you may not have: the plain text

        def var(name):
            v = vars_.get(name.lower())
            if v is None: self.miss += 1; return 0
            v = conds(v)
            v = v.strip()
            m = re.fullmatch(r'\$\{(.*)\}', v, re.S)
            if m: return evaluate(m.group(1))
            try: return float(v)
            except ValueError: return evaluate(v.lstrip('$'))

        def conds(t):
            # $?cond[yes]$?cond2[yes2][no] -> one branch
            out, i = '', 0
            while i < len(t):
                if t.startswith('$?', i):
                    parts, j = [], i
                    while t.startswith('$?', j):
                        k = j + 2
                        cm = re.match(r'(\$PL\s*(?:>=|<=|>|<|==)\s*\d+|!?\$?[aAsSpc]?\d+(?:\|\|?!?\$?[aAsSpc]?\d+)*|\$\w+)\s*', t[k:])   # (Classic's own files write "$?$s446374 [" and "$?A1226557[")
                        if not cm: break
                        c = cm.group(1); k += cm.end()
                        b, k = bracket(t, k)
                        if b is None: break
                        parts.append((c, b)); j = k
                    if not parts: out += t[i]; i += 1; continue
                    els, j2 = bracket(t, j)
                    if els is None: els, j2 = '', j
                    pick = next((b for c, b in parts if cond(c)), els)
                    out += pick; i = j2
                else:
                    out += t[i]; i += 1
            return out

        s = conds(s)
        s = re.sub(r'\$@spelldesc(\d+)', lambda m: self.render(self.desc.get(m.group(1), ('', '', ''))[1], m.group(1), level, depth + 1), s)
        s = re.sub(r'\$@auradesc(\d+)', lambda m: self.render(self.desc.get(m.group(1), ('', '', ''))[2], m.group(1), level, depth + 1), s)
        s = re.sub(r'\$@spellname(\d+)', lambda m: self.name.get(m.group(1), ''), s)

        def show(v):
            if isinstance(v, tuple): last[0] = v[1]; return '%s to %s' % (fmt(v[0]), fmt(v[1]))
            if isinstance(v, str): return v
            last[0] = v; return fmt(v)

        def rep(m):
            g = m.group(0)
            if g.startswith('${'):
                used.clear()
                v = evaluate(m.group(1))
                plus = ''.join(' (+ %s)' % u for u in sorted(used) if u)
                dec = m.group(2)
                if dec: v = round(v, int(dec[1:])); last[0] = v; return ('%.' + dec[1:] + 'f') % v
                return show(round(v) if abs(v - round(v)) < 1e-6 or abs(v) >= 10 else round(v, 1)) + plus
            if g.startswith('$<'):
                return show(round(var(m.group(3)), 1))
            if g[1] in 'lL':
                a, _, b = m.group(4).partition(':')
                return a if last[0] == 1 else b
            if g[1] in 'gG':
                return m.group(5).partition(':')[0]
            if g.startswith('$/') or g.startswith('$*'):
                k = float(m.group(6)[1:]); v = number(m.group(7) or sid, m.group(8), int(m.group(9) or 1))
                if isinstance(v, tuple): v = v[0]
                if isinstance(v, str): return v
                v = v / k if g[1] == '/' else v * k
                return show(round(v, 1) if v % 1 else int(v))
            sp, letter, i = m.group(10) or sid, m.group(11), int(m.group(12) or 1)
            v = self.val(sp, letter, i, level)
            if v is None: self.miss += 1; return '—'   # a number the game files don't have (it comes from the server)
            return show(v)
        pat = (r'\$\{(.*?)\}(\.\d)?|\$<(\w+)>|\$[lL]([^;]*);|\$[gG]([^;]*);|\$([/*][\d.]+);\$?(\d*)([smMoStF])(\d?)'
               r'|\$(\d*)([smMoStdaAhnuxbqewrifvF])(\d?)')
        return re.sub(pat, rep, s)


def bracket(t, k):
    """the [...] at t[k] (nested brackets allowed) -> (inside, index after it)"""
    if k >= len(t) or t[k] != '[': return None, k
    depth = 0
    for j in range(k, len(t)):
        if t[j] == '[': depth += 1
        elif t[j] == ']':
            depth -= 1
            if not depth: return t[k + 1:j], j + 1
    return None, k


def fmt(v):
    if isinstance(v, float):
        v = round(v, 1)
        if v == int(v): v = int(v)
    return str(v)


def dur_txt(ms):
    if ms <= 0: return ''
    s = ms / 1000
    if s < 60: return '%s sec' % fmt(s)
    if s < 3600: return '%s min' % fmt(s / 60)
    h = s / 3600
    return '%s hour%s' % (fmt(h), '' if h == 1 else 's')


def table(sql, name, want):
    tok = re.compile(r"\(|\)|'((?:[^'\\]|\\.)*)'|(-?[0-9][0-9.eE+-]*)|NULL")
    cols = re.findall(r"^\s+`(\w+)`", re.search(r"CREATE TABLE `%s` \((.*?)\n\)" % name, sql, re.S).group(1), re.M)
    idx = [cols.index(w) for w in want]
    for mm in re.finditer(r"INSERT INTO `%s` VALUES (.*?);\n" % name, sql, re.S):
        r = None
        for t in tok.finditer(mm.group(1)):
            s = t.group(0)
            if s == '(': r = []
            elif s == ')': yield dict(zip(want, [r[i] for i in idx])); r = None
            elif r is not None: r.append(t.group(1) if s.startswith("'") else None if s == 'NULL' else float(s) if re.search(r'[.eE]', s) else int(s))


def costs():
    t = open(os.path.join(SRC, 'pet-spells/src/JunhotsPets/Data.lua'), encoding='utf-8').read()
    out = {}
    for c, body in re.findall(r'ns\.CLASS_COSTS\.(\w+) = \{ (.*?) \}\n', t):
        out[c] = {int(a): int(b) for a, b in re.findall(r'\[(\d+)\] = (\d+)', body)}
    return out


def class_chains(sla, names, lv, lines, extra=()):
    """trainer ranks by spell name, in learn order (same rule as the Junhots Pets spell page)"""
    trained = {names.get(r['Spell']) for r in sla if int(r['SkillLine']) in lines and r['AcquireMethod'] == '0'}
    chains, tree, seen = {}, {}, set()
    for r in sla:
        if int(r['SkillLine']) not in lines: continue
        if not (r['AcquireMethod'] == '0' or (r['AcquireMethod'] == '2' and names.get(r['Spell']) in trained)): continue
        s = r['Spell']; n = names.get(s); l = lv.get(s, 0)
        if l <= 0 or not n or s in seen: continue
        seen.add(s); chains.setdefault(n, []).append((l, int(s))); tree.setdefault(n, int(r['SkillLine']))
    for s in extra:   # spells the Forever trainers teach (price list) that the skill lines miss
        s = str(s); n = names.get(s); l = lv.get(s, 0)
        if l <= 0 or not n or s in seen or n not in chains: continue
        seen.add(s); chains[n].append((l, int(s)))
    return {n: sorted(v) for n, v in chains.items()}, tree


# In the game's files, but nobody can learn them (24 Dec): no trainer, talent, quest or book has them. The first seven came with Season of Discovery and
# still stand there under the same number, with its level 1 for four of them; a player's post on Blizzard's forum of 14 Dec asks for Aspect of the
# Viper to be added. The other three were in Classic's files the same way. One that gets a trainer price is listed again by itself.
NOBODY = {'Aspect of the Viper', 'Heart of the Lion', 'Redirect', 'Shadowfiend', 'Enchanted Flare', 'Aspect of the Falcon', 'Portal of Summoning', 'Black Arrow', 'Felfire', 'Polymorph: Cow'}


def main():
    sql = gzip.open(os.path.join(SRC, 'farm-finder/src/cdb.sql.gz'), 'rt', encoding='utf-8', errors='replace').read()
    want = ['Id', 'CastingTimeIndex', 'RecoveryTime', 'CategoryRecoveryTime', 'ProcChance', 'ProcCharges', 'StackAmount', 'DurationIndex', 'PowerType', 'ManaCost',
            'ManaCostPercentage', 'RangeIndex', 'MaxAffectedTargets', 'MaxTargetLevel'] + ['%s%d' % (k, i) for i in (1, 2, 3) for k in (
            'Effect', 'EffectBasePoints', 'EffectDieSides', 'EffectAmplitude', 'EffectRadiusIndex', 'EffectChainTarget', 'EffectMiscValue', 'EffectPointsPerComboPoint', 'EffectMultipleValue')]
    cn = {r['Id']: r for r in table(sql, 'spell_template', want)}
    del sql
    fb, cb = Book(F), Book(E, classic_numbers=cn)
    tal = set()
    for r in rd(os.path.join(SRC, 'pet-spells/tools/data'), 'Talent.csv'):
        tal |= {int(r['SpellRank_%d' % k]) for k in range(9) if int(num(r['SpellRank_%d' % k]))}
    fb.talents = cb.talents = tal
    triggered = {int(num(r['EffectTriggerSpell'])) for e in fb.eff.values() for r in e.values() if int(num(r['EffectTriggerSpell'])) and r['Effect'] not in ('36', '57')}   # not 'learn spell'
    icons = {r['ID']: r['FileName'].rsplit('.', 1)[0].lower() for r in rd(os.path.join(SRC, 'own-items'), 'ManifestInterfaceData.csv')}
    skill = {r['ID']: r['DisplayName_lang'] for r in rd(F, 'SkillLine.csv')}
    fsla, csla = rd(F, 'SkillLineAbility.csv'), rd(E, 'SkillLineAbility.csv')
    price = costs()
    t = open(glob.glob(os.path.join(REPO, 'public/data/talent-planner-DATA-*.js'))[0], encoding='utf-8').read()   # a talent's first point: level 10 + the points its row needs
    tier = {(c['id'], n['n']): 10 + n['need'] for c in json.loads(t[t.index('{'):t.rindex('}') + 1])['classes'] for tab in c['tabs'] for n in tab['nodes']}
    os.makedirs(OUT, exist_ok=True)
    report, idx = [], {}
    for cls, lines in LINES.items():
        fch, ftree = class_chains(fsla, fb.name, fb.lvl, lines, price.get(cls, {}))
        cch, _ = class_chains([r for r in csla if int(r['Spell']) < CLASSIC_MAX_ID and int(r['Spell']) in cn], cb.name, cb.lvl, lines)
        spells, miss, n_ch, n_new = [], 0, 0, 0
        paid = price.get(cls, {})
        def helper(sid):   # hidden from the spellbook, or a proc another spell casts (Chilled, Clearcasting): not a spell you train
            a0 = int(num((fb.misc.get(str(sid)) or {}).get('Attributes_0')))
            m = fb.misc.get(str(sid)) or {}
            far = fb.rng.get(m.get('RangeIndex'), (0, ''))[0] >= 50000   # 'anywhere': an effect on you, not a spell you cast
            return a0 & 0x80 or sid in triggered or far or not fb.desc.get(str(sid), ('', '', ''))[1]
        for name in sorted(fch, key=lambda n: (fch[n][0][0], n)):
            ranks, cranks = fch[name], cch.get(name, [])
            if name.endswith(' Effect') or name.endswith(' Passive') or '(Passive' in name: continue   # helper spells, not on the trainer
            if any(s in tal for _, s in ranks) and not any(s in paid for _, s in ranks): continue   # a talent: the Talent planner has it
            if not any(s in paid for _, s in ranks) and all(helper(s) for _, s in ranks): continue
            # a rank that is only the helper another rank casts (Holy Nova's heal, Lightning Shield's hit, a trap's fire) is not a rank you train
            drop = {s for _, s in ranks if s not in paid and helper(s)} if len(ranks) > 1 else set()
            if drop and len(drop) < len(ranks):
                ranks = [x for x in ranks if x[1] not in drop]; cranks = [x for x in cranks if x[1] not in drop]
            if len(ranks) > 1:   # the same rank twice (a trap's fire, a shield's hit, a passive twin): keep the one the trainer teaches
                a0 = lambda x: int(num((fb.misc.get(str(x)) or {}).get('Attributes_0')))
                sub = lambda x: fb.desc.get(str(x), ('', '', ''))[0]
                act = [x for x in ranks if not a0(x[1]) & 0x40]
                keep = {}
                for l, x in (act if act else ranks):
                    o = keep.get((l, sub(x)))
                    if o is None or (x in paid, bool(a0(x) & 0x10000), -x) > (o in paid, bool(a0(o) & 0x10000), -o): keep[(l, sub(x))] = x
                kept = set(keep.values())
                cranks = [x for x in cranks if x[1] in kept or x[1] not in {y for _, y in ranks}]
                ranks = [x for x in ranks if x[1] in kept]
            if name in NOBODY and not any(s in paid for _, s in ranks): continue
            if tier.get((cls, name), 0) > ranks[0][0] and ranks[0][1] not in paid: ranks[0] = (tier[cls, name], ranks[0][1])   # (the game's file says level 1 for five talents, such as Bane of Havoc, and 20 for Insect Swarm)
            cby = {s: l for l, s in cranks}
            for _, s in ranks:   # the same spell under Classic's other name: "Create Healthstone (Minor)", "Detect Lesser Invisibility" (they read "New rank")
                if s not in cby and s in cn and str(s) in cb.name: cby[s] = cb.lvl.get(str(s)) or fb.lvl.get(str(s))
            rows, changed = [], False
            for k, (l, s) in enumerate(ranks):
                ft, fm = fb.text(s, l); miss += fm
                ff = fb.facts(s)
                cs = s if s in cby else (cranks[k][1] if k < len(cranks) and cranks[k][1] not in {x[1] for x in ranks} else None)
                ct, cf, st = '', None, 'n'
                if cs is not None:
                    ct, _ = cb.text(cs, cby.get(cs, l)); cf = cb.facts(cs)
                    same = norm(ct) == norm(ft) and cf == ff and cby.get(cs) == l
                    st = '' if same else 'c'
                if st == 'c' and norm(ct) != norm(ft): ct, ft = marks(ct, ft)
                if st == 'c' and not what([[s, l, 0, ft, ct, ff, cf, st, cby.get(cs) if cby.get(cs) != l else None, '', None, None]], name): st = ''; ft = re.sub(r'[\x01\x02]', '', ft)   # only other words for the same thing
                if st: changed = True
                rows.append([s, l, price.get(cls, {}).get(s), ft, ct if st == 'c' else '', ff, cf if st == 'c' and cf != ff else None, st,
                             cby.get(cs) if st == 'c' and cby.get(cs) != l else None, fb.desc.get(str(s), ('', '', ''))[0],
                             cb.desc.get(str(cs), ('', '', ''))[0] if cs is not None and cs != s else None,   # which Classic rank it was compared with
                             fb.sp(s)])   # 11: what spell power adds (the game's tooltip includes it)
            old = {cb.name.get(str(x[0]), '') for x in rows if x[0] in cby}   # Classic's name, when it had another one
            was = next(iter(old)) if not cranks and len(old) == 1 else ''
            status = 'n' if not cranks and not old else 'c' if changed else ''
            for r in rows: r.append(what([r], name) if r[7] == 'c' else '')   # 12: what changed at this rank, in a few words
            c = [r for r in rows if r[7] == 'c']
            top = ', '.join(x for x in ('was ' + was if was and was != name else '', what(c, name) if c else 'new rank' if status == 'c' and rows[-1][7] == 'n' else '') if x)
            n_ch += status == 'c'; n_new += status == 'n'
            m = fb.misc.get(str(ranks[-1][1])) or {}
            spells.append([name, skill.get(str(ftree.get(name)), ''), icons.get(m.get('SpellIconFileDataID'), ''), status, rows, top if status == 'c' else ''])
        json.dump({'c': cls, 's': spells}, open(os.path.join(OUT, cls.lower() + '.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
        idx[cls] = [len(spells), n_ch, n_new]
        report.append('%-8s %3d spells, %3d changed, %2d new, %d tokens unread' % (cls, len(spells), n_ch, n_new, miss))
    json.dump(idx, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'))
    print('\n'.join(report))


STAT = r'strength and agility|all stats|strength|agility|stamina|intellect|spirit'
AFTER = [(r'(?:ranged |melee )*attack power', 'attack power'), (r'spell power', 'spell power'), (r'(?:\w+ )?damage over', 'damage over time'), (r'(?:\w+ )?damage', 'damage'), (r'health', 'health'), (r'mana', 'mana'), (r'armor', 'armor'), (r'rage', 'rage'),
         (r'energy', 'energy'), (r'attacks?\b', 'attacks'), (r'charges?\b', 'charges'), (r'(?:enem|targets?\b)', 'targets'), (r'(?:\w+ )?resistance', 'resistance')]
BEFORE = [(r'attack power', 'attack power'), (r'spell power', 'spell power'), (r'absorb\w*', 'shield'), (r'heal(?:s|ing|ed)?\b|restor\w*|regenerat\w*', 'healing'), (r'attack speed|haste|time between \w* ?attacks', 'attack speed'),
          (r'slow\w*', 'slow'), (r'speed', 'speed'), (r'chance', 'chance'), (r'threat', 'threat'), (r'resistances?', 'resistance'), (r'armor', 'armor'), (r'damage', 'damage'), (r'mana', 'mana'), (r'health', 'health'), (r'range|distance', 'range')]
MAIN = ('damage', 'weapon damage', 'damage over time', 'healing', 'shield', 'attack power', 'armor')
WORDS = set('a an the of by to for and or in on at is are be you your it its with that this which while from up per sec min second seconds will can may yds yards yard within party group total nearby into'.split())


def numbers(t):
    """the text's words, a # for every number -> (words, {place: (value, '%' or '')}, the words as they are)"""
    t = re.sub(r'[\x01\x02]', '', t); t = re.sub(r' \(\+ [^)]*\)', '', t); t = re.sub(r'(\d) to (\d)', r'\1~\2', t)   # "138 (+ attack power) to 168": one number, a range
    w, n = [], {}
    for x in t.split():
        m = re.match(r'^-?(\d+(?:\.\d+)?)(?:~(\d+(?:\.\d+)?))?(%?)', x)
        if m: n[len(w)] = ((float(m.group(1)) + float(m.group(2) or m.group(1))) / 2, m.group(3)); w.append('#')
        else: w.append(x.lower().strip('.,;:'))
    return w, n, t.lower().split()


def noun(raw, k):
    """what the number at word k counts"""
    tail = ' '.join(raw[k + 1:k + 5])
    if not raw[k].endswith(('.', ',', ';')):
        if re.match(r'sec|min|hour', tail): return 'time'
        if re.match(r'yd|yard', tail): return 'reach'
        cut = re.split(r'[.,;]|(?:^| )(?:and|for|to|by|from|plus) ', tail)[0]
        m = re.search(STAT, cut)
        if m: return m.group(0)
        for r, v in AFTER:
            if re.search(r, cut):
                near = ' '.join(raw[max(0, k - 5):k])
                return 'shield' if v == 'damage' and 'absorb' in near else 'healing' if v in ('damage', 'damage over time', 'health') and re.search(r'heal|restor', near) else v
    head = re.split(r'\. ', ' '.join(raw[:k]))[-1]; best = None
    for r, v in [(STAT, None)] + BEFORE:
        for m in re.finditer(r, head):
            if best is None or m.end() > best[0]: best = (m.end(), v or m.group(0))
    return best[1] if best else ''


def near(a, b): return a == b or a[1] == b[1] and abs(a[0] - b[0]) <= 1 and a[0] >= 50   # (788 or 789: rounding)


def content(t): return {w for w in re.sub(r"[^a-z' ]+", ' ', re.sub(r'[\x01\x02]', '', t).lower()).split() if len(w) > 2 and w not in WORDS}


def differ(f, c):
    a, b = (sorted(numbers(t)[1].values()) for t in (f, c)); return len(a) != len(b) or any(not near(x, y) for x, y in zip(a, b))


def added(f, c):
    """words Forever's text has on top of Classic's, nothing taken away: "and melee"; None: more changed than that"""
    w = lambda t: re.sub(r'[\x01\x02]', '', t).split(' ')
    wf, wc = w(f), w(c); k = lambda l: [x.lower().strip('.,') for x in l]; got = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, k(wc), k(wf), autojunk=False).get_opcodes():
        if op == 'equal': continue
        if content(' '.join(wc[i1:i2])) or re.search(r'\d', ' '.join(wc[i1:i2])): return None
        got.append(' '.join(wf[j1:j2]).strip(' .,'))
    got = [x for x in got if content(x) or re.search(r'\d', x)]
    return max(got, key=len) if got else None


# read from both games' tables (24 Dec): these reach as far in Classic, its text only doesn't say so (SpellRadius: 10 and 8 yd); the stance passive 7376 adds 30% threat in Classic, 80% here
SAME_REACH = ('Challenging Shout', 'Intimidating Shout')
SAID = {'Defensive Stance': 'threat +30% \u2192 +80%'}


def what(ranks, name):
    """what changed from Classic, in a few words: the two that matter most of level, numbers (each compared with its own), cooldown, cast, time, cost, effects"""
    r, out = ranks[-1], []
    if r[8]: out.append((0, 'learn %d level%s %s' % (abs(r[8] - r[1]), '' if abs(r[8] - r[1]) == 1 else 's', 'sooner' if r[8] > r[1] else 'later')))
    if r[6]:
        a, b = r[6], r[5]; n = lambda t: num((re.match(r'[\d.]+', t) or ['0'])[0]); cut = lambda t, w: re.sub(r' (?:%s)$' % w, '', t or 'none').lower()
        if a[2] != b[2]: out.append((2, 'cooldown %s \u2192 %s' % (cut(a[2], 'cooldown'), cut(b[2], 'cooldown'))))
        if a[1] != b[1]: out.append((2, 'cast %s \u2192 %s' % (cut(a[1], 'cast'), cut(b[1], 'cast'))))
        if a[4] != b[4] and a[4] and b[4] and not a[4] in re.sub(r'[\x01\x02]', '', r[3]): out.append((3, 'lasts %s \u2192 %s' % (a[4], b[4])))
        if a[3] != b[3] and n(a[3]) and n(b[3]): out.append((3, 'range %s \u2192 %s' % (cut(a[3], 'yd range'), cut(b[3], 'range'))))
        if a[0] != b[0]:
            x, y = n(a[0]), n(b[0]); unit = lambda t: re.sub(r'^[\d.]+', '', t)
            out.append((4, 'mana cost %s%s' % ('+' if y > x else '\u2212', fmt(abs(y - x))) if x and y and unit(a[0]) == unit(b[0]) == ' Mana' else 'costs %s' % (b[0].lower() or 'nothing')))
    seen, times = collections.OrderedDict(), []
    for x in ranks:
        if not x[3] or not x[4]: continue
        fw, fi, fraw = numbers(x[3]); cw, ci, craw = numbers(x[4])
        for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, cw, fw, autojunk=False).get_opcodes():
            for i, j in zip(range(i1, i2), range(j1, j2)) if op == 'equal' else ():
                if i not in ci or j not in fi or near(ci[i], fi[j]) or ci[i][1] != fi[j][1] or not ci[i][0]: continue
                n = noun(fraw, j)
                if n != noun(craw, i) or not 1 / 4 < fi[j][0] / ci[i][0] < 4 and n != 'time': continue   # (not the same thing: a new effect)
                if n == 'time': times.append((ci[i][0], fi[j][0], ''.join(fraw[j + 1:j + 2]).strip('.,;')))
                else: seen.setdefault('weapon damage' if n == 'damage' and fi[j][1] and fi[j][0] >= 100 else n or '?' + ' '.join(fraw[j + 1:j + 3]).strip('.,;'), []).append((ci[i], fi[j]))
    sg = lambda v: ('+' if v > 0 else '\u2212') + str(abs(v)); small = lambda n: n[0].upper() + n[1:] if re.fullmatch(STAT, n) and n != 'all stats' else n
    for n, l in seen.items():
        at = 1 if n in MAIN or re.fullmatch(STAT, n) else 3; (a, pc), (b, _) = l[-1]
        if n[0] == '?': out.append((at, '%s \u2192 %s%s %s' % (fmt(a), fmt(b), pc, n[1:]))); continue
        if n == 'reach': out.append((at, 'reach %s \u2192 %s yd' % (fmt(a), fmt(b)))); continue
        if pc: out.append((at, '%s %s%% \u2192 %s%%' % (n, fmt(a), fmt(b)))); continue
        if len({(x[0], y[0]) for x, y in l}) == 1 and a < 20: out.append((at, '%s %s \u2192 %s' % (small(n), fmt(a), fmt(b)))); continue
        ps = [round((y[0] - x[0]) / x[0] * 100) or (1 if y[0] > x[0] else -1) for x, y in l]; lo, hi = min(ps), max(ps)
        t = ('base ' if r[11] and n in ('damage', 'healing') else '') + small(n) + ' ' + (sg(lo) + '%' if lo == hi else sg(lo) + '% to ' + sg(hi) + '%' if lo < 0 < hi else (sg(hi) + ' to ' + sg(lo) if hi < 0 else sg(lo) + ' to ' + sg(hi)) + '%')
        out.append((at if max(-lo, hi) > 2 else 5, t))
    if times and not any('lasts' in t for _, t in out): a, b, u = times[-1]; out.append((3, 'lasts %s \u2192 %s %s' % (fmt(a), fmt(b), u)))
    if r[3] and r[4]:
        f, c = content(r[3]), content(r[4]); more, gone = f - c, c - f; new = added(r[3], r[4])
        if 'raid' in more: out.append((3, 'whole raid'))
        elif name in SAME_REACH and re.match(r'within \d', new or ''): pass
        elif name in SAID: out.append((4, SAID[name]))
        elif new and re.fullmatch(r'(?:by |all.* )?\d+%?', new):   # Mortal Strike: "150% weapon damage"
            fw, fi, fraw = numbers(r[3]); j = [k for k, v in fi.items() if '%s%s' % (fmt(v[0]), v[1]) in new]; n = j and noun(fraw, j[0])
            out.append((4, '%s now %s' % (n, re.search(r'\d+%?', new).group(0)) if n else 'effect changed'))
        elif new and len(new) <= 28 and re.match(r'or |and |within |from |\d', new): out.append((4, 'now \u201c%s\u201d' % re.sub(r' (?:and|or)(?: another)?$', '', new)))
        elif len(more) >= 3 and len(gone) >= 3: out.append((4, 'effect changed'))
        elif len(more) >= 3 and len(more) > len(gone): out.append((4, 'new effect'))
        elif len(gone) >= 3 and len(gone) > len(more): out.append((4, 'effect removed'))
        elif len(more) >= 3 or not out and (new or differ(r[3], r[4])): out.append((4, 'effect changed'))
    out.sort(key=lambda t: t[0])
    if len(out) > 1: out = [t for t in out if t[0] < 5] or out
    return ', '.join(t for _, t in out[:2])


def norm(t):
    t = re.sub(r'\s+', ' ', t or '').strip().rstrip('.').lower()
    return re.sub(r'\bevery 1 second\b', 'every second', t)   # the same words, written two ways


def marks(a, b):
    """Classic text a, Forever text b -> both with the changed words wrapped in \u0001 ... \u0002"""
    if not a: return a, b
    wa, wb = a.split(' '), b.split(' ')
    sm = difflib.SequenceMatcher(None, [w.lower().strip('.,') for w in wa], [w.lower().strip('.,') for w in wb], autojunk=False)
    oa, ob = [], []
    for t, i1, i2, j1, j2 in sm.get_opcodes():
        x, y = ' '.join(wa[i1:i2]), ' '.join(wb[j1:j2])
        if t == 'equal': oa.append(x); ob.append(y)
        else:
            if x: oa.append('\u0001' + x + '\u0002')
            if y: ob.append('\u0001' + y + '\u0002')
    return ' '.join(oa), ' '.join(ob)


if __name__ == '__main__':
    main()
