import {MusicTrack} from './utils/helper';

/** Thematic industrial survival-horror palette and typography. */
export const THEME = {
  bgDeep: '#090b0f',
  bgPanel: '#12151c',
  borderSteel: '#2f3746',
  crimson: '#dc2626',
  crimsonGlow: '#ef4444',
  amberSodium: '#f59e0b',
  toxicGreen: '#10b981',
  lockerCyan: '#22d3ee',
  steelText: '#e2e8f0',
  mutedText: '#94a3b8',
  fontDisplay: "'Oswald', 'Impact', sans-serif",
  fontBody: "'Share Tech Mono', 'JetBrains Mono', monospace",
} as const;

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'Ironlock Factory',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // --- Rules & Survival Balance ---
  maxDays: {
    value: 4,
    type: 'number',
    label: 'Survival Days',
    group: 'Rules',
    min: 2,
    max: 6,
    step: 1,
  },
  playerSpeed: {
    value: 4.8,
    type: 'number',
    label: 'Player Speed',
    group: 'Rules',
    min: 3.2,
    max: 6.8,
    step: 0.2,
  },
  stalkerChaseSpeed: {
    value: 5.45,
    type: 'number',
    label: 'Stalker Chase Speed',
    group: 'Rules',
    min: 3.8,
    max: 7.4,
    step: 0.2,
  },
  stalkerPatrolSpeed: {
    value: 3.2,
    type: 'number',
    label: 'Stalker Patrol Speed',
    group: 'Rules',
    min: 2.0,
    max: 5.0,
    step: 0.2,
  },
  stalkerSightRange: {
    value: 20,
    type: 'number',
    label: 'Stalker Vision Range',
    group: 'Rules',
    min: 10,
    max: 30,
    step: 2,
  },
  flashlightBrightness: {
    value: 72,
    type: 'number',
    label: 'Flashlight Power',
    group: 'Rules',
    min: 30,
    max: 110,
    step: 5,
  },
  playIntroCutscene: {
    value: true,
    type: 'boolean',
    label: 'Play Intro Cutscene',
    group: 'Rules',
  },
  partsRequired: {
    value: 5,
    type: 'number',
    label: 'Motorbike Parts',
    group: 'Rules',
    min: 5,
    max: 5,
    step: 1,
  },

  // --- Controls (constants.ts-only tunables) ---
  touchDeadZone: {
    value: 0.08,
    type: 'number',
    label: 'Touch Dead Zone',
    group: 'CONTROLS',
    min: 0.04,
    max: 0.25,
    step: 0.01,
  },
  touchSteerExpo: {
    value: 1.35,
    type: 'number',
    label: 'Touch Move Curve',
    group: 'CONTROLS',
    min: 1.0,
    max: 2.2,
    step: 0.05,
  },
  moveSmoothRate: {
    value: 20,
    type: 'number',
    label: 'Move Smoothing',
    group: 'CONTROLS',
    min: 8,
    max: 28,
    step: 1,
  },
  lookSensitivityMouse: {
    value: 0.0038,
    type: 'number',
    label: 'Mouse Look Sensitivity',
    group: 'CONTROLS',
    min: 0.001,
    max: 0.01,
    step: 0.0005,
  },
  lookSensitivityTouch: {
    value: 0.0092,
    type: 'number',
    label: 'Touch Look Sensitivity',
    group: 'CONTROLS',
    min: 0.003,
    max: 0.018,
    step: 0.0005,
  },
  keyTurnRate: {
    value: 2.4,
    type: 'number',
    label: 'Keyboard Turn Speed',
    group: 'CONTROLS',
    min: 1.0,
    max: 4.5,
    step: 0.1,
  },
  stickRadiusPx: {
    value: 52,
    type: 'number',
    label: 'Stick Radius PX',
    group: 'CONTROLS',
    min: 40,
    max: 72,
    step: 4,
  },
  interactRange: {
    value: 3.0,
    type: 'number',
    label: 'Interact Distance',
    group: 'CONTROLS',
    min: 2.0,
    max: 4.5,
    step: 0.1,
  },

  // --- Camera ---
  fov: {
    value: 70,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 50,
    max: 90,
    step: 2,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 1.65,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 0,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals & Theme ---
  backgroundColor: {
    value: '#0a0e16',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#dc2626',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: 'Oswald, sans-serif',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#334155',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.5,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 1.0,
    max: 3.0,
    step: 0.1,
  },
  sunColor: {
    value: '#7b9acc',
    type: 'color',
    label: 'Moonlight Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.0,
    type: 'number',
    label: 'Moonlight Intensity',
    group: 'Visuals',
    min: 1.5,
    max: 6.0,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#3b4e6e',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#564d47',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.1,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.4,
    max: 2.0,
    step: 0.1,
  },

  // --- Physics ---
  gravity: {
    value: -16,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -30,
    max: -5,
    step: 0.5,
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.24,
    type: 'number',
    label: 'Horror Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  defaultSfxVolume: {
    value: 0.85,
    type: 'number',
    label: 'SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value:
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/haunted_hollow.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'AUDIO',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/** Optional presets for the game. */
export const PRESETS = {};

/** Background music tracks available for the game to use. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'haunted_hollow',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/haunted_hollow.mp3',
    description:
      'Dark, creeping horror drones with dissonant strings and a slow pulse. Use this for horror or haunted games.',
  },
  {
    name: 'chrome_cobblestone',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/chrome_cobblestone.mp3',
    description:
      'A smooth industrial-tinged atmosphere track for tense exploration.',
  },
];
