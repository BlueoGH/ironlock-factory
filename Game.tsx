import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {
  CapsuleCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {getConfig} from './constants';
import {
  BIKE_PARTS,
  FACTORY_CONTAINERS,
  FACTORY_LOCKERS,
  findNearestWaypoint,
  getNextWaypointStep,
  getZoneNameAt,
  hasLineOfSight,
  MOTORBIKE_POS,
  PLAYER_CELL_SPAWN,
  resolveCircleWalls,
  STALKER_SPAWN,
  STALKER_WAYPOINTS,
} from './factoryMap';
import {
  AtmosphereDust,
  EscapeMotorbike,
  FactoryEnvironment,
  FactoryStalker,
  FirstPersonHands,
  SearchableContainer,
  SteelLocker,
  WorldBikePart,
} from './FactoryProps';
import {type InputSnapshot, useInput} from './input';
import {approach, shapeStick, type TouchState} from './TouchControls';
import type {
  BikePartId,
  FactoryHudState,
  PlaySequenceMode,
  Position3D,
  PromptActionType,
} from './types';
import {gameAudio, type GameState} from './utils/helper';
import {isBodyAlive, toVec3} from './utils';

// ============================================================================
// Module-scope static configs & allocation-free scratch objects (zero GC)
// ============================================================================

const INITIAL_CAMERA_PROPS = {
  fov: getConfig('fov'),
  near: 0.12,
  far: 160,
  position: [-3.8, 1.45, 53.2] as [number, number, number],
};

const SCENE_BG_COLOR = new THREE.Color(getConfig('backgroundColor'));
const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();

const SUN_FOCUS_DISTANCE = 10;
const SUN_OFFSET: readonly [number, number, number] = [14, 24, 16];
const SUN_SHADOW_EXTENT = 30;
const PLAYER_EYE_HEIGHT = 1.62;

interface WorldPartRuntime {
  id: BikePartId;
  name: string;
  color: string;
  position: Position3D;
  containerId: string | null; // null if dropped on floor
  installed: boolean;
  held: boolean;
}

interface SceneProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  gameStateRef: MutableRefObject<GameState>;
  isPaused: boolean;
  assistOnRef: MutableRefObject<boolean>;
  skipCutsceneSignal: number;
  onHudUpdate: (hud: FactoryHudState) => void;
}

/** Responsive portrait camera FOV adaptation (`aspect < 1`) + CONFIG fov sync. */
function CameraSetup(): null {
  const {camera, size} = useThree();

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const baseFov = getConfig('fov');
      const aspect = size.width / Math.max(1, size.height);
      camera.fov =
        aspect < 1
          ? Math.min(84, baseFov / Math.pow(Math.max(aspect, 0.45), 0.45))
          : baseFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  return null;
}

/** Camera-following moonlit directional key light with bounded shadow frustum. */
function SunLight({paused}: {paused: boolean}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    if (paused) return;
    const light = lightRef.current;
    if (!light) return;

    camera.getWorldDirection(_sunForward);
    _sunFocus
      .copy(camera.position)
      .addScaledVector(_sunForward, SUN_FOCUS_DISTANCE);
    _sunFocus.y = 0;

    light.position.set(
      _sunFocus.x + SUN_OFFSET[0],
      _sunFocus.y + SUN_OFFSET[1],
      _sunFocus.z + SUN_OFFSET[2],
    );
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={getConfig('sunIntensity')}
      color={getConfig('sunColor')}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={0.5}
      shadow-camera-far={75}
      shadow-camera-left={-SUN_SHADOW_EXTENT}
      shadow-camera-right={SUN_SHADOW_EXTENT}
      shadow-camera-top={SUN_SHADOW_EXTENT}
      shadow-camera-bottom={-SUN_SHADOW_EXTENT}
      shadow-bias={-0.0005}
      shadow-normalBias={0.025}
    />
  );
}

/** Core interactive 3D factory scene, intro cutscene, stalker AI, containers, hand-held items & escape. */
function FactoryScene({
  gameState,
  setGameState,
  inputRef,
  touchRef,
  gameStateRef,
  isPaused,
  assistOnRef,
  skipCutsceneSignal,
  onHudUpdate,
}: SceneProps) {
  const {camera} = useThree();

  // Dynamic physics player body & visual refs
  const playerBodyRef = useRef<RapierRigidBody>(null);
  const stalkerGroupRef = useRef<THREE.Group>(null);
  const bikeGroupRef = useRef<THREE.Group>(null);
  const flashlightRef = useRef<THREE.SpotLight>(null);
  const flashlightTarget = useMemo(() => new THREE.Object3D(), []);
  const playerAuraRef = useRef<THREE.PointLight>(null);
  const headBobRef = useRef(0);
  const isMovingRef = useRef(false);

  // Initial table containers start open; drawers and cupboards start closed
  const initialOpenContainers = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const c of FACTORY_CONTAINERS) {
      map[c.id] = c.kind === 'table';
    }
    return map;
  }, []);

  const initialWorldParts = useMemo<WorldPartRuntime[]>(
    () =>
      BIKE_PARTS.map((bp) => ({
        id: bp.id,
        name: bp.name,
        color: bp.color,
        position: [...bp.position] as Position3D,
        containerId: bp.containerId,
        installed: false,
        held: false,
      })),
    [],
  );

  // Discrete React state for 3D visual mounts (updated only on discrete user/game events!)
  const [openContainers, setOpenContainers] = useState<Record<string, boolean>>(
    initialOpenContainers,
  );
  const [worldParts, setWorldParts] =
    useState<WorldPartRuntime[]>(initialWorldParts);
  const [heldPart, setHeldPart] = useState<BikePartId | null>(null);
  const [installedParts, setInstalledParts] = useState<BikePartId[]>([]);
  const [flashlightVisualOn, setFlashlightVisualOn] = useState(true);
  const [handsVisible, setHandsVisible] = useState(false);

  const [stalkerAnim, setStalkerAnim] = useState<
    'idle' | 'patrol' | 'chase' | 'attack'
  >('idle');
  const [hidingLockerId, setHidingLockerId] = useState<string | null>(null);
  const [nearbyLockerId, setNearbyLockerId] = useState<string | null>(null);
  const [nearbyContainerId, setNearbyContainerId] = useState<string | null>(
    null,
  );
  const [shutterOpen, setShutterOpen] = useState(false);
  const [bikeRunning, setBikeRunning] = useState(false);

  // Fast mutable simulation state (zero per-frame React re-renders!)
  const simRef = useRef({
    initialized: false,
    day: 1,
    maxDays: getConfig('maxDays'),
    sequenceMode: (getConfig('playIntroCutscene')
      ? 'INTRO_CUTSCENE'
      : 'DAY_BANNER') as PlaySequenceMode,
    seqTimer: 0,
    cutsceneStepAudio: 0,
    caughtHitPlayed: false,
    caughtStalkerX: 0,
    caughtStalkerZ: 0,
    yaw: 0,
    pitch: 0,
    smoothMoveX: 0,
    smoothMoveZ: 0,
    playerStepTimer: 0,
    playerPos: new THREE.Vector3(
      PLAYER_CELL_SPAWN[0],
      PLAYER_CELL_SPAWN[1],
      PLAYER_CELL_SPAWN[2],
    ),
    flashlightOn: true,
    isHiding: false,
    lockerId: null as string | null,
    lockerSpotted: false,
    lockerCloseCallAwarded: false,

    // Single-part-in-hand & searchable containers mirror in ref
    heldPart: null as BikePartId | null,
    installed: [] as BikePartId[],
    openContainers: {...initialOpenContainers} as Record<string, boolean>,
    worldParts: initialWorldParts.map((p) => ({
      ...p,
      position: [...p.position] as Position3D,
    })),

    // Stalker AI state
    stalkerPos: {x: STALKER_SPAWN[0], z: STALKER_SPAWN[2]},
    stalkerRotY: 0,
    stalkerMode: 'PATROL' as 'PATROL' | 'SEARCH' | 'CHASE',
    stalkerTargetWp: 25,
    stalkerGoalWp: 14,
    stalkerLastSeenX: PLAYER_CELL_SPAWN[0],
    stalkerLastSeenZ: PLAYER_CELL_SPAWN[2],
    stalkerSearchTimer: 0,
    stalkerStepTimer: 0,
    stalkerGrowlTimer: 2.0,
    chaseStingTimer: 0,
    heartbeatTimer: 0,

    // Input edge detection
    prevConfirm: false,
    prevDrop: false,
    prevFlashlight: false,
    lastInteractTap: 0,
    lastDropTap: 0,
    lastFlashTap: 0,

    // Escape bike animation
    escapeZ: MOTORBIKE_POS[2],
    escapeSpeed: 0,

    // Toast notification timer
    toastMessage: '',
    toastTimer: 0,

    // Cached HUD comparison key
    lastHudKey: '',
  });

  // Push discrete HUD updates cleanly
  const syncHudIfChanged = useCallback(
    (
      zoneName: string,
      subtitle: string,
      promptLabel: string,
      promptAction: PromptActionType,
      bannerTitle: string,
      bannerSubtitle: string,
      dangerLevel: number,
      hitFlash = false,
    ) => {
      const s = simRef.current;
      const key = `${s.day}|${zoneName}|${s.heldPart ?? 'none'}|${s.installed.length}|${s.isHiding}|${s.flashlightOn}|${s.sequenceMode}|${subtitle}|${promptLabel}|${promptAction}|${bannerTitle}|${bannerSubtitle}|${dangerLevel}|${s.stalkerMode}|${s.toastMessage}|${hitFlash}`;
      if (key === s.lastHudKey) return;
      s.lastHudKey = key;
      onHudUpdate({
        day: s.day,
        maxDays: s.maxDays,
        zoneName,
        heldPart: s.heldPart,
        installedParts: [...s.installed],
        isHiding: s.isHiding,
        flashlightOn: s.flashlightOn,
        sequenceMode: s.sequenceMode,
        subtitle,
        promptLabel,
        promptAction,
        bannerTitle,
        bannerSubtitle,
        dangerLevel,
        stalkerAlert: s.stalkerMode,
        toastMessage: s.toastMessage,
        hitFlash,
      });
    },
    [onHudUpdate],
  );

  // Sync worldParts React state cleanly whenever parts are picked up, swapped, dropped, or installed
  const commitWorldParts = useCallback(() => {
    const s = simRef.current;
    setWorldParts(
      s.worldParts.map((p) => ({
        ...p,
        position: [...p.position] as Position3D,
      })),
    );
    setHeldPart(s.heldPart);
    setInstalledParts([...s.installed]);
  }, []);

  // Begin Day N with dramatic full-screen DAY banner & horror bell toll
  const beginDayExplore = useCallback(
    (dayNum: number) => {
      const s = simRef.current;
      s.day = dayNum;
      s.sequenceMode = 'DAY_BANNER';
      s.seqTimer = 0;
      s.isHiding = false;
      s.lockerId = null;
      s.lockerSpotted = false;
      s.yaw = 0; // Facing North (-Z) directly toward the Holding Cell doorway
      s.pitch = -0.02;
      s.smoothMoveX = 0;
      s.smoothMoveZ = 0;
      s.playerPos.set(
        PLAYER_CELL_SPAWN[0],
        PLAYER_CELL_SPAWN[1],
        PLAYER_CELL_SPAWN[2],
      );

      const body = playerBodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setTranslation(
          toVec3({
            x: PLAYER_CELL_SPAWN[0],
            y: PLAYER_CELL_SPAWN[1],
            z: PLAYER_CELL_SPAWN[2],
          }),
          true,
        );
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }

      // Place Stalker far away on Day start so every day opens fairly
      s.stalkerPos.x = STALKER_SPAWN[0];
      s.stalkerPos.z = STALKER_SPAWN[2];
      s.stalkerMode = 'PATROL';
      s.stalkerTargetWp = 25;
      s.stalkerGoalWp = 14;
      s.stalkerSearchTimer = 0;
      s.chaseStingTimer = 0;
      setHidingLockerId(null);
      setHandsVisible(false);
      setStalkerAnim('patrol');
      gameAudio.playDayBell();

      // Immediately push the Day banner to HUD so Day 1 / Day 2 / Day 3 / Day 4 ALWAYS displays!
      const title =
        dayNum >= s.maxDays ? `DAY ${dayNum} — FINAL DAY` : `DAY ${dayNum}`;
      const sub =
        dayNum === 1
          ? 'Search drawers, cupboards & tables across the factory. Carry 1 part at a time to the Garage motorbike.'
          : dayNum >= s.maxDays
            ? 'LAST CHANCE — If he catches you today, you will never leave Ironlock Factory.'
            : `You woke back in the Holding Cell. ${s.installed.length}/5 parts remain assembled on the motorbike.`;
      syncHudIfChanged('HOLDING CELL', '', '', 'NONE', title, sub, 0, false);
    },
    [syncHudIfChanged],
  );

  // Skip intro cutscene handler triggered from App.tsx button
  useEffect(() => {
    if (
      skipCutsceneSignal > 0 &&
      simRef.current.sequenceMode === 'INTRO_CUTSCENE'
    ) {
      gameAudio.playCrispClick();
      beginDayExplore(1);
    }
  }, [skipCutsceneSignal, beginDayExplore]);

  // Title-screen atmospheric exterior camera before PLAYING starts
  useEffect(() => {
    if (gameState.status === 'START') {
      camera.position.set(0.8, 2.3, 52.5);
      camera.lookAt(-1.5, 1.8, 41.0);
    }
  }, [gameState.status, camera]);

  // Main per-frame simulation loop
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    const s = simRef.current;

    // Gentle eerie showcase camera sway while on Start menu
    if (gameStateRef.current.status === 'START') {
      const t = state.clock.getElapsedTime();
      camera.position.set(
        0.5 + Math.sin(t * 0.25) * 1.5,
        2.15 + Math.sin(t * 0.4) * 0.12,
        52.0 + Math.cos(t * 0.2) * 0.9,
      );
      camera.lookAt(-1.2, 1.8, 41.0);
      if (stalkerGroupRef.current) {
        stalkerGroupRef.current.position.set(1.2, 0, 44.5);
        stalkerGroupRef.current.rotation.y = Math.PI + Math.sin(t * 0.6) * 0.15;
      }
      return;
    }

    if (gameStateRef.current.status !== 'PLAYING' || isPaused) {
      const body = playerBodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }
      return;
    }

    // Initialize first frame of PLAYING
    if (!s.initialized) {
      s.initialized = true;
      if (!getConfig('playIntroCutscene')) {
        beginDayExplore(1);
      } else {
        s.sequenceMode = 'INTRO_CUTSCENE';
        s.seqTimer = 0;
        s.cutsceneStepAudio = 0;
        setHandsVisible(false);
        setStalkerAnim('idle');
      }
    }

    // Toast decay
    if (s.toastTimer > 0) {
      s.toastTimer -= dt;
      if (s.toastTimer <= 0) {
        s.toastMessage = '';
      }
    }

    // ========================================================================
    // 1. REAL-TIME 3D INTRO CUTSCENE (Stalled Car -> Fuel Search -> Wrench Hit)
    // ========================================================================
    if (s.sequenceMode === 'INTRO_CUTSCENE') {
      s.seqTimer += dt;
      const t = s.seqTimer;
      const body = playerBodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }

      let subtitle = '';
      let hitFlash = false;
      if (t < 2.9) {
        if (s.cutsceneStepAudio === 0) {
          s.cutsceneStepAudio = 1;
          gameAudio.playJumpLandingThud();
        }
        const p = t / 2.9;
        camera.position.set(-3.6 + p * 0.8, 1.38 + p * 0.25, 53.2 - p * 1.4);
        _lookTarget.set(-0.5, 1.9, 41.0);
        camera.lookAt(_lookTarget);
        if (stalkerGroupRef.current) {
          stalkerGroupRef.current.position.set(18, 0, 46);
          stalkerGroupRef.current.rotation.y = Math.PI / 2;
        }
        subtitle =
          'My car died right outside Ironlock Factory... the fuel gauge is empty.';
      } else if (t < 6.0) {
        const p = (t - 2.9) / 3.1;
        const bob = Math.sin(t * 7.5) * 0.055;
        camera.position.set(-2.8 + p * 2.4, 1.63 + bob, 51.8 - p * 6.4);
        const sweepX = -0.4 + Math.sin(p * Math.PI * 2.5) * 2.6;
        _lookTarget.set(sweepX, 1.75, 40.0);
        camera.lookAt(_lookTarget);

        if (Math.floor((t - 2.9) * 2.2) > s.cutsceneStepAudio - 1) {
          s.cutsceneStepAudio = Math.floor((t - 2.9) * 2.2) + 1;
          gameAudio.playFootstepStone();
        }
        // Stalker creeps silently right behind the player!
        if (stalkerGroupRef.current) {
          stalkerGroupRef.current.position.set(-0.4, 0, 49.6 - p * 2.4);
          stalkerGroupRef.current.rotation.y = 0; // Facing -Z (toward player's back)
        }
        subtitle =
          'Maybe there is a fuel can left inside this abandoned factory...';
      } else if (t < 7.8) {
        if (s.cutsceneStepAudio < 20) {
          s.cutsceneStepAudio = 20;
          gameAudio.playHorrorChaseSting();
          gameAudio.playStalkerGrowl();
          setStalkerAnim('attack');
        }
        const p = (t - 6.0) / 1.8;
        camera.position.set(-0.4, 1.63, 45.4);
        // Whip turn 180 deg to stare straight into the lunging iron-masked Stalker!
        const turnAngle = Math.min(1, p * 2.5) * Math.PI;
        _euler.set(0.08 * Math.min(1, p * 2), turnAngle, 0, 'YXZ');
        camera.quaternion.setFromEuler(_euler);

        if (stalkerGroupRef.current) {
          stalkerGroupRef.current.position.set(-0.4, 0, 47.0 - p * 0.25);
          stalkerGroupRef.current.rotation.y = 0; // Facing -Z straight into player's eyes!
        }
        subtitle = 'WHO IS THAT—?!';
      } else if (t < 9.1) {
        // Massive pipe wrench smash on head!
        if (s.cutsceneStepAudio < 30) {
          s.cutsceneStepAudio = 30;
          gameAudio.playWrenchHit();
        }
        const p = (t - 7.8) / 1.3;
        hitFlash = p < 0.22;
        camera.position.set(
          -0.4 + Math.sin(p * 45) * 0.08 * (1 - p),
          Math.max(0.4, 1.63 - p * 1.3),
          45.4 - p * 0.4,
        );
        _euler.set(-0.5 * p, Math.PI + p * 0.35, 0.78 * p, 'YXZ');
        camera.quaternion.setFromEuler(_euler);
        subtitle = '';
      } else {
        beginDayExplore(1);
        return;
      }

      if (flashlightRef.current && playerAuraRef.current) {
        flashlightRef.current.position.copy(camera.position);
        camera.getWorldDirection(_forwardVec);
        flashlightTarget.position
          .copy(camera.position)
          .addScaledVector(_forwardVec, 12);
        flashlightTarget.updateMatrixWorld();
        flashlightRef.current.intensity =
          t < 7.9 ? getConfig('flashlightBrightness') : 0;
        playerAuraRef.current.position.copy(camera.position);
      }

      syncHudIfChanged(
        'FACTORY ROAD',
        subtitle,
        '',
        'NONE',
        t >= 8.05 ? 'BLACKOUT' : '',
        '',
        t >= 6.0 ? 3 : 0,
        hitFlash,
      );
      return;
    }

    // ========================================================================
    // 2. DRAMATIC DAY 1 / DAY 2 / DAY 3 / DAY 4 TITLE BANNER (3.0s)
    // ========================================================================
    if (s.sequenceMode === 'DAY_BANNER') {
      s.seqTimer += dt;
      const body = playerBodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setTranslation(
          toVec3({
            x: PLAYER_CELL_SPAWN[0],
            y: PLAYER_CELL_SPAWN[1],
            z: PLAYER_CELL_SPAWN[2],
          }),
          true,
        );
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }
      camera.position.set(
        PLAYER_CELL_SPAWN[0],
        PLAYER_EYE_HEIGHT,
        PLAYER_CELL_SPAWN[2],
      );
      _euler.set(s.pitch, s.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      if (stalkerGroupRef.current) {
        stalkerGroupRef.current.position.set(s.stalkerPos.x, 0, s.stalkerPos.z);
      }
      if (flashlightRef.current && playerAuraRef.current) {
        flashlightRef.current.position.copy(camera.position);
        camera.getWorldDirection(_forwardVec);
        flashlightTarget.position
          .copy(camera.position)
          .addScaledVector(_forwardVec, 12);
        flashlightTarget.updateMatrixWorld();
        flashlightRef.current.intensity = getConfig('flashlightBrightness');
        playerAuraRef.current.position.copy(camera.position);
      }

      const title =
        s.day >= s.maxDays ? `DAY ${s.day} — FINAL DAY` : `DAY ${s.day}`;
      const sub =
        s.day === 1
          ? 'Search drawers, cupboards & tables across the factory. Carry 1 part at a time to the Garage motorbike.'
          : s.day >= s.maxDays
            ? 'LAST CHANCE — If he catches you today, you will never leave Ironlock Factory.'
            : `You woke back in the Holding Cell. ${s.installed.length}/5 parts remain assembled on the motorbike.`;

      syncHudIfChanged('HOLDING CELL', '', '', 'NONE', title, sub, 0, false);

      if (s.seqTimer >= 3.0) {
        s.sequenceMode = 'EXPLORE';
        s.seqTimer = 0;
        setHandsVisible(true);
        setStalkerAnim('patrol');
      }
      return;
    }

    // ========================================================================
    // 3. CLOSE-UP TERRIFYING STALKER CAPTURE & WRENCH SMASH SEQUENCE (2.15s)
    // ========================================================================
    if (s.sequenceMode === 'CAUGHT_SEQUENCE') {
      s.seqTimer += dt;
      const body = playerBodyRef.current;
      if (body && isBodyAlive(body)) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }

      // Trigger loud visceral pipe-wrench impact at the apex of his downward swing!
      if (!s.caughtHitPlayed && s.seqTimer >= 0.56) {
        s.caughtHitPlayed = true;
        gameAudio.playWrenchHit();
      }

      const hitFlash = s.seqTimer >= 0.56 && s.seqTimer < 0.78;
      const shake =
        s.seqTimer >= 0.56
          ? Math.sin(s.seqTimer * 52) *
            0.11 *
            Math.max(0, 1 - (s.seqTimer - 0.56) * 2.2)
          : Math.sin(s.seqTimer * 32) * 0.025;

      const fallProgress = Math.max(0, Math.min(1, (s.seqTimer - 0.6) / 0.65));
      const camY = THREE.MathUtils.lerp(PLAYER_EYE_HEIGHT, 0.42, fallProgress);

      camera.position.set(s.playerPos.x + shake, camY, s.playerPos.z);
      _lookTarget.set(s.caughtStalkerX, 1.88, s.caughtStalkerZ);
      camera.lookAt(_lookTarget);
      if (fallProgress > 0) {
        camera.rotation.z += fallProgress * 0.65;
      }

      // Position Stalker squarely 1.45m in front of camera facing straight into player's eyes!
      if (stalkerGroupRef.current) {
        const dx = s.caughtStalkerX - s.playerPos.x;
        const dz = s.caughtStalkerZ - s.playerPos.z;
        stalkerGroupRef.current.position.set(
          s.caughtStalkerX,
          0,
          s.caughtStalkerZ,
        );
        // Stalker faces -Z locally -> to look along (-dx, -dz) toward player, rotY = atan2(dx, dz)
        stalkerGroupRef.current.rotation.y = Math.atan2(dx, dz);
      }

      // Shine full flashlight right onto the Stalker's terrifying mask so he is 100% clearly visible!
      if (flashlightRef.current && playerAuraRef.current) {
        flashlightRef.current.position.copy(camera.position);
        flashlightTarget.position.set(s.caughtStalkerX, 1.85, s.caughtStalkerZ);
        flashlightTarget.updateMatrixWorld();
        flashlightRef.current.intensity = s.seqTimer < 1.15 ? 95 : 0;
        playerAuraRef.current.position.set(
          (s.playerPos.x + s.caughtStalkerX) * 0.5,
          1.95,
          (s.playerPos.z + s.caughtStalkerZ) * 0.5,
        );
        playerAuraRef.current.intensity = s.seqTimer < 1.15 ? 34 : 0;
      }

      syncHudIfChanged(
        getZoneNameAt(s.playerPos.x, s.playerPos.z),
        '',
        '',
        'NONE',
        s.seqTimer >= 1.12 ? 'YOU WERE CAUGHT' : '',
        s.seqTimer >= 1.12
          ? s.day < s.maxDays
            ? `Waking up on Day ${s.day + 1}...`
            : 'No survival days remaining...'
          : '',
        3,
        hitFlash,
      );

      if (s.seqTimer >= 2.15) {
        if (s.day >= s.maxDays) {
          setGameState((prev) => ({...prev, status: 'GAME_OVER'}));
        } else {
          beginDayExplore(s.day + 1);
        }
      }
      return;
    }

    // ========================================================================
    // 4. VICTORY ESCAPE SEQUENCE (Motorbike smashes out the Garage Shutter!)
    // ========================================================================
    if (s.sequenceMode === 'ESCAPE_SEQUENCE') {
      s.seqTimer += dt;
      s.escapeSpeed = Math.min(22, s.escapeSpeed + dt * 12);
      s.escapeZ += s.escapeSpeed * dt;

      if (bikeGroupRef.current) {
        bikeGroupRef.current.position.set(MOTORBIKE_POS[0], 0, s.escapeZ);
      }
      camera.position.set(
        MOTORBIKE_POS[0],
        1.52 + Math.sin(s.seqTimer * 28) * 0.025,
        s.escapeZ - 0.25,
      );
      _lookTarget.set(MOTORBIKE_POS[0], 1.25, s.escapeZ + 12);
      camera.lookAt(_lookTarget);

      if (flashlightRef.current && playerAuraRef.current) {
        flashlightRef.current.intensity = 0;
        playerAuraRef.current.position.copy(camera.position);
      }

      syncHudIfChanged(
        'ESCAPING!',
        'The rebuilt motorbike roars to life — smashing out of Ironlock Factory!',
        '',
        'NONE',
        '',
        '',
        0,
        false,
      );

      if (s.seqTimer >= 2.8) {
        const unusedDays = Math.max(0, s.maxDays - s.day);
        const escapeBonus = 500 + unusedDays * 400;
        setGameState((prev) => ({
          ...prev,
          score: prev.score + escapeBonus,
          status: 'VICTORY',
        }));
      }
      return;
    }

    // ========================================================================
    // 5. CORE SURVIVAL EXPLORATION LOOP (Controls, Containers, 1-Part Hand, AI)
    // ========================================================================
    const input = inputRef.current;
    const touch = touchRef.current;
    const actions = input?.actions;

    // --- First-person Look Rotation (Pointer Lock / Mouse Drag / Arrow-Q-C / Touch Drag) ---
    const keyTurn =
      ((actions?.turnLeft ? 1 : 0) - (actions?.turnRight ? 1 : 0)) *
      getConfig('keyTurnRate') *
      dt;
    let deltaYaw = keyTurn;
    let deltaPitch = 0;

    if (input && (input.lookDelta.x !== 0 || input.lookDelta.y !== 0)) {
      const sens = getConfig('lookSensitivityMouse');
      deltaYaw -= input.lookDelta.x * sens;
      deltaPitch -= input.lookDelta.y * sens;
      input.lookDelta.x = 0;
      input.lookDelta.y = 0;
    }
    if (touch.lookDeltaX !== 0 || touch.lookDeltaY !== 0) {
      const sensT = getConfig('lookSensitivityTouch');
      deltaYaw -= touch.lookDeltaX * sensT;
      deltaPitch -= touch.lookDeltaY * sensT;
      touch.lookDeltaX = 0;
      touch.lookDeltaY = 0;
    }

    s.yaw += deltaYaw;
    s.pitch = THREE.MathUtils.clamp(s.pitch + deltaPitch, -0.82, 0.82);

    // Clamp yaw gently when peeking through steel locker vents
    if (s.isHiding && s.lockerId) {
      const lk = FACTORY_LOCKERS.find((l) => l.id === s.lockerId);
      if (lk) {
        const diff =
          THREE.MathUtils.euclideanModulo(
            s.yaw - lk.rotY + Math.PI,
            Math.PI * 2,
          ) - Math.PI;
        s.yaw = lk.rotY + THREE.MathUtils.clamp(diff, -0.58, 0.58);
      }
    }

    // --- Flashlight Toggle (F key or Touch LIGHT tap) ---
    const flashKey = Boolean(actions?.flashlight);
    const flashEdge = flashKey && !s.prevFlashlight;
    s.prevFlashlight = flashKey;
    const flashTapCount = touch.taps.flashlight ?? 0;
    const flashTapped = flashTapCount !== s.lastFlashTap;
    s.lastFlashTap = flashTapCount;
    if (flashEdge || flashTapped) {
      s.flashlightOn = !s.flashlightOn;
      setFlashlightVisualOn(s.flashlightOn);
      gameAudio.playCrispClick();
    }

    // --- Drop Held Part (G key or Touch DROP tap) ---
    const dropKey = Boolean(actions?.drop);
    const dropEdge = dropKey && !s.prevDrop;
    s.prevDrop = dropKey;
    const dropTapCount = touch.taps.drop ?? 0;
    const dropTapped = dropTapCount !== s.lastDropTap;
    s.lastDropTap = dropTapCount;
    if ((dropEdge || dropTapped) && s.heldPart && !s.isHiding) {
      const dropPart = s.worldParts.find((p) => p.id === s.heldPart);
      if (dropPart) {
        const dropPos = {
          x: s.playerPos.x - Math.sin(s.yaw) * 0.9,
          z: s.playerPos.z - Math.cos(s.yaw) * 0.9,
        };
        resolveCircleWalls(dropPos, 0.45);
        dropPart.held = false;
        dropPart.containerId = null;
        dropPart.position = [dropPos.x, 0.28, dropPos.z];
        s.heldPart = null;
        commitWorldParts();
        gameAudio.playJumpLandingThud();
        s.toastMessage = `Dropped ${dropPart.name} on the floor.`;
        s.toastTimer = 2.4;
      }
    }

    // --- Player Movement (Rapier dynamic CapsuleCollider driven via setLinvel) ---
    const body = playerBodyRef.current;
    let isMoving = false;
    if (body && isBodyAlive(body)) {
      if (s.isHiding && s.lockerId) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
        const lk = FACTORY_LOCKERS.find((l) => l.id === s.lockerId);
        if (lk) {
          camera.position.set(
            lk.position[0] - Math.sin(lk.rotY) * 0.12,
            1.62,
            lk.position[2] - Math.cos(lk.rotY) * 0.12,
          );
          s.playerPos.set(lk.position[0], 0, lk.position[2]);
        }
      } else {
        let rawX = (actions?.right ? 1 : 0) - (actions?.left ? 1 : 0);
        let rawZ = (actions?.down ? 1 : 0) - (actions?.up ? 1 : 0); // -1 = Forward (-Z)

        if (touch.stickActive) {
          const shaped = shapeStick(
            touch.stickX,
            touch.stickY,
            getConfig('touchDeadZone'),
            getConfig('touchSteerExpo'),
          );
          rawX += shaped.x;
          rawZ += shaped.y;
        }

        const lenSq = rawX * rawX + rawZ * rawZ;
        if (lenSq > 1) {
          const inv = 1 / Math.sqrt(lenSq);
          rawX *= inv;
          rawZ *= inv;
        }

        const smoothRate = getConfig('moveSmoothRate');
        s.smoothMoveX = approach(s.smoothMoveX, rawX, smoothRate, dt);
        s.smoothMoveZ = approach(s.smoothMoveZ, rawZ, smoothRate, dt);

        _forwardVec.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
        _rightVec.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
        _moveVec
          .set(0, 0, 0)
          .addScaledVector(_forwardVec, -s.smoothMoveZ)
          .addScaledVector(_rightVec, s.smoothMoveX);

        const speed = getConfig('playerSpeed');
        const currentVel = body.linvel();
        body.setLinvel(
          toVec3({
            x: _moveVec.x * speed,
            y: currentVel.y,
            z: _moveVec.z * speed,
          }),
          true,
        );

        const t = body.translation();
        s.playerPos.set(t.x, t.y, t.z);

        const horizSpeed = Math.hypot(_moveVec.x, _moveVec.z);
        isMoving = horizSpeed > 0.14;
        if (isMoving) {
          headBobRef.current += dt * (7.5 + horizSpeed * 3.0);
          s.playerStepTimer += dt;
          if (s.playerStepTimer >= 0.42) {
            s.playerStepTimer = 0;
            gameAudio.playFootstepStone();
          }
        }
        const bobY = isMoving ? Math.sin(headBobRef.current) * 0.055 : 0;
        camera.position.set(
          s.playerPos.x,
          Math.max(0, s.playerPos.y) + PLAYER_EYE_HEIGHT + bobY,
          s.playerPos.z,
        );
      }
    }
    isMovingRef.current = isMoving;

    // Apply camera orientation
    _euler.set(s.pitch, s.yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(_euler);

    // Update Handheld Flashlight & Player Aura Light
    if (flashlightRef.current && playerAuraRef.current) {
      flashlightRef.current.position.copy(camera.position);
      camera.getWorldDirection(_forwardVec);
      flashlightTarget.position
        .copy(camera.position)
        .addScaledVector(_forwardVec, 15);
      flashlightTarget.updateMatrixWorld();
      flashlightRef.current.intensity =
        s.flashlightOn && !s.isHiding ? getConfig('flashlightBrightness') : 0;
      playerAuraRef.current.position.set(
        camera.position.x,
        camera.position.y - 0.15,
        camera.position.z,
      );
      playerAuraRef.current.intensity = s.isHiding ? 11 : 24;
    }

    // --- Contextual Interactables Detection (Parts, Containers, Bike, Lockers) ---
    const extraAssist = assistOnRef.current;
    const interactDist = getConfig('interactRange') * (extraAssist ? 1.25 : 1.0);
    let promptAction: PromptActionType = 'NONE';
    let promptLabel = '';
    let targetPart: WorldPartRuntime | null = null;
    let targetContainer: (typeof FACTORY_CONTAINERS)[number] | null = null;
    let targetLocker: (typeof FACTORY_LOCKERS)[number] | null = null;

    if (s.isHiding) {
      promptAction = 'EXIT_LOCKER';
      promptLabel = 'Exit Locker';
      if (nearbyLockerId !== null) setNearbyLockerId(null);
      if (nearbyContainerId !== null) setNearbyContainerId(null);
    } else {
      // 1. Check Escape Motorbike in Garage Bay
      const bikeDist = Math.hypot(
        s.playerPos.x - MOTORBIKE_POS[0],
        s.playerPos.z - MOTORBIKE_POS[2],
      );
      if (bikeDist < interactDist + 0.8) {
        if (s.installed.length >= 5) {
          promptAction = 'ESCAPE';
          promptLabel = 'Start Motorbike & Escape!';
        } else if (s.heldPart) {
          const heldDef = BIKE_PARTS.find((b) => b.id === s.heldPart);
          promptAction = 'INSTALL';
          promptLabel = `Assemble ${heldDef?.name ?? 'Part'} onto Bike (${s.installed.length}/5)`;
        } else {
          promptLabel = `Bike needs ${5 - s.installed.length} more parts (carry 1 in hand)`;
        }
      }

      // 2. Check Visible World Bike Parts (in opened drawers/cupboards, on tables, or dropped)
      if (promptAction === 'NONE') {
        let bestPartDist = interactDist;
        for (let i = 0; i < s.worldParts.length; i++) {
          const wp = s.worldParts[i];
          if (wp.installed || wp.held) continue;
          const isRevealed =
            wp.containerId === null || Boolean(s.openContainers[wp.containerId]);
          if (!isRevealed) continue;
          const d = Math.hypot(
            s.playerPos.x - wp.position[0],
            s.playerPos.z - wp.position[2],
          );
          if (d < bestPartDist) {
            bestPartDist = d;
            targetPart = wp;
            if (s.heldPart) {
              promptAction = 'SWAP';
              promptLabel = `Swap hand with ${wp.name}`;
            } else {
              promptAction = 'PICKUP';
              promptLabel = `Take ${wp.name}`;
            }
          }
        }
      }

      // 3. Check Closed Searchable Drawers & Cupboards
      let closestContainer: (typeof FACTORY_CONTAINERS)[number] | null = null;
      let bestContDist = interactDist;
      for (let i = 0; i < FACTORY_CONTAINERS.length; i++) {
        const c = FACTORY_CONTAINERS[i];
        if (c.kind === 'table' || s.openContainers[c.id]) continue;
        const d = Math.hypot(
          s.playerPos.x - c.position[0],
          s.playerPos.z - c.position[2],
        );
        if (d < bestContDist) {
          bestContDist = d;
          closestContainer = c;
        }
      }
      const nextNearbyContainerId = closestContainer ? closestContainer.id : null;
      if (nextNearbyContainerId !== nearbyContainerId) {
        setNearbyContainerId(nextNearbyContainerId);
      }
      if (promptAction === 'NONE' && closestContainer) {
        targetContainer = closestContainer;
        promptAction = 'OPEN_CONTAINER';
        promptLabel = `Open ${closestContainer.label}`;
      }

      // 4. Check Steel Hiding Lockers
      let closestLocker: (typeof FACTORY_LOCKERS)[number] | null = null;
      let bestLkDist = interactDist;
      for (let i = 0; i < FACTORY_LOCKERS.length; i++) {
        const lk = FACTORY_LOCKERS[i];
        const d = Math.hypot(
          s.playerPos.x - lk.position[0],
          s.playerPos.z - lk.position[2],
        );
        if (d < bestLkDist) {
          bestLkDist = d;
          closestLocker = lk;
        }
      }
      const nextNearbyId = closestLocker ? closestLocker.id : null;
      if (nextNearbyId !== nearbyLockerId) {
        setNearbyLockerId(nextNearbyId);
      }
      if (promptAction === 'NONE' && closestLocker) {
        targetLocker = closestLocker;
        promptAction = 'HIDE';
        promptLabel = 'Hide in Locker';
      }
    }

    // --- Execute Interact Action on Press Edge ---
    const confirmKey = Boolean(actions?.confirm);
    const confirmEdge = confirmKey && !s.prevConfirm;
    s.prevConfirm = confirmKey;
    const tapInteractCount = touch.taps.interact ?? 0;
    const interactTapped = tapInteractCount !== s.lastInteractTap;
    s.lastInteractTap = tapInteractCount;

    if (confirmEdge || interactTapped) {
      if (promptAction === 'OPEN_CONTAINER' && targetContainer) {
        s.openContainers[targetContainer.id] = true;
        setOpenContainers({...s.openContainers});
        gameAudio.playDrawerCreak();
        const foundInside = s.worldParts.find(
          (p) =>
            !p.installed &&
            !p.held &&
            p.containerId === targetContainer!.id,
        );
        if (foundInside) {
          gameAudio.playConfirmSelect();
          s.toastMessage = `Found ${foundInside.name} inside ${targetContainer.label}!`;
          s.toastTimer = 3.2;
        } else {
          s.toastMessage = `${targetContainer.label} is empty...`;
          s.toastTimer = 2.0;
        }
      } else if (promptAction === 'PICKUP' && targetPart) {
        targetPart.held = true;
        s.heldPart = targetPart.id;
        commitWorldParts();
        gameAudio.playConfirmSelect();
        s.toastMessage = `Holding ${targetPart.name}! Carry it to the Garage Bay bike.`;
        s.toastTimer = 3.4;
        setGameState((prev) => ({...prev, score: prev.score + 120}));
      } else if (promptAction === 'SWAP' && targetPart && s.heldPart) {
        const oldHeld = s.worldParts.find((p) => p.id === s.heldPart);
        if (oldHeld) {
          oldHeld.held = false;
          oldHeld.containerId = targetPart.containerId;
          oldHeld.position = [...targetPart.position] as Position3D;
        }
        targetPart.held = true;
        s.heldPart = targetPart.id;
        commitWorldParts();
        gameAudio.playConfirmSelect();
        s.toastMessage = `Swapped! Now holding ${targetPart.name}.`;
        s.toastTimer = 2.8;
      } else if (promptAction === 'INSTALL' && s.heldPart) {
        const heldObj = s.worldParts.find((p) => p.id === s.heldPart);
        if (heldObj) {
          heldObj.held = false;
          heldObj.installed = true;
          s.installed.push(heldObj.id);
          s.heldPart = null;
          commitWorldParts();
          gameAudio.playPartInstall();
          setGameState((prev) => ({...prev, score: prev.score + 300}));
          if (s.installed.length >= 5) {
            s.toastMessage =
              'ALL 5 PARTS ASSEMBLED! Interact with Bike to ESCAPE!';
            s.toastTimer = 4.5;
          } else {
            s.toastMessage = `Assembled ${heldObj.name}! (${s.installed.length}/5 installed)`;
            s.toastTimer = 3.2;
          }
        }
      } else if (promptAction === 'ESCAPE') {
        s.sequenceMode = 'ESCAPE_SEQUENCE';
        s.seqTimer = 0;
        s.escapeZ = MOTORBIKE_POS[2];
        s.escapeSpeed = 2.5;
        setHandsVisible(false);
        setShutterOpen(true);
        setBikeRunning(true);
        gameAudio.playEngineRev();
        gameAudio.playPowerupChime();
        return;
      } else if (promptAction === 'HIDE' && targetLocker) {
        s.isHiding = true;
        s.lockerId = targetLocker.id;
        s.lockerCloseCallAwarded = false;
        s.yaw = targetLocker.rotY;
        s.pitch = 0;
        setHidingLockerId(targetLocker.id);
        setHandsVisible(false);
        gameAudio.playLockerDoor();

        const distStalker = Math.hypot(
          s.stalkerPos.x - s.playerPos.x,
          s.stalkerPos.z - s.playerPos.z,
        );
        const sawHide =
          distStalker < 7.5 &&
          hasLineOfSight(
            s.stalkerPos.x,
            s.stalkerPos.z,
            s.playerPos.x,
            s.playerPos.z,
          );
        s.lockerSpotted = sawHide;
        if (sawHide) {
          gameAudio.playHorrorChaseSting();
          s.toastMessage = 'HE SAW YOU ENTER THE LOCKER!';
          s.toastTimer = 3.0;
        } else {
          s.toastMessage = 'Hidden inside locker — stay quiet...';
          s.toastTimer = 2.4;
        }
      } else if (promptAction === 'EXIT_LOCKER' && s.lockerId) {
        const lk = FACTORY_LOCKERS.find((l) => l.id === s.lockerId);
        s.isHiding = false;
        s.lockerId = null;
        s.lockerSpotted = false;
        setHidingLockerId(null);
        setHandsVisible(true);
        gameAudio.playLockerDoor();
        if (lk && body && isBodyAlive(body)) {
          body.setTranslation(
            toVec3({x: lk.exitPos[0], y: 0.02, z: lk.exitPos[2]}),
            true,
          );
          body.setLinvel({x: 0, y: 0, z: 0}, true);
          s.playerPos.set(lk.exitPos[0], 0, lk.exitPos[2]);
        }
      }
    }

    // ========================================================================
    // 6. ASYMMETRIC FACTORY STALKER AI + TERRIFYING CHASE AUDIO
    // ========================================================================
    const distToPlayer = Math.hypot(
      s.stalkerPos.x - s.playerPos.x,
      s.stalkerPos.z - s.playerPos.z,
    );
    const hasLOS = hasLineOfSight(
      s.stalkerPos.x,
      s.stalkerPos.z,
      s.playerPos.x,
      s.playerPos.z,
    );

    const baseSight = getConfig('stalkerSightRange');
    const effectiveSight =
      baseSight * (s.flashlightOn ? 1.08 : 0.62) * (extraAssist ? 0.82 : 1.0);
    const hearsFootsteps =
      !s.isHiding && isMoving && distToPlayer < (extraAssist ? 5.2 : 7.5);

    // Update Stalker Alert State & Trigger Horror Chase Sting!
    if (
      !s.isHiding &&
      ((hasLOS && distToPlayer < effectiveSight) || hearsFootsteps)
    ) {
      if (s.stalkerMode !== 'CHASE') {
        s.stalkerMode = 'CHASE';
        s.chaseStingTimer = 4.2;
        gameAudio.playHorrorChaseSting();
        setStalkerAnim('chase');
      } else {
        // Periodic spine-chilling horror screech while he sprints behind you!
        s.chaseStingTimer -= dt;
        if (s.chaseStingTimer <= 0 && distToPlayer < 16) {
          s.chaseStingTimer = 4.6;
          gameAudio.playHorrorChaseSting();
        }
      }
      s.stalkerLastSeenX = s.playerPos.x;
      s.stalkerLastSeenZ = s.playerPos.z;
      s.stalkerSearchTimer = 4.5;
    } else if (s.isHiding && s.lockerSpotted) {
      s.stalkerMode = 'CHASE';
      s.stalkerLastSeenX = s.playerPos.x;
      s.stalkerLastSeenZ = s.playerPos.z;
    } else if (s.stalkerMode === 'CHASE') {
      s.stalkerMode = 'SEARCH';
      s.stalkerSearchTimer = 4.0;
      setStalkerAnim('patrol');
    }

    // Periodic eerie metallic growl when Stalker is close behind or stalking nearby
    if (distToPlayer < 15) {
      s.stalkerGrowlTimer -= dt;
      if (s.stalkerGrowlTimer <= 0) {
        s.stalkerGrowlTimer = s.stalkerMode === 'CHASE' ? 2.4 : 4.2;
        gameAudio.playStalkerGrowl();
      }
    }

    // Stalker movement speed (faster than player during chases!)
    const daySpeedBoost = 1 + (s.day - 1) * 0.035;
    const assistSlow = extraAssist ? 0.86 : 1.0;
    const stalkerSpeed =
      (s.stalkerMode === 'CHASE'
        ? getConfig('stalkerChaseSpeed')
        : getConfig('stalkerPatrolSpeed')) *
      daySpeedBoost *
      assistSlow;

    let moveTargetX = s.stalkerPos.x;
    let moveTargetZ = s.stalkerPos.z;

    if (
      s.stalkerMode === 'CHASE' &&
      hasLOS &&
      (!s.isHiding || s.lockerSpotted)
    ) {
      moveTargetX = s.playerPos.x;
      moveTargetZ = s.playerPos.z;
    } else if (s.stalkerMode === 'CHASE' || s.stalkerMode === 'SEARCH') {
      const distToLast = Math.hypot(
        s.stalkerLastSeenX - s.stalkerPos.x,
        s.stalkerLastSeenZ - s.stalkerPos.z,
      );
      if (distToLast < 2.2) {
        s.stalkerSearchTimer -= dt;
        s.stalkerRotY += Math.sin(state.clock.getElapsedTime() * 3) * dt * 1.4;
        if (s.stalkerSearchTimer <= 0) {
          s.stalkerMode = 'PATROL';
          const currWp = findNearestWaypoint(s.stalkerPos.x, s.stalkerPos.z);
          s.stalkerGoalWp = Math.floor(Math.random() * STALKER_WAYPOINTS.length);
          s.stalkerTargetWp = getNextWaypointStep(currWp, s.stalkerGoalWp);
          setStalkerAnim('patrol');
        }
      } else {
        const currWp = findNearestWaypoint(s.stalkerPos.x, s.stalkerPos.z);
        const destWp = findNearestWaypoint(
          s.stalkerLastSeenX,
          s.stalkerLastSeenZ,
        );
        if (currWp === destWp) {
          moveTargetX = s.stalkerLastSeenX;
          moveTargetZ = s.stalkerLastSeenZ;
        } else {
          const nextWp = getNextWaypointStep(currWp, destWp);
          moveTargetX = STALKER_WAYPOINTS[nextWp].x;
          moveTargetZ = STALKER_WAYPOINTS[nextWp].z;
        }
      }
    } else {
      // Patrol across all 12 rooms
      const wp = STALKER_WAYPOINTS[s.stalkerTargetWp];
      const distWp = Math.hypot(wp.x - s.stalkerPos.x, wp.z - s.stalkerPos.z);
      if (distWp < 1.45) {
        if (s.stalkerTargetWp === s.stalkerGoalWp) {
          let nextGoal = Math.floor(Math.random() * STALKER_WAYPOINTS.length);
          if (nextGoal === s.stalkerTargetWp) {
            nextGoal = (nextGoal + 7) % STALKER_WAYPOINTS.length;
          }
          s.stalkerGoalWp = nextGoal;
        }
        s.stalkerTargetWp = getNextWaypointStep(
          s.stalkerTargetWp,
          s.stalkerGoalWp,
        );
      }
      const nextNode = STALKER_WAYPOINTS[s.stalkerTargetWp];
      moveTargetX = nextNode.x;
      moveTargetZ = nextNode.z;
    }

    const mdx = moveTargetX - s.stalkerPos.x;
    const mdz = moveTargetZ - s.stalkerPos.z;
    const mDist = Math.hypot(mdx, mdz);
    if (mDist > 0.12) {
      const step = Math.min(mDist, stalkerSpeed * dt);
      s.stalkerPos.x += (mdx / mDist) * step;
      s.stalkerPos.z += (mdz / mDist) * step;
      resolveCircleWalls(s.stalkerPos, 0.55);

      const desiredRot = Math.atan2(mdx, mdz) + Math.PI;
      const rotDiff =
        THREE.MathUtils.euclideanModulo(
          desiredRot - s.stalkerRotY + Math.PI,
          Math.PI * 2,
        ) - Math.PI;
      s.stalkerRotY += THREE.MathUtils.clamp(rotDiff, -6 * dt, 6 * dt);

      s.stalkerStepTimer += dt;
      const stepInterval = s.stalkerMode === 'CHASE' ? 0.32 : 0.56;
      if (s.stalkerStepTimer >= stepInterval) {
        s.stalkerStepTimer = 0;
        if (distToPlayer < 20) {
          gameAudio.playJumpLandingThud();
        }
      }
    }

    if (stalkerGroupRef.current) {
      stalkerGroupRef.current.position.set(s.stalkerPos.x, 0, s.stalkerPos.z);
      stalkerGroupRef.current.rotation.y = s.stalkerRotY;
    }

    // --- Stealth Close-Call Bonus while hiding cleanly inside a locker ---
    if (
      s.isHiding &&
      !s.lockerSpotted &&
      !s.lockerCloseCallAwarded &&
      distToPlayer < 8.5
    ) {
      s.lockerCloseCallAwarded = true;
      setGameState((prev) => ({...prev, score: prev.score + 100}));
      s.toastMessage = 'Close Call! +100 Stealth Bonus';
      s.toastTimer = 2.6;
    }

    // --- Proximity Danger Vignette & Audible Horror Heartbeat ---
    const dangerLevel =
      distToPlayer < 7.5
        ? 3
        : distToPlayer < 14.5
          ? 2
          : distToPlayer < 22.0
            ? 1
            : 0;
    if (dangerLevel >= 2) {
      s.heartbeatTimer += dt;
      const hbInterval = dangerLevel === 3 ? 0.48 : 0.85;
      if (s.heartbeatTimer >= hbInterval) {
        s.heartbeatTimer = 0;
        gameAudio.playHorrorHeartbeat(dangerLevel === 3);
      }
    }

    // --- Capture Check (Unmistakable Close-Up Stalker Face & Wrench Smash!) ---
    const catchDist = s.isHiding && s.lockerSpotted ? 1.95 : 1.5;
    if ((!s.isHiding || s.lockerSpotted) && distToPlayer < catchDist) {
      // If player was carrying a part in hand, drop it on the floor where caught!
      if (s.heldPart) {
        const dropped = s.worldParts.find((p) => p.id === s.heldPart);
        if (dropped) {
          const dropPos = {x: s.playerPos.x, z: s.playerPos.z};
          resolveCircleWalls(dropPos, 0.5);
          dropped.held = false;
          dropped.containerId = null;
          dropped.position = [dropPos.x, 0.28, dropPos.z];
          s.heldPart = null;
          commitWorldParts();
        }
      }

      // Compute clean dramatic 1.45m close-up position for Stalker right in front of player
      let dirX = s.stalkerPos.x - s.playerPos.x;
      let dirZ = s.stalkerPos.z - s.playerPos.z;
      const len = Math.hypot(dirX, dirZ);
      if (len < 0.2) {
        dirX = -Math.sin(s.yaw);
        dirZ = -Math.cos(s.yaw);
      } else {
        dirX /= len;
        dirZ /= len;
      }
      const killPos = {
        x: s.playerPos.x + dirX * 1.45,
        z: s.playerPos.z + dirZ * 1.45,
      };
      resolveCircleWalls(killPos, 0.5);
      s.caughtStalkerX = killPos.x;
      s.caughtStalkerZ = killPos.z;
      s.caughtHitPlayed = false;

      s.sequenceMode = 'CAUGHT_SEQUENCE';
      s.seqTimer = 0;
      s.isHiding = false;
      s.lockerId = null;
      s.lockerSpotted = false;
      setHidingLockerId(null);
      setHandsVisible(false);
      setStalkerAnim('attack');
      gameAudio.playHorrorChaseSting();
      gameAudio.playStalkerGrowl();
      return;
    }

    // Sync HUD cleanly only on discrete changes
    syncHudIfChanged(
      getZoneNameAt(s.playerPos.x, s.playerPos.z),
      '',
      promptLabel,
      promptAction,
      '',
      '',
      dangerLevel,
      false,
    );
  });

  return (
    <group>
      {/* Atmospheric Exponential Fog matching dark midnight industrial factory */}
      <fog attach="fog" args={[getConfig('backgroundColor'), 12, 54]} />

      {/* Complete 12-Room Multi-Wing Industrial Factory + Exterior Intro Highway */}
      <FactoryEnvironment shutterOpen={shutterOpen} />

      {/* Drifting Dust Motes */}
      <AtmosphereDust />

      {/* 16 Searchable Drawers, Cupboards & Worktables across the factory rooms */}
      {FACTORY_CONTAINERS.map((c) => (
        <SearchableContainer
          key={c.id}
          container={c}
          isOpen={Boolean(openContainers[c.id])}
          isNearby={nearbyContainerId === c.id}
        />
      ))}

      {/* 20 Interactive Steel Hiding Lockers across all factory rooms */}
      {FACTORY_LOCKERS.map((lk) => (
        <SteelLocker
          key={lk.id}
          locker={lk}
          isPlayerInside={hidingLockerId === lk.id}
          isNearby={nearbyLockerId === lk.id}
        />
      ))}

      {/* 5 Scavengeable Motorbike Parts (hidden inside drawers/cupboards until opened!) */}
      {worldParts.map((wp) => {
        const revealed =
          !wp.installed &&
          !wp.held &&
          (wp.containerId === null || Boolean(openContainers[wp.containerId]));
        return (
          <WorldBikePart
            key={wp.id}
            partId={wp.id}
            position={wp.position}
            color={wp.color}
            visible={revealed}
          />
        );
      })}

      {/* First-Person 3D Left Flashlight Hand + Right Held Motorbike Part! */}
      <FirstPersonHands
        heldPart={heldPart}
        flashlightOn={flashlightVisualOn}
        visible={handsVisible}
        bobPhaseRef={headBobRef}
        isMovingRef={isMovingRef}
      />

      {/* Garage Bay 3D Escape Motorbike */}
      <EscapeMotorbike
        ref={bikeGroupRef}
        installedParts={installedParts}
        engineRunning={bikeRunning}
      />

      {/* The Iron-Masked Factory Stalker */}
      <FactoryStalker ref={stalkerGroupRef} animState={stalkerAnim} />

      {/* Player Handheld Flashlight SpotLight + Target */}
      <primitive object={flashlightTarget} />
      <spotLight
        ref={flashlightRef}
        target={flashlightTarget}
        color="#fff6dd"
        intensity={getConfig('flashlightBrightness')}
        distance={30}
        angle={0.62}
        penumbra={0.55}
        decay={1.4}
        castShadow={false}
      />

      {/* Mandatory Player Soft Aura Light (prevents pitch-black rooms even if flashlight is OFF) */}
      <pointLight
        ref={playerAuraRef}
        color="#a6bddb"
        intensity={24}
        distance={12}
        decay={1.45}
        castShadow={false}
      />

      {/* Player Dynamic Rapier Physics Capsule (foot aligned strictly at Y = 0) */}
      <RigidBody
        ref={playerBodyRef}
        colliders={false}
        mass={1}
        type="dynamic"
        linearDamping={0}
        position={PLAYER_CELL_SPAWN}
        lockRotations>
        <CapsuleCollider
          args={[0.45, 0.36]}
          position={[0, 0.81, 0]}
          friction={0}
        />
      </RigidBody>
    </group>
  );
}

// ============================================================================
// WebGL Context Probe & Error Boundary (preserved from base3d template)
// ============================================================================

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-zinc-950 text-zinc-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

interface CanvasErrorBoundaryProps {
  readonly children: React.ReactNode;
}
interface CanvasErrorBoundaryState {
  readonly error: Error | null;
}

class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.error(error);
    }
  }

  render() {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) {
        throw error;
      }
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

// ============================================================================
// Main Exported Game Component
// ============================================================================

export function Game({
  gameState,
  setGameState,
  gameStateRef,
  externalInputRef,
  touchRef,
  isPaused,
  assistOnRef,
  skipCutsceneSignal,
  onHudUpdate,
}: {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  isPaused: boolean;
  assistOnRef: MutableRefObject<boolean>;
  skipCutsceneSignal: number;
  onHudUpdate: (hud: FactoryHudState) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Preserve native useInput hook so desktop keyboard + mouse stay bound every frame
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const context =
          !defaultProps.context &&
          defaultProps.canvas instanceof HTMLCanvasElement
            ? (defaultProps.canvas.getContext('webgl2', {
                alpha: false,
                antialias: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }) ?? undefined)
            : undefined;
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          ...(context ? {context} : {}),
          alpha: false,
          antialias: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [],
  );

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            shadows
            dpr={[1, 1.25]}
            camera={INITIAL_CAMERA_PROPS}
            gl={createGlRenderer}
            scene={{background: SCENE_BG_COLOR}}>
            <Suspense fallback={null}>
              <CameraSetup />

              {/* Inlined Physically-Correct 3-Point Industrial Lighting Rig */}
              <ambientLight
                color={getConfig('ambientColor')}
                intensity={getConfig('ambientIntensity')}
              />
              <SunLight paused={isPaused} />
              <hemisphereLight
                color={getConfig('hemiSkyColor')}
                groundColor={getConfig('hemiGroundColor')}
                intensity={getConfig('hemiIntensity')}
              />

              <Physics
                gravity={[0, getConfig('gravity'), 0]}
                timeStep={1 / 60}
                interpolate={false}
                paused={isPaused || gameState.status !== 'PLAYING'}>
                <FactoryScene
                  gameState={gameState}
                  setGameState={setGameState}
                  inputRef={inputRef}
                  touchRef={touchRef}
                  gameStateRef={gameStateRef}
                  isPaused={isPaused}
                  assistOnRef={assistOnRef}
                  skipCutsceneSignal={skipCutsceneSignal}
                  onHudUpdate={onHudUpdate}
                />
              </Physics>

              <EffectComposer multisampling={4}>
                <Bloom
                  luminanceThreshold={1.1}
                  luminanceSmoothing={0.85}
                  intensity={0.45}
                  mipmapBlur
                />
              </EffectComposer>
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
