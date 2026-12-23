// RestedXP event list -> one real event per quest step. RXP repeats ".turnin X" at every visit to the NPC
// (conditional: .isQuestComplete / #optional), and ".accept" likewise; only one of each happens in game.
// Rules: accept = first accept; do = last 'complete' (objectives finish there); turnin = first turnin after
// the last 'complete' (or after the accept when the quest has no objectives). Turnins with no accept before
// them (quest picked up from an item/started elsewhere) keep their first occurrence.
module.exports = function rxpEv(ev) {
  const firstA = {}, lastDo = {};
  ev.forEach((e, i) => { if (e[0] === 'accept' && firstA[e[1]] == null) firstA[e[1]] = i; if (e[0] === 'complete') lastDo[e[1]] = i; });
  const done = new Set(), out = [];
  ev.forEach((e, i) => {
    const [t, q] = e;
    if (t === 'accept') { if (firstA[q] === i && !done.has(q)) out.push(['accept', q]); return; }
    if (t === 'complete') { if (lastDo[q] === i) out.push(['do', q]); return; }
    if (t === 'turnin') {
      if (done.has(q)) return;
      const after = Math.max(lastDo[q] != null ? lastDo[q] : -1, firstA[q] != null ? firstA[q] : -1);
      if (i < after) return;
      done.add(q); out.push(['turnin', q]);
    }
  });
  return out;
};
