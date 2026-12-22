// What does not line up on a page: near-miss edges, uneven gaps and heights, icon and text not level, a last card left alone.
// The designer's measuring tool (22 Dec, Jun: "everything to align and organized"). check-site.cjs "lineup" runs it on every page;
// by hand: node scripts/align.cjs <url> [width=1440] [height=1000]
module.exports.audit=async(page,scope='main')=>page.evaluate(scope=>{
  const out=[],vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>3&&r.height>3&&s.visibility!='hidden'&&s.display!='none'&&+s.opacity>.05&&s.position!='absolute'&&s.position!='fixed'};
  const nm=e=>{let c=(typeof e.className=='string'?e.className.trim().split(/\s+/).slice(0,2).join('.'):'');return e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(c?'.'+c:'')};
  const tx=e=>(e.innerText||'').trim().replace(/\s+/g,' ').slice(0,28);
  const add=(k,p,m)=>out.push({k,p:nm(p),y:Math.round(p.getBoundingClientRect().top+scrollY),m});
  const root=document.querySelector(scope)||document.body;
  for(const p of [root,...root.querySelectorAll('*')]){
    if(!vis(p)||p.closest('svg,canvas,table,.chart,.tree,.tt-tree'))continue;
    const k=[...p.children].filter(vis);if(k.length<2)continue;
    const b=k.map(e=>({e,r:e.getBoundingClientRect()}));
    const disp=getComputedStyle(p).display;if(/inline$/.test(disp))continue;
    if(k.some(e=>getComputedStyle(e).display.startsWith('inline')&&!/flex|grid/.test(disp)))continue;
    // rows
    const rows=[];for(const x of b){const q=rows.find(R=>{const a=R[0].r;return Math.min(a.bottom,x.r.bottom)-Math.max(a.top,x.r.top)>Math.min(a.height,x.r.height)*.6});q?q.push(x):rows.push([x])}
    // stacked: left / right near miss
    const col=rows.map(R=>R[0]);
    for(let i=1;i<col.length;i++){if(Math.abs(col[i].r.right-col[i-1].r.right)<1.2||/right|end|center/.test(getComputedStyle(col[i].e).textAlign+getComputedStyle(p).justifyItems+(getComputedStyle(p).flexDirection=='column'?getComputedStyle(p).alignItems:'')))continue;const d=Math.abs(col[i].r.left-col[i-1].r.left);if(d>.9&&d<=6)add('left edge',p,`${d.toFixed(1)} px: "${tx(col[i-1].e)}" / "${tx(col[i].e)}"`)}
    const same=k.every(e=>e.tagName==k[0].tagName&&e.classList[0]==k[0].classList[0]);
    for(const R of rows){if(R.length<2)continue;
      if(same){const h=R.map(x=>x.r.height),d=Math.max(...h)-Math.min(...h);if(d>.9&&(R[0].r.height>24))add('height',p,`${d.toFixed(1)} px in a row: ${R.slice(0,3).map(x=>'"'+tx(x.e)+'"').join(' ')}`);
        const g=R.slice(1).map((x,i)=>x.r.left-R[i].r.right);if(g.length>1&&Math.max(...g)-Math.min(...g)>1.5&&Math.max(...g)-Math.min(...g)<12)add('gap across',p,g.slice(0,6).map(v=>v.toFixed(1)).join(', '))}
      else{const c=R.map(x=>(x.r.top+x.r.bottom)/2),s=getComputedStyle(p);if(/flex/.test(s.display)&&s.alignItems=='center'){}else for(let i=1;i<R.length;i++){const a=R[i-1],z=R[i];if(a.r.height<46&&z.r.height<46){const d=Math.abs(c[i]-c[i-1]);if(d>1.5&&d<=6&&s.alignItems!='baseline')add('not level',p,`${d.toFixed(1)} px: ${nm(a.e)} "${tx(a.e)}" / ${nm(z.e)} "${tx(z.e)}"`)}}}}
    if(same&&rows.length>1){const g=rows.slice(1).map((R,i)=>Math.min(...R.map(x=>x.r.top))-Math.max(...rows[i].map(x=>x.r.bottom)));const d=Math.max(...g)-Math.min(...g);if(g.length>1&&d>1.5&&d<16)add('gap down',p,`${Math.min(...g).toFixed(1)} to ${Math.max(...g).toFixed(1)} px between "${tx(rows[0][0].e)}"...`);
      const n=rows.map(R=>R.length),L=n.pop();if(Math.max(...n)>=3&&L==1&&rows.at(-1)[0].r.height>40&&rows.at(-1)[0].r.width<p.getBoundingClientRect().width*.9&&!p.matches('#grid, #craftGrid, #buyGrid, #dealGrid, #bbGrid'))   /* (lists of whatever pays today have any number of cards) */add('lonely card',p,`${Math.max(...n)} per row, last row 1: "${tx(rows.at(-1)[0].e)}"`)}
  }
  // section edges: big blocks that miss the page's left or right edge by a little
  const R=root.getBoundingClientRect(),pl=parseFloat(getComputedStyle(root).paddingLeft)||0,L0=R.left+pl;
  const secs=[...root.querySelectorAll(':scope > *, :scope > * > *')].filter(vis);
  for(const e of secs){if(e.getBoundingClientRect().bottom<0)continue;const d=e.getBoundingClientRect().left-L0;if(Math.abs(d)>.9&&Math.abs(d)<=12)out.push({k:'page edge',p:nm(e),y:Math.round(e.getBoundingClientRect().top+scrollY),m:`${d.toFixed(1)} px off the page's left edge "${tx(e)}"`})}
  const seen={};return out.filter(o=>{const q=o.k+o.p+o.m.replace(/".*/,'');seen[q]=(seen[q]||0)+1;o.n=0;return seen[q]==1}).map(o=>({...o,n:seen[o.k+o.p+o.m.replace(/".*/,'')]}));
},scope);
if(require.main===module)(async()=>{const {chromium}=require('playwright');const [,,u,w=1440,h=1000,s='main']=process.argv;const b=await chromium.launch();const m=+w<500;
  const c=await b.newContext({viewport:{width:+w,height:+h},isMobile:m,hasTouch:m});const p=await c.newPage();await p.goto(u,{waitUntil:'load',timeout:60000});await p.waitForTimeout(4000);
  const r=await module.exports.audit(p,s);console.log(`${u} @${w}: ${r.length}`);for(const o of r)console.log(`  [${o.k}] ${o.p} y=${o.y} ${o.n>1?'x'+o.n+' ':''}${o.m}`);await b.close()})();
