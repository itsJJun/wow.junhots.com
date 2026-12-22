// Home's Patch notes: writes the copy the page is built with, public/data/notes.json (build_site.py puts its html in Home).
// The live page then asks /api/notes, which the Worker keeps fresh; this copy shows until that answers. Same code: src/notes.js.
//   node scripts/notes_snapshot.mjs              read Blizzard's site now
//   node scripts/notes_snapshot.mjs post.html    use a saved copy of the post
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = await import(path.join(repo, 'src/notes.js'));
const out = path.join(repo, 'public/data/notes.json');
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).notes : null;
const v = process.argv[2] ? N.makeNotes(N.parsePost(fs.readFileSync(process.argv[2], 'utf8'), 'https://worldofwarcraft.blizzard.com/en-us/news/24315281', 99), null) : await N.fetchNotes(old);
fs.writeFileSync(out, JSON.stringify({ sig: N.sigOf(v), read: v.read, html: N.renderNotes(v), notes: v }, null, 1) + '\n');
console.log('patch notes', v.days[0].d, v.days[0].n, 'changes;', fs.statSync(out).size, 'bytes');
