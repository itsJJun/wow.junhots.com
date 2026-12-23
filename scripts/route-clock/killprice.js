// (23 Dec 2026) What a monster above your level costs: a kill takes 42 s at your own level; above it that time grows with
//  - the monster's health: ExpectedStat of the Forever client (CreatureHealth by level, read back in game at level 19: 572 both ways),
//  - what misses or is resisted: Classic hit tables, checked against 4.6 million lines of Forever dungeon logs up to +3
//    (own-weights/research2/assumption-check.md row 25); +4 and more are the table's own next steps.
// NOT priced, no number for them: glancing blows and armour of higher monsters, the longer rest after a harder fight beyond the
// same factor, elites (one reading only: 3 times the health) and deaths. For those the fence stays: nothing more than FENCE levels above you.
// Monster levels are averages per quest, some spoiled by a high-level namesake: never taken above the quest's own level.
const fs = require('fs'), HP = [0];
for (const l of fs.readFileSync(__dirname + '/expected-stat.csv', 'utf8').trim().split('\n').slice(1)) { const c = l.split(','); if (c[1] === '-2' && c[11] === '0') HP[+c[12]] = +c[2]; }
const FENCE = 99, ELX = 1,   // (99 = no fence: main's and RestedXP's routes were not planned with one, so it would count against them only)
  CASTER = new Set(['Mage', 'Warlock', 'Priest']);
const MISS = { spell: [4, 5, 6, 17, 28, 39, 50, 61, 72, 83, 94], hit: [5, 5.5, 6, 8, 9, 10, 11, 12, 13, 14, 15] };
const at = (a, x) => { const i = Math.max(0, Math.min(a.length - 1, Math.floor(x))), j = Math.min(a.length - 1, i + 1); return a[i] + (a[j] - a[i]) * (x - i); };
// how many times longer than a monster of your level
const factor = (cls, pl, ml, el) => { const d = ml - pl; if (d <= 0) return el ? ELX : 1; const m = MISS[CASTER.has(cls) ? 'spell' : 'hit']; return at(HP, ml) / HP[pl] * (100 - m[0]) / (100 - at(m, d)) * (el ? ELX : 1); };
const cap = (ml, ql) => ql > 0 ? Math.min(ml, ql) : ml;
// extra seconds of quest x's kills (K = [[level, elite, count]]) at player level pl; kills capped by the objective time like the XP
const extra = (cls, x, K, pl) => { let n0 = 0; for (const k of K || []) n0 += k[2]; if (!n0 || !x) return 0; const f = Math.min(1, (x[20] || 0) / 42 / n0); let s = 0; for (const [ml, el, n] of K) s += n * f * 42 * (factor(cls, pl, cap(ml, x[1]), el) - 1); return s; };
// the fence: lowest level these kills are done at
const least = (x, K) => { let m = 0; for (const [ml, , n] of K || []) if (n > 0) m = Math.max(m, Math.round(cap(ml, x ? x[1] : 0)) - FENCE); return m; };
module.exports = { factor, extra, least, HP, FENCE };
