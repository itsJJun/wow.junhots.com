#!/usr/bin/env python3
"""Names an addon asks its own table for (ns.Name) that no file of it ever sets.

jj Travel 1.12.90, 29 Dec 2026: a tip said "Ready in 0 min" for a wait of 30 seconds. It asked "ns.P and ns.P.Time" and fell back to whole minutes when
that was missing, and it was always missing: the table is called ns.Planner. A guard makes such a slip silent for good, so nobody sees an error.

Counted as set: "ns.Name = ", also in a list ("ns.A, ns.B = "), "function ns.Name(", and a name handed over in quotes: ns.Pack("QUESTS", ...),
ns["QUESTS"] = ..., and every quoted name of a file that does ns[k] = ... with a k of its own. Left alone: a line with "(tests)" or "gate: ok" in its comment.
What it cannot see: a name set through another variable (local n = ns; n.Name = 1) is reported all the same; a name that is set, but too late.
"""
import collections, re
import fingerprint as FP
VARARG = re.compile(r'^[ \t]*local\s+\w+\s*,\s*(\w+)\s*=\s*\.\.\.', re.M)
QUOTED = re.compile(r'"((?:\\.|[^"\\\n])*)"|\'((?:\\.|[^\'\\\n])*)\'')


def never_set(srcs, data=()):
    """{ name: [(file, line), ...] }. srcs: { file: source }; data: files that are only tables (looked through for what they set, not for what they ask)"""
    asked, sets = collections.defaultdict(list), set()
    for rel, s in sorted(srcs.items()):
        m = VARARG.search(s)
        if not m: continue
        ns = re.escape(m[1])
        code = s if rel in data else FP.strip_comments(s)
        # (handed over as a name: ns.Pack("QUESTS", ...), ns["QUESTS"] = ..., rawset(ns, "QUESTS"); any quoted name where the file does ns[k] = ...)
        sets.update(re.findall(r'(?<![\w.:])%s(?:[.:]\w+\s*\(|\s*\[|\s*,)\s*["\'](\w+)["\']' % ns, code))
        if re.search(r'(?<![\w.:])%s\[[^\]"\']+\]\s*=(?!=)' % ns, code): sets.update(a or b for a, b in QUOTED.findall(code))
        sets.update(re.findall(r'\bfunction\s+%s\.(\w+)\s*\(' % ns, code))
        sets.update(re.findall(r'(?<![\w.:])%s\.(\w+)(?=\s*(?:,\s*[\w.\[\]"]+\s*)*=(?!=))' % ns, code))
        if rel in data: continue
        raw, code = s.split('\n'), QUOTED.sub('""', code)
        for n, ln in enumerate(code.split('\n'), 1):
            for x in re.finditer(r'(?<![\w.:])%s\.(\w+)' % ns, ln):
                if not (n <= len(raw) and re.search(r'--.*(\(tests\)|gate: ok)', raw[n - 1])): asked[x[1]].append((rel, n))
    return {k: v for k, v in asked.items() if k not in sets}


def said(name, at):
    return f'{at[0][0]}:{at[0][1]}: asks its own table for "{name}", which no file of the addon sets ({len(at)} place{"s" if len(at) > 1 else ""}): what hangs on it never happens. A wrong name, or a leftover to take out; meant: "-- gate: ok <why>" on the line'
