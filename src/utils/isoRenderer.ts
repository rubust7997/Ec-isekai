import { DungeonMonster, Rarity } from '../types/game';
import {
  drawPolishedPixelCharacter,
  type CharacterEmote,
  type CharacterRenderConfig,
} from './pixelCharacter';

export type { CharacterEmote, CharacterRenderConfig };
export const drawIsometricCharacter = drawPolishedPixelCharacter;

export const ISO_TILE_W = 64;
export const ISO_TILE_H = 32;

export function gridToIso(gx: number, gy: number): { sx: number; sy: number } {
  return {
    sx: (gx - gy) * (ISO_TILE_W / 2),
    sy: (gx + gy) * (ISO_TILE_H / 2),
  };
}

export function isoToGrid(sx: number, sy: number): { gx: number; gy: number } {
  const gx = (sx / (ISO_TILE_W / 2) + sy / (ISO_TILE_H / 2)) / 2;
  const gy = (sy / (ISO_TILE_H / 2) - sx / (ISO_TILE_W / 2)) / 2;
  return { gx, gy };
}

export const RARITY_COLORS: Record<Rarity, string> = {
  Common: '#C2C8D4',
  Magic: '#4DA6E8',
  Rare: '#E5B44D',
  Relic: '#E83D5B',
  Artifact: '#FFB833',
};

export const INK = '#16111A';

function shiftColor(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

export function drawBitmapGrid(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  px: number,
  rows: string[],
  palette: Record<string, string>,
  flipX = false
) {
  const h = rows.length;
  const w = rows[0]?.length || 0;
  const startX = Math.round(ox - (w * px) / 2);
  const startY = Math.round(oy - h * px);

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      const rx = flipX ? w - 1 - x : x;
      ctx.fillRect(
        Math.round(startX + rx * px),
        Math.round(startY + y * px),
        Math.ceil(px),
        Math.ceil(px)
      );
    }
  }
}

// Detailed Monster Matrices (24px wide, rich multi-tone clusters!)
const SLIME_HD_IDLE: string[] = [
  '.......oooooooooo.......',
  '.....oolllllllllloo.....',
  '....olllGGGGGGGGlllo....',
  '...olllGGmmmmmmmmlllo...',
  '..olllGmmmmmmmmmmmmlo...',
  '..olmmmmmGGmmmmmmmmmdo..',
  '.olmmmmommmmmmommmmmmdo.',
  '.ommmmmommmmmmommmmmmdo.',
  '.ommmddddmmmmddddmmmddo.',
  '.omdddddddddddddddddddo.',
  '..omdddddddddddddddddo..',
  '...oooooooooooooooooo...',
];

const SLIME_HD_SQUISH: string[] = [
  '........................',
  '......oooooooooooo......',
  '....oolllllllllllloo....',
  '...olllGGGGGGGGGGlllo...',
  '.oolmmmmmmmmmmmmmmmmmdo.',
  '.ommmmmommmmmmommmmmmdo.',
  '.omdddddddddddddddddddo.',
  '..oooooooooooooooooooo..',
];

const DEMON_HD: string[] = [
  '...ooo............ooo...',
  '...oTTo..........oTTo...',
  '....oTToo......ooTTo....',
  '.....oTThhhhhhhhoTo.....',
  '....oohsssssssssshoo....',
  '...ohhssesssssessshho...',
  '.oo..oossSSSSSSssoo..oo.',
  'oCCo.oooccttttccooo.oCCo',
  'oCCCooccAAAtttAAAcoocCCo',
  'oCCdoocSAAaaaaaaaASodCCo',
  '.ooo..oSaaaAAaaAaaaoooo.',
  '......oazzzttttzzzao....',
  '......oaaaapAppaaaao....',
  '......ozzzpo..opzzzo....',
  '......oaaoo....ooaao....',
  '......ozzo......ozzo....',
  '.....oooo........oooo...',
];

const WARRIOR_MOB_HD: string[] = [
  '.......oooooooooo.......',
  '.....oolllllllllloo.....',
  '....olsssssssssssslo....',
  '....ossesssssssessso....',
  '.....ossSSSSSSSSsso.....',
  '......oooSSSSSSooo......',
  '....oooAAAttttAAAooo....',
  '...oSSAAaaaaaaaaaAASo...',
  '...oSSaaAAaaaaAAaaASo...',
  '....ooazzzttttzzzaoo....',
  '......oaaapApppaaao.....',
  '......ozzpo...opzzo.....',
  '......oaao.....oaao.....',
  '......obbo.....obbo.....',
  '.....oooo.......oooo....',
];


export function drawIsometricMonster(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  mob: DungeonMonster,
  timeSec: number
) {
  const scale = mob.template.size;
  const px = Math.max(1.35, 1.55 * scale);
  const hit = mob.hitFlash > 0;
  const isBoss = mob.template.tier === 'Boss';

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const rx = Math.round(sx);
  const ry = Math.round(sy);

  // Ground shadow
  ctx.fillStyle = 'rgba(12, 10, 18, 0.5)';
  ctx.fillRect(Math.round(rx - 7 * px), Math.round(ry - 1 * px), Math.round(14 * px), Math.round(2 * px));

  if (isBoss || mob.affix || mob.factionTag) {
    ctx.fillStyle = mob.factionTag ? '#EF4444' : isBoss ? '#FFB833' : '#A855F7';
    ctx.fillRect(Math.round(rx - 9 * px), Math.round(ry + 1 * px), Math.round(18 * px), Math.round(1 * px));
  }

  const main = hit ? '#FFFFFF' : mob.template.color;
  const light = hit ? '#FFFFFF' : shiftColor(mob.template.color, 44);
  const dark = hit ? '#FFFFFF' : shiftColor(mob.template.color, -46);

  if (mob.template.race === 'Slimekin') {
    const squished = Math.sin(timeSec * 5 + mob.y) > 0.35;
    const grid = squished ? SLIME_HD_SQUISH : SLIME_HD_IDLE;
    drawBitmapGrid(ctx, rx, ry, px, grid, {
      o: INK,
      l: '#94F7B8',
      G: '#E2FFF0',
      m: main,
      d: '#186B70',
    });
    if (isBoss || mob.template.subrace === 'Mitotic Core') {
      drawBitmapGrid(ctx, rx, ry - grid.length * px + 1 * px, px, ['.o...o...o.', 'otttttttto.', '.oooooooo..'], {
        o: INK,
        t: '#FFC247',
      });
    }
  } else if (mob.template.race === 'Demonkin') {
    const bounce = Math.round(Math.sin(timeSec * 4.5 + mob.x));
    drawBitmapGrid(ctx, rx, ry + bounce, px, DEMON_HD, {
      o: INK,
      T: '#FFB833',
      h: '#1F1421',
      s: '#F7D0DC',
      S: '#C494A6',
      e: '#F43F5E',
      c: '#451226',
      C: '#6D1D3B',
      d: '#2E0A18',
      A: light,
      a: main,
      z: dark,
      t: '#F2B840',
      p: '#291522',
    });
  } else {
    const bounce = Math.round(Math.sin(timeSec * 4 + mob.x));
    drawBitmapGrid(ctx, rx, ry + bounce, px, WARRIOR_MOB_HD, {
      o: INK,
      l: shiftColor(mob.template.accentColor, 30),
      s: mob.template.accentColor,
      S: shiftColor(mob.template.accentColor, -35),
      e: '#EF4444',
      A: light,
      a: main,
      z: dark,
      t: '#D4A34B',
      p: '#1E293B',
      b: '#334155',
    });
  }

  // Crisp HP Bar
  const hpPct = Math.max(0, Math.min(1, mob.hp / mob.maxHp));
  const bw = Math.round(16 * px);
  const bx = Math.round(rx - bw / 2);
  const byBar = Math.round(ry - 26 * px);
  ctx.fillStyle = INK;
  ctx.fillRect(bx - 1, byBar - 1, bw + 2, 5);
  ctx.fillStyle = isBoss ? '#FFB833' : '#DC2626';
  ctx.fillRect(bx, byBar, Math.round(bw * hpPct), 3);

  if (mob.affix || isBoss || mob.factionTag) {
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isBoss ? '#FFE073' : '#FCA5A5';
    const label = mob.factionTag ? 'Rival Squad' : mob.affix ? `${mob.affix} ${mob.template.name}` : mob.template.name;
    ctx.fillText(label, rx, byBar - 5);
  }

  ctx.restore();
}

export function drawIsoTileDiamond(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  fill: string,
  stroke?: string,
  pixelSpeckle?: string
) {
  ctx.beginPath();
  ctx.moveTo(Math.round(sx), Math.round(sy));
  ctx.lineTo(Math.round(sx + ISO_TILE_W / 2), Math.round(sy + ISO_TILE_H / 2));
  ctx.lineTo(Math.round(sx), Math.round(sy + ISO_TILE_H));
  ctx.lineTo(Math.round(sx - ISO_TILE_W / 2), Math.round(sy + ISO_TILE_H / 2));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (pixelSpeckle) {
    ctx.fillStyle = pixelSpeckle;
    ctx.fillRect(Math.round(sx - 6), Math.round(sy + 14), 3, 2);
    ctx.fillRect(Math.round(sx + 5), Math.round(sy + 18), 2, 2);
  }
}

export function drawIsoWallBlock(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  heightPx: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  hasWindow = false,
  isGabledRoof = false
) {
  const hw = ISO_TILE_W / 2;
  const hh = ISO_TILE_H / 2;
  const rx = Math.round(sx);
  const ry = Math.round(sy);

  // Left face
  ctx.beginPath();
  ctx.moveTo(rx - hw, ry + hh - heightPx);
  ctx.lineTo(rx, ry + ISO_TILE_H - heightPx);
  ctx.lineTo(rx, ry + ISO_TILE_H);
  ctx.lineTo(rx - hw, ry + hh);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Right face
  ctx.beginPath();
  ctx.moveTo(rx, ry + ISO_TILE_H - heightPx);
  ctx.lineTo(rx + hw, ry + hh - heightPx);
  ctx.lineTo(rx + hw, ry + hh);
  ctx.lineTo(rx, ry + ISO_TILE_H);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.stroke();

  if (isGabledRoof) {
    const peak = 10;
    ctx.beginPath();
    ctx.moveTo(rx, ry - heightPx - peak);
    ctx.lineTo(rx + hw, ry + hh - heightPx);
    ctx.lineTo(rx, ry + ISO_TILE_H - heightPx);
    ctx.lineTo(rx - hw, ry + hh - heightPx);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(rx - 8, ry - heightPx - peak + 5, 16, 2);
  } else {
    ctx.beginPath();
    ctx.moveTo(rx, ry - heightPx);
    ctx.lineTo(rx + hw, ry + hh - heightPx);
    ctx.lineTo(rx, ry + ISO_TILE_H - heightPx);
    ctx.lineTo(rx - hw, ry + hh - heightPx);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(rx - 18, ry + hh - heightPx + 8, 5, 2);
  ctx.fillRect(rx + 8, ry + hh - heightPx + 12, 5, 2);

  if (hasWindow) {
    ctx.fillStyle = INK;
    ctx.fillRect(rx - 18, ry + hh - heightPx + 10, 8, 9);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(rx - 16, ry + hh - heightPx + 12, 4, 5);
  }
}
