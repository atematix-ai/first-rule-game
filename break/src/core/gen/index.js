// Registry of space generators. Each: (api, spaceDef, rng) => fills boxes/marks/lights/props.
import { arena } from './arena.js';
import { m_gate, m_cloth, m_tram, m_roofs, m_spice, m_clock } from './market.js';
import { o_lobby, o_back, o_stage, o_metro, o_tunnel, o_cistern } from './opera.js';
import { p_quay, p_stacks, p_ship, p_cranes, p_dock, p_scale } from './port.js';
import { g_atrium, g_office, g_maze, g_servers, g_facade, g_dome } from './tower.js';
import { c_bridge, c_street, c_factory, c_room, c_spine, c_heart } from './core.js';
import { c_quarter } from './quarter.js';
import { n_bank, n_hospital, n_lab, n_port } from './city.js';
import { b_hall, b_plaza } from './base.js';
import { b_streets } from './streets.js';
export const GENERATORS = { b_streets, n_hospital, n_port, n_bank, n_lab, arena, m_gate, m_cloth, m_tram, m_roofs, m_spice, m_clock, o_lobby, o_back, o_stage, o_metro, o_tunnel, o_cistern, p_quay, p_stacks, p_ship, p_cranes, p_dock, p_scale, g_atrium, g_office, g_maze, g_servers, g_facade, g_dome, c_bridge, c_street, c_factory, c_room, c_spine, c_heart, b_hall, b_plaza, c_quarter };
