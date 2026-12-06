import React, {useEffect, useRef, useState} from 'react';
import {getConfig} from './constants';
import type {PromptActionType} from './types';

export interface TouchState {
  stickX: number;
  stickY: number;
  stickActive: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (
  usingTouch = isCoarsePointer(),
): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  lookDeltaX: 0,
  lookDeltaY: 0,
  held: {},
  taps: {},
  usingTouch,
});

/** Shapes 2D analog stick input with deadzone and response exponent while preserving angle. */
export function shapeStick(
  x: number,
  y: number,
  deadZone = 0.08,
  expo = 1.35,
): {x: number; y: number} {
  const r = Math.hypot(x, y);
  if (r <= deadZone) return {x: 0, y: 0};
  const norm = Math.min(1, (r - deadZone) / Math.max(0.01, 1 - deadZone));
  const mag = Math.pow(norm, expo);
  return {x: (x / r) * mag, y: (y / r) * mag};
}

/** Frame-rate independent exponential smoothing toward target. */
export function approach(
  current: number,
  target: number,
  rate: number,
  dt: number,
): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * Input-following touch visibility: shown on coarse pointers & touch/pen input;
 * hidden on mouse click & non-input keyboard presses.
 */
export function useTouchMode(
  touch: React.MutableRefObject<TouchState>,
): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);

  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };

    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        lookDeltaX: 0,
        lookDeltaY: 0,
        held: {},
        taps: {},
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      touch.current.usingTouch = isTouch;
      if (!isTouch) clearActiveTouches();
      const inModal = (e.target as Element | null)?.closest?.(
        '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
      );
      if (inModal) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };

    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [touch]);

  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);

  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);

  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

const showPressed = (el: HTMLElement, pressed: boolean) => {
  el.style.opacity = pressed ? '0.92' : '';
};

export function FloatingStick({
  touch,
  radius = 52,
  axis = 'xy',
  className = '',
  style,
}: {
  touch: React.MutableRefObject<TouchState>;
  radius?: number;
  axis?: 'xy' | 'x';
  className?: string;
  style?: React.CSSProperties;
}) {
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const centerStick = () => {
    Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  useEffect(
    () => () => {
      Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    },
    [touch],
  );

  const release = (e: React.PointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    centerStick();
    if (baseRef.current) {
      Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
    }
  };

  return (
    <div
      aria-label="Movement stick"
      className={`absolute touch-none select-none pointer-events-auto ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture error on synthetic events
          }
        }
        origin.current = {x: e.clientX, y: e.clientY};
        const rect = e.currentTarget.getBoundingClientRect();
        const half = 56;
        if (baseRef.current) {
          const cx = Math.max(
            half,
            Math.min(Math.max(half, rect.width - half), e.clientX - rect.left),
          );
          const cy = Math.max(
            half,
            Math.min(Math.max(half, rect.height - half), e.clientY - rect.top),
          );
          baseRef.current.style.left = `${cx}px`;
          baseRef.current.style.top = `${cy}px`;
        }
        centerStick();
        touch.current.stickActive = true;
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - origin.current.x;
        const dy = axis === 'x' ? 0 : e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy);
        const k = len > radius ? radius / len : 1;
        touch.current.stickX = (dx * k) / radius;
        touch.current.stickY = (dy * k) / radius;
        if (knobRef.current) {
          knobRef.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      <div
        ref={baseRef}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-amber-300/65 bg-zinc-950/50 opacity-60"
        style={{left: '50%', top: '50%'}}>
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 w-12 h-12 rounded-full bg-amber-200/85 border border-white/80 shadow-md"
        />
      </div>
    </div>
  );
}

export function TapButton({
  touch,
  name,
  className = '',
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) =>
    showPressed(e.currentTarget, false);

  return (
    <button
      type="button"
      className={`touch-none select-none pointer-events-auto opacity-70 ${className}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture error
          }
        }
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

/** Full-viewport background look drag surface (zero dead zones; stick & buttons stop propagation). */
function LookDragSurface({
  touch,
}: {
  touch: React.MutableRefObject<TouchState>;
}) {
  const pointerId = useRef<number | null>(null);
  const lastPos = useRef({x: 0, y: 0});

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
  };

  return (
    <div
      aria-label="Look camera drag zone"
      className="absolute inset-0 touch-none select-none pointer-events-auto"
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (pointerId.current !== null) return;
        pointerId.current = e.pointerId;
        lastPos.current = {x: e.clientX, y: e.clientY};
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture error
          }
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - lastPos.current.x;
        const dy = e.clientY - lastPos.current.y;
        lastPos.current = {x: e.clientX, y: e.clientY};
        // Smooth nonlinear boost on quick flicks for fast 180-degree escapes
        const speedBoost = Math.min(1.85, 1 + Math.hypot(dx, dy) * 0.022);
        touch.current.lookDeltaX += dx * speedBoost;
        touch.current.lookDeltaY += dy * speedBoost * 0.72;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    />
  );
}

export function FactoryTouchOverlay({
  touchRef,
  promptAction,
  flashlightOn,
  hasHeldPart,
}: {
  touchRef: React.MutableRefObject<TouchState>;
  promptAction: PromptActionType;
  flashlightOn: boolean;
  hasHeldPart: boolean;
}) {
  const actionLabel =
    promptAction === 'OPEN_CONTAINER'
      ? 'OPEN'
      : promptAction === 'PICKUP'
        ? 'TAKE'
        : promptAction === 'SWAP'
          ? 'SWAP'
          : promptAction === 'HIDE'
            ? 'HIDE'
            : promptAction === 'EXIT_LOCKER'
              ? 'EXIT'
              : promptAction === 'INSTALL'
                ? 'FIX'
                : promptAction === 'ESCAPE'
                  ? 'RIDE'
                  : 'USE';

  const actionHighlight = promptAction !== 'NONE';

  return (
    <div className="absolute inset-0 z-30 pointer-events-none select-none">
      {/* Full-screen look drag surface behind stick & buttons (zero dead zones) */}
      <LookDragSurface touch={touchRef} />

      {/* Left-thumb floating movement stick (safe >= 32px left & bottom margin) */}
      <FloatingStick
        touch={touchRef}
        radius={getConfig('stickRadiusPx')}
        axis="xy"
        className="left-8 w-[calc(46%-32px)] max-w-[210px] h-[44%] max-h-[195px] min-h-[120px]"
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}
      />

      {/* Right-thumb compact momentary buttons (<= 3 taps total, 0 holds) */}
      <div
        className="absolute right-8 flex flex-wrap justify-end items-end gap-2.5 max-w-[calc(52%-32px)]"
        style={{bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))'}}>
        {hasHeldPart && (
          <TapButton
            touch={touchRef}
            name="drop"
            className="w-12 h-12 sm:w-14 sm:h-14 min-w-[48px] min-h-[48px] rounded-full border-2 border-red-300/75 bg-red-950/80 text-red-100 font-bold text-[11px] tracking-wider shadow-lg shrink-0 flex items-center justify-center">
            DROP
          </TapButton>
        )}
        <TapButton
          touch={touchRef}
          name="flashlight"
          className={`w-14 h-14 sm:w-16 sm:h-16 min-w-[48px] min-h-[48px] rounded-full border-2 font-bold text-xs tracking-wider shadow-lg shrink-0 flex items-center justify-center ${
            flashlightOn
              ? 'border-amber-200 bg-amber-500/80 text-zinc-950'
              : 'border-zinc-300/70 bg-zinc-900/75 text-zinc-100'
          }`}>
          LIGHT
        </TapButton>
        <TapButton
          touch={touchRef}
          name="interact"
          className={`w-16 h-16 sm:w-20 sm:h-20 min-w-[48px] min-h-[48px] rounded-full border-2 font-black text-xs sm:text-sm tracking-wider shadow-lg shrink-0 flex items-center justify-center ${
            actionHighlight
              ? 'border-emerald-200 bg-emerald-600/90 text-white opacity-95'
              : 'border-zinc-200/75 bg-zinc-800/75 text-white'
          }`}>
          {actionLabel}
        </TapButton>
      </div>
    </div>
  );
}
