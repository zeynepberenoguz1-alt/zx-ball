export type GameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_WIN'
  | 'WIN'
  | 'GAME_OVER';

export type PowerUpType = 'WIDE' | 'MULTI' | 'FIRE';

export interface Brick {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  baseHue: number;
  color: string;
  accentColor: string;
  hitFlash: number;
  pulse: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  stuckToPaddle: boolean;
  launchTimer: number;
  trail: Array<{x: number; y: number; hue: number}>;
}

export interface Paddle {
  x: number;
  y: number;
  width: number;
  baseWidth: number;
  wideWidth: number;
  height: number;
  recoil: number;
  shieldRemaining: number;
}

export interface PowerUp {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  vy: number;
  type: PowerUpType;
  phase: number;
}

export interface Bomb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hue: number;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
}

export interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  swayPhase: number;
  swaySpeed: number;
  flipPhase: number;
  flipSpeed: number;
  life: number;
  maxLife: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BrickEcho {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface StarRay {
  x: number;
  y: number;
  color: string;
  maxRadius: number;
  rotation: number;
  life: number;
  maxLife: number;
}

export interface LoseEmoji {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  emoji: string;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
}

export interface WinStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  twinklePhase: number;
  life: number;
  maxLife: number;
}

export interface BgMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  points: 4 | 5 | 6;
  twinklePhase: number;
  alpha: number;
  hueOffset: number;
}

export interface FloatingScore {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ActiveBuffs {
  wideRemaining: number;
  fireRemaining: number;
}

export interface LevelConfig {
  levelNumber: number;
  name: string;
  rows: number;
  cols: number;
  ballSpeed: number;
  /**
   * 0 = empty, 1 = standard brick, 2 = 2-hit armored, 3 = 3-hit armored
   */
  layout: number[][];
}

export type SpeedPreset = 'slow' | 'normal' | 'fast';
export type ControlMode = 'both' | 'keyboard' | 'mouse';
export type BombFrequency = 'off' | 'normal' | 'frequent';

export interface GameSettings {
  soundEnabled: boolean;
  speedPreset: SpeedPreset;
  controlMode: ControlMode;
  bombFrequency: BombFrequency;
  effectsEnabled: boolean;
}

export interface HudSnapshot {
  gameState: GameState;
  level: number;
  totalLevels: number;
  levelName: string;
  rowsInLevel: number;
  score: number;
  highScore: number;
  lives: number;
  maxLives: number;
  bricksRemaining: number;
  totalBricksInLevel: number;
  wideRemaining: number;
  fireRemaining: number;
  activeBalls: number;
  activeHue: number;
}
