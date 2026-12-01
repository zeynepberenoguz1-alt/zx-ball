import {
  buildBricksForLevel,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  hueToBrickColors,
  LEVELS,
  MAX_LIVES_PER_LEVEL,
  POINTS_PER_BRICK_HIT,
} from './levels';
import {sound} from './sound';
import type {
  Ball,
  BgMote,
  Bomb,
  Brick,
  BrickEcho,
  ConfettiPiece,
  FloatingScore,
  GameSettings,
  GameState,
  HudSnapshot,
  LoseEmoji,
  Paddle,
  Particle,
  PowerUp,
  PowerUpType,
  Shockwave,
  StarRay,
  WinStar,
} from './types';

const HIGH_SCORE_KEY = 'geometrik_tugla_high_score';
const SETTINGS_KEY = 'geometrik_tugla_settings';
const PADDLE_BASE_WIDTH = 116;
const PADDLE_WIDE_WIDTH = 180;
const PADDLE_HEIGHT = 14;
const PADDLE_Y = CANVAS_HEIGHT - 36;
const PADDLE_MARGIN = 12;
const PADDLE_KEY_SPEED = 840;
const BALL_RADIUS = 8;
const AUTO_LAUNCH_DELAY = 0.7;
const POWERUP_DROP_CHANCE = 0.25;
const POWERUP_SPEED = 195;
const BOMB_RADIUS = 9;
const BOMB_MIN_SPEED = 165;
const BOMB_MAX_SPEED = 215;
const BOMB_INITIAL_GRACE = 2.5;
const BOMB_COOLDOWN_INTERVAL = 4.0;
const RAINBOW_DURATION = 3.8;
const PADDLE_SHIELD_DURATION = 1.4;
const WIDE_DURATION = 12;
const FIRE_DURATION = 9;
const MAX_ACTIVE_BALLS = 6;
const MAX_PARTICLES = 150;
const MAX_CONFETTI = 110;
const MAX_SHOCKWAVES = 18;
const BG_MOTE_COUNT = 28;

export interface EngineCallbacks {
  onHudChange: (snapshot: HudSnapshot) => void;
}

export class BrickBreakerEngine {
  public gameState: GameState = 'TITLE_MENU';
  public levelIndex = 0;
  public score = 0;
  public highScore = 0;
  public lives = MAX_LIVES_PER_LEVEL;

  private bricks: Brick[] = [];
  private balls: Ball[] = [];
  private powerUps: PowerUp[] = [];
  private bombs: Bomb[] = [];
  private particles: Particle[] = [];
  private confetti: ConfettiPiece[] = [];
  private shockwaves: Shockwave[] = [];
  private brickEchoes: BrickEcho[] = [];
  private starRays: StarRay[] = [];
  private loseEmojis: LoseEmoji[] = [];
  private winStars: WinStar[] = [];
  private bgMotes: BgMote[] = [];
  private floatingScores: FloatingScore[] = [];

  private paddle: Paddle = {
    x: (CANVAS_WIDTH - PADDLE_BASE_WIDTH) / 2,
    y: PADDLE_Y,
    width: PADDLE_BASE_WIDTH,
    baseWidth: PADDLE_BASE_WIDTH,
    wideWidth: PADDLE_WIDE_WIDTH,
    height: PADDLE_HEIGHT,
    recoil: 0,
    shieldRemaining: 0,
  };

  private wideRemaining = 0;
  private fireRemaining = 0;
  private bombCooldown = BOMB_INITIAL_GRACE;
  private rainbowTimer = 0;
  private lastMilestone = 0;
  private levelStartMilestone = 0;
  private totalBricksInLevel = 0;
  private levelStartScore = 0;
  private nextEntityId = 1;
  private elapsedTime = 0;

  // Dynamic color & lively background state
  private displayHue = 195;
  private targetHue = 195;
  private bgPulse = 0;
  private arenaEdgePulse = 0;
  private shakeTimer = 0;
  private shakeMagnitude = 0;

  // HUD throttle key so React never re-renders unnecessarily at 120-240 FPS
  private lastHudKey = '';

  private keysHeld = {
    left: false,
    right: false,
  };

  private settings: GameSettings;
  private attractLevelIdx = 0;

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.highScore = this.loadHighScore();
    this.settings = this.loadSettings();
    sound.setMuted(!this.settings.soundEnabled);
    this.initBackgroundMotes();
    this.loadLevel(0, false, true);
  }

  private loadSettings(): GameSettings {
    const defaults: GameSettings = {
      soundEnabled: !sound.isMuted(),
      speedPreset: 'normal',
      controlMode: 'both',
      bombFrequency: 'normal',
      effectsEnabled: true,
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        soundEnabled:
          typeof parsed.soundEnabled === 'boolean'
            ? parsed.soundEnabled
            : defaults.soundEnabled,
        speedPreset:
          parsed.speedPreset === 'slow' ||
          parsed.speedPreset === 'normal' ||
          parsed.speedPreset === 'fast'
            ? parsed.speedPreset
            : defaults.speedPreset,
        controlMode:
          parsed.controlMode === 'both' ||
          parsed.controlMode === 'keyboard' ||
          parsed.controlMode === 'mouse'
            ? parsed.controlMode
            : defaults.controlMode,
        bombFrequency:
          parsed.bombFrequency === 'off' ||
          parsed.bombFrequency === 'normal' ||
          parsed.bombFrequency === 'frequent'
            ? parsed.bombFrequency
            : defaults.bombFrequency,
        effectsEnabled:
          typeof parsed.effectsEnabled === 'boolean'
            ? parsed.effectsEnabled
            : defaults.effectsEnabled,
      };
    } catch {
      return defaults;
    }
  }

  public getSettings(): GameSettings {
    return {...this.settings};
  }

  public updateSettings(partial: Partial<GameSettings>): GameSettings {
    this.settings = {...this.settings, ...partial};
    sound.setMuted(!this.settings.soundEnabled);
    if (this.settings.soundEnabled) {
      sound.unlock();
    }
    if (!this.settings.effectsEnabled) {
      this.confetti = [];
      this.rainbowTimer = 0;
      this.shakeTimer = 0;
    }

    // Apply speed multiplier immediately to active balls
    const mult = this.getSpeedMultiplier();
    const baseSpeed = (LEVELS[this.levelIndex] ?? LEVELS[0]).ballSpeed;
    const nextSpeed = baseSpeed * mult;
    for (const ball of this.balls) {
      ball.speed = nextSpeed;
      if (!ball.stuckToPaddle) {
        const mag = Math.hypot(ball.vx, ball.vy);
        if (mag > 0) {
          ball.vx = (ball.vx / mag) * nextSpeed;
          ball.vy = (ball.vy / mag) * nextSpeed;
        }
      }
    }

    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
    return this.getSettings();
  }

  private getSpeedMultiplier(): number {
    if (this.settings.speedPreset === 'slow') return 0.84;
    if (this.settings.speedPreset === 'fast') return 1.2;
    return 1.0;
  }

  private getBombCooldownInterval(): number {
    if (this.settings.bombFrequency === 'frequent') return 2.4;
    return BOMB_COOLDOWN_INTERVAL;
  }

  private initBackgroundMotes(): void {
    const pointOptions: Array<4 | 5 | 6> = [5, 5, 4, 6];
    this.bgMotes = Array.from({length: BG_MOTE_COUNT}, (_, i) => ({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      vx: (Math.random() - 0.5) * 32,
      vy: -16 - Math.random() * 28,
      size: 6 + Math.random() * 11,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.1,
      points: pointOptions[i % pointOptions.length],
      twinklePhase: Math.random() * Math.PI * 2,
      alpha: 0.16 + Math.random() * 0.2,
      hueOffset: (i * 37) % 360,
    }));
  }

  private loadHighScore(): number {
    try {
      const raw = localStorage.getItem(HIGH_SCORE_KEY);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(value: number): void {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
  }

  public emitHud(force: boolean = false): void {
    const wideTenths = Math.ceil(this.wideRemaining * 10);
    const fireTenths = Math.ceil(this.fireRemaining * 10);
    const hudKey = `${this.gameState}|${this.levelIndex}|${this.score}|${this.highScore}|${this.lives}|${this.bricks.length}|${wideTenths}|${fireTenths}|${this.balls.length}`;

    if (!force && hudKey === this.lastHudKey) {
      return;
    }
    this.lastHudKey = hudKey;

    const config = LEVELS[this.levelIndex] ?? LEVELS[0];
    this.callbacks.onHudChange({
      gameState: this.gameState,
      level: this.levelIndex + 1,
      totalLevels: LEVELS.length,
      levelName: config.name,
      rowsInLevel: config.rows,
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      maxLives: MAX_LIVES_PER_LEVEL,
      bricksRemaining: this.bricks.length,
      totalBricksInLevel: this.totalBricksInLevel,
      wideRemaining: this.wideRemaining,
      fireRemaining: this.fireRemaining,
      activeBalls: this.balls.length,
      activeHue: Math.round(this.displayHue),
    });
  }

  public startNewGame(startLevelIndex: number = 0): void {
    sound.unlock();
    const safeIdx = Math.max(0, Math.min(LEVELS.length - 1, startLevelIndex));
    this.score = 0;
    this.levelStartScore = 0;
    this.lastMilestone = 0;
    this.levelStartMilestone = 0;
    this.displayHue = 195;
    this.targetHue = 195;
    this.loadLevel(safeIdx, true, false);
    this.gameState = 'PLAYING';
    this.emitHud(true);
  }

  public startNextLevel(): void {
    sound.unlock();
    const nextIdx = Math.min(this.levelIndex + 1, LEVELS.length - 1);
    this.levelStartScore = this.score;
    this.levelStartMilestone = this.lastMilestone;
    this.loadLevel(nextIdx, true, false);
    this.gameState = 'PLAYING';
    this.emitHud(true);
  }

  public retryCurrentLevel(): void {
    sound.unlock();
    this.score = this.levelStartScore;
    this.lastMilestone = this.levelStartMilestone;
    this.loadLevel(this.levelIndex, true, false);
    this.gameState = 'PLAYING';
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.emitHud(true);
    } else if (this.gameState === 'PAUSED') {
      this.gameState = 'PLAYING';
      this.emitHud(true);
    }
  }

  public pauseForModal(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.emitHud(true);
    }
  }

  public returnToMenu(): void {
    this.attractLevelIdx = 0;
    this.loadLevel(0, false, true);
    this.gameState = 'TITLE_MENU';
    this.emitHud(true);
  }

  private loadLevel(
    index: number,
    resetLives: boolean,
    immediateAttractLaunch: boolean = false,
  ): void {
    this.levelIndex = index;
    if (resetLives) {
      this.lives = MAX_LIVES_PER_LEVEL;
    }
    this.wideRemaining = 0;
    this.fireRemaining = 0;
    this.bombCooldown = BOMB_INITIAL_GRACE;
    this.rainbowTimer = 0;
    this.paddle.width = this.paddle.baseWidth;
    this.paddle.x = (CANVAS_WIDTH - this.paddle.width) / 2;
    this.paddle.recoil = 0;
    this.paddle.shieldRemaining = 0;

    this.bricks = buildBricksForLevel(index);
    this.totalBricksInLevel = this.bricks.length;
    this.powerUps = [];
    this.bombs = [];
    this.particles = [];
    this.confetti = [];
    this.shockwaves = [];
    this.brickEchoes = [];
    this.starRays = [];
    this.loseEmojis = [];
    this.winStars = [];
    this.floatingScores = [];
    this.bgPulse = 0.35;
    this.arenaEdgePulse = 0.4;
    this.spawnAutoLaunchBall(immediateAttractLaunch);
  }

  private spawnAutoLaunchBall(launchImmediately: boolean = false): void {
    const config = LEVELS[this.levelIndex] ?? LEVELS[0];
    const ballSpeed = config.ballSpeed * this.getSpeedMultiplier();
    const angle = -Math.PI / 2 + 0.34;
    this.balls = [
      {
        id: this.nextEntityId++,
        x: this.paddle.x + this.paddle.width / 2,
        y: this.paddle.y - BALL_RADIUS - 1,
        vx: launchImmediately ? Math.cos(angle) * ballSpeed : 0,
        vy: launchImmediately ? Math.sin(angle) * ballSpeed : 0,
        radius: BALL_RADIUS,
        speed: ballSpeed,
        stuckToPaddle: !launchImmediately,
        launchTimer: launchImmediately ? 0 : AUTO_LAUNCH_DELAY,
        trail: [],
      },
    ];
  }

  private launchBall(ball: Ball): void {
    const offset = (Math.random() > 0.5 ? 1 : -1) * (0.24 + Math.random() * 0.2);
    const angle = -Math.PI / 2 + offset;
    ball.vx = Math.cos(angle) * ball.speed;
    ball.vy = Math.sin(angle) * ball.speed;
    ball.stuckToPaddle = false;
    ball.launchTimer = 0;
    this.paddle.recoil = 0.8;
    sound.playPaddleHit();
  }

  public forceLaunchIfStuck(): void {
    if (this.gameState !== 'PLAYING') return;
    for (const ball of this.balls) {
      if (ball.stuckToPaddle) {
        this.launchBall(ball);
      }
    }
  }

  public setKeyState(key: 'left' | 'right', pressed: boolean): void {
    this.keysHeld[key] = pressed;
  }

  public setPaddleCenterFromPointer(canvasX: number): void {
    if (this.gameState !== 'PLAYING') {
      return;
    }
    if (this.settings.controlMode === 'keyboard') {
      return;
    }
    const targetX = canvasX - this.paddle.width / 2;
    this.paddle.x = Math.max(
      PADDLE_MARGIN,
      Math.min(CANVAS_WIDTH - this.paddle.width - PADDLE_MARGIN, targetX),
    );
  }

  private shiftColorsOnHit(hueDelta: number, shiftAllBricks: boolean): void {
    this.targetHue = (this.targetHue + hueDelta) % 360;
    this.bgPulse = Math.min(1, this.bgPulse + 0.72);

    if (shiftAllBricks) {
      for (let i = 0; i < this.bricks.length; i++) {
        const b = this.bricks[i];
        b.baseHue = (b.baseHue + 32) % 360;
        const nextStyle = hueToBrickColors(b.baseHue, b.hp);
        b.color = nextStyle.fill;
        b.accentColor = nextStyle.accent;
        b.pulse = 0.65;
      }
    }
  }

  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.033);
    this.elapsedTime += dt;

    this.updateBackgroundAndEffects(dt);

    if (this.gameState === 'TITLE_MENU') {
      this.updateAttractDemo(dt);
      return;
    }

    if (this.gameState === 'LEVEL_WIN' || this.gameState === 'WIN') {
      if (this.winStars.length < 64 && Math.random() < dt * 7) {
        this.spawnWinStars(2);
      }
      return;
    }

    if (this.gameState !== 'PLAYING') {
      return;
    }

    // 1. Update buff timers, bomb cooldown & smooth paddle width / recoil / shield
    if (this.wideRemaining > 0) {
      this.wideRemaining = Math.max(0, this.wideRemaining - dt);
    }
    if (this.fireRemaining > 0) {
      this.fireRemaining = Math.max(0, this.fireRemaining - dt);
    }
    if (this.bombCooldown > 0) {
      this.bombCooldown = Math.max(0, this.bombCooldown - dt);
    }
    if (this.paddle.shieldRemaining > 0) {
      this.paddle.shieldRemaining = Math.max(0, this.paddle.shieldRemaining - dt);
    }
    if (this.paddle.recoil > 0) {
      this.paddle.recoil = Math.max(0, this.paddle.recoil - dt * 6);
    }

    const targetWidth =
      this.wideRemaining > 0 ? this.paddle.wideWidth : this.paddle.baseWidth;
    if (Math.abs(this.paddle.width - targetWidth) > 0.5) {
      const prevCenter = this.paddle.x + this.paddle.width / 2;
      this.paddle.width += (targetWidth - this.paddle.width) * Math.min(1, dt * 16);
      this.paddle.x = Math.max(
        PADDLE_MARGIN,
        Math.min(
          CANVAS_WIDTH - this.paddle.width - PADDLE_MARGIN,
          prevCenter - this.paddle.width / 2,
        ),
      );
    } else {
      this.paddle.width = targetWidth;
    }

    // 2. Keyboard paddle movement (if enabled by controlMode)
    if (this.settings.controlMode !== 'mouse') {
      const dir = (this.keysHeld.right ? 1 : 0) - (this.keysHeld.left ? 1 : 0);
      if (dir !== 0) {
        const keySpeed = PADDLE_KEY_SPEED * this.getSpeedMultiplier();
        this.paddle.x = Math.max(
          PADDLE_MARGIN,
          Math.min(
            CANVAS_WIDTH - this.paddle.width - PADDLE_MARGIN,
            this.paddle.x + dir * keySpeed * dt,
          ),
        );
      }
    }

    // 3. Update bricks hit flash & pulse
    for (let i = 0; i < this.bricks.length; i++) {
      const brick = this.bricks[i];
      if (brick.hitFlash > 0) {
        brick.hitFlash = Math.max(0, brick.hitFlash - dt * 6);
      }
      if (brick.pulse > 0) {
        brick.pulse = Math.max(0, brick.pulse - dt * 3.5);
      }
    }

    // 4. Update balls with sub-stepping
    const survivingBalls: Ball[] = [];
    for (let bIdx = 0; bIdx < this.balls.length; bIdx++) {
      const ball = this.balls[bIdx];
      if (ball.stuckToPaddle) {
        ball.x = this.paddle.x + this.paddle.width / 2;
        ball.y = this.paddle.y - ball.radius - 1;
        ball.launchTimer -= dt;
        if (ball.launchTimer <= 0) {
          this.launchBall(ball);
        }
        survivingBalls.push(ball);
        continue;
      }

      ball.trail.push({
        x: ball.x,
        y: ball.y,
        hue: this.fireRemaining > 0 ? (20 + this.elapsedTime * 180) % 360 : this.displayHue,
      });
      if (ball.trail.length > 14) {
        ball.trail.shift();
      }

      const distance = ball.speed * dt;
      const steps = Math.max(1, Math.ceil(distance / (ball.radius * 0.45)));
      const stepDt = dt / steps;
      let ballLost = false;

      for (let s = 0; s < steps; s++) {
        ball.x += ball.vx * stepDt;
        ball.y += ball.vy * stepDt;

        // Wall collisions
        if (ball.x - ball.radius <= 0) {
          ball.x = ball.radius;
          ball.vx = Math.abs(ball.vx);
          this.spawnShockwave(ball.x, ball.y, `hsl(${this.displayHue}, 95%, 68%)`, 28);
          sound.playWallHit();
        } else if (ball.x + ball.radius >= CANVAS_WIDTH) {
          ball.x = CANVAS_WIDTH - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          this.spawnShockwave(ball.x, ball.y, `hsl(${this.displayHue}, 95%, 68%)`, 28);
          sound.playWallHit();
        }

        if (ball.y - ball.radius <= 0) {
          ball.y = ball.radius;
          ball.vy = Math.abs(ball.vy);
          this.spawnShockwave(ball.x, ball.y, `hsl(${this.displayHue}, 95%, 68%)`, 28);
          sound.playWallHit();
        }

        // Bottom out
        if (ball.y - ball.radius > CANVAS_HEIGHT) {
          ballLost = true;
          break;
        }

        // Paddle collision
        if (
          ball.vy > 0 &&
          ball.x + ball.radius >= this.paddle.x &&
          ball.x - ball.radius <= this.paddle.x + this.paddle.width &&
          ball.y + ball.radius >= this.paddle.y &&
          ball.y - ball.radius <= this.paddle.y + this.paddle.height
        ) {
          const paddleCenter = this.paddle.x + this.paddle.width / 2;
          const hitNorm = Math.max(
            -1,
            Math.min(1, (ball.x - paddleCenter) / (this.paddle.width / 2)),
          );
          const maxBounceAngle = (62 * Math.PI) / 180;
          const bounceAngle = -Math.PI / 2 + hitNorm * maxBounceAngle;

          ball.vx = Math.cos(bounceAngle) * ball.speed;
          ball.vy = Math.sin(bounceAngle) * ball.speed;
          ball.y = this.paddle.y - ball.radius - 0.5;

          this.paddle.recoil = 1;
          this.shiftColorsOnHit(28, false);
          this.spawnShockwave(
            ball.x,
            this.paddle.y,
            `hsl(${this.targetHue}, 95%, 68%)`,
            42,
          );
          sound.playPaddleHit();
        }

        // Brick collisions
        this.handleBallBrickCollisions(ball);
      }

      if (!ballLost) {
        survivingBalls.push(ball);
      }
    }
    this.balls = survivingBalls;

    // 5. Update falling power-ups
    const nextPowerUps: PowerUp[] = [];
    for (let i = 0; i < this.powerUps.length; i++) {
      const pu = this.powerUps[i];
      pu.y += pu.vy * dt;
      pu.phase += dt * 5;
      if (pu.y > CANVAS_HEIGHT + 24) {
        continue;
      }

      if (
        pu.x + pu.width >= this.paddle.x &&
        pu.x <= this.paddle.x + this.paddle.width &&
        pu.y + pu.height >= this.paddle.y &&
        pu.y <= this.paddle.y + this.paddle.height
      ) {
        this.applyPowerUp(pu.type);
        continue;
      }

      nextPowerUps.push(pu);
    }
    this.powerUps = nextPowerUps;

    // 6. Update falling bombs (dropped whenever a brick breaks!)
    const nextBombs: Bomb[] = [];
    let bombKilledPlayer = false;

    for (let i = 0; i < this.bombs.length; i++) {
      const bomb = this.bombs[i];
      bomb.x += bomb.vx * dt;
      bomb.y += bomb.vy * dt;
      bomb.phase += dt * 10;

      if (bomb.x - bomb.radius < 8) {
        bomb.x = 8 + bomb.radius;
        bomb.vx = Math.abs(bomb.vx);
      } else if (bomb.x + bomb.radius > CANVAS_WIDTH - 8) {
        bomb.x = CANVAS_WIDTH - 8 - bomb.radius;
        bomb.vx = -Math.abs(bomb.vx);
      }

      // Check collision with paddle
      const closestX = Math.max(
        this.paddle.x,
        Math.min(bomb.x, this.paddle.x + this.paddle.width),
      );
      const closestY = Math.max(
        this.paddle.y,
        Math.min(bomb.y, this.paddle.y + this.paddle.height),
      );
      const dx = bomb.x - closestX;
      const dy = bomb.y - closestY;

      if (dx * dx + dy * dy <= bomb.radius * bomb.radius) {
        if (this.paddle.shieldRemaining > 0) {
          // Shield deflects bomb harmlessly
          this.spawnColorfulBurst(bomb.x, bomb.y, 195, 8);
          this.spawnShockwave(bomb.x, bomb.y, '#38BDF8', 32);
        } else {
          // Bomb explodes on paddle -> -1 life + brief grace shield
          this.lives = Math.max(0, this.lives - 1);
          this.paddle.shieldRemaining = PADDLE_SHIELD_DURATION;
          this.paddle.recoil = 1.2;
          this.shakeTimer = 0.16;
          this.shakeMagnitude = 4.2;
          this.spawnColorfulBurst(bomb.x, bomb.y, 350, 20);
          this.spawnShockwave(bomb.x, bomb.y, '#F43F5E', 72);

          this.floatingScores.push({
            x: bomb.x,
            y: this.paddle.y - 20,
            text: '-1 HAK',
            color: '#FB7185',
            life: 0.9,
            maxLife: 0.9,
          });
          this.spawnLoseEmojis(bomb.x, this.paddle.y - 12, 3, false);

          if (this.lives <= 0) {
            bombKilledPlayer = true;
          } else {
            sound.playBombExplode();
          }
        }
        continue;
      }

      // Bottom floor -> colorful firework pop
      if (bomb.y - bomb.radius >= CANVAS_HEIGHT - 4) {
        this.spawnColorfulBurst(bomb.x, CANVAS_HEIGHT - 6, bomb.hue, 7);
        continue;
      }

      nextBombs.push(bomb);
    }
    this.bombs = nextBombs;

    if (bombKilledPlayer) {
      this.lives = 0;
      this.gameState = 'GAME_OVER';
      this.spawnLoseEmojis(CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.4, 14, true);
      sound.playGameOver();
      this.emitHud(true);
      return;
    }

    // 7. Check level win (all bricks cleared)
    if (this.bricks.length === 0) {
      this.bombs = [];
      this.powerUps = [];
      this.bgPulse = 1;
      this.arenaEdgePulse = 1;
      const isFinalWin = this.levelIndex >= LEVELS.length - 1;
      this.spawnWinStars(isFinalWin ? 54 : 36);
      if (this.settings.effectsEnabled) {
        this.spawnConfetti(isFinalWin ? 50 : 32);
      }
      if (isFinalWin) {
        this.gameState = 'WIN';
        sound.playGameWin();
      } else {
        this.gameState = 'LEVEL_WIN';
        sound.playLevelWin();
      }
      this.emitHud(true);
      return;
    }

    // 8. Check life lost (all balls lost)
    if (this.balls.length === 0) {
      this.lives -= 1;
      this.wideRemaining = 0;
      this.fireRemaining = 0;
      this.powerUps = [];
      this.bombs = [];
      this.paddle.shieldRemaining = 0;

      if (this.lives <= 0) {
        this.lives = 0;
        this.gameState = 'GAME_OVER';
        this.spawnLoseEmojis(CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.4, 14, true);
        sound.playGameOver();
      } else {
        this.spawnLoseEmojis(
          this.paddle.x + this.paddle.width / 2,
          this.paddle.y - 16,
          3,
          false,
        );
        sound.playLifeLost();
        this.spawnAutoLaunchBall();
      }
      this.emitHud(true);
      return;
    }

    this.emitHud(false);
  }

  private updateBackgroundAndEffects(dt: number): void {
    // Smooth high-refresh hue sweep toward targetHue
    let diff = this.targetHue - this.displayHue;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    this.displayHue = (this.displayHue + diff * Math.min(1, dt * 10) + 360) % 360;

    if (this.bgPulse > 0) {
      this.bgPulse = Math.max(0, this.bgPulse - dt * 2.2);
    }

    if (this.arenaEdgePulse > 0) {
      this.arenaEdgePulse = Math.max(0, this.arenaEdgePulse - dt * 3.0);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.rainbowTimer > 0) {
      this.rainbowTimer = Math.max(0, this.rainbowTimer - dt);
    }

    const pulseBoost = 1 + this.bgPulse * 1.9;
    for (let i = 0; i < this.bgMotes.length; i++) {
      const m = this.bgMotes[i];
      m.x += m.vx * dt * pulseBoost;
      m.y += m.vy * dt * pulseBoost;
      m.rotation += m.vRot * dt * pulseBoost;
      m.twinklePhase += dt * 3.2;

      if (m.y < -30) {
        m.y = CANVAS_HEIGHT + 30;
        m.x = Math.random() * CANVAS_WIDTH;
      }
      if (m.x < -30) m.x = CANVAS_WIDTH + 30;
      if (m.x > CANVAS_WIDTH + 30) m.x = -30;
    }

    // In-place compaction for particles
    let pWrite = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 210 * dt;
      p.rotation += p.vRot * dt;
      p.life -= dt;
      if (p.life > 0) {
        p.alpha = p.life / p.maxLife;
        this.particles[pWrite++] = p;
      }
    }
    this.particles.length = pWrite;

    // In-place compaction for confetti ribbons
    let cWrite = 0;
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      c.swayPhase += c.swaySpeed * dt;
      c.flipPhase += c.flipSpeed * dt;
      c.x += (c.vx + Math.sin(c.swayPhase) * 48) * dt;
      c.y += c.vy * dt;
      c.vy = Math.min(240, c.vy + 55 * dt);
      c.life -= dt;
      if (c.life > 0 && c.y < CANVAS_HEIGHT + 24) {
        this.confetti[cWrite++] = c;
      }
    }
    this.confetti.length = cWrite;

    let sWrite = 0;
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life > 0) {
        const progress = 1 - sw.life / sw.maxLife;
        sw.radius = sw.maxRadius * (1 - (1 - progress) * (1 - progress));
        this.shockwaves[sWrite++] = sw;
      }
    }
    this.shockwaves.length = sWrite;

    let eWrite = 0;
    for (let i = 0; i < this.brickEchoes.length; i++) {
      const be = this.brickEchoes[i];
      be.life -= dt;
      if (be.life > 0) {
        this.brickEchoes[eWrite++] = be;
      }
    }
    this.brickEchoes.length = eWrite;

    let rWrite = 0;
    for (let i = 0; i < this.starRays.length; i++) {
      const sr = this.starRays[i];
      sr.life -= dt;
      sr.rotation += dt * 4;
      if (sr.life > 0) {
        this.starRays[rWrite++] = sr;
      }
    }
    this.starRays.length = rWrite;

    let lWrite = 0;
    for (let i = 0; i < this.loseEmojis.length; i++) {
      const le = this.loseEmojis[i];
      le.x += le.vx * dt;
      le.y += le.vy * dt;
      le.vy += 320 * dt;
      le.rotation += le.vRot * dt;
      if (le.y > CANVAS_HEIGHT - 24 && le.vy > 0) {
        le.y = CANVAS_HEIGHT - 24;
        le.vy = -Math.abs(le.vy) * 0.58;
      }
      le.life -= dt;
      if (le.life > 0) {
        this.loseEmojis[lWrite++] = le;
      }
    }
    this.loseEmojis.length = lWrite;

    let wWrite = 0;
    for (let i = 0; i < this.winStars.length; i++) {
      const ws = this.winStars[i];
      ws.x += ws.vx * dt;
      ws.y += ws.vy * dt;
      ws.vx *= 1 - Math.min(0.4, dt * 0.65);
      ws.vy += 48 * dt;
      ws.rotation += ws.vRot * dt;
      ws.twinklePhase += dt * 9;
      ws.life -= dt;
      if (ws.life > 0) {
        this.winStars[wWrite++] = ws;
      }
    }
    this.winStars.length = wWrite;

    let fWrite = 0;
    for (let i = 0; i < this.floatingScores.length; i++) {
      const fs = this.floatingScores[i];
      fs.y -= 40 * dt;
      fs.life -= dt;
      if (fs.life > 0) {
        this.floatingScores[fWrite++] = fs;
      }
    }
    this.floatingScores.length = fWrite;
  }

  private handleBallBrickCollisions(ball: Ball): boolean {
    const isFireball = this.fireRemaining > 0;
    let collided = false;

    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const brick = this.bricks[i];

      const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
      const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;

      if (dx * dx + dy * dy <= ball.radius * ball.radius) {
        collided = true;

        this.score += POINTS_PER_BRICK_HIT;
        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.saveHighScore(this.highScore);
        }
        this.checkScoreMilestones();

        // Vivid chromatic shift on every single hit
        this.shiftColorsOnHit(52, true);
        const activeColor = `hsl(${this.targetHue}, 96%, 66%)`;

        if (isFireball) {
          brick.hp = 0;
        } else {
          brick.hp -= 1;
          brick.hitFlash = 1;

          if (brick.hp > 0) {
            brick.baseHue = (brick.baseHue + 95) % 360;
            const nextStyle = hueToBrickColors(brick.baseHue, brick.hp);
            brick.color = nextStyle.fill;
            brick.accentColor = nextStyle.accent;
          }

          const overlapLeft = ball.x + ball.radius - brick.x;
          const overlapRight = brick.x + brick.width - (ball.x - ball.radius);
          const overlapTop = ball.y + ball.radius - brick.y;
          const overlapBottom = brick.y + brick.height - (ball.y - ball.radius);
          const minOverlapX = Math.min(overlapLeft, overlapRight);
          const minOverlapY = Math.min(overlapTop, overlapBottom);

          if (minOverlapX < minOverlapY) {
            ball.vx = -ball.vx;
          } else {
            ball.vy = -ball.vy;
          }

          const minVy = ball.speed * 0.24;
          if (Math.abs(ball.vy) < minVy) {
            ball.vy = (ball.vy >= 0 ? 1 : -1) * minVy;
            const norm = Math.hypot(ball.vx, ball.vy);
            ball.vx = (ball.vx / norm) * ball.speed;
            ball.vy = (ball.vy / norm) * ball.speed;
          }
        }

        sound.playBrickHit(brick.hp);

        const impactX = brick.x + brick.width / 2;
        const impactY = brick.y + brick.height / 2;

        if (this.settings.effectsEnabled) {
          this.shakeTimer = 0.07;
          this.shakeMagnitude = brick.hp <= 0 ? 2.6 : 1.5;
        }

        this.spawnShockwave(
          impactX,
          impactY,
          isFireball ? '#FB923C' : activeColor,
          brick.hp <= 0 ? 52 : 34,
        );

        this.floatingScores.push({
          x: impactX,
          y: impactY,
          text: `+${POINTS_PER_BRICK_HIT}`,
          color: isFireball ? '#FDBA74' : activeColor,
          life: 0.65,
          maxLife: 0.65,
        });

        if (brick.hp <= 0) {
          this.spawnBrickExplosion(brick, isFireball, activeColor);
          this.maybeSpawnBombOnInterval(brick);
          this.maybeSpawnPowerUp(brick);
          this.bricks.splice(i, 1);
        } else {
          this.spawnColorfulBurst(impactX, impactY, brick.baseHue, 6);
        }

        if (!isFireball) {
          break;
        }
      }
    }

    return collided;
  }

  private spawnBrickExplosion(
    brick: Brick,
    isFireball: boolean,
    activeColor: string,
  ): void {
    const cx = brick.x + brick.width / 2;
    const cy = brick.y + brick.height / 2;
    const explosionColor = isFireball ? '#FB923C' : activeColor;

    this.arenaEdgePulse = 1;

    // 1. Expanding hollow shatter echo of the broken brick
    if (this.brickEchoes.length >= 24) {
      this.brickEchoes.shift();
    }
    this.brickEchoes.push({
      x: brick.x,
      y: brick.y,
      width: brick.width,
      height: brick.height,
      color: explosionColor,
      life: 0.24,
      maxLife: 0.24,
    });

    // 2. Crisp 8-ray geometric starburst flash
    if (this.starRays.length >= 20) {
      this.starRays.shift();
    }
    this.starRays.push({
      x: cx,
      y: cy,
      color: '#FFFFFF',
      maxRadius: 34,
      rotation: Math.random() * Math.PI,
      life: 0.2,
      maxLife: 0.2,
    });

    // 3. Double chromatic shockwave ring
    this.spawnShockwave(cx, cy, '#FFFFFF', 30);
    this.spawnShockwave(cx, cy, explosionColor, 62);

    // 4. Rich multi-hue rotating shards
    this.spawnColorfulBurst(cx, cy, isFireball ? 24 : brick.baseHue, 18);
  }

  private spawnLoseEmojis(
    x: number,
    y: number,
    count: number,
    spreadAcrossArena: boolean,
  ): void {
    for (let i = 0; i < count; i++) {
      const life = spreadAcrossArena ? 4.5 + Math.random() * 1.5 : 1.3 + Math.random() * 0.4;
      this.loseEmojis.push({
        x: spreadAcrossArena
          ? 70 + Math.random() * (CANVAS_WIDTH - 140)
          : x + (Math.random() - 0.5) * 36,
        y: spreadAcrossArena
          ? 40 + Math.random() * (CANVAS_HEIGHT * 0.45)
          : y,
        vx: (Math.random() - 0.5) * (spreadAcrossArena ? 180 : 140),
        vy: -130 - Math.random() * 160,
        size: spreadAcrossArena ? 26 + Math.random() * 14 : 22 + Math.random() * 6,
        emoji: '💩',
        rotation: (Math.random() - 0.5) * 0.6,
        vRot: (Math.random() - 0.5) * 5,
        life,
        maxLife: life,
      });
    }
  }

  private spawnWinStars(count: number): void {
    const starColors = [
      '#FACC15',
      '#FDE047',
      '#38BDF8',
      '#34D399',
      '#F472B6',
      '#FB923C',
      '#FFFFFF',
    ];
    for (let i = 0; i < count; i++) {
      if (this.winStars.length >= 90) {
        this.winStars.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 190;
      const life = 2.4 + Math.random() * 2.0;
      const originX =
        count > 6
          ? CANVAS_WIDTH * (0.2 + Math.random() * 0.6)
          : 50 + Math.random() * (CANVAS_WIDTH - 100);
      const originY =
        count > 6
          ? CANVAS_HEIGHT * (0.22 + Math.random() * 0.44)
          : 30 + Math.random() * (CANVAS_HEIGHT * 0.65);
      this.winStars.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        size: 8 + Math.random() * 12,
        color: starColors[i % starColors.length],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 4.5,
        twinklePhase: Math.random() * Math.PI * 2,
        life,
        maxLife: life,
      });
    }
  }

  private updateAttractDemo(dt: number): void {
    // Keep bricks pulse & flash smooth
    for (let i = 0; i < this.bricks.length; i++) {
      const b = this.bricks[i];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 6);
      if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt * 3.5);
    }
    if (this.paddle.recoil > 0) {
      this.paddle.recoil = Math.max(0, this.paddle.recoil - dt * 6);
    }

    // Gentle celebratory confetti drift on lively title screen
    if (this.settings.effectsEnabled && Math.random() < dt * 2.5) {
      this.spawnConfetti(2);
    }

    if (this.balls.length === 0) {
      this.spawnAutoLaunchBall(true);
    }

    const ball = this.balls[0];
    if (!ball) return;

    // Auto-track paddle smoothly toward demo ball
    const desiredCenter = ball.x + Math.sin(this.elapsedTime * 1.8) * 20;
    const targetPaddleX = Math.max(
      PADDLE_MARGIN,
      Math.min(
        CANVAS_WIDTH - this.paddle.width - PADDLE_MARGIN,
        desiredCenter - this.paddle.width / 2,
      ),
    );
    this.paddle.x += (targetPaddleX - this.paddle.x) * Math.min(1, dt * 10);

    ball.trail.push({x: ball.x, y: ball.y, hue: this.displayHue});
    if (ball.trail.length > 14) {
      ball.trail.shift();
    }

    const steps = Math.max(1, Math.ceil((ball.speed * dt) / (ball.radius * 0.45)));
    const stepDt = dt / steps;

    for (let s = 0; s < steps; s++) {
      ball.x += ball.vx * stepDt;
      ball.y += ball.vy * stepDt;

      if (ball.x - ball.radius <= 0) {
        ball.x = ball.radius;
        ball.vx = Math.abs(ball.vx);
      } else if (ball.x + ball.radius >= CANVAS_WIDTH) {
        ball.x = CANVAS_WIDTH - ball.radius;
        ball.vx = -Math.abs(ball.vx);
      }
      if (ball.y - ball.radius <= 0) {
        ball.y = ball.radius;
        ball.vy = Math.abs(ball.vy);
      }

      if (ball.y - ball.radius > CANVAS_HEIGHT) {
        ball.x = this.paddle.x + this.paddle.width / 2;
        ball.y = this.paddle.y - ball.radius - 2;
        ball.vy = -Math.abs(ball.vy);
      }

      if (
        ball.vy > 0 &&
        ball.x + ball.radius >= this.paddle.x &&
        ball.x - ball.radius <= this.paddle.x + this.paddle.width &&
        ball.y + ball.radius >= this.paddle.y &&
        ball.y - ball.radius <= this.paddle.y + this.paddle.height
      ) {
        const paddleCenter = this.paddle.x + this.paddle.width / 2;
        const hitNorm = Math.max(
          -1,
          Math.min(1, (ball.x - paddleCenter) / (this.paddle.width / 2)),
        );
        const bounceAngle = -Math.PI / 2 + hitNorm * ((58 * Math.PI) / 180);
        ball.vx = Math.cos(bounceAngle) * ball.speed;
        ball.vy = Math.sin(bounceAngle) * ball.speed;
        ball.y = this.paddle.y - ball.radius - 0.5;
        this.paddle.recoil = 0.85;
        this.shiftColorsOnHit(26, false);
        this.spawnShockwave(ball.x, this.paddle.y, `hsl(${this.targetHue}, 95%, 68%)`, 38);
      }

      for (let i = this.bricks.length - 1; i >= 0; i--) {
        const brick = this.bricks[i];
        const cx = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
        const cy = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
        const dx = ball.x - cx;
        const dy = ball.y - cy;
        if (dx * dx + dy * dy <= ball.radius * ball.radius) {
          this.shiftColorsOnHit(45, true);
          brick.hp -= 1;
          brick.hitFlash = 1;
          const overlapX = Math.min(
            ball.x + ball.radius - brick.x,
            brick.x + brick.width - (ball.x - ball.radius),
          );
          const overlapY = Math.min(
            ball.y + ball.radius - brick.y,
            brick.y + brick.height - (ball.y - ball.radius),
          );
          if (overlapX < overlapY) ball.vx = -ball.vx;
          else ball.vy = -ball.vy;

          const ix = brick.x + brick.width / 2;
          const iy = brick.y + brick.height / 2;
          if (brick.hp <= 0) {
            this.spawnBrickExplosion(brick, false, `hsl(${this.targetHue}, 95%, 68%)`);
            this.bricks.splice(i, 1);
          } else {
            this.spawnShockwave(ix, iy, `hsl(${this.targetHue}, 95%, 68%)`, 44);
            this.spawnColorfulBurst(ix, iy, brick.baseHue, 8);
          }
          break;
        }
      }
    }

    if (this.bricks.length <= 10) {
      this.attractLevelIdx = (this.attractLevelIdx + 1) % LEVELS.length;
      this.bricks = buildBricksForLevel(this.attractLevelIdx);
    }
  }

  private checkScoreMilestones(): void {
    if (!this.settings.effectsEnabled) return;
    const milestone = Math.floor(this.score / 50) * 50;
    if (milestone <= this.lastMilestone) return;

    this.lastMilestone = milestone;
    if (milestone >= 250 && (milestone - 250) % 200 === 0) {
      // 250, 450, 650, 850... -> Gökkuşağı + kıvılcım şöleni
      this.rainbowTimer = RAINBOW_DURATION;
      this.bgPulse = 1;
      this.spawnConfetti(42);
      this.floatingScores.push({
        x: CANVAS_WIDTH / 2,
        y: CANVAS_HEIGHT * 0.44,
        text: `${milestone} PUAN · GÖKKUŞAĞI!`,
        color: '#FDE047',
        life: 1.5,
        maxLife: 1.5,
      });
      sound.playRainbow();
    } else {
      // 50, 100, 150, 200, 300... -> Konfeti şöleni
      this.spawnConfetti(60);
      this.floatingScores.push({
        x: CANVAS_WIDTH / 2,
        y: CANVAS_HEIGHT * 0.44,
        text: `${milestone} PUAN · KONFETİ!`,
        color: '#38BDF8',
        life: 1.3,
        maxLife: 1.3,
      });
      sound.playConfetti();
    }
  }

  private spawnConfetti(count: number): void {
    const confettiHues = [0, 32, 54, 145, 195, 265, 325];
    for (let i = 0; i < count; i++) {
      if (this.confetti.length >= MAX_CONFETTI) {
        this.confetti.shift();
      }
      const hue = confettiHues[i % confettiHues.length];
      const life = 2.0 + Math.random() * 1.1;
      this.confetti.push({
        x: 40 + Math.random() * (CANVAS_WIDTH - 80),
        y: -12 - Math.random() * 65,
        vx: (Math.random() - 0.5) * 65,
        vy: 85 + Math.random() * 95,
        w: 6 + Math.random() * 5,
        h: 3.5 + Math.random() * 3,
        color: `hsl(${hue}, 95%, 62%)`,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 4 + Math.random() * 4,
        flipPhase: Math.random() * Math.PI * 2,
        flipSpeed: 7 + Math.random() * 7,
        life,
        maxLife: life,
      });
    }
  }

  private maybeSpawnBombOnInterval(brick: Brick): void {
    if (this.settings.bombFrequency === 'off') return;
    if (this.bombCooldown > 0) return;
    this.bombCooldown = this.getBombCooldownInterval();

    const cx = brick.x + brick.width / 2;
    const cy = brick.y + brick.height / 2;
    this.bombs.push({
      id: this.nextEntityId++,
      x: cx,
      y: cy,
      vx: (Math.random() - 0.5) * 30,
      vy: BOMB_MIN_SPEED + Math.random() * (BOMB_MAX_SPEED - BOMB_MIN_SPEED),
      radius: BOMB_RADIUS,
      hue: (brick.baseHue + 180) % 360,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private spawnShockwave(
    x: number,
    y: number,
    color: string,
    maxRadius: number,
  ): void {
    if (this.shockwaves.length >= MAX_SHOCKWAVES) {
      this.shockwaves.shift();
    }
    this.shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius,
      color,
      life: 0.26,
      maxLife: 0.26,
    });
  }

  private spawnColorfulBurst(
    cx: number,
    cy: number,
    baseHue: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 90 + Math.random() * 180;
      const life = 0.3 + Math.random() * 0.24;
      const pHue = (baseHue + i * 28 + Math.random() * 40) % 360;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 45,
        size: 3.5 + Math.random() * 4,
        color: `hsl(${pHue}, 95%, 64%)`,
        alpha: 1,
        life,
        maxLife: life,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private maybeSpawnPowerUp(brick: Brick): void {
    if (Math.random() > POWERUP_DROP_CHANCE) return;
    const types: PowerUpType[] = ['WIDE', 'MULTI', 'FIRE'];
    const type = types[Math.floor(Math.random() * types.length)];
    const width = 46;
    const height = 22;

    this.powerUps.push({
      id: this.nextEntityId++,
      x: brick.x + brick.width / 2 - width / 2,
      y: brick.y + brick.height / 2 - height / 2,
      width,
      height,
      vy: POWERUP_SPEED,
      type,
      phase: 0,
    });
  }

  private applyPowerUp(type: PowerUpType): void {
    sound.playPowerUp();
    this.shiftColorsOnHit(38, false);

    const labels: Record<PowerUpType, {text: string; color: string}> = {
      WIDE: {text: 'GENİŞ RAKET', color: '#38BDF8'},
      MULTI: {text: 'ÇOKLU TOP', color: '#34D399'},
      FIRE: {text: 'ATEŞ TOPU', color: '#FB923C'},
    };

    this.spawnShockwave(
      this.paddle.x + this.paddle.width / 2,
      this.paddle.y,
      labels[type].color,
      64,
    );

    this.floatingScores.push({
      x: this.paddle.x + this.paddle.width / 2,
      y: this.paddle.y - 18,
      text: labels[type].text,
      color: labels[type].color,
      life: 1.0,
      maxLife: 1.0,
    });

    if (type === 'WIDE') {
      this.wideRemaining = WIDE_DURATION;
    } else if (type === 'FIRE') {
      this.fireRemaining = FIRE_DURATION;
    } else if (type === 'MULTI') {
      const currentBalls = this.balls.slice();
      for (const source of currentBalls) {
        if (source.stuckToPaddle) {
          this.launchBall(source);
        }
        const spreadOffsets = [-0.36, 0.36];
        const baseAngle = Math.atan2(source.vy, source.vx);
        for (const deltaAngle of spreadOffsets) {
          if (this.balls.length >= MAX_ACTIVE_BALLS) break;
          const nextAngle = baseAngle + deltaAngle;
          this.balls.push({
            id: this.nextEntityId++,
            x: source.x,
            y: source.y,
            vx: Math.cos(nextAngle) * source.speed,
            vy: Math.sin(nextAngle) * source.speed,
            radius: source.radius,
            speed: source.speed,
            stuckToPaddle: false,
            launchTimer: 0,
            trail: [],
          });
        }
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    if (this.shakeTimer > 0) {
      const mag = this.shakeMagnitude * (this.shakeTimer / 0.16);
      const ox = (Math.random() - 0.5) * 2 * mag;
      const oy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(ox, oy);
    }

    // 1. High-FPS lively multi-chromatic geometric background
    this.renderBackground(ctx);

    // 1b. 150-point Rainbow Arc celebration behind bricks
    if (this.rainbowTimer > 0) {
      this.renderRainbow(ctx);
    }

    // 2. Shockwaves, brick shatter echoes & starburst rays
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      ctx.globalAlpha = (sw.life / sw.maxLife) * 0.75;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < this.brickEchoes.length; i++) {
      const be = this.brickEchoes[i];
      const progress = 1 - be.life / be.maxLife;
      const expand = progress * 14;
      ctx.globalAlpha = (1 - progress) * 0.85;
      ctx.strokeStyle = be.color;
      ctx.lineWidth = 2;
      this.roundRect(
        ctx,
        be.x - expand / 2,
        be.y - expand / 2,
        be.width + expand,
        be.height + expand,
        4,
      );
      ctx.stroke();
    }

    for (let i = 0; i < this.starRays.length; i++) {
      const sr = this.starRays[i];
      const progress = 1 - sr.life / sr.maxLife;
      const rOuter = sr.maxRadius * (0.35 + progress * 0.65);
      const rInner = rOuter * 0.25;
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.9;
      ctx.translate(sr.x, sr.y);
      ctx.rotate(sr.rotation);
      ctx.strokeStyle = sr.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let ray = 0; ray < 8; ray++) {
        const a = (ray * Math.PI) / 4;
        ctx.moveTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
        ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 3. Bricks (zero shadowBlur & zero per-brick gradient allocation for 144+ FPS)
    for (let i = 0; i < this.bricks.length; i++) {
      this.renderBrick(ctx, this.bricks[i]);
    }

    // 4. Falling power-up capsules
    for (let i = 0; i < this.powerUps.length; i++) {
      this.renderPowerUp(ctx, this.powerUps[i]);
    }

    // 5. Falling bombs
    for (let i = 0; i < this.bombs.length; i++) {
      this.renderBomb(ctx, this.bombs[i]);
    }

    // 6. Rotating colorful particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // 6b. 50-point Confetti ribbons
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      const fade = Math.min(1, c.life / 0.5);
      ctx.save();
      ctx.globalAlpha = fade * 0.92;
      ctx.translate(c.x, c.y);
      ctx.rotate(Math.sin(c.swayPhase) * 0.6);
      ctx.scale(1, Math.cos(c.flipPhase));
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    // 7. Paddle
    this.renderPaddle(ctx);

    // 8. Balls
    const isFireball = this.fireRemaining > 0;
    for (let i = 0; i < this.balls.length; i++) {
      this.renderBall(ctx, this.balls[i], isFireball);
    }

    // 9. Bouncing loss emojis (💩)
    for (let i = 0; i < this.loseEmojis.length; i++) {
      const le = this.loseEmojis[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, le.life / 0.4);
      ctx.translate(le.x, le.y);
      ctx.rotate(le.rotation);
      ctx.font = `${Math.round(le.size)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(le.emoji, 0, 0);
      ctx.restore();
    }

    // 9b. Celebratory twinkling 5-pointed stars on win
    for (let i = 0; i < this.winStars.length; i++) {
      const ws = this.winStars[i];
      const lifeRatio = Math.min(1, ws.life / 0.5);
      const twinkle = 0.72 + 0.28 * Math.sin(ws.twinklePhase);
      const outerR = ws.size * twinkle;
      const innerR = outerR * 0.44;
      ctx.save();
      ctx.globalAlpha = lifeRatio * (0.75 + 0.25 * twinkle);
      ctx.translate(ws.x, ws.y);
      ctx.rotate(ws.rotation);
      ctx.fillStyle = ws.color;
      ctx.beginPath();
      for (let p = 0; p < 10; p++) {
        const r = p % 2 === 0 ? outerR : innerR;
        const a = (p * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = lifeRatio * 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Floating scores & milestone banners
    if (this.floatingScores.length > 0) {
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < this.floatingScores.length; i++) {
        const fs = this.floatingScores[i];
        ctx.globalAlpha = Math.min(1, fs.life / fs.maxLife);
        ctx.fillStyle = fs.color;
        ctx.fillText(fs.text, fs.x, fs.y);
      }
      ctx.globalAlpha = 1;
    }

    // 11. Subtle vibrant chromatic inner perimeter highlight
    if (this.arenaEdgePulse > 0.02) {
      ctx.strokeStyle = `hsla(${this.displayHue}, 95%, 64%, ${
        this.arenaEdgePulse * 0.55
      })`;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, CANVAS_WIDTH - 3, CANVAS_HEIGHT - 3);
    }

    ctx.restore();
  }

  private renderRainbow(ctx: CanvasRenderingContext2D): void {
    const elapsed = RAINBOW_DURATION - this.rainbowTimer;
    const fadeIn = Math.min(1, elapsed / 0.45);
    const fadeOut = Math.min(1, this.rainbowTimer / 0.8);
    const alpha = fadeIn * fadeOut * 0.48;
    if (alpha <= 0.01) return;

    const bands = [
      '#EF4444', // Red
      '#F97316', // Orange
      '#FACC15', // Yellow
      '#22C55E', // Green
      '#38BDF8', // Sky
      '#6366F1', // Indigo
      '#D946EF', // Violet
    ];

    const cx = CANVAS_WIDTH * 0.5;
    const cy = CANVAS_HEIGHT * 0.94;
    const baseRadius = 435;
    const bandWidth = 11;
    const shimmer = Math.sin(this.elapsedTime * 5) * 0.06;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha + shimmer);
    ctx.lineWidth = bandWidth + 1;
    ctx.lineCap = 'butt';

    for (let i = 0; i < bands.length; i++) {
      ctx.strokeStyle = bands[i];
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius - i * bandWidth, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderBackground(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#080D1B';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const h1 = this.displayHue;
    const h2 = (this.displayHue + 120) % 360;
    const h3 = (this.displayHue + 240) % 360;
    const pulseBoost = this.bgPulse * 0.16;

    // Triadic orbiting color energy fields
    const orb1X =
      CANVAS_WIDTH * 0.5 + Math.cos(this.elapsedTime * 0.42) * (CANVAS_WIDTH * 0.3);
    const orb1Y =
      CANVAS_HEIGHT * 0.36 + Math.sin(this.elapsedTime * 0.33) * (CANVAS_HEIGHT * 0.2);
    const grad1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, 320);
    grad1.addColorStop(0, `hsla(${h1}, 92%, 55%, ${0.18 + pulseBoost})`);
    grad1.addColorStop(1, 'hsla(222, 47%, 11%, 0)');
    ctx.fillStyle = grad1;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const orb2X =
      CANVAS_WIDTH * 0.5 - Math.cos(this.elapsedTime * 0.31) * (CANVAS_WIDTH * 0.32);
    const orb2Y =
      CANVAS_HEIGHT * 0.62 - Math.sin(this.elapsedTime * 0.37) * (CANVAS_HEIGHT * 0.18);
    const grad2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, 290);
    grad2.addColorStop(0, `hsla(${h2}, 88%, 54%, ${0.15 + pulseBoost * 0.8})`);
    grad2.addColorStop(1, 'hsla(222, 47%, 11%, 0)');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const orb3X =
      CANVAS_WIDTH * 0.5 + Math.sin(this.elapsedTime * 0.25) * (CANVAS_WIDTH * 0.22);
    const orb3Y =
      CANVAS_HEIGHT * 0.5 + Math.cos(this.elapsedTime * 0.29) * (CANVAS_HEIGHT * 0.22);
    const grad3 = ctx.createRadialGradient(orb3X, orb3Y, 10, orb3X, orb3Y, 260);
    grad3.addColorStop(0, `hsla(${h3}, 88%, 52%, ${0.12 + pulseBoost * 0.6})`);
    grad3.addColorStop(1, 'hsla(222, 47%, 11%, 0)');
    ctx.fillStyle = grad3;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Animated scrolling geometric grid
    const gridStep = 44;
    const scrollY = (this.elapsedTime * 16) % gridStep;
    ctx.strokeStyle = `hsla(${h1}, 78%, 68%, ${0.065 + this.bgPulse * 0.065})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridStep; x < CANVAS_WIDTH; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
    }
    for (let y = scrollY; y < CANVAS_HEIGHT; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
    }
    ctx.stroke();

    // Drifting colorful twinkling background stars
    for (let i = 0; i < this.bgMotes.length; i++) {
      const m = this.bgMotes[i];
      const moteHue = (this.displayHue + m.hueOffset) % 360;
      const twinkle = 0.78 + 0.22 * Math.sin(m.twinklePhase);
      const outerR = m.size * twinkle;
      const innerR = outerR * (m.points === 4 ? 0.36 : 0.44);
      const totalVertices = m.points * 2;
      const starAlpha = m.alpha + this.bgPulse * 0.16;

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rotation);
      ctx.fillStyle = `hsla(${moteHue}, 92%, 70%, ${starAlpha * 0.45})`;
      ctx.strokeStyle = `hsla(${moteHue}, 95%, 74%, ${starAlpha})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let v = 0; v < totalVertices; v++) {
        const r = v % 2 === 0 ? outerR : innerR;
        const a = (v * Math.PI) / m.points - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderBrick(ctx: CanvasRenderingContext2D, brick: Brick): void {
    const r = 4;
    const scaleBoost = brick.pulse * 1.4;
    const bx = brick.x - scaleBoost * 0.5;
    const by = brick.y - scaleBoost * 0.5;
    const bw = brick.width + scaleBoost;
    const bh = brick.height + scaleBoost;

    if (brick.hitFlash > 0.15) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      this.roundRect(ctx, bx - 2, by - 2, bw + 4, bh + 4, r + 1);
      ctx.fill();
    }

    ctx.fillStyle = brick.hitFlash > 0.25 ? '#FFFFFF' : brick.color;
    this.roundRect(ctx, bx, by, bw, bh, r);
    ctx.fill();

    // Fast geometric highlight & bottom depth strips (zero gradient overhead)
    ctx.fillStyle = brick.hitFlash > 0.25 ? '#FFFFFF' : brick.accentColor;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(bx + 3, by + 1.5, bw - 6, 2.5);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000000';
    ctx.fillRect(bx + 2, by + bh - 3, bw - 4, 2);
    ctx.globalAlpha = 1;

    // Armored multi-hit indicator
    if (brick.maxHp > 1) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.52)';
      ctx.lineWidth = 1.25;
      this.roundRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, r);
      ctx.stroke();

      const pipSize = 5;
      const pipGap = 4;
      const totalPipsWidth = brick.hp * pipSize + (brick.hp - 1) * pipGap;
      const startX = bx + (bw - totalPipsWidth) / 2;
      const pipY = by + (bh - pipSize) / 2 + 1;

      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < brick.hp; i++) {
        ctx.fillRect(startX + i * (pipSize + pipGap), pipY, pipSize, pipSize);
      }

      if (brick.hp < brick.maxHp) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.2, by + 2);
        ctx.lineTo(bx + bw * 0.34, by + bh * 0.54);
        ctx.lineTo(bx + bw * 0.27, by + bh - 2);
        ctx.stroke();
      }
    }
  }

  private renderPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUp): void {
    const palette: Record<
      PowerUpType,
      {bg: string; border: string; glyph: string}
    > = {
      WIDE: {bg: '#0284C7', border: '#7DD3FC', glyph: 'G'},
      MULTI: {bg: '#059669', border: '#6EE7B7', glyph: 'Ç'},
      FIRE: {bg: '#EA580C', border: '#FDBA74', glyph: 'A'},
    };

    const style = palette[pu.type];
    const haloAlpha = 0.22 + Math.sin(pu.phase) * 0.1;

    ctx.fillStyle = style.border;
    ctx.globalAlpha = haloAlpha;
    this.roundRect(ctx, pu.x - 3, pu.y - 3, pu.width + 6, pu.height + 6, 7);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = style.bg;
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 1.75;
    this.roundRect(ctx, pu.x, pu.y, pu.width, pu.height, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.glyph, pu.x + pu.width / 2, pu.y + pu.height / 2 + 0.5);
  }

  private renderBomb(ctx: CanvasRenderingContext2D, bomb: Bomb): void {
    const pulse = 0.5 + 0.5 * Math.sin(bomb.phase);

    // Outer danger aura ring (fast alpha circle instead of shadowBlur)
    ctx.fillStyle = `rgba(244, 63, 94, ${0.22 + pulse * 0.2})`;
    ctx.beginPath();
    ctx.arc(bomb.x, bomb.y, bomb.radius + 5 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();

    // Fuse stem & flickering golden spark
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bomb.x + 2, bomb.y - bomb.radius + 1);
    ctx.lineTo(bomb.x + 6, bomb.y - bomb.radius - 5);
    ctx.stroke();

    ctx.fillStyle = pulse > 0.5 ? '#FEF08A' : '#FB923C';
    ctx.beginPath();
    ctx.arc(bomb.x + 6, bomb.y - bomb.radius - 5, 2.6 + pulse * 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Bomb casing
    ctx.fillStyle = '#1E1B2E';
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bomb.x, bomb.y, bomb.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bright crimson-orange core indicator
    ctx.fillStyle = pulse > 0.45 ? '#F43F5E' : '#FB923C';
    ctx.beginPath();
    ctx.arc(bomb.x, bomb.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderPaddle(ctx: CanvasRenderingContext2D): void {
    const isWide = this.wideRemaining > 0;
    const isFire = this.fireRemaining > 0;
    const hasShield = this.paddle.shieldRemaining > 0;
    const accentColor = isFire
      ? '#F97316'
      : `hsl(${this.displayHue}, 95%, 64%)`;
    const py = this.paddle.y + this.paddle.recoil * 3.5;

    // Fast chromatic under-glow halo
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = isWide ? 0.24 : 0.16;
    this.roundRect(
      ctx,
      this.paddle.x - 4,
      py - 3,
      this.paddle.width + 8,
      this.paddle.height + 6,
      7,
    );
    ctx.fill();
    ctx.globalAlpha = 1;

    // Protective shield arc after bomb hit
    if (hasShield) {
      const blink = Math.sin(this.elapsedTime * 28) > -0.3;
      if (blink) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        this.roundRect(
          ctx,
          this.paddle.x - 6,
          py - 5,
          this.paddle.width + 12,
          this.paddle.height + 10,
          8,
        );
        ctx.stroke();
      }
    }

    // Crisp metallic chassis
    ctx.fillStyle = '#F8FAFC';
    this.roundRect(ctx, this.paddle.x, py, this.paddle.width, this.paddle.height, 5);
    ctx.fill();

    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(this.paddle.x + 3, py + this.paddle.height - 4, this.paddle.width - 6, 3);

    // Dynamic chromatic energy core strip
    ctx.fillStyle = accentColor;
    const coreW = Math.max(24, this.paddle.width * 0.36);
    this.roundRect(
      ctx,
      this.paddle.x + (this.paddle.width - coreW) / 2,
      py + 4,
      coreW,
      this.paddle.height - 8,
      2,
    );
    ctx.fill();

    // Precision end-caps
    ctx.fillStyle = accentColor;
    ctx.fillRect(this.paddle.x + 4, py + 2.5, 5, this.paddle.height - 5);
    ctx.fillRect(
      this.paddle.x + this.paddle.width - 9,
      py + 2.5,
      5,
      this.paddle.height - 5,
    );
  }

  private renderBall(
    ctx: CanvasRenderingContext2D,
    ball: Ball,
    isFireball: boolean,
  ): void {
    const ballHue = isFireball ? 24 : this.displayHue;
    const activeColor = `hsl(${ballHue}, 95%, 66%)`;

    // Chromatic ribbon trail
    if (!ball.stuckToPaddle) {
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const ratio = (i + 1) / (ball.trail.length + 1);
        ctx.globalAlpha = ratio * (isFireball ? 0.58 : 0.42);
        ctx.fillStyle = `hsl(${pt.hue}, 95%, 64%)`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ball.radius * ratio * 0.94, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Auto-launch countdown arc
    if (ball.stuckToPaddle) {
      const progress = Math.max(0, Math.min(1, ball.launchTimer / AUTO_LAUNCH_DELAY));
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      ctx.arc(
        ball.x,
        ball.y,
        ball.radius + 7,
        -Math.PI / 2,
        -Math.PI / 2 + (1 - progress) * Math.PI * 2,
      );
      ctx.stroke();
    }

    // Fast alpha halo around ball (zero shadowBlur overhead)
    ctx.fillStyle = activeColor;
    ctx.globalAlpha = isFireball ? 0.35 : 0.25;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius + (isFireball ? 7 : 5), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (isFireball) {
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
