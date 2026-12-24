// The data problems check-level-route.cjs counts (its "order" jobs), on every route file at once and in seconds: the same person twice at a stop, an
// objective line away from its monsters, an extra city trip, a drop quest without its "only if it drops" (23 Dec: 26 routes failed two hours into the checks).
//   node scripts/check-route-data-kinds.cjs
const fs=require('fs'),W=require('path').join(__dirname,'..')+'/',D=W+'public/level-route/data/',J=f=>JSON.parse(fs.readFileSync(f)),M=J(D+'route-meta.json');process.chdir(W);
const mg=require(W+'scripts/route-npc-merge.cjs'),gd=require(W+'scripts/route-gamedata.cjs'),cm=require(W+'scripts/route-citymerge.cjs'),df=require(W+'scripts/route-dropflag.cjs');const c={};
// a line in the other side's city or start zone (23 Dec: Investigate the Blue Recluse sent Alliance mages to the Undercity). Gnomeregan's lines are
// inside its dungeon; The Last Barov (5344) is in Tirisfal for both sides.
const SIDE={A:[1637,1638,1497,14,215,85],H:[1519,1537,1657,12,1,141]},OKQ=new Set([5344]);
for(const f of fs.readdirSync(D+'routes').sort()){if(/-opt/.test(f))continue;const R=J(D+'routes/'+f),a=(k,x)=>{(c[k]=c[k]||[]).push(f.replace('.json','')+' '+x)};
 mg.find(R,M).forEach(x=>a('npc twice',x.npc+' '+x.name+' '+x.i)); gd.find(R,D).forEach(x=>a('objective away',x.q+' '+x.i)); cm.find(R,M.quests).forEach(x=>a('city '+x.kind,x.q+' '+x.lines+' '+x.i));
 R.steps.forEach((s,i)=>{if(!s.q||!['accept','turnin','do'].includes(s.t))return;if(SIDE[R.fac[0]].includes(s.z)&&!s.in&&!OKQ.has(s.q))a("other side's zone",s.q+' '+s.t+' '+i);const r=df.rootOf(s.q);if(!!r!==!!s.rd||r&&s.rd[0]!==r)a('dropflag',s.q+' '+i)});}
// a quest item under a name the game no longer uses (23 Dec: Comar's Heart is Corma's Heart, Barak's Head is Kodobane's Head): the quest page has the game's own names
// (these name the place or the monster on purpose, not the item)
const OWN=new Set([1920,1960,4121,4726,5088,6022,94497,94499,94500].map(String));
{const Q={},I=new Set(Object.values(J(W+'public/item/data/index.json').i).map(x=>x[0])),T=W+'public/quest/data/';for(const f of fs.readdirSync(T))if(/^q[0-9]+\.json$/.test(f))Object.assign(Q,J(T+f));
 for(const q in M.quests){const l=M.quests[q],o=l[6]==='loot'&&Array.isArray(l[8])?l[8]:[],g=((Q[q]||{}).o||[]).filter(x=>x.k==='i');if(OWN.has(q)||!o.length||o.length!==g.length)continue;
  o.forEach(e=>{if(e&&typeof e[0]==='string'&&e[0]&&!I.has(e[0])&&!g.some(x=>x.n===e[0]))(c['old item name']=c['old item name']||[]).push(q+' '+e[0]+' is now '+g.map(x=>x.n).join(' / '))});}}
for(const k in c)console.log(k,c[k].length,'\n   '+c[k].slice(0,12).join('\n   '));if(!Object.keys(c).length)console.log('data kinds: 0 problems');process.exit(Object.keys(c).length?1:0);
