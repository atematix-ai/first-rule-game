// Line icons for the things that have no photograph: scrap, spare parts, food, bandages, plates, rounds, shards.
const P = {
  scrap: 'M6 30l9-16 12 3 4-9 13 6-5 14 5 9-15 5-10-3-8 3zM15 14l5 11 11 1M27 17l4 9 8 2M20 25l-3 14',
  parts: 'M24 9l3 5 6-1 2 6 6 3-2 5 3 5-5 4v6l-6 1-4 5-5-3-6 2-3-5-6-2 1-6-4-4 4-5-1-6 6-2 3-6zM24 19a6 6 0 100 12 6 6 0 000-12',
  food: 'M12 13c0-3 24-3 24 0v23c0 4-24 4-24 0zM12 13c0 4 24 4 24 0M12 20c0 4 24 4 24 0M12 31c0 4 24 4 24 0',
  med: 'M17 10h14a7 7 0 017 7v14a7 7 0 01-7 7H17a7 7 0 01-7-7V17a7 7 0 017-7zM24 16v16M16 24h16',
  armor: 'M11 13l7-4h12l7 4 2 12-3 14H12L9 25zM15 17h18M14 25h20M16 33h16',
  ap: 'M14 40V20l4-11 4 11v20zM27 40V20l4-11 4 11v20zM14 32h8M27 32h8M18 9v11M31 9v11',
  fire: 'M24 7c2 8 11 11 11 21a11 11 0 01-22 0c0-6 4-8 5-13 3 2 4 4 4 7 3-3 4-8 2-15zM24 39c-4 0-5-3-5-5 0-3 3-4 5-7 2 3 5 4 5 7 0 2-1 5-5 5',
  shard: 'M24 6l11 18-11 18-11-18zM24 6v36M13 24h22', ammo: 'M12 18h24v20H12zM12 25h24M18 18v-6h12v6',
};
export function icon(id, cls = 'ic') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', P[id] || P.scrap); s.append(p); return s; }
