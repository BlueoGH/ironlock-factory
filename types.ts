// tslint:disable
/* eslint-disable */

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

/** Bike part identifiers required to escape the factory. */
export type BikePartId =
  | 'fuel_can'
  | 'spark_plug'
  | 'drive_chain'
  | 'battery_pack'
  | 'ignition_key';

/** Metadata for a scavengeable motorbike part placed inside the factory. */
export interface BikePartDef {
  id: BikePartId;
  name: string;
  zone: string;
  /** Container id where this part initially spawns (drawer, cupboard, or table). */
  containerId: string;
  /** Default world rest position inside/on its container. */
  position: Position3D;
  color: string;
}

/** Searchable furniture container (drawers, cupboards, worktables) inside factory rooms. */
export interface ContainerDef {
  id: string;
  kind: 'drawer' | 'cupboard' | 'table';
  label: string;
  zone: string;
  position: Position3D;
  /** Facing yaw in radians (local front faces -Z). */
  rotY: number;
  /** Exact world position where a part sits when placed inside/on this container. */
  itemSpot: Position3D;
  /** Collision footprint size [width, height, depth] in world axes. */
  colliderSize: [number, number, number];
}

/** Steel hiding locker placement definition. */
export interface LockerDef {
  id: string;
  zone: string;
  position: Position3D;
  /** Facing yaw in radians (local front door faces -Z). */
  rotY: number;
  /** Safe standing spot in front of the locker when exiting. */
  exitPos: Position3D;
}

/** Axis-aligned wall / obstacle segment used for rendering, Rapier colliders, and LOS checks. */
export interface WallDef {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color?: string;
  style?: 'outer' | 'interior' | 'hazard' | 'glass' | 'pillar' | 'prop' | 'lintel';
  blocksSight?: boolean;
  /** Optional vertical base height (default 0). Used for overhead door lintels. */
  baseY?: number;
}

/** Named factory room / wing bounds for HUD zone indicator. */
export interface ZoneDef {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  accent: string;
}

/** Narrative/cinematic sub-phase during PLAYING. */
export type PlaySequenceMode =
  | 'INTRO_CUTSCENE'
  | 'DAY_BANNER'
  | 'EXPLORE'
  | 'CAUGHT_SEQUENCE'
  | 'ESCAPE_SEQUENCE';

/** Action types for contextual interact prompt & touch button label. */
export type PromptActionType =
  | 'NONE'
  | 'OPEN_CONTAINER'
  | 'PICKUP'
  | 'SWAP'
  | 'HIDE'
  | 'EXIT_LOCKER'
  | 'INSTALL'
  | 'ESCAPE';

/** Live HUD snapshot pushed from 3D scene only on discrete changes (never every frame). */
export interface FactoryHudState {
  day: number;
  maxDays: number;
  zoneName: string;
  heldPart: BikePartId | null;
  installedParts: BikePartId[];
  isHiding: boolean;
  flashlightOn: boolean;
  sequenceMode: PlaySequenceMode;
  subtitle: string;
  promptLabel: string;
  promptAction: PromptActionType;
  bannerTitle: string;
  bannerSubtitle: string;
  dangerLevel: number; // 0..3 quantized to avoid 60Hz React renders
  stalkerAlert: 'PATROL' | 'SEARCH' | 'CHASE';
  toastMessage: string;
  hitFlash: boolean;
}
