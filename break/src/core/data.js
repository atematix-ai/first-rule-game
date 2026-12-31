// Loads every data file through a reader (fetch in the browser, fs in Node).
export const FILES = ['balance.json', 'weapons.json', 'enemies.json', 'powers.json', 'upgrades.json', 'chars.json', 'story.json', 'slots.json', 'cines.json', 'base.json', 'loot.json', 'gear.json', 'city.json', 'hq.json', 'quests.json', 'ranks.json', 'chat.json', 'endless.json'];
export const LEVELS = ['arena', 'd1', 'd2', 'd3', 'd4', 'd5', 'base', 'night', 'scav', 'day', 'raid'];
export async function loadData(read) {
  const D = {};
  await Promise.all(FILES.map(async (f) => { try { D[f.replace('.json', '')] = await read(f); } catch { D[f.replace('.json', '')] = null; } }));
  D.rounds = D.weapons?.rounds || {};
  D.levels = {};
  await Promise.all(LEVELS.map(async (l) => { try { D.levels[l] = await read('districts/' + l + '.json'); } catch { /* not built yet */ } }));
  return D;
}
export const browserReader = (base = 'data/') => async (f) => { const r = await fetch(base + f, { cache: 'no-store' }); if (!r.ok) throw new Error(f); return r.json(); };
