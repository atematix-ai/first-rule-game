// Registry of space generators. Each: (api, spaceDef, rng) => fills boxes/marks/lights/props.
import { arena } from './arena.js';
import { m_gate, m_cloth, m_tram, m_roofs, m_spice, m_clock } from './market.js';
export const GENERATORS = { arena, m_gate, m_cloth, m_tram, m_roofs, m_spice, m_clock };
