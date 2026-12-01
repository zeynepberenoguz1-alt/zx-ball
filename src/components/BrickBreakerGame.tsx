import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Flame,
  Heart,
  MoveHorizontal,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {BrickBreakerEngine} from '../game/engine';
import {OfflineIndicator, PWAInstallControls} from './PWAInstallUI';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  LEVELS,
  MAX_LIVES_PER_LEVEL,
} from '../game/levels';
import type {
  BombFrequency,
  ControlMode,
  GameSettings,
  HudSnapshot,
  SpeedPreset,
} from '../game/types';

const INITIAL_HUD: HudSnapshot = {
  gameState: 'TITLE_MENU',
  level: 1,
  totalLevels: LEVELS.length,
  levelName: LEVELS[0].name,
  rowsInLevel: LEVELS[0].rows,
  score: 0,
  highScore: 0,
  lives: MAX_LIVES_PER_LEVEL,
  maxLives: MAX_LIVES_PER_LEVEL,
  bricksRemaining: 0,
  totalBricksInLevel: 0,
  wideRemaining: 0,
  fireRemaining: 0,
  activeBalls: 1,
  activeHue: 198,
};

const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  speedPreset: 'normal',
  controlMode: 'both',
  bombFrequency: 'normal',
  effectsEnabled: true,
};

export function BrickBreakerGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BrickBreakerEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedStartLevel, setSelectedStartLevel] = useState(0);

  // Initialize engine and animation loop
  useEffect(() => {
    const engine = new BrickBreakerEngine({
      onHudChange: (snapshot) => {
        setHud(snapshot);
      },
    });
    engineRef.current = engine;
    setSettings(engine.getSettings());
    engine.emitHud(true);

    let animationFrameId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      engine.update(dt);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(CANVAS_WIDTH * dpr);
        const targetH = Math.round(CANVAS_HEIGHT * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          engine.render(ctx);
        }
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  // Keyboard controls (ArrowLeft / ArrowRight, A / D, P / Escape for pause, Space / Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'Escape' && settingsOpen) {
        e.preventDefault();
        setSettingsOpen(false);
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engine.setKeyState('left', true);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engine.setKeyState('right', true);
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (engine.gameState === 'PLAYING' || engine.gameState === 'PAUSED') {
          e.preventDefault();
          engine.togglePause();
        }
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (settingsOpen) return;
        if (engine.gameState === 'PLAYING') {
          e.preventDefault();
          engine.forceLaunchIfStuck();
        } else if (engine.gameState === 'LEVEL_WIN') {
          e.preventDefault();
          engine.startNextLevel();
        } else if (engine.gameState === 'TITLE_MENU') {
          e.preventDefault();
          engine.startNewGame(selectedStartLevel);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engine.setKeyState('left', false);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engine.setKeyState('right', false);
      }
    };

    const handleBlur = () => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setKeyState('left', false);
      engine.setKeyState('right', false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [selectedStartLevel, settingsOpen]);

  const mapPointerToCanvasX = useCallback((clientX: number) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const scaleX = CANVAS_WIDTH / rect.width;
    const canvasX = (clientX - rect.left) * scaleX;
    engine.setPaddleCenterFromPointer(canvasX);
  }, []);

  const updateSetting = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K],
  ) => {
    const engine = engineRef.current;
    if (!engine) return;
    const updated = engine.updateSettings({[key]: value});
    setSettings(updated);
  };

  const handleToggleMute = () => {
    updateSetting('soundEnabled', !settings.soundEnabled);
  };

  const handleOpenSettings = () => {
    engineRef.current?.pauseForModal();
    setSettingsOpen(true);
  };

  const muted = !settings.soundEnabled;
  const nextLevelConfig = LEVELS[hud.level] ?? null;

  return (
    <div className="min-h-[100dvh] w-full bg-[#0B1120] text-[#F8FAFC] flex flex-col items-center justify-center px-2.5 py-2.5 sm:px-4 sm:py-6">
      <div className="w-full max-w-[900px] flex flex-col gap-2.5 sm:gap-3">
        {/* Top Unobtrusive HUD */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 px-3 py-2.5 sm:px-4 sm:py-3 bg-[#111827] border border-slate-800 rounded-lg">
          {/* Left: Game Identity & Level Context */}
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0">
              Geometrik Tuğla Kırma
            </h1>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
              <span className="font-mono tabular-nums text-slate-200">
                Seviye {hud.level}/{hud.totalLevels}
              </span>
              <span aria-hidden="true">/</span>
              <span>{hud.rowsInLevel} Sıra</span>
            </div>
          </div>

          {/* Center: Score, High Score & Lives */}
          <div className="flex items-center gap-6">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-slate-400">Puan</span>
              <span className="font-mono text-base font-bold tabular-nums text-sky-400">
                {hud.score}
              </span>
            </div>

            <div className="hidden sm:flex items-baseline gap-2">
              <span className="text-xs text-slate-400">Rekor</span>
              <span className="font-mono text-sm font-medium tabular-nums text-slate-200">
                {hud.highScore}
              </span>
            </div>

            <div
              className="flex items-center gap-1.5"
              aria-label={`Kalan hak: ${hud.lives}`}
            >
              <span className="text-xs text-slate-400 mr-1">Hak</span>
              {Array.from({length: hud.maxLives}).map((_, idx) => {
                const active = idx < hud.lives;
                return (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 transition-colors duration-150 ${
                      active
                        ? 'text-orange-500 fill-orange-500'
                        : 'text-slate-700 fill-transparent'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Right: Audio, Settings & Pause Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-slate-700/80 bg-slate-800/70 text-slate-200 hover:bg-slate-700/80 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-sky-400" />
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenSettings}
              aria-label="Ayarlar"
              className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-slate-700/80 bg-slate-800/70 text-slate-200 hover:bg-slate-700/80 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <PWAInstallControls />

            {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-md border border-slate-700/80 bg-slate-800/70 text-xs font-medium text-slate-100 hover:bg-slate-700/80 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
              >
                {hud.gameState === 'PAUSED' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Devam Et</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Duraklat</span>
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Main Game Canvas Frame */}
        <main className="relative w-full bg-[#0F172A] border border-slate-800 rounded-lg overflow-hidden shadow-2xl">
          <div className="w-full aspect-[860/560] max-h-[calc(100dvh-210px)] mx-auto flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onMouseMove={(e) => mapPointerToCanvasX(e.clientX)}
              onTouchMove={(e) => {
                if (e.touches.length > 0) {
                  mapPointerToCanvasX(e.touches[0].clientX);
                }
              }}
              onTouchStart={(e) => {
                if (e.touches.length > 0) {
                  mapPointerToCanvasX(e.touches[0].clientX);
                }
              }}
              onClick={() => engineRef.current?.forceLaunchIfStuck()}
              className="w-full h-full block touch-none cursor-crosshair"
            />
          </div>

          {/* LIVELY TITLE MENU OVERLAY (Live attract-mode canvas shines behind) */}
          {hud.gameState === 'TITLE_MENU' && !settingsOpen && (
            <div className="fixed inset-0 z-30 sm:absolute sm:inset-0 bg-[#0B1120]/65 sm:bg-[#0B1120]/30 backdrop-blur-[2px] sm:backdrop-blur-none flex items-center justify-center p-4 pb-24 sm:p-5 overflow-y-auto">
              <div className="my-auto w-full max-w-[460px] bg-[#0B1120]/92 sm:bg-[#0B1120]/82 backdrop-blur-md border border-slate-700/80 rounded-lg p-5 sm:p-6 flex flex-col gap-4 shadow-2xl">
                <div className="flex flex-col gap-1">
                  <p className="text-xs font-medium text-sky-400">
                    5 Seviye · Canlı Arcade Arenası
                  </p>
                  <h2 className="text-2xl font-bold tracking-tight text-[#F8FAFC] text-balance">
                    Geometrik Tuğla Kırma
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Her vuruşta +10 puan kazan; 50 puanda konfeti, 250 puanda
                    (sonra 450, 650...) gökkuşağı açılır. Belirli aralıklarla
                    düşen bombalardan kaçın.
                  </p>
                </div>

                {/* Starting Level Selector */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      Başlangıç Seviyesi
                    </span>
                    <span className="text-slate-400 font-mono tabular-nums">
                      {LEVELS[selectedStartLevel].rows} Sıra ·{' '}
                      {LEVELS[selectedStartLevel].name}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 p-1 bg-slate-900/90 border border-slate-800 rounded-md">
                    {LEVELS.map((lvl, idx) => {
                      const active = selectedStartLevel === idx;
                      return (
                        <button
                          key={lvl.levelNumber}
                          type="button"
                          onClick={() => setSelectedStartLevel(idx)}
                          className={`h-9 rounded text-xs font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          }`}
                        >
                          {lvl.levelNumber}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Power-up Legend */}
                <div className="border-t border-b border-slate-800 py-3 grid grid-cols-3 gap-3 text-xs">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono font-bold text-sky-400">
                      G · Geniş Raket
                    </span>
                    <span className="text-slate-400">12 sn büyütür</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono font-bold text-emerald-400">
                      Ç · Çoklu Top
                    </span>
                    <span className="text-slate-400">Topları çoğaltır</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono font-bold text-orange-400">
                      A · Ateş Topu
                    </span>
                    <span className="text-slate-400">Delip geçer</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleOpenSettings}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Ayarlar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame(selectedStartLevel)}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Oyuna Başla</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAUSED OVERLAY */}
          {hud.gameState === 'PAUSED' && !settingsOpen && (
            <div className="fixed inset-0 z-30 sm:absolute sm:inset-0 bg-[#0B1120]/75 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
              <div className="my-auto w-full max-w-sm bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col gap-5 text-center">
                <div className="flex flex-col gap-1">
                  <h2 className="text-xl font-bold text-[#F8FAFC]">
                    Oyun Duraklatıldı
                  </h2>
                  <p className="text-sm text-slate-400">
                    Seviye {hud.level} · {hud.levelName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Devam Et</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenSettings}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Ayarlar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Ana Menü</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SETTINGS MODAL */}
          {settingsOpen && (
            <div className="fixed inset-0 z-40 sm:absolute sm:inset-0 sm:z-20 bg-[#0B1120]/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-5 overflow-y-auto">
              <div className="my-auto w-full max-w-md bg-[#111827] border border-slate-700/90 rounded-lg p-5 sm:p-6 flex flex-col gap-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-sky-400" />
                    <h2 className="text-lg font-bold text-[#F8FAFC]">
                      Oyun Ayarları
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    aria-label="Ayarları Kapat"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-col gap-4 text-xs">
                  {/* Sound */}
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200 font-medium">
                      Ses Efektleri
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
                      {[
                        {label: 'Açık', val: true},
                        {label: 'Kapalı', val: false},
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateSetting('soundEnabled', opt.val)}
                          className={`px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            settings.soundEnabled === opt.val
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Speed Preset */}
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200 font-medium">
                      Oyun Hızı
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
                      {(
                        [
                          {label: 'Yavaş', val: 'slow'},
                          {label: 'Normal', val: 'normal'},
                          {label: 'Hızlı', val: 'fast'},
                        ] as Array<{label: string; val: SpeedPreset}>
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateSetting('speedPreset', opt.val)}
                          className={`px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            settings.speedPreset === opt.val
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Control Mode */}
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200 font-medium">
                      Kontrol
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
                      {(
                        [
                          {label: 'İkisi', val: 'both'},
                          {label: 'Ok Tuşu', val: 'keyboard'},
                          {label: 'Fare', val: 'mouse'},
                        ] as Array<{label: string; val: ControlMode}>
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateSetting('controlMode', opt.val)}
                          className={`px-2.5 py-1.5 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            settings.controlMode === opt.val
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bomb Frequency */}
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200 font-medium">
                      Bomba Sıklığı
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
                      {(
                        [
                          {label: 'Kapalı', val: 'off'},
                          {label: 'Normal', val: 'normal'},
                          {label: 'Sık', val: 'frequent'},
                        ] as Array<{label: string; val: BombFrequency}>
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => updateSetting('bombFrequency', opt.val)}
                          className={`px-2.5 py-1.5 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            settings.bombFrequency === opt.val
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Confetti & Rainbow Effects */}
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200 font-medium">
                      Konfeti ve Gökkuşağı
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
                      {[
                        {label: 'Açık', val: true},
                        {label: 'Kapalı', val: false},
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateSetting('effectsEnabled', opt.val)}
                          className={`px-3 py-1.5 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            settings.effectsEnabled === opt.val
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="px-5 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Tamam
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LEVEL WIN OVERLAY (Levels 1-4) */}
          {hud.gameState === 'LEVEL_WIN' && (
            <div className="fixed inset-0 z-30 sm:absolute sm:inset-0 bg-[#0B1120]/65 backdrop-blur-[1.5px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
              <div className="my-auto w-full max-w-sm bg-[#111827]/92 border border-emerald-500/35 rounded-lg p-6 flex flex-col gap-5 text-center shadow-2xl">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
                    <Star className="w-8 h-8 text-amber-300 fill-amber-300 -mt-1.5" />
                    <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-[#F8FAFC]">
                    Kazandın!
                  </h2>
                  <p className="text-sm text-slate-300">
                    Seviye {hud.level} ({hud.rowsInLevel} sıra tuğla) temizlendi.
                  </p>
                </div>

                <div className="border-t border-b border-slate-800 py-3 flex items-center justify-around text-sm">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-slate-400">Toplam Puan</span>
                    <span className="font-mono font-bold tabular-nums text-sky-400">
                      {hud.score}
                    </span>
                  </div>
                  {nextLevelConfig && (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs text-slate-400">
                        Sıradaki Seviye
                      </span>
                      <span className="font-mono font-medium tabular-nums text-slate-200">
                        {nextLevelConfig.rows} Sıra · 3 Hak
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => engineRef.current?.startNextLevel()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Sonraki Seviye ({hud.level + 1}/{hud.totalLevels})</span>
                </button>
              </div>
            </div>
          )}

          {/* FINAL VICTORY OVERLAY (All 5 levels cleared) */}
          {hud.gameState === 'WIN' && (
            <div className="fixed inset-0 z-30 sm:absolute sm:inset-0 bg-[#0B1120]/65 backdrop-blur-[1.5px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
              <div className="my-auto w-full max-w-md bg-[#111827]/92 border border-amber-400/40 rounded-lg p-6 sm:p-7 flex flex-col gap-5 text-center shadow-2xl">
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                    <Star className="w-6 h-6 text-amber-300 fill-amber-300 -mt-1" />
                    <Trophy className="w-9 h-9 text-amber-400 -mt-1.5 mx-1" />
                    <Star className="w-6 h-6 text-amber-300 fill-amber-300 -mt-1" />
                    <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                  </div>
                  <h2 className="text-3xl font-bold tracking-tight text-[#F8FAFC]">
                    Kazandın!
                  </h2>
                  <p className="text-sm text-slate-300">
                    Tüm 5 seviyedeki bütün tuğlaları başarıyla temizledin.
                  </p>
                </div>

                <div className="border-t border-b border-slate-800 py-4 flex items-center justify-around">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-slate-400">Final Puanı</span>
                    <span className="font-mono text-2xl font-bold tabular-nums text-sky-400">
                      {hud.score}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-slate-400">En Yüksek Rekor</span>
                    <span className="font-mono text-2xl font-bold tabular-nums text-amber-400">
                      {hud.highScore}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame(selectedStartLevel)}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Tekrar Oyna</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToMenu()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Ana Menü</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {hud.gameState === 'GAME_OVER' && !settingsOpen && (
            <div className="fixed inset-0 z-30 sm:absolute sm:inset-0 bg-[#0B1120]/65 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
              <div className="my-auto w-full max-w-md bg-[#111827]/92 border border-slate-800 rounded-lg p-6 sm:p-7 flex flex-col gap-5 text-center shadow-2xl">
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-5xl leading-none select-none" role="img" aria-label="Kaybettin">
                    💩
                  </span>
                  <h2 className="text-2xl font-bold text-[#F8FAFC] mt-1">
                    Oyun Bitti
                  </h2>
                  <p className="text-sm text-slate-300">
                    Seviye {hud.level} bölümünde 3 hakkın tükendi.
                  </p>
                </div>

                <div className="border-t border-b border-slate-800 py-4 flex items-center justify-around">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-slate-400">Puanın</span>
                    <span className="font-mono text-xl font-bold tabular-nums text-sky-400">
                      {hud.score}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-slate-400">Rekor</span>
                    <span className="font-mono text-xl font-bold tabular-nums text-slate-200">
                      {hud.highScore}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.retryCurrentLevel()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Seviyeyi Tekrarla</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewGame(0)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Baştan Başla</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Touch Control Pad (lets phone players steer smoothly without blocking the canvas) */}
        {hud.gameState === 'PLAYING' && (
          <div
            onTouchStart={(e) => {
              if (e.touches.length > 0) {
                mapPointerToCanvasX(e.touches[0].clientX);
              }
              engineRef.current?.forceLaunchIfStuck();
            }}
            onTouchMove={(e) => {
              if (e.touches.length > 0) {
                mapPointerToCanvasX(e.touches[0].clientX);
              }
            }}
            className="sm:hidden w-full h-14 bg-[#111827] border border-slate-700/80 rounded-lg flex items-center justify-center gap-2 text-xs font-medium text-slate-300 select-none touch-none active:border-sky-500/70"
          >
            <MoveHorizontal className="w-4 h-4 text-sky-400" />
            <span>Parmağını burada kaydırarak raketi yönet</span>
          </div>
        )}

        {/* Bottom Status & Controls Strip (No decorative dots, unboxed metadata) */}
        <footer className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 px-3 sm:px-4 py-2.5 bg-[#111827] border border-slate-800 rounded-lg text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-slate-300">
              {hud.levelName} · Kalan Tuğla:{' '}
              <strong className="font-mono tabular-nums text-slate-100">
                {hud.bricksRemaining}/{hud.totalBricksInLevel}
              </strong>
            </span>

            {hud.wideRemaining > 0 && (
              <span className="inline-flex items-center gap-1.5 text-sky-400 font-medium">
                <MoveHorizontal className="w-3.5 h-3.5" />
                <span>Geniş Raket</span>
                <span className="font-mono tabular-nums">
                  {hud.wideRemaining.toFixed(1)}s
                </span>
              </span>
            )}

            {hud.fireRemaining > 0 && (
              <span className="inline-flex items-center gap-1.5 text-orange-400 font-medium">
                <Flame className="w-3.5 h-3.5" />
                <span>Ateş Topu</span>
                <span className="font-mono tabular-nums">
                  {hud.fireRemaining.toFixed(1)}s
                </span>
              </span>
            )}

            {hud.activeBalls > 1 && (
              <span className="text-emerald-400 font-medium font-mono tabular-nums">
                {hud.activeBalls} Aktif Top
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-slate-400 whitespace-nowrap">
            <span>Bombalardan Kaçın</span>
            <span aria-hidden="true">·</span>
            <span className="sm:hidden">Parmağınla Kaydır</span>
            <span className="hidden sm:inline">Hareket: Fare veya ← / →</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline">Duraklat: P</span>
          </div>
        </footer>
      </div>
      <OfflineIndicator />
    </div>
  );
}
