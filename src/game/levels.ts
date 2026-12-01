import type {Brick, LevelConfig} from './types';

export const CANVAS_WIDTH = 860;
export const CANVAS_HEIGHT = 560;
export const MAX_LIVES_PER_LEVEL = 3;
export const POINTS_PER_BRICK_HIT = 10;

// Vivid colorful geometric palette
const ROW_HUES = [195, 148, 34, 340, 265, 172, 52, 295];

export function hueToBrickColors(hue: number, hp: number): {fill: string; accent: string} {
  const h = ((hue % 360) + 360) % 360;
  if (hp === 3) {
    return {
      fill: `hsl(${h}, 76%, 46%)`,
      accent: `hsl(${h}, 96%, 78%)`,
    };
  }
  if (hp === 2) {
    return {
      fill: `hsl(${h}, 84%, 52%)`,
      accent: `hsl(${h}, 98%, 84%)`,
    };
  }
  return {
    fill: `hsl(${h}, 92%, 58%)`,
    accent: `hsl(${h}, 100%, 86%)`,
  };
}

export const LEVELS: LevelConfig[] = [
  {
    levelNumber: 1,
    name: 'Geometrik Başlangıç',
    rows: 4,
    cols: 10,
    ballSpeed: 465,
    layout: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 2, 1, 1, 1, 1, 2, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    ],
  },
  {
    levelNumber: 2,
    name: 'Dama Matrisi',
    rows: 5,
    cols: 10,
    ballSpeed: 495,
    layout: [
      [2, 1, 2, 1, 2, 2, 1, 2, 1, 2],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 2, 1, 2, 1, 1, 2, 1, 2, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 1, 1, 2, 2, 1, 1, 0, 1],
    ],
  },
  {
    levelNumber: 3,
    name: 'Piramit Katmanları',
    rows: 6,
    cols: 10,
    ballSpeed: 520,
    layout: [
      [0, 0, 0, 0, 3, 3, 0, 0, 0, 0],
      [0, 0, 0, 2, 1, 1, 2, 0, 0, 0],
      [0, 0, 2, 1, 1, 1, 1, 2, 0, 0],
      [0, 2, 1, 1, 2, 2, 1, 1, 2, 0],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [2, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    ],
  },
  {
    levelNumber: 4,
    name: 'Çift Sütun Koridoru',
    rows: 7,
    cols: 10,
    ballSpeed: 545,
    layout: [
      [2, 2, 1, 1, 3, 3, 1, 1, 2, 2],
      [2, 1, 1, 1, 1, 1, 1, 1, 1, 2],
      [1, 1, 2, 1, 1, 1, 1, 2, 1, 1],
      [1, 1, 2, 1, 2, 2, 1, 2, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [2, 1, 1, 2, 1, 1, 2, 1, 1, 2],
      [1, 1, 1, 1, 2, 2, 1, 1, 1, 1],
    ],
  },
  {
    levelNumber: 5,
    name: 'Zırhlı Kale',
    rows: 8,
    cols: 10,
    ballSpeed: 575,
    layout: [
      [3, 2, 3, 1, 3, 3, 1, 3, 2, 3],
      [2, 1, 1, 2, 1, 1, 2, 1, 1, 2],
      [1, 1, 2, 1, 1, 1, 1, 2, 1, 1],
      [1, 2, 3, 1, 2, 2, 1, 3, 2, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [2, 1, 2, 1, 1, 1, 1, 2, 1, 2],
      [1, 1, 1, 2, 1, 1, 2, 1, 1, 1],
      [2, 2, 1, 1, 2, 2, 1, 1, 2, 2],
    ],
  },
];

export function buildBricksForLevel(levelIndex: number): Brick[] {
  const config = LEVELS[levelIndex] ?? LEVELS[0];
  const horizontalMargin = 36;
  const topOffset = 58;
  const gapX = 7;
  const gapY = 7;
  const usableWidth = CANVAS_WIDTH - horizontalMargin * 2;
  const brickWidth = (usableWidth - gapX * (config.cols - 1)) / config.cols;
  const brickHeight = 22;

  const bricks: Brick[] = [];
  let nextId = 1;

  for (let r = 0; r < config.layout.length; r++) {
    const row = config.layout[r];
    const rowBaseHue = ROW_HUES[r % ROW_HUES.length];

    for (let c = 0; c < row.length; c++) {
      const hp = row[c];
      if (hp <= 0) continue;

      const baseHue = (rowBaseHue + c * 14 + (hp === 3 ? 110 : hp === 2 ? 42 : 0)) % 360;
      const style = hueToBrickColors(baseHue, hp);

      bricks.push({
        id: nextId++,
        x: horizontalMargin + c * (brickWidth + gapX),
        y: topOffset + r * (brickHeight + gapY),
        width: brickWidth,
        height: brickHeight,
        hp,
        maxHp: hp,
        baseHue,
        color: style.fill,
        accentColor: style.accent,
        hitFlash: 0,
        pulse: 0,
      });
    }
  }

  return bricks;
}
