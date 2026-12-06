// tslint:disable
/* eslint-disable */
import {
  Home,
  Info,
  Pause,
  Play,
  RotateCw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {getConfig, THEME} from './constants';
import {BIKE_PARTS} from './factoryMap';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  createTouchState,
  FactoryTouchOverlay,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {FactoryHudState} from './types';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  gameAudio,
  GameState,
  MenuOverlay,
  useAutoFocus,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
} from './utils/usePlayground';

const INITIAL_HUD_STATE: FactoryHudState = {
  day: 1,
  maxDays: getConfig('maxDays'),
  zoneName: 'FACTORY ROAD',
  heldPart: null,
  installedParts: [],
  isHiding: false,
  flashlightOn: true,
  sequenceMode: getConfig('playIntroCutscene')
    ? 'INTRO_CUTSCENE'
    : 'DAY_BANNER',
  subtitle: '',
  promptLabel: '',
  promptAction: 'NONE',
  bannerTitle: '',
  bannerSubtitle: '',
  dangerLevel: 0,
  stalkerAlert: 'PATROL',
  toastMessage: '',
  hitFlash: false,
};

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const isMobile = useIsMobile();
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(initialLevel, 1);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  const [skipCutsceneSignal, setSkipCutsceneSignal] = useState(0);
  const [hud, setHud] = useState<FactoryHudState>(INITIAL_HUD_STATE);
  const [showControlTip, setShowControlTip] = useState(true);
  const [isPortrait, setIsPortrait] = useState(
    () =>
      typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );

  useEffect(() => {
    const onResize = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Reset stuck touch states cleanly on status / menu transitions
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  // Load thematic Google Fonts (Oswald & Share Tech Mono)
  useEffect(() => {
    const id = 'ironlock-google-fonts';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Oswald:wght@600;700&family=Share+Tech+Mono&display=swap';
    document.head.appendChild(link);
  }, []);

  // Configure initial SFX volume
  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
  }, []);

  // Auto-hide desktop control hint after 6 seconds of active exploration
  useEffect(() => {
    if (gameState.status !== 'PLAYING' || hud.sequenceMode !== 'EXPLORE') return;
    setShowControlTip(true);
    const id = window.setTimeout(() => setShowControlTip(false), 6000);
    return () => window.clearTimeout(id);
  }, [gameState.status, hud.sequenceMode, gameKey]);

  // Win / Loss audio stingers
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

  // Release pointer lock automatically whenever opening pause menu or leaving PLAYING
  useEffect(() => {
    if (isGameMenuOpen || isHowToPlayOpen || gameState.status !== 'PLAYING') {
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore exit lock error
        }
      }
    }
  }, [isGameMenuOpen, isHowToPlayOpen, gameState.status]);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // Android TV / host Back-key handshake
  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as unknown as Record<string, unknown>).canHandleBackKey =
      canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  // Dedicated Escape key listener for toggling Game Menu / closing How to Play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.code !== 'Escape') return;
      if (isHowToPlayOpen) {
        e.preventDefault();
        setIsHowToPlayOpen(false);
        return;
      }
      if (gameStateRef.current.status === 'PLAYING') {
        e.preventDefault();
        setIsGameMenuOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowToPlayOpen]);

  // --- Game Init / Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setSkipCutsceneSignal(0);
      setHud({
        ...INITIAL_HUD_STATE,
        maxDays: getConfig('maxDays'),
        sequenceMode: getConfig('playIntroCutscene')
          ? 'INTRO_CUTSCENE'
          : 'DAY_BANNER',
      });
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level,
        score,
      }));
      setGameKey((prev) => prev + 1);
      gameAudio.resume();

      // Best-effort landscape orientation request on mobile (never blocks portrait!)
      try {
        const orientation = screen.orientation as unknown as {
          lock?: (mode: string) => Promise<void>;
        };
        orientation?.lock?.('landscape')?.catch?.(() => {});
      } catch {
        // Ignore unsupported orientation lock
      }

      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  const quitToMenu = useCallback(() => {
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    Object.assign(sharedInputRef.current, createInitialInputSnapshot());
    setGameState((prev) => ({...prev, status: 'START'}));
  }, []);

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const startBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'START' && !autoStartPending && !isHowToPlayOpen,
  );

  const isPaused = isGameMenuOpen || isHowToPlayOpen;
  const isMusicPlaying = gameState.status === 'PLAYING';
  const heldPartDef = hud.heldPart
    ? BIKE_PARTS.find((b) => b.id === hud.heldPart)
    : null;

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-zinc-950 text-slate-100 select-none"
      style={{fontFamily: THEME.fontBody}}>
      {/* Atmospheric Horror Background Music */}
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* Compact Top HUD Header Bar (fits 360px portrait with zero horizontal overflow) */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-zinc-950/90 border-b border-zinc-800 z-20 shrink-0">
          {/* Left Readout Group */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold whitespace-nowrap border ${
                hud.day >= hud.maxDays
                  ? 'bg-red-950/90 text-red-300 border-red-700'
                  : 'bg-zinc-900 text-amber-400 border-zinc-700'
              }`}>
              DAY {hud.day}/{hud.maxDays}
            </span>

            <span
              className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold whitespace-nowrap border ${
                hud.installedParts.length >= 5
                  ? 'bg-emerald-950/90 text-emerald-300 border-emerald-600'
                  : 'bg-zinc-900 text-emerald-300 border-zinc-700'
              }`}>
              BIKE {hud.installedParts.length}/5
            </span>

            <span
              className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold whitespace-nowrap border ${
                heldPartDef
                  ? 'bg-amber-950/90 text-amber-200 border-amber-500'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800'
              }`}>
              {heldPartDef ? `HAND: ${heldPartDef.name.toUpperCase()}` : 'HAND: EMPTY'}
            </span>

            <span className="max-[420px]:hidden px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-semibold whitespace-nowrap bg-zinc-900 text-slate-200 border border-zinc-700">
              {hud.isHiding ? 'LOCKER' : hud.zoneName}
            </span>
          </div>

          {/* Right Corner Strictly Reserved for Game Menu Button */}
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setIsGameMenuOpen(true);
            }}
            aria-label="Open Game Menu"
            className="shrink-0 flex items-center gap-1 px-2.5 py-1 min-h-[32px] rounded bg-zinc-800 hover:bg-zinc-700 active:bg-zinc-600 border border-zinc-600 text-xs font-bold text-white transition-colors">
            <Pause size={13} />
            <span>Menu</span>
          </button>
        </header>
      )}

      {/* Main 3D Viewport Container */}
      <div className="flex-1 w-full min-h-0 relative bg-zinc-950 overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          isPaused={isPaused}
          assistOnRef={assistOnRef}
          skipCutsceneSignal={skipCutsceneSignal}
          onHudUpdate={setHud}
        />

        {/* Wrench Smash Impact Flash */}
        {gameState.status === 'PLAYING' && hud.hitFlash && (
          <div className="absolute inset-0 pointer-events-none z-20 bg-red-600/75" />
        )}

        {/* Crimson Danger Heartbeat Vignette (pointer-events-none) */}
        {gameState.status === 'PLAYING' && hud.dangerLevel > 0 && (
          <div
            className="absolute inset-0 pointer-events-none z-10 transition-opacity duration-300"
            style={{
              boxShadow:
                hud.dangerLevel === 3
                  ? 'inset 0 0 110px rgba(220,38,38,0.88)'
                  : hud.dangerLevel === 2
                    ? 'inset 0 0 75px rgba(220,38,38,0.52)'
                    : 'inset 0 0 45px rgba(185,28,28,0.28)',
            }}
          />
        )}

        {/* Slatted Peephole Overlay while Hiding Inside a Steel Locker */}
        {gameState.status === 'PLAYING' && hud.isHiding && (
          <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between">
            <div className="h-[18%] bg-black/85 border-b-2 border-zinc-800" />
            <div className="h-[22%] bg-black/85 border-t-2 border-zinc-800" />
          </div>
        )}

        {/* Center Crosshair Dot during Active Exploration */}
        {gameState.status === 'PLAYING' &&
          hud.sequenceMode === 'EXPLORE' &&
          !isPaused && (
            <div className="absolute inset-0 pointer-events-none z-10 flex items-center justify-center">
              <div
                className={`w-1.5 h-1.5 rounded-full transition-transform ${
                  hud.promptAction !== 'NONE'
                    ? 'bg-emerald-400 scale-150 shadow-[0_0_8px_#34d399]'
                    : 'bg-white/65'
                }`}
              />
            </div>
          )}

        {/* Contextual Action Prompt & Toast (Positioned safely above touch zone) */}
        {gameState.status === 'PLAYING' &&
          hud.sequenceMode === 'EXPLORE' &&
          !isPaused && (
            <div
              className={`absolute inset-x-0 pointer-events-none z-20 flex flex-col items-center gap-1.5 px-4 ${
                showTouchControls ? 'bottom-[224px]' : 'bottom-8'
              }`}>
              {hud.toastMessage && (
                <div className="px-3 py-1 rounded bg-zinc-950/92 border border-amber-500/70 text-amber-200 text-xs font-bold text-center shadow-lg">
                  {hud.toastMessage}
                </div>
              )}
              {hud.promptLabel && (
                <div
                  className={`px-3 py-1 rounded-full text-xs font-bold border shadow-lg ${
                    hud.promptAction === 'ESCAPE'
                      ? 'bg-emerald-900/92 border-emerald-400 text-emerald-100'
                      : hud.promptAction === 'HIDE' ||
                          hud.promptAction === 'EXIT_LOCKER'
                        ? 'bg-cyan-950/92 border-cyan-400 text-cyan-100'
                        : 'bg-zinc-950/92 border-amber-400/85 text-white'
                  }`}>
                  {!showTouchControls && hud.promptAction !== 'NONE'
                    ? '[E / Space] '
                    : ''}
                  {hud.promptLabel}
                </div>
              )}
              {!showTouchControls && showControlTip && !hud.promptLabel && (
                <div className="px-2.5 py-1 rounded bg-black/70 text-zinc-200 text-[11px] border border-zinc-800">
                  Click Screen to Free-Look · WASD Move · E Open/Take/Hide · G
                  Drop · F Flashlight
                </div>
              )}
            </div>
          )}

        {/* Real-Time 3D Intro Cutscene Letterbox, Subtitles & Skip Button */}
        {gameState.status === 'PLAYING' &&
          hud.sequenceMode === 'INTRO_CUTSCENE' &&
          !isPaused && (
            <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between">
              <div className="w-full h-10 bg-black/90 flex items-center justify-end px-3">
                <button
                  type="button"
                  onClick={() => setSkipCutsceneSignal((n) => n + 1)}
                  className="pointer-events-auto px-3 py-1 min-h-[32px] rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-500 text-xs font-bold text-white">
                  Skip Cutscene &gt;&gt;
                </button>
              </div>
              <div className="w-full min-h-[56px] bg-black/90 flex items-center justify-center px-4 py-2">
                {hud.subtitle && (
                  <p className="text-xs sm:text-sm text-amber-100 font-semibold text-center max-w-xl">
                    {hud.subtitle}
                  </p>
                )}
              </div>
            </div>
          )}

        {/* Dramatic Full-Screen DAY 1 / DAY 2 / DAY 3 / DAY 4 & CAUGHT Title Cards */}
        {gameState.status === 'PLAYING' &&
          (hud.bannerTitle === 'BLACKOUT' ||
            hud.sequenceMode === 'DAY_BANNER' ||
            (hud.sequenceMode === 'CAUGHT_SEQUENCE' &&
              hud.bannerTitle !== '')) && (
            <div className="absolute inset-0 z-30 pointer-events-none bg-black/95 flex flex-col items-center justify-center p-6 text-center">
              {hud.bannerTitle && hud.bannerTitle !== 'BLACKOUT' && (
                <>
                  <div className="w-24 h-0.5 bg-red-700/80 mb-3" />
                  <h2
                    className={`text-5xl sm:text-6xl font-bold tracking-[0.18em] uppercase drop-shadow-[0_0_18px_rgba(220,38,38,0.65)] ${
                      hud.bannerTitle.includes('CAUGHT') ||
                      hud.bannerTitle.includes('FINAL')
                        ? 'text-red-500'
                        : 'text-amber-400'
                    }`}
                    style={{fontFamily: THEME.fontDisplay}}>
                    {hud.bannerTitle}
                  </h2>
                  <div className="w-24 h-0.5 bg-red-700/80 mt-3" />
                </>
              )}
              {hud.bannerSubtitle && (
                <p className="mt-4 text-xs sm:text-sm text-zinc-200 max-w-md leading-relaxed">
                  {hud.bannerSubtitle}
                </p>
              )}
            </div>
          )}

        {/* Escape Sequence Subtitle */}
        {gameState.status === 'PLAYING' &&
          hud.sequenceMode === 'ESCAPE_SEQUENCE' && (
            <div className="absolute bottom-6 inset-x-0 z-20 pointer-events-none flex justify-center px-4">
              <div className="px-4 py-1.5 rounded bg-emerald-950/90 border border-emerald-400 text-emerald-100 text-xs sm:text-sm font-bold">
                {hud.subtitle}
              </div>
            </div>
          )}

        {/* Two-Thumb Touch Controls Overlay (HTML DOM sibling outside <Game />, gated on useTouchMode) */}
        {showTouchControls &&
          gameState.status === 'PLAYING' &&
          hud.sequenceMode === 'EXPLORE' &&
          !isPaused && (
            <FactoryTouchOverlay
              touchRef={touchRef}
              promptAction={hud.promptAction}
              flashlightOn={hud.flashlightOn}
              hasHeldPart={Boolean(hud.heldPart)}
            />
          )}
      </div>

      {/* ==================================================================== */}
      {/* ROOT-MOUNTED MODALS (Zero CTA Shift, Short-Landscape Safe <= 328px)  */}
      {/* ==================================================================== */}

      {/* 1. START SCREEN */}
      {gameState.status === 'START' && !autoStartPending && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-zinc-950 border-2 border-red-900/80 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="[@media(max-height:450px)]:hidden px-2.5 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300 text-[10px] font-bold tracking-widest uppercase">
              4-Day Survival Horror
            </div>

            <h1
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-bold tracking-wider uppercase text-amber-400 text-center"
              style={{fontFamily: THEME.fontDisplay}}>
              {getConfig('title')}
            </h1>

            <p className="text-xs sm:text-sm text-zinc-300 text-center line-clamp-2">
              Search drawers, cupboards &amp; worktables across 12 dark factory
              rooms. Carry 1 part at a time in your hand to rebuild the escape
              motorbike before Day 4 ends.
            </p>

            {isMobile && isPortrait && (
              <div className="px-2.5 py-1 rounded bg-amber-950/60 border border-amber-700/60 text-amber-200 text-[11px] text-center">
                Tip: Rotate phone horizontally for wider horror view
              </div>
            )}

            {/* Primary CTA always above secondary buttons */}
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                ref={startBtnRef}
                type="button"
                onClick={initGame}
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-lg bg-red-700 hover:bg-red-600 active:bg-red-800 text-white font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm tracking-wider flex items-center justify-center gap-2 shadow-lg transition-colors">
                <Play size={18} />
                START ESCAPE
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 font-bold text-sm sm:text-base [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2 transition-colors">
                <Info size={16} />
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* 2. PAUSE / GAME MENU OVERLAY */}
      {gameState.status === 'PLAYING' && isGameMenuOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-zinc-950 border-2 border-zinc-700 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-bold uppercase tracking-wider text-amber-400"
              style={{fontFamily: THEME.fontDisplay}}>
              Game Menu
            </h2>

            {/* Parts checklist (hidden on short landscape to stay <= 328px) */}
            <div className="[@media(max-height:450px)]:hidden w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2.5">
              <div className="text-[11px] font-bold text-zinc-400 uppercase mb-1.5">
                Escape Bike Parts ({hud.installedParts.length}/5 Assembled)
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                {BIKE_PARTS.map((bp) => {
                  const inst = hud.installedParts.includes(bp.id);
                  const held = hud.heldPart === bp.id;
                  return (
                    <div
                      key={bp.id}
                      className={`px-1.5 py-0.5 rounded truncate ${
                        inst
                          ? 'bg-emerald-950 text-emerald-300'
                          : held
                            ? 'bg-amber-950 text-amber-300'
                            : 'bg-zinc-950 text-zinc-400'
                      }`}>
                      {inst ? '✓ ' : held ? '✋ ' : '○ '}
                      {bp.name}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base sm:text-lg [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2 transition-colors">
              <Play size={18} />
              Resume
            </button>

            {/* ALL secondary actions in 2-col grid (3 rows -> 4 button rows total) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                  );
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Info size={15} />
                How to Play
              </button>

              <button
                type="button"
                onClick={() => {
                  const muted = gameAudio.toggleMute();
                  setSfxMuted(muted);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMusicMuted((m) => !m);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-lg border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                  assistOn
                    ? 'bg-amber-700 border-amber-400 text-white'
                    : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-white'
                }`}>
                <Zap size={15} />
                Assist: {assistOn ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  quitToMenu();
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-red-950 hover:bg-red-900 border border-red-700 text-red-100 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <Home size={15} />
                Quit to Menu
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* 3. HOW TO PLAY OVERLAY */}
      {isHowToPlayOpen && (
        <div className="fixed inset-0 bg-black/90 z-[60] overflow-y-auto touch-auto">
          <div className="min-h-full flex flex-col items-center p-4">
            <div className="m-auto w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-zinc-950 border-2 border-amber-500/70 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-2 shadow-2xl">
              <h2
                className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-bold uppercase tracking-wider text-amber-400"
                style={{fontFamily: THEME.fontDisplay}}>
                How to Survive
              </h2>

              <div className="w-full space-y-2 text-xs text-zinc-200 bg-zinc-900 border border-zinc-800 rounded-lg p-3">
                <p>
                  <strong className="text-amber-300">Search &amp; Carry:</strong>{' '}
                  Open drawers and cupboards or check tables across the 12
                  factory rooms to find 5 hidden motorbike parts. You can carry{' '}
                  <strong>1 part in your right hand</strong> at a time — bring
                  it to the{' '}
                  <strong className="text-emerald-300">Garage Bay</strong> bike
                  to assemble it!
                </p>
                <p>
                  <strong className="text-cyan-300">Stealth Lockers:</strong>{' '}
                  The Stalker runs faster than you! Listen for his chase sting,
                  growl, and heartbeat. Hide inside steel lockers (cyan handle)
                  before he sees you enter.
                </p>
                <p>
                  <strong className="text-red-300">Controls:</strong> WASD /
                  Left Stick to move &middot; Click screen or drag anywhere to
                  look &middot; E / Space / USE to open drawers, take parts,
                  assemble bike, or hide &middot; G / DROP to drop item &middot;
                  F / LIGHT for flashlight.
                </p>
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(false);
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-base tracking-wider">
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. GAME OVER SCREEN */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-zinc-950 border-2 border-red-700 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-bold uppercase tracking-wider text-red-500 text-center"
              style={{fontFamily: THEME.fontDisplay}}>
              TRAPPED FOREVER
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 text-center">
              The Stalker caught you on Day {hud.maxDays}. Parts Assembled:{' '}
              {hud.installedParts.length}/5 &middot; Score: {gameState.score}
            </p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={initGame}
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-base flex items-center justify-center gap-2">
                <RotateCw size={18} />
                TRY AGAIN
              </button>
              <button
                type="button"
                onClick={quitToMenu}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 font-bold text-sm flex items-center justify-center gap-2">
                <Home size={16} />
                MAIN MENU
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* 5. VICTORY SCREEN */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-zinc-950 border-2 border-emerald-500 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="[@media(max-height:450px)]:hidden flex items-center gap-1.5 text-emerald-400 font-bold text-xs uppercase tracking-widest">
              <Trophy size={16} />
              Escaped on Day {hud.day}
            </div>
            <h2
              className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-bold uppercase tracking-wider text-emerald-400 text-center"
              style={{fontFamily: THEME.fontDisplay}}>
              YOU ESCAPED!
            </h2>
            <p className="text-xs sm:text-sm text-zinc-200 text-center">
              You rebuilt the motorbike and smashed out of Ironlock Factory!
              Final Score:{' '}
              <strong className="text-amber-300">{gameState.score}</strong>
            </p>
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                onClick={resetGame}
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base flex items-center justify-center gap-2">
                <RotateCw size={18} />
                PLAY AGAIN
              </button>
              <button
                type="button"
                onClick={quitToMenu}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-100 font-bold text-sm flex items-center justify-center gap-2">
                <Home size={16} />
                MAIN MENU
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}
