import type {
  BikePartDef,
  ContainerDef,
  LockerDef,
  Position3D,
  WallDef,
  ZoneDef,
} from './types';

/**
 * Massive 96m x 80m multi-room abandoned industrial factory blueprint.
 * Coordinate convention: +X East, -X West, +Z South, -Z North, +Y Up.
 */
export const FACTORY_BOUNDS = {
  minX: -48,
  maxX: 48,
  minZ: -40,
  maxZ: 40,
  wallHeight: 5.4,
};

/** Safe Day 1-4 spawn inside the enclosed Holding Cell facing North (-Z) toward the cell doorway. */
export const PLAYER_CELL_SPAWN: Position3D = [-41, 0, 33];

/** Garage Bay escape motorbike coordinates (facing South +Z toward the massive Exit Shutter). */
export const MOTORBIKE_POS: Position3D = [0, 0, 31.5];

/** Corrugated Exit Shutter Door along South wall of Garage Bay. */
export const EXIT_SHUTTER_POS: Position3D = [0, 0, 40.1];

/** Stalker initial spawn (far NE Storage Warehouse so every day opens with tense exploration). */
export const STALKER_SPAWN: Position3D = [36, 0, -30];

/** 12 Distinct Enclosed Factory Rooms & Connecting Corridors. */
export const FACTORY_ZONES: readonly ZoneDef[] = [
  {name: 'HOLDING CELL', minX: -48, maxX: -32, minZ: 24, maxZ: 40, accent: '#94a3b8'},
  {name: 'SECURITY ROOM', minX: -32, maxX: -14, minZ: 24, maxZ: 40, accent: '#60a5fa'},
  {name: 'GARAGE BAY', minX: -14, maxX: 14, minZ: 20, maxZ: 40, accent: '#10b981'},
  {name: 'BREAK ROOM', minX: 14, maxX: 30, minZ: 22, maxZ: 40, accent: '#c084fc'},
  {name: 'FOREMAN OFFICE', minX: 30, maxX: 48, minZ: 22, maxZ: 40, accent: '#facc15'},
  {name: 'ASSEMBLY WORKSHOP', minX: -48, maxX: -24, minZ: -12, maxZ: 16, accent: '#f59e0b'},
  {name: 'BOILER FURNACE', minX: -48, maxX: -20, minZ: -40, maxZ: -12, accent: '#f97316'},
  {name: 'CHEMICAL LAB', minX: -20, maxX: 16, minZ: -40, maxZ: -16, accent: '#22c55e'},
  {name: 'GENERATOR HALL', minX: -20, maxX: 16, minZ: -12, maxZ: 14, accent: '#eab308'},
  {name: 'TOOL VAULT', minX: 20, maxX: 48, minZ: -4, maxZ: 16, accent: '#38bdf8'},
  {name: 'STORAGE WAREHOUSE', minX: 20, maxX: 48, minZ: -40, maxZ: -4, accent: '#818cf8'},
  {name: 'MAIN CORRIDOR', minX: -48, maxX: 48, minZ: -40, maxZ: 40, accent: '#94a3b8'},
];

export function getZoneNameAt(x: number, z: number): string {
  if (z > 40.5) return 'FACTORY ROAD';
  for (let i = 0; i < FACTORY_ZONES.length - 1; i++) {
    const zDef = FACTORY_ZONES[i];
    if (x >= zDef.minX && x <= zDef.maxX && z >= zDef.minZ && z <= zDef.maxZ) {
      return zDef.name;
    }
  }
  return 'MAIN CORRIDOR';
}

/**
 * 16 Interactive Searchable Drawers, Cupboards, and Tables across the factory rooms.
 * Only 5 hold the hidden motorbike parts — others are empty or dusty decoys for true horror scavenging!
 */
export const FACTORY_CONTAINERS: readonly ContainerDef[] = [
  // --- Assembly Workshop (Far West) ---
  {
    id: 'cnt-asm-drawer',
    kind: 'drawer',
    label: 'Tool Chest Drawer',
    zone: 'ASSEMBLY WORKSHOP',
    position: [-45.5, 0, -4],
    rotY: -Math.PI / 2, // faces East (+X)
    itemSpot: [-44.65, 0.86, -4],
    colliderSize: [1.3, 1.15, 1.5],
  },
  {
    id: 'cnt-asm-table',
    kind: 'table',
    label: 'Assembly Workbench',
    zone: 'ASSEMBLY WORKSHOP',
    position: [-34, 0, 8],
    rotY: 0,
    itemSpot: [-34, 0.94, 8],
    colliderSize: [2.6, 0.9, 1.2],
  },
  {
    id: 'cnt-asm-cupboard',
    kind: 'cupboard',
    label: 'Steel Parts Cupboard',
    zone: 'ASSEMBLY WORKSHOP',
    position: [-45.6, 0, 10],
    rotY: -Math.PI / 2,
    itemSpot: [-45.1, 1.12, 10],
    colliderSize: [1.1, 2.2, 1.6],
  },

  // --- Boiler Furnace Room (Far North-West) ---
  {
    id: 'cnt-boiler-cupboard',
    kind: 'cupboard',
    label: 'Boiler Supply Cupboard',
    zone: 'BOILER FURNACE',
    position: [-45.6, 0, -34],
    rotY: -Math.PI / 2, // faces East (+X)
    itemSpot: [-45.05, 1.05, -34],
    colliderSize: [1.1, 2.2, 1.6],
  },
  {
    id: 'cnt-boiler-drawer',
    kind: 'drawer',
    label: 'Rusty Valve Drawer',
    zone: 'BOILER FURNACE',
    position: [-29, 0, -38.4],
    rotY: Math.PI, // faces South (+Z)
    itemSpot: [-29, 0.86, -37.55],
    colliderSize: [1.5, 1.15, 1.3],
  },

  // --- Chemical Lab (Far North-Center) ---
  {
    id: 'cnt-chem-table',
    kind: 'table',
    label: 'Chemical Lab Table',
    zone: 'CHEMICAL LAB',
    position: [-2, 0, -35.5],
    rotY: Math.PI,
    itemSpot: [-2, 0.96, -35.5],
    colliderSize: [2.8, 0.9, 1.3],
  },
  {
    id: 'cnt-chem-cupboard',
    kind: 'cupboard',
    label: 'Hazmat Cupboard',
    zone: 'CHEMICAL LAB',
    position: [13.5, 0, -36],
    rotY: Math.PI / 2, // faces West (-X)
    itemSpot: [12.95, 1.12, -36],
    colliderSize: [1.1, 2.2, 1.6],
  },

  // --- Storage Warehouse (Far North-East) ---
  {
    id: 'cnt-sto-cupboard',
    kind: 'cupboard',
    label: 'Warehouse Tool Cupboard',
    zone: 'STORAGE WAREHOUSE',
    position: [45.6, 0, -34],
    rotY: Math.PI / 2, // faces West (-X)
    itemSpot: [45.05, 1.08, -34],
    colliderSize: [1.1, 2.2, 1.6],
  },
  {
    id: 'cnt-sto-drawer',
    kind: 'drawer',
    label: 'Shipping Manifest Drawer',
    zone: 'STORAGE WAREHOUSE',
    position: [36, 0, -38.4],
    rotY: Math.PI, // faces South (+Z)
    itemSpot: [36, 0.86, -37.55],
    colliderSize: [1.5, 1.15, 1.3],
  },
  {
    id: 'cnt-sto-table',
    kind: 'table',
    label: 'Packing Table',
    zone: 'STORAGE WAREHOUSE',
    position: [26, 0, -14],
    rotY: 0,
    itemSpot: [26, 0.94, -14],
    colliderSize: [2.4, 0.9, 1.2],
  },

  // --- Tool Vault (Mid-East) ---
  {
    id: 'cnt-vault-drawer',
    kind: 'drawer',
    label: 'Mechanic Drawer',
    zone: 'TOOL VAULT',
    position: [45.5, 0, 8],
    rotY: Math.PI / 2,
    itemSpot: [44.65, 0.86, 8],
    colliderSize: [1.3, 1.15, 1.5],
  },
  {
    id: 'cnt-vault-cupboard',
    kind: 'cupboard',
    label: 'Heavy Parts Cupboard',
    zone: 'TOOL VAULT',
    position: [34, 0, -2.5],
    rotY: Math.PI,
    itemSpot: [34, 1.1, -1.95],
    colliderSize: [1.6, 2.2, 1.1],
  },

  // --- Foreman Office (Far South-East) ---
  {
    id: 'cnt-office-drawer',
    kind: 'drawer',
    label: "Foreman's Desk Drawer",
    zone: 'FOREMAN OFFICE',
    position: [43.5, 0, 34.5],
    rotY: 0, // faces North (-Z)
    itemSpot: [43.5, 0.86, 33.65],
    colliderSize: [2.2, 1.0, 1.3],
  },
  {
    id: 'cnt-office-cupboard',
    kind: 'cupboard',
    label: 'Archive Filing Cupboard',
    zone: 'FOREMAN OFFICE',
    position: [46.2, 0, 26],
    rotY: Math.PI / 2,
    itemSpot: [45.65, 1.1, 26],
    colliderSize: [1.1, 2.2, 1.6],
  },

  // --- Security Room & Break Room (South Wing decoys) ---
  {
    id: 'cnt-sec-drawer',
    kind: 'drawer',
    label: 'Guard Desk Drawer',
    zone: 'SECURITY ROOM',
    position: [-23, 0, 36.5],
    rotY: 0,
    itemSpot: [-23, 0.86, 35.65],
    colliderSize: [1.8, 1.0, 1.3],
  },
  {
    id: 'cnt-break-table',
    kind: 'table',
    label: 'Break Room Table',
    zone: 'BREAK ROOM',
    position: [22, 0, 33],
    rotY: 0,
    itemSpot: [22, 0.94, 33],
    colliderSize: [2.4, 0.9, 1.3],
  },
];

/**
 * 5 Scavengeable Motorbike Parts spread FAR APART across 5 opposite rooms,
 * hidden inside drawers, cupboards, and on a lab table!
 */
export const BIKE_PARTS: readonly BikePartDef[] = [
  {
    id: 'spark_plug',
    name: 'Spark Plug',
    zone: 'ASSEMBLY WORKSHOP',
    containerId: 'cnt-asm-drawer',
    position: [-44.65, 0.88, -4],
    color: '#38bdf8',
  },
  {
    id: 'fuel_can',
    name: 'Fuel Can',
    zone: 'BOILER FURNACE',
    containerId: 'cnt-boiler-cupboard',
    position: [-45.05, 1.05, -34],
    color: '#ef4444',
  },
  {
    id: 'battery_pack',
    name: 'Battery Pack',
    zone: 'CHEMICAL LAB',
    containerId: 'cnt-chem-table',
    position: [-2, 1.06, -35.5],
    color: '#22c55e',
  },
  {
    id: 'drive_chain',
    name: 'Drive Chain',
    zone: 'STORAGE WAREHOUSE',
    containerId: 'cnt-sto-cupboard',
    position: [45.05, 1.08, -34],
    color: '#f59e0b',
  },
  {
    id: 'ignition_key',
    name: 'Ignition Key',
    zone: 'FOREMAN OFFICE',
    containerId: 'cnt-office-drawer',
    position: [43.5, 0.88, 33.65],
    color: '#facc15',
  },
];

/**
 * 20 Steel Hiding Lockers distributed across every single room & corridor.
 * rotY convention: local front door faces -Z.
 */
export const FACTORY_LOCKERS: readonly LockerDef[] = [
  // Holding Cell & Security Room
  {id: 'lk-cell-1', zone: 'HOLDING CELL', position: [-46.8, 0, 36], rotY: -Math.PI / 2, exitPos: [-45.2, 0, 36]},
  {id: 'lk-sec-1', zone: 'SECURITY ROOM', position: [-30.8, 0, 35], rotY: -Math.PI / 2, exitPos: [-29.2, 0, 35]},
  // South Hallway & Garage Bay
  {id: 'lk-gar-1', zone: 'GARAGE BAY', position: [-12.8, 0, 32], rotY: -Math.PI / 2, exitPos: [-11.2, 0, 32]},
  {id: 'lk-gar-2', zone: 'GARAGE BAY', position: [12.8, 0, 32], rotY: Math.PI / 2, exitPos: [11.2, 0, 32]},
  // Break Room & Foreman Office
  {id: 'lk-brk-1', zone: 'BREAK ROOM', position: [15.2, 0, 35], rotY: -Math.PI / 2, exitPos: [16.8, 0, 35]},
  {id: 'lk-brk-2', zone: 'BREAK ROOM', position: [28.8, 0, 35], rotY: Math.PI / 2, exitPos: [27.2, 0, 35]},
  {id: 'lk-off-1', zone: 'FOREMAN OFFICE', position: [31.2, 0, 36], rotY: -Math.PI / 2, exitPos: [32.8, 0, 36]},
  {id: 'lk-off-2', zone: 'FOREMAN OFFICE', position: [37, 0, 38.8], rotY: 0, exitPos: [37, 0, 37.2]},
  // Assembly Workshop
  {id: 'lk-asm-1', zone: 'ASSEMBLY WORKSHOP', position: [-46.8, 0, 3], rotY: -Math.PI / 2, exitPos: [-45.2, 0, 3]},
  {id: 'lk-asm-2', zone: 'ASSEMBLY WORKSHOP', position: [-25.2, 0, 12], rotY: Math.PI / 2, exitPos: [-26.8, 0, 12]},
  // Boiler Furnace Room
  {id: 'lk-boil-1', zone: 'BOILER FURNACE', position: [-46.8, 0, -21], rotY: -Math.PI / 2, exitPos: [-45.2, 0, -21]},
  {id: 'lk-boil-2', zone: 'BOILER FURNACE', position: [-21.2, 0, -34], rotY: Math.PI / 2, exitPos: [-22.8, 0, -34]},
  // Chemical Lab
  {id: 'lk-chem-1', zone: 'CHEMICAL LAB', position: [-18.8, 0, -34], rotY: -Math.PI / 2, exitPos: [-17.2, 0, -34]},
  {id: 'lk-chem-2', zone: 'CHEMICAL LAB', position: [6, 0, -38.8], rotY: Math.PI, exitPos: [6, 0, -37.2]},
  // Generator Hall (Central)
  {id: 'lk-gen-1', zone: 'GENERATOR HALL', position: [-18.8, 0, 3], rotY: -Math.PI / 2, exitPos: [-17.2, 0, 3]},
  {id: 'lk-gen-2', zone: 'GENERATOR HALL', position: [14.8, 0, -4], rotY: Math.PI / 2, exitPos: [13.2, 0, -4]},
  // Tool Vault
  {id: 'lk-vlt-1', zone: 'TOOL VAULT', position: [46.8, 0, 1], rotY: Math.PI / 2, exitPos: [45.2, 0, 1]},
  {id: 'lk-vlt-2', zone: 'TOOL VAULT', position: [21.2, 0, 11], rotY: -Math.PI / 2, exitPos: [22.8, 0, 11]},
  // Storage Warehouse
  {id: 'lk-sto-1', zone: 'STORAGE WAREHOUSE', position: [46.8, 0, -20], rotY: Math.PI / 2, exitPos: [45.2, 0, -20]},
  {id: 'lk-sto-2', zone: 'STORAGE WAREHOUSE', position: [21.2, 0, -28], rotY: -Math.PI / 2, exitPos: [22.8, 0, -28]},
];

const H = FACTORY_BOUNDS.wallHeight;
const LH = 2.2; // Doorway overhead lintel height (3.2m door clearance underneath!)
const LBASE = 3.2;

/**
 * Complete structural walls, enclosed rooms, overhead doorway lintels,
 * and industrial machinery cover blocks.
 * Every doorway is 3.4m-4.0m wide with an overhead steel lintel so every room feels truly enclosed.
 */
export const FACTORY_WALLS: readonly WallDef[] = [
  // =========================================================================
  // 1. SEALED OUTER PERIMETER (96m x 80m)
  // =========================================================================
  {id: 'outer-n', x: 0, z: -40.5, w: 98, h: H, d: 1.0, style: 'outer'},
  {id: 'outer-w', x: -48.5, z: 0, w: 1.0, h: H, d: 82, style: 'outer'},
  {id: 'outer-e', x: 48.5, z: 0, w: 1.0, h: H, d: 82, style: 'outer'},
  // South outer wall left & right of Garage Bay Exit Shutter (gap x: -4.0..+4.0)
  {id: 'outer-s-l', x: -26, z: 40.5, w: 44, h: H, d: 1.0, style: 'outer'},
  {id: 'outer-s-r', x: 26, z: 40.5, w: 44, h: H, d: 1.0, style: 'outer'},

  // =========================================================================
  // 2. SOUTH WING ROOMS (Holding Cell, Security Room, Garage Bay, Break Room, Foreman Office)
  // =========================================================================
  // Holding Cell (x -48..-32, z 24..40) — Door North to South Corridor at x: -41..-37
  {id: 'cell-n-w', x: -44.5, z: 24, w: 7, h: H, d: 0.7, style: 'interior'},
  {id: 'cell-n-e', x: -34.5, z: 24, w: 5, h: H, d: 0.7, style: 'interior'},
  {id: 'cell-n-l', x: -39, z: 24, w: 4, h: LH, d: 0.7, baseY: LBASE, style: 'lintel', blocksSight: false},
  // Wall between Holding Cell & Security Room (x = -32, solid)
  {id: 'cell-sec-w', x: -32, z: 32, w: 0.7, h: H, d: 16, style: 'interior'},

  // Security Room (x -32..-14, z 24..40) — Door North at x: -25..-21
  {id: 'sec-n-w', x: -28.5, z: 24, w: 7, h: H, d: 0.7, style: 'interior'},
  {id: 'sec-n-e', x: -17.5, z: 24, w: 7, h: H, d: 0.7, style: 'interior'},
  {id: 'sec-n-l', x: -23, z: 24, w: 4, h: LH, d: 0.7, baseY: LBASE, style: 'lintel', blocksSight: false},
  // Wall between Security Room & Garage Bay (x = -14, solid south + doorway at z 21..25)
  {id: 'sec-gar-s', x: -14, z: 32.5, w: 0.8, h: H, d: 15, style: 'hazard'},

  // Garage Bay North Wall (z = 20, x -14..+14) — Wide central garage arch x: -4..+4
  {id: 'gar-n-w', x: -9, z: 20, w: 10, h: H, d: 0.8, style: 'hazard'},
  {id: 'gar-n-e', x: 9, z: 20, w: 10, h: H, d: 0.8, style: 'hazard'},
  {id: 'gar-n-l', x: 0, z: 20, w: 8, h: 1.6, d: 0.8, baseY: 3.8, style: 'lintel', blocksSight: false},
  // Wall between Garage Bay & Break Room (x = 14, solid south + doorway at z 20..24)
  {id: 'gar-brk-s', x: 14, z: 32, w: 0.8, h: H, d: 16, style: 'hazard'},

  // Break Room (x 14..30, z 22..40) — Door North at x: 20..24
  {id: 'brk-n-w', x: 17, z: 22, w: 6, h: H, d: 0.7, style: 'interior'},
  {id: 'brk-n-e', x: 27, z: 22, w: 6, h: H, d: 0.7, style: 'interior'},
  {id: 'brk-n-l', x: 22, z: 22, w: 4, h: LH, d: 0.7, baseY: LBASE, style: 'lintel', blocksSight: false},
  // Wall between Break Room & Foreman Office (x = 30, doorway at z 28..32)
  {id: 'brk-off-n', x: 30, z: 25, w: 0.7, h: H, d: 6, style: 'interior'},
  {id: 'brk-off-s', x: 30, z: 36, w: 0.7, h: H, d: 8, style: 'interior'},
  {id: 'brk-off-l', x: 30, z: 30, w: 0.7, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},

  // Foreman Office North Wall (z = 22, x 30..48) — Door North at x: 37..41
  {id: 'off-n-w', x: 33.5, z: 22, w: 7, h: H, d: 0.7, style: 'interior'},
  {id: 'off-n-e', x: 44.5, z: 22, w: 7, h: H, d: 0.7, style: 'interior'},
  {id: 'off-n-l', x: 39, z: 22, w: 4, h: LH, d: 0.7, baseY: LBASE, style: 'lintel', blocksSight: false},

  // =========================================================================
  // 3. WEST WING ROOMS (Assembly Workshop & Boiler Furnace Room)
  // =========================================================================
  // Assembly Workshop (x -48..-24, z -12..16)
  // South wall (z = 16) with door to South Corridor at x: -38..-34
  {id: 'asm-s-w', x: -43, z: 16, w: 10, h: H, d: 0.8, style: 'interior'},
  {id: 'asm-s-e', x: -29, z: 16, w: 10, h: H, d: 0.8, style: 'interior'},
  {id: 'asm-s-l', x: -36, z: 16, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},
  // East wall (x = -24, z -12..16) with door to West Corridor at z: 0..4
  {id: 'asm-e-n', x: -24, z: -6, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'asm-e-s', x: -24, z: 10, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'asm-e-l', x: -24, z: 2, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},

  // Boiler Furnace Room (x -48..-20, z -40..-12)
  // South wall separating Boiler & Assembly (z = -12) with doorway x: -36..-32
  {id: 'boil-s-w', x: -42, z: -12, w: 12, h: H, d: 0.8, style: 'interior'},
  {id: 'boil-s-e', x: -26, z: -12, w: 12, h: H, d: 0.8, style: 'interior'},
  {id: 'boil-s-l', x: -34, z: -12, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},
  // East wall separating Boiler & Chemical Lab (x = -20, z -40..-12) with doorway z: -26..-22
  {id: 'boil-e-n', x: -20, z: -33, w: 0.8, h: H, d: 14, style: 'interior'},
  {id: 'boil-e-s', x: -20, z: -17, w: 0.8, h: H, d: 10, style: 'interior'},
  {id: 'boil-e-l', x: -20, z: -24, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},

  // =========================================================================
  // 4. CENTRAL WING ROOMS (Chemical Lab & Generator Hall)
  // =========================================================================
  // Chemical Lab (x -20..16, z -40..-16)
  // South wall (z = -16) with central doorway x: -4..0
  {id: 'chem-s-w', x: -12, z: -16, w: 16, h: H, d: 0.8, style: 'interior'},
  {id: 'chem-s-e', x: 8, z: -16, w: 16, h: H, d: 0.8, style: 'interior'},
  {id: 'chem-s-l', x: -2, z: -16, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},
  // East wall (x = 16, z -40..-16) with doorway to East Corridor z: -28..-24
  {id: 'chem-e-n', x: 16, z: -34, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'chem-e-s', x: 16, z: -20, w: 0.8, h: H, d: 8, style: 'interior'},
  {id: 'chem-e-l', x: 16, z: -26, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},

  // Generator Hall (x -20..16, z -12..14) — 4 Doors (N, S, W, E) for tense stealth looping!
  // North wall (z = -12) door x: -4..0
  {id: 'gen-n-w', x: -12, z: -12, w: 16, h: H, d: 0.8, style: 'interior'},
  {id: 'gen-n-e', x: 8, z: -12, w: 16, h: H, d: 0.8, style: 'interior'},
  {id: 'gen-n-l', x: -2, z: -12, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},
  // South wall (z = 14) door x: -4..0
  {id: 'gen-s-w', x: -12, z: 14, w: 16, h: H, d: 0.8, style: 'hazard'},
  {id: 'gen-s-e', x: 8, z: 14, w: 16, h: H, d: 0.8, style: 'hazard'},
  {id: 'gen-s-l', x: -2, z: 14, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},
  // West wall (x = -20, z -12..14) door z: 0..4
  {id: 'gen-w-n', x: -20, z: -6, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'gen-w-s', x: -20, z: 9, w: 0.8, h: H, d: 10, style: 'interior'},
  {id: 'gen-w-l', x: -20, z: 2, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},
  // East wall (x = 16, z -12..14) door z: 0..4
  {id: 'gen-e-n', x: 16, z: -6, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'gen-e-s', x: 16, z: 9, w: 0.8, h: H, d: 10, style: 'interior'},
  {id: 'gen-e-l', x: 16, z: 2, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},

  // =========================================================================
  // 5. EAST WING ROOMS (Storage Warehouse & Tool Vault)
  // =========================================================================
  // Storage Warehouse (x 20..48, z -40..-4)
  // West wall (x = 20, z -40..-4) door z: -28..-24
  {id: 'sto-w-n', x: 20, z: -34, w: 0.8, h: H, d: 12, style: 'interior'},
  {id: 'sto-w-s', x: 20, z: -14, w: 0.8, h: H, d: 20, style: 'interior'},
  {id: 'sto-w-l', x: 20, z: -26, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},
  // South wall separating Storage & Tool Vault (z = -4, x 20..48) door x: 38..42
  {id: 'sto-s-w', x: 29, z: -4, w: 18, h: H, d: 0.8, style: 'interior'},
  {id: 'sto-s-e', x: 45, z: -4, w: 6, h: H, d: 0.8, style: 'interior'},
  {id: 'sto-s-l', x: 40, z: -4, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},

  // Tool Vault (x 20..48, z -4..16)
  // West wall (x = 20, z -4..16) door z: 4..8
  {id: 'vlt-w-n', x: 20, z: 0, w: 0.8, h: H, d: 8, style: 'interior'},
  {id: 'vlt-w-s', x: 20, z: 12, w: 0.8, h: H, d: 8, style: 'interior'},
  {id: 'vlt-w-l', x: 20, z: 6, w: 0.8, h: LH, d: 4, baseY: LBASE, style: 'lintel', blocksSight: false},
  // South wall (z = 16, x 20..48) door x: 32..36
  {id: 'vlt-s-w', x: 26, z: 16, w: 12, h: H, d: 0.8, style: 'interior'},
  {id: 'vlt-s-e', x: 42, z: 16, w: 12, h: H, d: 0.8, style: 'interior'},
  {id: 'vlt-s-l', x: 34, z: 16, w: 4, h: LH, d: 0.8, baseY: LBASE, style: 'lintel', blocksSight: false},

  // =========================================================================
  // 6. SOLID INDUSTRIAL MACHINERY / STEALTH COVER BLOCKS
  // =========================================================================
  // Assembly Workshop conveyor line
  {id: 'prop-conv-1', x: -35, z: -2, w: 2.4, h: 1.5, d: 10.5, style: 'prop', blocksSight: false},
  // Boiler Room twin massive boilers
  {id: 'prop-boiler-1', x: -39, z: -24, w: 4.2, h: 4.4, d: 4.2, style: 'prop', blocksSight: true},
  {id: 'prop-boiler-2', x: -29, z: -28, w: 4.2, h: 4.4, d: 4.2, style: 'prop', blocksSight: true},
  // Chemical Lab glowing vats
  {id: 'prop-vat-1', x: -11, z: -27, w: 3.0, h: 4.3, d: 3.0, style: 'prop', blocksSight: true},
  {id: 'prop-vat-2', x: 6, z: -27, w: 3.0, h: 4.3, d: 3.0, style: 'prop', blocksSight: true},
  // Generator Hall twin turbines
  {id: 'prop-gen-1', x: -8, z: 1, w: 3.2, h: 3.0, d: 7.5, style: 'prop', blocksSight: true},
  {id: 'prop-gen-2', x: 5, z: 1, w: 3.2, h: 3.0, d: 7.5, style: 'prop', blocksSight: true},
  // Storage Warehouse shelving aisles
  {id: 'prop-rack-1', x: 29, z: -28, w: 2.2, h: 4.0, d: 11.0, style: 'prop', blocksSight: true},
  {id: 'prop-rack-2', x: 38, z: -19, w: 2.2, h: 4.0, d: 11.0, style: 'prop', blocksSight: true},
  // Tool Vault central shelving island
  {id: 'prop-vault-rack', x: 33, z: 6, w: 6.5, h: 3.2, d: 2.0, style: 'prop', blocksSight: true},
  // Garage Bay tool cart / compressor
  {id: 'prop-gar-bench', x: -10, z: 25, w: 2.4, h: 1.4, d: 3.6, style: 'prop', blocksSight: false},
];

/** Connected patrol & chase waypoint graph (26 nodes spanning every room & corridor). */
export interface WaypointNode {
  id: number;
  x: number;
  z: number;
  neighbors: number[];
}

export const STALKER_WAYPOINTS: readonly WaypointNode[] = [
  // 0: Holding Cell center
  {id: 0, x: -39, z: 30, neighbors: [1]},
  // 1: South-West Corridor (outside Cell & Assembly)
  {id: 1, x: -37, z: 20, neighbors: [0, 2, 7]},
  // 2: South Corridor outside Security Room
  {id: 2, x: -23, z: 20, neighbors: [1, 3, 4, 15]},
  // 3: Security Room center
  {id: 3, x: -23, z: 30, neighbors: [2]},
  // 4: Central South Hall (outside Garage & Generator)
  {id: 4, x: -2, z: 17, neighbors: [2, 5, 16, 19]},
  // 5: Garage Bay center
  {id: 5, x: 0, z: 27, neighbors: [4, 6]},
  // 6: Garage Bay East / Break Corridor
  {id: 6, x: 18, z: 19, neighbors: [4, 5, 20, 22, 23]},
  // 7: Assembly Workshop South
  {id: 7, x: -36, z: 11, neighbors: [1, 8, 9]},
  // 8: Assembly Workshop West aisle
  {id: 8, x: -41, z: -2, neighbors: [7, 10]},
  // 9: Assembly Workshop East door
  {id: 9, x: -28, z: 2, neighbors: [7, 10, 15]},
  // 10: Assembly North / Boiler Doorway
  {id: 10, x: -34, z: -9, neighbors: [8, 9, 11]},
  // 11: Boiler Furnace South
  {id: 11, x: -34, z: -18, neighbors: [10, 12]},
  // 12: Boiler Furnace North-East
  {id: 12, x: -24, z: -24, neighbors: [11, 13]},
  // 13: Chemical Lab West
  {id: 13, x: -16, z: -24, neighbors: [12, 14]},
  // 14: Chemical Lab Center-South
  {id: 14, x: -2, z: -22, neighbors: [13, 17, 25]},
  // 15: West Corridor (between Assembly & Generator)
  {id: 15, x: -22, z: 2, neighbors: [2, 9, 16]},
  // 16: Generator Hall West
  {id: 16, x: -14, z: 2, neighbors: [4, 15, 17, 18]},
  // 17: Generator Hall North / Chem Hallway
  {id: 17, x: -2, z: -14, neighbors: [14, 16, 18]},
  // 18: Generator Hall East
  {id: 18, x: 11, z: 2, neighbors: [16, 17, 19]},
  // 19: East Corridor Central
  {id: 19, x: 18, z: 2, neighbors: [4, 6, 18, 21, 25]},
  // 20: Break Room center
  {id: 20, x: 22, z: 29, neighbors: [6, 22]},
  // 21: Tool Vault center-west
  {id: 21, x: 26, z: 6, neighbors: [19, 23, 24]},
  // 22: Foreman Office center
  {id: 22, x: 39, z: 29, neighbors: [6, 20, 23]},
  // 23: South-East Corridor (outside Foreman Office & Tool Vault)
  {id: 23, x: 35, z: 19, neighbors: [6, 21, 22]},
  // 24: Storage Warehouse South-East (door to Tool Vault)
  {id: 24, x: 40, z: -10, neighbors: [21, 25]},
  // 25: Storage Warehouse West / East Corridor North
  {id: 25, x: 18, z: -26, neighbors: [14, 19, 24]},
];

/** Checks whether a 2D line segment (x1,z1)->(x2,z2) intersects an AABB. */
function segmentIntersectsBox(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;

  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (!clip(-dx, x1 - minX)) return false;
  if (!clip(dx, maxX - x1)) return false;
  if (!clip(-dz, z1 - minZ)) return false;
  if (!clip(dz, maxZ - z1)) return false;
  return t0 <= t1;
}

/** True if there is an unobstructed line of sight between two points in the factory. */
export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): boolean {
  for (let i = 0; i < FACTORY_WALLS.length; i++) {
    const w = FACTORY_WALLS[i];
    if (w.blocksSight === false || (w.baseY ?? 0) >= 2.2) continue;
    const hw = w.w * 0.5;
    const hd = w.d * 0.5;
    if (
      segmentIntersectsBox(
        x1,
        z1,
        x2,
        z2,
        w.x - hw,
        w.x + hw,
        w.z - hd,
        w.z + hd,
      )
    ) {
      return false;
    }
  }
  return true;
}

/** Smoothly pushes a 2D circle out of all solid factory walls (ignores overhead door lintels). */
export function resolveCircleWalls(
  pos: {x: number; z: number},
  radius: number,
): void {
  pos.x = Math.max(
    FACTORY_BOUNDS.minX + radius,
    Math.min(FACTORY_BOUNDS.maxX - radius, pos.x),
  );
  pos.z = Math.max(
    FACTORY_BOUNDS.minZ + radius,
    Math.min(FACTORY_BOUNDS.maxZ - radius, pos.z),
  );

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < FACTORY_WALLS.length; i++) {
      const w = FACTORY_WALLS[i];
      if ((w.baseY ?? 0) >= 2.2) continue;
      const minX = w.x - w.w * 0.5;
      const maxX = w.x + w.w * 0.5;
      const minZ = w.z - w.d * 0.5;
      const maxZ = w.z + w.d * 0.5;
      const cx = Math.max(minX, Math.min(maxX, pos.x));
      const cz = Math.max(minZ, Math.min(maxZ, pos.z));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - minX);
          const penRight = Math.abs(maxX - pos.x);
          const penTop = Math.abs(pos.z - minZ);
          const penBot = Math.abs(maxZ - pos.z);
          const m = Math.min(penLeft, penRight, penTop, penBot);
          if (m === penLeft) pos.x = minX - radius;
          else if (m === penRight) pos.x = maxX + radius;
          else if (m === penTop) pos.z = minZ - radius;
          else pos.z = maxZ + radius;
        }
      }
    }
  }
}

/** Finds nearest waypoint index to (x, z). */
export function findNearestWaypoint(x: number, z: number): number {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < STALKER_WAYPOINTS.length; i++) {
    const wp = STALKER_WAYPOINTS[i];
    const dSq = (wp.x - x) * (wp.x - x) + (wp.z - z) * (wp.z - z);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** BFS shortest path next waypoint index from startIdx toward goalIdx. */
export function getNextWaypointStep(startIdx: number, goalIdx: number): number {
  if (startIdx === goalIdx) return goalIdx;
  const visited = new Uint8Array(STALKER_WAYPOINTS.length);
  const parent = new Int8Array(STALKER_WAYPOINTS.length).fill(-1);
  const queue: number[] = [startIdx];
  visited[startIdx] = 1;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === goalIdx) break;
    const neighbors = STALKER_WAYPOINTS[curr].neighbors;
    for (let i = 0; i < neighbors.length; i++) {
      const nb = neighbors[i];
      if (!visited[nb]) {
        visited[nb] = 1;
        parent[nb] = curr;
        queue.push(nb);
      }
    }
  }

  let step = goalIdx;
  let guard = 0;
  while (parent[step] !== -1 && parent[step] !== startIdx && guard < 36) {
    step = parent[step];
    guard++;
  }
  return step;
}
