import {useEffect, useRef, type MutableRefObject, type RefObject} from 'react';

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'turnLeft'
  | 'turnRight'
  | 'confirm'
  | 'drop'
  | 'flashlight'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse/touch). */
export interface PointerState {
  /** Pointer position in NDC (-1..1) for raycasting. */
  nx: number;
  ny: number;
  /** Pointer position in client pixels (relative to container). */
  clientX: number;
  clientY: number;
  down: boolean;
}

/** Snapshot of the input state at a given frame. */
export interface InputSnapshot {
  actions: Record<InputAction, boolean>;
  pointer: PointerState;
  /** Normalized analog movement vector (-1..1 on x and y; +y is down/backward). */
  analogMove?: {x: number; y: number};
  /** Accumulated mouse look delta in pixels (consumed and zeroed each frame). */
  lookDelta: {x: number; y: number};
}

const ACTION_KEYS: Record<string, InputAction> = {
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  KeyA: 'left',
  d: 'right',
  D: 'right',
  KeyD: 'right',
  w: 'up',
  W: 'up',
  KeyW: 'up',
  s: 'down',
  S: 'down',
  KeyS: 'down',
  q: 'turnLeft',
  Q: 'turnLeft',
  KeyQ: 'turnLeft',
  c: 'turnRight',
  C: 'turnRight',
  KeyC: 'turnRight',
  e: 'confirm',
  E: 'confirm',
  KeyE: 'confirm',
  g: 'drop',
  G: 'drop',
  KeyG: 'drop',
  f: 'flashlight',
  F: 'flashlight',
  KeyF: 'flashlight',
  Enter: 'confirm',
  ' ': 'confirm',
  Space: 'confirm',
  Escape: 'cancel',
};

function createEmptyActions(): Record<InputAction, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    turnLeft: false,
    turnRight: false,
    confirm: false,
    drop: false,
    flashlight: false,
    cancel: false,
    tap: false,
  };
}

/** Creates a fresh, zeroed InputSnapshot for 3D games and mobile overlays. */
export function createInitialInputSnapshot(): InputSnapshot {
  return {
    actions: createEmptyActions(),
    pointer: {nx: 0, ny: 0, clientX: 0, clientY: 0, down: false},
    analogMove: {x: 0, y: 0},
    lookDelta: {x: 0, y: 0},
  };
}

function getPointerNDC(
  event: PointerEvent | MouseEvent,
  container: HTMLElement,
): {nx: number; ny: number; clientX: number; clientY: number} {
  const rect = container.getBoundingClientRect();
  const width = rect.width || 1;
  const height = rect.height || 1;
  const clientX = event.clientX - rect.left;
  const clientY = event.clientY - rect.top;
  const nx = (clientX / width) * 2 - 1;
  const ny = -(clientY / height) * 2 + 1;
  return {nx, ny, clientX, clientY};
}

/**
 * Unified input hook for 3D first-person horror games.
 * Supports keyboard controls, Pointer Lock free-look on desktop mouse click,
 * and automatic mouse-drag look fallback when pointer lock is inactive.
 */
export function useInput(
  containerRef: RefObject<HTMLDivElement>,
  options: {
    enabled?: boolean;
    externalInputRef?: MutableRefObject<InputSnapshot>;
  } = {},
): MutableRefObject<InputSnapshot> {
  const {enabled = true, externalInputRef} = options;
  const internalInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const inputRef = externalInputRef ?? internalInputRef;

  useEffect(() => {
    if (!enabled) {
      Object.assign(inputRef.current, createInitialInputSnapshot());
      return;
    }

    const activePointers = new Map<
      number,
      {nx: number; ny: number; clientX: number; clientY: number; pointerType: string}
    >();

    const handleKeyDown = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = true;
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const action = ACTION_KEYS[event.key] ?? ACTION_KEYS[event.code];
      if (!action) return;
      inputRef.current.actions[action] = false;
    };

    const container = containerRef.current;

    const handlePointerDown = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      activePointers.set(event.pointerId, {
        ...pos,
        pointerType: event.pointerType,
      });
      inputRef.current.pointer = {...pos, down: true};
      inputRef.current.actions.tap = true;

      // Request silky desktop Pointer Lock on mouse click inside canvas
      if (
        event.pointerType === 'mouse' &&
        event.button === 0 &&
        document.pointerLockElement !== container
      ) {
        try {
          const canvas = container.querySelector('canvas');
          const target = canvas ?? container;
          if (target.requestPointerLock) {
            Promise.resolve(target.requestPointerLock()).catch(() => {});
          }
        } catch {
          // Fallback to drag-look seamlessly if sandbox blocks Pointer Lock
        }
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      const isLocked =
        document.pointerLockElement === container ||
        document.pointerLockElement === container.querySelector('canvas');

      if (isLocked && event.pointerType === 'mouse') {
        // Clamp spikes from browser pointer-lock wakeups
        const mx = Math.max(-140, Math.min(140, event.movementX));
        const my = Math.max(-140, Math.min(140, event.movementY));
        inputRef.current.lookDelta.x += mx;
        inputRef.current.lookDelta.y += my;
        return;
      }

      const prev = activePointers.get(event.pointerId);
      if (prev) {
        if (event.pointerType === 'mouse' || event.buttons > 0) {
          inputRef.current.lookDelta.x += pos.clientX - prev.clientX;
          inputRef.current.lookDelta.y += pos.clientY - prev.clientY;
        }
        activePointers.set(event.pointerId, {
          ...pos,
          pointerType: event.pointerType,
        });
      }
      inputRef.current.pointer = {...pos, down: activePointers.size > 0};
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!container) return;
      activePointers.delete(event.pointerId);
      inputRef.current.actions.tap = false;
      if (activePointers.size > 0) {
        const latestPos = Array.from(activePointers.values()).pop();
        if (latestPos) {
          inputRef.current.pointer = {
            nx: latestPos.nx,
            ny: latestPos.ny,
            clientX: latestPos.clientX,
            clientY: latestPos.clientY,
            down: true,
          };
        }
      } else {
        const pos = getPointerNDC(event, container);
        inputRef.current.pointer = {...pos, down: false};
      }
    };

    const handleBlur = () => {
      activePointers.clear();
      Object.assign(inputRef.current, createInitialInputSnapshot());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (container) {
      container.addEventListener('pointerdown', handlePointerDown);
      container.addEventListener('pointermove', handlePointerMove);
      container.addEventListener('pointerup', handlePointerUp);
      container.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (container) {
        container.removeEventListener('pointerdown', handlePointerDown);
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerup', handlePointerUp);
        container.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [containerRef, enabled, inputRef]);

  return inputRef;
}
