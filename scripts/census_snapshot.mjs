// Who plays (/census/): writes the page's built-in copy of the census, public/census/data.json.
// The live page reads /api/census/full (the Worker refreshes it daily); this copy is only used when that is not there
// (local checks, or before the Worker has stored one). Same code as the Worker: makeFull in src/census.js.
//   node scripts/census_snapshot.mjs            fetch classicplus.io now
//   node scripts/census_snapshot.mjs meta.json levels.json   use saved files
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { makeFull } = await import(path.join(repo, 'src/census.js'));
const [m, l] = process.argv.slice(2);
const get = async p => (await fetch('https://classicplus.io/api/' + p, { headers: { accept: 'application/json' } })).json();
const meta = m ? JSON.parse(fs.readFileSync(m)) : await get('census');
const lv = l ? JSON.parse(fs.readFileSync(l)) : await get('census/levels');
const out = path.join(repo, 'public/census/data.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(makeFull(meta, lv)));
console.log('census', lv.snapshotDate, fs.statSync(out).size, 'bytes');
