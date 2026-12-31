// Long challenges (data/ranks.json -> feats): counters that only ever grow, three steps each. Every step pays shards
// once, and the last one opens an outfit. Counted at the end of a run from the simulation's own tally.
export const featOf = (D, id) => D.ranks.feats.find((f) => f.id === id);
export const featTier = (D, loop, id) => { const F = featOf(D, id), v = loop?.f?.[id] || 0; return F ? F.n.filter((n) => v >= n).length : 0; };
export function cleanFeats(D, f) { const o = {}; for (const F of D.ranks.feats) { const v = f?.[F.id]; if (Number.isFinite(v) && v >= 1) o[F.id] = Math.min(1e6, Math.floor(v)); } return o; }
// what one run adds to a counter
function gained(key, r, T) {
  switch (key) {
    case 'raid': return r.phase === 'raid' && r.won ? 1 : 0;
    case 'home': return r.phase === 'night' && r.won && !r.contract ? 1 : 0;
    case 'stand': return r.phase === 'day' && r.won && !r.contract ? 1 : 0;
    case 'people': return r.phase === 'night' && r.won ? r.people || 0 : 0;
    case 'clean': return r.won && !(T.death > 0) ? 1 : 0;
    default: return T[key] || 0;
  }
}
export function settleFeats(D, o, r, T, gain) {
  let pay = 0; o.f ||= {}; if (!r.tally) return pay;
  for (const F of D.ranks.feats) { const n = gained(F.key, r, T); if (!(n > 0)) continue; const was = featTier(D, o, F.id); o.f[F.id] = Math.min(1e6, (o.f[F.id] || 0) + Math.floor(n)); for (let t = was; t < featTier(D, o, F.id); t++) { pay += F.pay[t]; (gain.feats ||= []).push(`${F.name} ${['١', '٢', '٣'][t]}`); } }
  return pay;
}
