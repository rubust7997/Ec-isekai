import {
  ArmorTierVisual,
  BodyType,
  CharacterGender,
  CharacterHeritage,
  HairStyle,
} from '../types/game';
import { CanonicalDir } from './spriteTemplates';

export type PartTag = '.' | 'H' | 'T' | 'R' | 'L' | 'A' | 'B' | 'C' | 'K' | 'F';

export interface SculptedRig {
  res: number;
  tokens: string[][];
  parts: PartTag[][];
  hx: number;
  eyeY: number; // -1 for back views (NE, N, NW)
  shoulderY: number;
  hipY: number;
  footY: number;
  legSplitX: number;
  handRX: number;
  handRY: number;
  handLX: number;
  handLY: number;
}

const INK_SET = new Set(['#', 'k', 'K', 'd', '@', '$']);
const SKIN_OUTLINE_SET = new Set(['W', 'S', 'f', 's', 'z', 'y', 'x', 'X', 'q', ']']);
const HAIR_OUTLINE_SET = new Set(['1', '2', '3', '4', '5', '6', '7']);
const SILK_OUTLINE_SET = new Set(['%', '&', '*']);

function isBodyTok(ch: string): boolean {
  return ch !== '.' && !INK_SET.has(ch);
}

const MAT_EMPTY = 0;
const MAT_SKIN = 1;
const MAT_HAIR = 2;
const MAT_TOP = 3;
const MAT_CORSET = 4;
const MAT_SKIRT = 5;
const MAT_STOCKING = 6;
const MAT_BOOT = 7;
const MAT_GLOVE = 8;
const MAT_TRIM = 9;
const MAT_METAL = 10;
const MAT_FACE = 11;

interface CanvasGrid {
  res: number;
  tok: string[][];
  part: PartTag[][];
  mat: number[][];
  zbuf: number[][];
}

function createGrid(res: number): CanvasGrid {
  return {
    res,
    tok: Array.from({ length: res }, () => Array<string>(res).fill('.')),
    part: Array.from({ length: res }, () => Array<PartTag>(res).fill('.')),
    mat: Array.from({ length: res }, () => Array<number>(res).fill(0)),
    zbuf: Array.from({ length: res }, () => Array<number>(res).fill(-999)),
  };
}

function sampleCurve(pts: readonly (readonly [number, number])[], y: number): number {
  if (y <= pts[0][0]) return pts[0][1];
  const last = pts.length - 1;
  if (y >= pts[last][0]) return pts[last][1];
  for (let i = 0; i < last; i++) {
    const [y0, v0] = pts[i];
    const [y1, v1] = pts[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / Math.max(0.0001, y1 - y0);
      const mu = (1 - Math.cos(t * Math.PI)) * 0.5;
      return v0 + (v1 - v0) * mu;
    }
  }
  return pts[last][1];
}

function mirrorSculptedRig(rig: SculptedRig): SculptedRig {
  const { res } = rig;
  const tokens = rig.tokens.map((r) => [...r].reverse());
  const parts = rig.parts.map((r) =>
    [...r].reverse().map((p) => {
      if (p === 'R') return 'L';
      if (p === 'L') return 'R';
      if (p === 'A') return 'B';
      if (p === 'B') return 'A';
      return p;
    })
  );
  return {
    res,
    tokens,
    parts,
    hx: res - 1 - rig.hx,
    eyeY: rig.eyeY,
    shoulderY: rig.shoulderY,
    hipY: rig.hipY,
    footY: rig.footY,
    legSplitX: res - 1 - rig.legSplitX,
    handRX: res - 1 - rig.handLX,
    handRY: rig.handLY,
    handLX: res - 1 - rig.handRX,
    handLY: rig.handRY,
  };
}

/** Crisp cel-shaded skin picker */
function pickSkinCel(light: number): string {
  if (light >= 0.84) return 'W';
  if (light >= 0.66) return 'S';
  if (light >= 0.35) return 's';
  if (light >= 0.17) return 'z';
  if (light >= 0.04) return 'y';
  return 'x';
}

function pickHairCel(light: number): string {
  if (light >= 0.82) return '1';
  if (light >= 0.64) return '2';
  if (light >= 0.44) return '3';
  if (light >= 0.25) return '4';
  if (light >= 0.08) return '5';
  return '6';
}

function pickSilkCel(light: number): string {
  if (light >= 0.66) return '%';
  if (light >= 0.34) return '&';
  return '*';
}

function pickNavyCel(light: number): string {
  if (light >= 0.64) return '+';
  if (light >= 0.32) return '=';
  return '~';
}

function pickArmorCel(light: number): string {
  if (light >= 0.66) return 'A';
  if (light >= 0.36) return 'a';
  if (light >= 0.14) return 'b';
  return 'B';
}

function pickMetalCel(light: number): string {
  if (light >= 0.78) return 'O';
  if (light >= 0.52) return 'w';
  if (light >= 0.28) return 'n';
  if (light >= 0.12) return 'e';
  return 't';
}

function pickCloakCel(light: number): string {
  if (light >= 0.64) return 'C';
  if (light >= 0.34) return 'U';
  if (light >= 0.14) return 'V';
  return 'c';
}

function pickLeatherCel(light: number): string {
  if (light >= 0.64) return 'r';
  if (light >= 0.34) return 'P';
  if (light >= 0.14) return 'p';
  return 'N';
}

/**
 * Orthographic 3D-to-2D Fantasy Pixel Anime Paperdoll Engine.
 * Authored on genuine 1:4.45 Anime proportions rendered onto 180x180 HD pixels
 * (2x integer blocks in Creator/Menu) with yaw-projected 8-way orthographic turnaround.
 */
export function buildSculptedRig(
  resInput: number,
  gender: CharacterGender,
  bodyType: BodyType,
  dir: CanonicalDir,
  hairStyle: HairStyle,
  armorVis: ArmorTierVisual,
  bootsVis: ArmorTierVisual,
  headVis: ArmorTierVisual | undefined,
  heritage: CharacterHeritage | undefined,
  hasAmulet = false,
  hasRing = false
): SculptedRig {
  const res = Math.max(96, Math.round(resInput));
  const S = res / 112;

  if (dir === 'SW' || dir === 'W' || dir === 'NW') {
    const canon: 'SE' | 'E' | 'NE' = dir === 'SW' ? 'SE' : dir === 'W' ? 'E' : 'NE';
    const base = buildSculptedRig(
      res,
      gender,
      bodyType,
      canon,
      hairStyle === 'side_ponytail' ? 'bob' : hairStyle,
      armorVis,
      bootsVis,
      headVis,
      heritage,
      hasAmulet,
      hasRing
    );
    const mirrored = mirrorSculptedRig(base);
    if (hairStyle === 'side_ponytail') {
      paintSidePonytail(mirrored, dir);
      sealOutlines(mirrored.tokens, mirrored.parts, mirrored.res);
    }
    return mirrored;
  }

  const g = createGrid(res);
  const isFemale = gender === 'female';
  const isBack = dir === 'N' || dir === 'NE';
  const isSide = dir === 'E';
  const isDiag = dir === 'SE' || dir === 'NE';

  // True orthographic yaw projection angles (`S=0`, `SE=42deg`, `E=90deg`, `NE=138deg`, `N=180deg`)
  const yawDeg = dir === 'S' ? 0 : dir === 'SE' ? 42 : dir === 'E' ? 90 : dir === 'NE' ? 138 : 180;
  const yawRad = (yawDeg * Math.PI) / 180;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);

  const wScale =
    bodyType === 'slender'
      ? 0.93
      : bodyType === 'stout'
      ? 1.12
      : bodyType === 'heroic'
      ? 1.09
      : 1.0;

  // Logical center on 112x112 grid
  const cx = 56;
  const projX = (x0: number, z0: number) => cx + x0 * cosY + z0 * sinY;

  const plotPx = (lx: number, ly: number, tok: string, tag: PartTag, z: number, matId = MAT_SKIN) => {
    const px = Math.round(lx * S);
    const py = Math.round(ly * S);
    if (px < 1 || px >= res - 1 || py < 1 || py >= res - 1) return;
    if (z >= g.zbuf[py][px]) {
      g.zbuf[py][px] = z;
      g.tok[py][px] = tok;
      g.part[py][px] = tag;
      g.mat[py][px] = matId;
    }
  };

  const plotDot = (lx: number, ly: number, rL: number, tok: string, tag: PartTag, z: number, matId = MAT_TRIM) => {
    const cxP = lx * S;
    const cyP = ly * S;
    const rP = rL * S;
    const x0 = Math.max(1, Math.floor(cxP - rP));
    const x1 = Math.min(res - 2, Math.ceil(cxP + rP));
    const y0 = Math.max(1, Math.floor(cyP - rP));
    const y1 = Math.min(res - 2, Math.ceil(cyP + rP));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        if (Math.hypot(px - cxP, py - cyP) <= rP + 0.15 && z >= g.zbuf[py][px]) {
          g.zbuf[py][px] = z;
          g.tok[py][px] = tok;
          g.part[py][px] = tag;
          g.mat[py][px] = matId;
        }
      }
    }
  };

  const fillScanlineShape = (
    yTopL: number,
    yBotL: number,
    tag: PartTag,
    zBase: number,
    boundsL: (yL: number) => { l: number; r: number } | null,
    shader: (xL: number, yL: number, dx: number, lL: number, rL: number) => string | null,
    matId = MAT_SKIN
  ) => {
    const py0 = Math.max(1, Math.floor(yTopL * S));
    const py1 = Math.min(res - 2, Math.ceil(yBotL * S));
    for (let py = py0; py <= py1; py++) {
      const yL = py / S;
      const b = boundsL(yL);
      if (!b || b.r <= b.l + 0.12) continue;
      const midL = (b.l + b.r) * 0.5;
      const halfL = (b.r - b.l) * 0.5;
      const px0 = Math.max(1, Math.floor(b.l * S));
      const px1 = Math.min(res - 2, Math.ceil(b.r * S));
      for (let px = px0; px <= px1; px++) {
        const xL = px / S;
        const dx = (xL - midL) / Math.max(0.01, halfL);
        if (Math.abs(dx) > 1.0) continue;
        const tok = shader(xL, yL, dx, b.l, b.r);
        if (!tok) continue;
        const nz = Math.sqrt(Math.max(0, 1 - dx * dx));
        const z = zBase + nz * 0.5;
        if (z >= g.zbuf[py][px]) {
          g.zbuf[py][px] = z;
          g.tok[py][px] = tok;
          g.part[py][px] = tag;
          g.mat[py][px] = matId;
        }
      }
    }
  };

  const fillEllipse = (
    ecxL: number,
    ecyL: number,
    rxL: number,
    ryL: number,
    tag: PartTag,
    zBase: number,
    shader: (dx: number, dy: number, xL: number, yL: number) => string | null,
    matId = MAT_SKIN
  ) => {
    const x0 = Math.max(1, Math.floor((ecxL - rxL) * S));
    const x1 = Math.min(res - 2, Math.ceil((ecxL + rxL) * S));
    const y0 = Math.max(1, Math.floor((ecyL - ryL) * S));
    const y1 = Math.min(res - 2, Math.ceil((ecyL + ryL) * S));
    for (let py = y0; py <= y1; py++) {
      const yL = py / S;
      const dy = (yL - ecyL) / ryL;
      for (let px = x0; px <= x1; px++) {
        const xL = px / S;
        const dx = (xL - ecxL) / rxL;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1.0) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        const tok = shader(dx, dy, xL, yL);
        if (!tok) continue;
        const z = zBase + nz * 0.5;
        if (z >= g.zbuf[py][px]) {
          g.zbuf[py][px] = z;
          g.tok[py][px] = tok;
          g.part[py][px] = tag;
          g.mat[py][px] = matId;
        }
      }
    }
  };

  const fillLimb = (
    x0L: number,
    y0L: number,
    r0L: number,
    x1L: number,
    y1L: number,
    r1L: number,
    tag: PartTag,
    zBase: number,
    shader: (dx: number, t: number, xL: number, yL: number) => string | null,
    matId = MAT_SKIN
  ) => {
    const maxRL = Math.max(r0L, r1L);
    const minX = Math.max(1, Math.floor((Math.min(x0L, x1L) - maxRL - 0.5) * S));
    const maxX = Math.min(res - 2, Math.ceil((Math.max(x0L, x1L) + maxRL + 0.5) * S));
    const minY = Math.max(1, Math.floor((Math.min(y0L, y1L) - maxRL - 0.5) * S));
    const maxY = Math.min(res - 2, Math.ceil((Math.max(y0L, y1L) + maxRL + 0.5) * S));
    const vx = x1L - x0L;
    const vy = y1L - y0L;
    const vLen2 = vx * vx + vy * vy || 1;
    for (let py = minY; py <= maxY; py++) {
      const yL = py / S;
      for (let px = minX; px <= maxX; px++) {
        const xL = px / S;
        const t = Math.max(0, Math.min(1, ((xL - x0L) * vx + (yL - y0L) * vy) / vLen2));
        const projX0 = x0L + vx * t;
        const projY0 = y0L + vy * t;
        const rad = r0L + (r1L - r0L) * t;
        const dist = Math.hypot(xL - projX0, yL - projY0);
        if (dist > rad) continue;
        const dx = (xL - projX0) / Math.max(0.01, rad);
        const nz = Math.sqrt(Math.max(0, 1 - (dist / rad) * (dist / rad)));
        const tok = shader(dx, t, xL, yL);
        if (!tok) continue;
        const z = zBase + nz * 0.45;
        if (z >= g.zbuf[py][px]) {
          g.zbuf[py][px] = z;
          g.tok[py][px] = tok;
          g.part[py][px] = tag;
          g.mat[py][px] = matId;
        }
      }
    }
  };

  const fillCurveLimb = (
    x0L: number,
    y0L: number,
    r0L: number,
    cxL: number,
    cyL: number,
    x1L: number,
    y1L: number,
    r1L: number,
    tag: PartTag,
    zBase: number,
    shader: (dx: number, t: number, xL: number, yL: number) => string | null,
    matId = MAT_HAIR
  ) => {
    const maxRL = Math.max(r0L, r1L);
    const minX = Math.max(1, Math.floor((Math.min(x0L, cxL, x1L) - maxRL - 0.5) * S));
    const maxX = Math.min(res - 2, Math.ceil((Math.max(x0L, cxL, x1L) + maxRL + 0.5) * S));
    const minY = Math.max(1, Math.floor((Math.min(y0L, cyL, y1L) - maxRL - 0.5) * S));
    const maxY = Math.min(res - 2, Math.ceil((Math.max(y0L, cyL, y1L) + maxRL + 0.5) * S));
    const steps = 32;
    const pts: { x: number; y: number; t: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      pts.push({
        x: omt * omt * x0L + 2 * omt * t * cxL + t * t * x1L,
        y: omt * omt * y0L + 2 * omt * t * cyL + t * t * y1L,
        t,
      });
    }
    for (let py = minY; py <= maxY; py++) {
      const yL = py / S;
      for (let px = minX; px <= maxX; px++) {
        const xL = px / S;
        let bestDist = 1e9;
        let bestT = 0;
        let bestX = 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const d = Math.hypot(xL - p.x, yL - p.y);
          if (d < bestDist) {
            bestDist = d;
            bestT = p.t;
            bestX = p.x;
          }
        }
        const rad = r0L + (r1L - r0L) * bestT;
        if (bestDist > rad) continue;
        const dx = (xL - bestX) / Math.max(0.01, rad);
        const nz = Math.sqrt(Math.max(0, 1 - (bestDist / rad) * (bestDist / rad)));
        const tok = shader(dx, bestT, xL, yL);
        if (!tok) continue;
        const z = zBase + nz * 0.45;
        if (z >= g.zbuf[py][px]) {
          g.zbuf[py][px] = z;
          g.tok[py][px] = tok;
          g.part[py][px] = tag;
          g.mat[py][px] = matId;
        }
      }
    }
  };

  const plotNativePx = (px: number, py: number, tok: string, tag: PartTag, z: number, matId = MAT_FACE) => {
    const ix = Math.round(px);
    const iy = Math.round(py);
    if (ix < 1 || ix >= res - 1 || iy < 1 || iy >= res - 1) return;
    if (z >= g.zbuf[iy][ix]) {
      g.zbuf[iy][ix] = z;
      g.tok[iy][ix] = tok;
      g.part[iy][ix] = tag;
      g.mat[iy][ix] = matId;
    }
  };

  const skinCel = (dx: number, bonus = 0) => pickSkinCel(0.56 - dx * 0.22 + bonus);

  // =========================================================================
  // 1. ORTHOGRAPHIC ANIME LEGS, KNEE/CALF SCULPT & ANKLES (female: 59.5..107.0, male: 61..107.5)
  // =========================================================================
  const paintLegs = () => {
    const drawFrontOrDiagLeg = (isLeft: boolean, tag: PartTag, zBase: number, dim: number) => {
      const sign = isLeft ? -1 : 1;
      const sx = wScale * (isFemale ? 1.0 : 0.98);
      const diagShiftX = isDiag
        ? isFemale
          ? isLeft
            ? -0.95
            : 1.45
          : isLeft
          ? 0.2
          : -0.6
        : 0;
      const diagScaleW = isDiag ? (isFemale ? (isLeft ? 0.88 : 0.78) : isLeft ? 0.86 : 0.74) : 1.0;
      const diagYOff = isDiag && !isLeft ? -1.1 : 0;

      // Athletic sculpted anime heroine legs (`preview_6d9a128a.png` + `image_95fc926f.png`: A-stance separation, shapely thighs, crisp knees & ankles, dainty toes)
      const fOuterCurve: readonly [number, number][] = isFemale
        ? [
            [59.5, 9.6],
            [64.2, 9.7],
            [71.0, 8.6],
            [78.0, 6.8],
            [82.6, 5.9], // sculpted outer knee
            [89.5, 6.7], // curved feminine calf
            [97.0, 4.9],
            [102.2, 4.2], // dainty ankle
            [105.4, 5.5], // sculpted forefoot & toes
            [106.8, 5.3],
          ]
        : [
            [61.0, 9.6],
            [67.0, 10.2],
            [75.0, 9.6],
            [83.0, 8.0],
            [91.0, 8.8],
            [99.0, 6.6],
            [103.5, 5.6],
            [106.5, 7.0],
            [107.5, 6.8],
          ];

      const fInnerCurve: readonly [number, number][] = isFemale
        ? [
            [59.5, 0.0],
            [62.2, 0.40],
            [66.2, 1.40], // clean inner thigh gap (`preview_6d9a128a.png` + `image_95fc926f.png`)
            [74.2, 2.25],
            [82.4, 2.75],
            [89.5, 2.55],
            [98.0, 2.75],
            [102.4, 2.60],
            [106.8, 2.15],
          ]
        : [
            [61.0, 0.0],
            [64.0, 0.6],
            [69.0, 2.0],
            [77.0, 2.7],
            [84.5, 3.2],
            [91.0, 2.9],
            [102.5, 3.5],
            [107.5, 3.4],
          ];

      const startY = isFemale ? 59.5 : 61.5;
      fillScanlineShape(
        startY,
        107.0 + diagYOff,
        tag,
        zBase,
        (yL) => {
          const sy = Math.min(106.8, yL - diagYOff);
          const outD = sampleCurve(fOuterCurve, sy) * sx * diagScaleW;
          const inD = sampleCurve(fInnerCurve, sy) * sx * (isDiag ? (isFemale ? 0.45 : 0.72) : 1.0);
          if (isFemale && isDiag) {
            const halfW = (outD - inD) * 0.5;
            const sway = sy > 83 ? (isLeft ? 0.18 : 0.95) : 0;
            const mid = cx + diagShiftX + (isLeft ? -halfW * 0.55 : halfW * 0.25) + sway;
            return { l: mid - halfW, r: mid + halfW };
          }
          if (isLeft) return { l: cx - outD + diagShiftX, r: cx - inD + diagShiftX };
          return { l: cx + inD + diagShiftX, r: cx + outD + diagShiftX };
        },
        (_xn, yL, dx) => {
          const sy = yL - diagYOff;
          if (isFemale && !isBack) {
            // Bare feet / dainty toe sculpting (`preview_6d9a128a.png`)
            if (sy >= 104.8) {
              if (sy >= 106.0) {
                const toeSplit = Math.abs(dx - sign * 0.35) < 0.10 || Math.abs(dx + sign * 0.25) < 0.09;
                return toeSplit ? 'y' : 'z';
              }
              return skinCel(dx, dim + 0.16);
            }
            // Ankle bone highlight
            if (sy >= 101.6 && sy <= 103.2 && Math.abs(dx + sign * 0.55) < 0.22) {
              return skinCel(dx, dim + 0.24);
            }
            // Distinct kneecap highlight + under-knee crease (`preview_6d9a128a.png`)
            if (sy >= 80.2 && sy <= 84.6) {
              if (Math.abs(sy - 83.6) < 0.40 && Math.abs(dx) < 0.38) return 'z';
              if (Math.abs(dx + sign * 0.05) < 0.34 && sy >= 80.6 && sy < 82.8) return skinCel(dx, dim + 0.32);
            }
            // Quad & vastus medialis + shin ridge specular highlights (`preview_6d9a128a.png`)
            const thighSpec = sy >= 64.5 && sy <= 78.5 && Math.abs(dx + sign * 0.12) < 0.32 ? 0.28 : 0;
            const innerQuad = sy >= 68.5 && sy <= 77.5 && (isLeft ? dx > 0.22 && dx < 0.54 : dx < -0.22 && dx > -0.54) ? 0.18 : 0;
            const shinSpec = sy >= 86.0 && sy <= 98.5 && Math.abs(dx + sign * 0.08) < 0.26 ? 0.26 : 0;
            const innerShade = (isLeft ? dx > 0.62 : dx < -0.62) ? -0.22 : 0;
            const upperShadow = sy < 63.4 ? -0.18 * (1 - (sy - 59.5) / 3.9) : 0;
            return skinCel(dx, dim + thighSpec + innerQuad + shinSpec + innerShade + upperShadow);
          }
          if (sy >= 80.8 && sy <= 84.8) {
            if (Math.abs(sy - 83.8) < 0.42 && Math.abs(dx) < 0.26) return 'z';
            if (Math.abs(dx + sign * 0.08) < 0.24 && sy < 83.2) return skinCel(dx, dim + 0.22);
          }
          const thighSpec = sy >= 64 && sy <= 79 && Math.abs(dx + sign * 0.14) < 0.26 ? 0.22 : 0;
          const shinSpec = sy >= 86 && sy <= 98 && Math.abs(dx + sign * 0.10) < 0.22 ? 0.22 : 0;
          const innerShade = (isLeft ? dx > 0.55 : dx < -0.55) ? -0.20 : 0;
          const upperShadow = isFemale && sy < 63.4 ? -0.16 * (1 - (sy - 59.5) / 3.9) : 0;
          if (sy >= 105.8) return 'z';
          return skinCel(dx, dim + thighSpec + shinSpec + innerShade + upperShadow);
        },
        MAT_SKIN
      );
    };

    const drawSideLeg = (stepOffX: number, yOff: number, tag: PartTag, zBase: number, dim: number) => {
      // Authentic S-curve anime orthographic profile (`image_95fc926f.png` 2nd figure)
      const backCurve: readonly [number, number][] = [
        [59.5, -5.8],
        [66.0, -6.0],
        [75.0, -4.0],
        [82.5, -2.0],
        [86.0, -2.1],
        [92.0, -3.9], // shapely feminine calf behind
        [99.5, -1.9],
        [104.2, -1.5],
        [106.8, -1.7],
      ];
      const frontCurve: readonly [number, number][] = [
        [59.5, 4.2],
        [67.5, 4.6],
        [77.0, 3.3],
        [83.2, 2.7], // slight knee contour forward
        [91.0, 1.4],
        [99.8, 0.7],
        [104.2, 3.0],
        [106.8, 4.6],
      ];
      fillScanlineShape(
        59.5,
        106.8 + yOff,
        tag,
        zBase,
        (yL) => {
          const sy = Math.min(106.8, yL - yOff);
          return {
            l: cx + sampleCurve(backCurve, sy) * wScale + stepOffX,
            r: cx + sampleCurve(frontCurve, sy) * wScale + stepOffX,
          };
        },
        (_xn, yL, dx) => {
          const sy = yL - yOff;
          if (sy >= 105.6) return 'z';
          const frontSpec = dx > 0.16 && dx < 0.50 && sy < 100 ? 0.24 : 0;
          const backShadow = dx < -0.55 ? -0.22 : 0;
          return skinCel(-dx, dim + frontSpec + backShadow);
        },
        MAT_SKIN
      );
    };

    if (isSide) {
      drawSideLeg(1.2, -0.8, 'B', 9.0, -0.24);
      drawSideLeg(-0.4, 0.0, 'A', 11.4, 0.04);
    } else if (isDiag) {
      if (dir === 'SE') {
        drawFrontOrDiagLeg(false, 'B', 9.2, -0.22);
        drawFrontOrDiagLeg(true, 'A', 11.2, 0.04);
      } else {
        drawFrontOrDiagLeg(true, 'A', 9.2, -0.22);
        drawFrontOrDiagLeg(false, 'B', 11.2, 0.02);
      }
    } else {
      drawFrontOrDiagLeg(true, 'A', 10.5, 0.02);
      drawFrontOrDiagLeg(false, 'B', 10.5, -0.02);
    }
  };

  paintLegs();

  // =========================================================================
  // 2. ORTHOGRAPHIC ANIME NECK, SLOPED SHOULDERS, BUST & HIPS (`preview_6d9a128a.png` + `image_95fc926f.png`)
  // =========================================================================
  const fHalfW: readonly [number, number][] = isFemale
    ? [
        [26.2, 1.9],  // slender natural anime neck (shortened to crisp 1:6 proportion)
        [29.2, 2.05], // base of neck into collarbone
        [31.8, 6.4],  // graceful trapezius slope
        [33.4, 8.4],  // athletic shoulder width
        [37.2, 7.6],
        [40.8, 8.1],  // shapely bust contour
        [46.0, 5.4],
        [50.0, 4.6],  // toned hourglass waist
        [55.4, 7.6],
        [59.5, 9.5],  // balanced flared pelvis
        [63.2, 9.4],
      ]
    : [
        [31.0, 3.2],
        [35.5, 3.8],
        [38.0, 10.2],
        [41.0, 12.4],
        [47.5, 11.2],
        [55.0, 8.0],
        [61.0, 9.5],
        [64.5, 10.2],
      ];

  const paintTorso = () => {
    const diagBackShift: readonly [number, number][] = isFemale
      ? [
          [26.2, -1.75], [29.2, -1.85], [33.2, -6.5], [40.8, -5.6], [50.0, -4.0], [59.5, -7.9], [63.2, -8.0],
        ]
      : [
          [31, -1.9], [37, -5.6], [44, -6.2], [54, -4.3], [63, -8.8], [65.5, -9.0],
        ];
    const diagFrontShift: readonly [number, number][] = isFemale
      ? [
          [26.2, 1.75], [29.2, 1.85], [33.2, 4.7], [37.2, 6.2], [40.8, 7.9], [44.6, 5.4], [50.0, 3.6], [59.5, 6.3], [63.2, 6.2],
        ]
      : [
          [31, 2.2], [37, 5.8], [44, 8.0], [54, 4.7], [63, 7.2], [65.5, 7.0],
        ];
    const sideBackCurve: readonly [number, number][] = isFemale
      ? [
          [26.2, -1.7],
          [29.2, -1.8],
          [32.8, -2.5],
          [36.0, -4.0],
          [43.0, -3.4],
          [50.0, -2.2], // graceful curved lower back
          [59.2, -5.9],
          [63.2, -6.1],
        ]
      : [
          [31, -1.8],
          [35.2, -2.0],
          [39.5, -4.2],
          [47.0, -3.5],
          [53.8, -2.4],
          [61.8, -6.0],
          [64.8, -6.2],
        ];
    const sideFrontCurve: readonly [number, number][] = isFemale
      ? [
          [26.2, 1.65],
          [29.2, 1.8],
          [32.8, 2.2],
          [36.2, 4.2],
          [41.0, 7.5], // clean anime bust profile (`image_95fc926f.png`)
          [44.4, 6.2],
          [47.4, 3.1],
          [51.4, 2.5],
          [59.5, 4.1],
          [63.2, 4.3],
        ]
      : [
          [31, 3.0],
          [36.0, 3.5],
          [40.0, 6.4],
          [47.5, 6.0],
          [55.0, 4.2],
          [62.0, 5.0],
          [65.5, 4.9],
        ];

    fillScanlineShape(
      isFemale ? 26.2 : 31.0,
      isFemale ? 63.2 : 64.8,
      'T',
      12.5,
      (yL) => {
        if (isSide) {
          return { l: cx + sampleCurve(sideBackCurve, yL) * wScale, r: cx + sampleCurve(sideFrontCurve, yL) * wScale };
        }
        if (isDiag) {
          const fScale = isFemale ? 1.0 : 1.06;
          const backL = sampleCurve(diagBackShift, yL) * wScale * fScale;
          const frontR = sampleCurve(diagFrontShift, yL) * wScale * fScale;
          return dir === 'NE' ? { l: cx - frontR * 0.85, r: cx - backL * 0.95 } : { l: cx + backL, r: cx + frontR };
        }
        const hw = sampleCurve(fHalfW, yL) * wScale;
        return { l: cx - hw, r: cx + hw };
      },
      (xL, yL, dx) => {
        let bonus = 0;

        if (yL < (isFemale ? 27.6 : 32.6)) return 'y'; // warm neck cast shadow under chin

        if (!isBack && !isSide) {
          const torCx = isDiag ? projX(0, 2.2) : cx;
          const adx = Math.abs(xL - torCx);

          if (isFemale) {
            // Crisp sternal notch + sculpted clavicle highlights (`preview_6d9a128a.png`)
            if (Math.hypot(xL - torCx, yL - 31.2) < 0.72) return 'z';
            const collarY = 31.2 + Math.min(0.95, adx * 0.16);
            if (adx >= 1.0 && adx <= 5.4) {
              if (Math.abs(yL - collarY) < 0.42) bonus += 0.28;
              else if (Math.abs(yL - (collarY + 0.68)) < 0.36) return 'z';
            }
            if (yL >= 31.4 && yL <= 34.4 && adx > 5.4 && adx < 7.6) bonus += 0.24;

            // Detailed bust contours (`preview_6d9a128a.png`): upper fullness highlight, sternum shadow, under-bust crescent, & subtle apex mark when bare
            const cupPositions = isDiag
              ? [projX(-3.0 * wScale, 2.8), projX(3.0 * wScale, 2.8)]
              : [cx - 3.05 * wScale, cx + 3.05 * wScale];
            for (let ci = 0; ci < 2; ci++) {
              const bx = cupPositions[ci];
              const dxb = (xL - bx) / (3.0 * wScale);
              const dyb = (yL - 40.2) / 3.2;
              const dist = Math.hypot(dxb * 0.90, dyb);
              if (dyb > 0.60 && dyb < 0.98 && Math.abs(dxb) < 0.68) {
                if (dist > 0.84 && dist < 0.96 && dyb > 0.70) return 'z';
                if (dist > 0.66 && dist <= 0.84) bonus -= 0.18;
              }
              if (dyb >= -0.45 && dyb <= 0.25 && dist < 0.65) bonus += 0.22;
              if (armorVis === 'bare' && Math.hypot(xL - bx, yL - 40.8) < 0.42) return 'z';
            }
            if (yL >= 38.6 && yL <= 42.6 && adx < 0.42) return 'z';

            // Ribcage under-shadow, toned abdominal center highlight, crisp navel & iliac V-lines (`preview_6d9a128a.png`)
            if (yL >= 44.2 && yL <= 46.8 && adx > 0.6 && adx < 4.2) bonus -= 0.10;
            if (yL >= 46.0 && yL <= 55.2 && adx < 1.25) bonus += 0.18;
            if (yL >= 46.5 && yL <= 53.5 && Math.abs(adx - 2.3) < 0.42) bonus -= 0.12;
            if (Math.hypot(xL - (isDiag ? projX(0, 2.4) : cx), yL - 53.2) < 0.48) return 'y';
            if (yL >= 57.6 && yL <= 62.6) {
              const vX = Math.max(0.45, 4.4 - (yL - 57.6) * 0.82);
              if (Math.abs(adx - vX) < 0.34) return yL > 61.2 ? 'z' : skinCel(dx, bonus - 0.14);
              if (yL > 59.5 && adx < vX - 0.4) bonus -= 0.14;
            }
          } else {
            const collarBase = 37.2;
            const collarY = collarBase + Math.min(1.1, adx * 0.22);
            if (adx >= 1.1 && adx <= 4.8 && Math.abs(yL - collarY) < 0.34) return 'z';
            if (yL >= 40.5 && yL <= 47.2) {
              const pecBot = 46.8 - Math.max(0, adx - 4.8) * 0.42;
              if (Math.abs(yL - pecBot) < 0.6 && adx > 0.8 && adx < 8.0) return 'q';
              if (yL < 44.5 && adx > 1.2 && adx < 6.8) bonus += 0.22;
            }
            if (adx < 0.55 && yL >= 41.0 && yL <= 57.0) bonus -= 0.18;
            if (yL >= 59.5 && yL <= 65.2) {
              const briefEdge = Math.max(0.5, 7.8 - (yL - 59.5) * 1.0);
              if (Math.abs(adx - briefEdge) < 0.55) return yL > 62.5 ? 'q' : skinCel(dx, bonus - 0.18);
            }
          }
        } else if (isBack) {
          const spineX = cx + (isDiag ? -1.6 : 0);
          const gOff = Math.abs(xL - spineX);
          if (Math.abs(xL - spineX) < 0.42 && yL >= (isFemale ? 31.8 : 38.0) && yL <= 55.6) bonus -= 0.16;
          if (isFemale && yL >= 33.8 && yL <= 39.2 && gOff >= 2.2 && gOff <= 4.4) bonus += 0.18;
          if (isFemale && Math.hypot(gOff - 1.5, yL - 56.4) < 0.42) return 'z';
          if (yL >= (isFemale ? 57.4 : 59.2) && yL <= 64.8) {
            if (isFemale) {
              const curveY = 61.6 + Math.pow(Math.max(0, gOff - 2.0) / 3.0, 2) * 1.05;
              if (gOff > 1.0 && gOff < 4.8 && Math.abs(yL - curveY) < 0.38) return 'z';
              if (gOff < 0.40 && yL >= 58.6 && yL <= 61.8) return 'z';
              if (gOff > 1.3 && gOff < 5.5 && yL < 61.0) bonus += 0.22;
            } else {
              if (yL >= 64.0 && gOff > 0.9 && gOff < 8.0) return 'z';
              if (gOff < 0.62 && yL >= 60.5) return 'y';
              if (gOff > 1.2 && gOff < 7.0 && yL < 63.5) bonus += 0.20;
            }
          }
        } else if (isSide) {
          if (isFemale) {
            if (yL >= 43.0 && yL <= 44.2 && xL >= cx + 2.4) return 'z';
            if (armorVis === 'bare' && Math.hypot(xL - (cx + 7.0), yL - 41.2) < 0.40) return 'z';
            if (yL >= 39.0 && yL <= 42.0 && dx > 0.25) bonus += 0.18;
          }
          if (yL >= 55 && yL <= 62.5 && dx < -0.35) bonus += 0.18;
        }

        return skinCel(dx, bonus);
      },
      MAT_SKIN
    );
  };

  paintTorso();

  // =========================================================================
  // 3. POISED CURVED-ELBOW ARMS & DAINTY ANIME HANDS
  // =========================================================================
  let handRX = cx - 12;
  let handRY = 62;
  let handLX = cx + 12;
  let handLY = 62;

  const drawArm = (side: -1 | 1, tag: PartTag, zBase: number, dim: number) => {
    const shR = (isFemale ? 1.52 : 2.9) * wScale;
    const elbR = (isFemale ? 1.15 : 2.3) * wScale;
    const wriR = (isFemale ? 0.84 : 1.8) * wScale;

    let sx: number, sy: number, ex: number, ey: number, wx: number, wy: number;
    if (isSide) {
      sx = cx - (isFemale ? 0.8 : 0.6);
      sy = isFemale ? 33.8 : 38.8;
      ex = cx - (isFemale ? 2.0 : 1.5);
      ey = isFemale ? 46.2 : 50.4;
      wx = cx + (isFemale ? 0.5 : 1.1);
      wy = isFemale ? 58.2 : 61.8;
    } else if (isDiag) {
      if (dir === 'SE') {
        if (side === -1) {
          sx = cx - (isFemale ? 6.9 : 7.1) * wScale;
          sy = isFemale ? 33.8 : 38.6;
          ex = cx - (isFemale ? 9.8 : 10.6) * wScale;
          ey = isFemale ? 46.2 : 50.2;
          wx = cx - (isFemale ? 10.5 : 11.4) * wScale;
          wy = isFemale ? 58.2 : 61.8;
        } else {
          sx = cx + (isFemale ? 4.4 : 4.4) * wScale;
          sy = isFemale ? 33.8 : 38.8;
          ex = cx + (isFemale ? 6.5 : 6.8) * wScale;
          ey = isFemale ? 46.0 : 50.0;
          wx = cx + (isFemale ? 7.5 : 7.6) * wScale;
          wy = isFemale ? 57.8 : 61.2;
        }
      } else {
        if (side === -1) {
          sx = cx - (isFemale ? 4.4 : 4.4) * wScale;
          sy = isFemale ? 33.8 : 38.8;
          ex = cx - (isFemale ? 6.5 : 6.8) * wScale;
          ey = isFemale ? 46.0 : 50.0;
          wx = cx - (isFemale ? 7.5 : 7.6) * wScale;
          wy = isFemale ? 57.8 : 61.2;
        } else {
          sx = cx + (isFemale ? 6.9 : 7.1) * wScale;
          sy = isFemale ? 33.8 : 38.6;
          ex = cx + (isFemale ? 9.8 : 10.6) * wScale;
          ey = isFemale ? 46.2 : 50.2;
          wx = cx + (isFemale ? 10.5 : 11.4) * wScale;
          wy = isFemale ? 58.2 : 61.8;
        }
      }
    } else {
      const shOut = (isFemale ? 8.2 : 11.8) * wScale;
      const elbOut = (isFemale ? 10.5 : 15.8) * wScale;
      const wriOut = (isFemale ? 11.9 : 15.6) * wScale;
      sx = cx + side * shOut;
      sy = isFemale ? 33.8 : 38.6;
      ex = cx + side * elbOut;
      ey = isFemale ? 46.2 : 50.2;
      wx = cx + side * wriOut;
      wy = isFemale ? 58.0 : 61.5;
    }

    if (tag === 'R') {
      handRX = wx;
      handRY = wy + 2.2;
    } else {
      handLX = wx;
      handLY = wy + 2.2;
    }

    fillLimb(sx, sy, shR, ex, ey, elbR, tag, zBase, (dx, t) =>
      skinCel(dx, dim + (t < 0.35 ? 0.24 : 0.08)), MAT_SKIN
    );
    fillLimb(ex, ey, elbR, wx, wy, wriR, tag, zBase + 0.15, (dx, t) =>
      skinCel(dx, dim + (t < 0.3 ? 0.18 : 0.04)), MAT_SKIN
    );

    const outDir = isSide ? 1 : side;
    fillEllipse(wx + outDir * 0.1, wy + 0.85, (isFemale ? 0.96 : 1.45) * wScale, isFemale ? 1.15 : 1.65, tag, zBase + 0.3, (dx, dy) =>
      skinCel(dx, dim - (dy > 0.4 ? 0.1 : 0)), MAT_SKIN
    );
    fillLimb(wx - outDir * 0.32, wy + 0.65, 0.30, wx - outDir * 1.18, wy + 2.05, 0.16, tag, zBase + 0.38, (dx) =>
      skinCel(dx, dim + 0.08), MAT_SKIN
    );
    for (const [fxOff, fyLen] of [
      [-outDir * 0.24, isFemale ? 2.42 : 2.7],
      [outDir * 0.36, isFemale ? 2.65 : 2.9],
      [outDir * 0.96, isFemale ? 2.18 : 2.3],
    ]) {
      fillLimb(wx + fxOff * 0.35, wy + 1.15, 0.25, wx + fxOff, wy + 1.15 + fyLen, 0.14, tag, zBase + 0.35, (dx) =>
        skinCel(dx, dim - 0.02), MAT_SKIN
      );
    }
  };

  if (isSide) {
    drawArm(1, 'R', 16.0, 0.04);
    handLX = handRX;
    handLY = handRY;
  } else {
    drawArm(-1, 'R', dir === 'NE' ? 9.5 : 15.0, 0.04);
    drawArm(1, 'L', dir === 'SE' ? 9.5 : 15.0, -0.06);
  }

  // =========================================================================
  // 4. ORTHOGRAPHIC ANIME HEAD & CRISP CLOSE-SET LUMINOUS EYES (female: 10.2..26.6)
  // =========================================================================
  const headCx = cx + (isSide ? -0.2 : dir === 'SE' ? 0.1 : dir === 'NE' ? -0.1 : 0);

  const paintHead = () => {
    const craniumW = isFemale ? (isSide ? 5.6 : isDiag ? 6.3 : 6.7) : isSide ? 8.0 : 9.2;
    fillScanlineShape(
      isFemale ? 10.2 : 12.0,
      isFemale ? 26.6 : 31.2,
      'H',
      20.0,
      (yL) => {
        if (isFemale) {
          if (isSide && yL >= 19.2) {
            // Crisp dainty feminine anime profile (`image_95fc926f.png` 2nd figure): smooth cheek, small upturned nose, soft lips & round chin
            const backJaw =
              yL < 23.4
                ? -craniumW + (yL - 19.2) * 0.44
                : -craniumW + 1.85 + (yL - 23.4) * 1.12;
            let frontProf = 4.75;
            if (yL < 20.6) frontProf = 4.75 - ((yL - 19.2) / 1.4) * 0.30;
            else if (yL < 22.1) frontProf = 4.45 + ((yL - 20.6) / 1.5) * 1.30; // petite anime nose tip (5.75)
            else if (yL < 23.3) frontProf = 5.75 - ((yL - 22.1) / 1.2) * 1.05;
            else if (yL < 24.4) frontProf = 4.70 + ((yL - 23.3) / 1.1) * 0.30; // soft lips
            else if (yL < 25.5) frontProf = 5.00 - ((yL - 24.4) / 1.1) * 0.40;
            else frontProf = 4.60 - ((yL - 25.5) / 1.1) * 1.40; // delicate feminine chin
            return { l: headCx + backJaw, r: headCx + frontProf };
          }
          if (yL < 19.2) {
            const dy = (yL - 18.8) / 8.6;
            const hw = craniumW * Math.sqrt(Math.max(0.10, 1 - Math.min(0.90, dy * dy)));
            return {
              l: headCx - (dir === 'NE' ? hw * 0.80 : hw),
              r: headCx + (dir === 'SE' ? hw * 0.86 : hw),
            };
          }
          const t = (yL - 19.2) / 7.4;
          const cheekCurve = t < 0.42 ? Math.pow(t / 0.42, 1.45) * 0.14 : 0.14 + Math.pow((t - 0.42) / 0.58, 1.12) * 0.62;
          if (dir === 'SE') {
            const lSide = -craniumW * (1 - Math.pow(t, 1.38) * 0.82);
            const cheekBump = t > 0.12 && t < 0.58 ? Math.sin(((t - 0.12) / 0.46) * Math.PI) * 0.34 : 0;
            const rSide = craniumW * 0.84 * (1 - Math.pow(t, 1.38) * 0.72) + cheekBump;
            return { l: headCx + lSide, r: headCx + rSide };
          }
          if (dir === 'NE') {
            const lSide = -craniumW * 0.82 * (1 - Math.pow(t, 1.25) * 0.72);
            const rSide = craniumW * (1 - Math.pow(t, 1.38) * 0.82);
            return { l: headCx + lSide, r: headCx + rSide };
          }
          const hw = Math.max(1.8, craniumW * (1 - cheekCurve));
          return { l: headCx - hw, r: headCx + hw };
        }

        // Male head intact
        if (yL < 22.0) {
          const dy = (yL - 18.8) / 7.8;
          const hw = craniumW * Math.sqrt(Math.max(0.10, 1 - Math.min(0.90, dy * dy)));
          return {
            l: headCx - (dir === 'NE' ? hw * 0.80 : hw),
            r: headCx + (dir === 'SE' ? hw * 0.80 : hw),
          };
        }
        const t = (yL - 22.0) / 9.2;
        const jawTaper = Math.pow(t, 1.45) * 0.80;
        const lSide = isSide
          ? -craniumW * (1 - jawTaper * 0.82)
          : dir === 'SE'
          ? -craniumW * (1 - jawTaper * 0.85)
          : dir === 'NE'
          ? -craniumW * (1 - jawTaper * 0.96)
          : -craniumW * (1 - jawTaper);
        const rSide = isSide
          ? craniumW * (1 - jawTaper * 0.54) + (yL >= 25.0 && yL <= 27.6 ? 1.4 : 0)
          : dir === 'SE'
          ? craniumW * (1 - jawTaper * 0.98)
          : dir === 'NE'
          ? craniumW * (1 - jawTaper * 0.78) + (yL >= 25.0 && yL <= 27.4 ? 0.7 : 0)
          : craniumW * (1 - jawTaper);
        return { l: headCx + lSide, r: headCx + rSide };
      },
      (_xn, yL, dx) => {
        if (isBack) return skinCel(dx, -0.14);
        if (isFemale && yL >= 22.4 && yL <= 23.1) {
          if (dir === 'S' && Math.abs(dx) >= 0.48 && Math.abs(dx) <= 0.68) return ']';
          if (dir === 'SE' && dx >= -0.34 && dx <= -0.14) return ']';
          if (isSide && dx >= 0.14 && dx <= 0.36) return ']';
        }
        if (yL < (isFemale ? 17.5 : 19.6)) return skinCel(dx * 0.45, -0.04);
        if (yL >= (isFemale ? 25.9 : 30.1)) return 'z';
        return skinCel(dx * 0.34, 0.24);
      },
      MAT_SKIN
    );

    if (!isBack) {
      if (isSide) {
        fillEllipse(headCx - (isFemale ? 1.1 : 1.5), isFemale ? 21.4 : 24.4, isFemale ? 0.85 : 1.15, isFemale ? 1.35 : 1.75, 'H', 20.8, (dx) => skinCel(dx, -0.06), MAT_SKIN);
      } else if (isDiag) {
        fillEllipse(headCx - (isFemale ? 6.2 : 8.2), isFemale ? 21.5 : 24.6, isFemale ? 0.85 : 1.15, isFemale ? 1.4 : 1.75, 'H', 20.6, (dx) => skinCel(dx, -0.06), MAT_SKIN);
      } else {
        for (const s of [-1, 1] as const) {
          fillEllipse(headCx + s * (isFemale ? 6.4 : 8.4), isFemale ? 21.5 : 24.6, isFemale ? 0.75 : 1.0, isFemale ? 1.4 : 1.7, 'H', 19.6, (dx) => skinCel(dx, -0.08), MAT_SKIN);
        }
      }
    } else if (dir === 'NE') {
      fillEllipse(headCx + (isFemale ? 6.2 : 8.2), isFemale ? 21.5 : 24.6, isFemale ? 0.8 : 1.05, isFemale ? 1.4 : 1.7, 'H', 20.8, (dx) => skinCel(dx, -0.1), MAT_SKIN);
    }
  };

  paintHead();

  let eyeYNorm = -1;
  if (!isBack) {
    eyeYNorm = isFemale ? 20.2 : 23.4;
    const stampNativeEye = (pxStart: number, pyStart: number, rows: string[]) => {
      for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < rows[r].length; c++) {
          const ch = rows[r][c];
          if (ch === '.') continue;
          plotNativePx(pxStart + c, pyStart + r, ch, 'H', 23.85, MAT_FACE);
        }
      }
    };

    // High-definition 224x224 anime jewel eyes (`image_95fc926f.png` — curved upper lash sweep, clean sclera, vivid jewel iris + dual specular glare, clean nose bridge separation!)
    const hdEyeLeftFemale = [
      '...kkkkk.',
      '.k#####k.',
      '.#IIEEiiI',
      '..IIEiiiE',
      '..IIEiiE[',
      '...IE[[EI',
      '...s[[[I.',
    ];
    const hdEyeRightFemale = [
      '.kkkkk...',
      '.k#####k.',
      'IiiEEII#.',
      'EiiiEII..',
      '[EiiEII..',
      'IE[[EI...',
      '.I[[[s...',
    ];
    const hdEyeFarFemale = [
      '.kkkk.',
      '#####k',
      'kEiiII',
      'kEiiIE',
      'kE[[E[',
      '.[[[I.',
    ];
    const hdEyeSideFemale = [
      '.kkk.',
      'k###.',
      'IEEi#',
      'IiiE#',
      'I[[E.',
      '.[[I.',
    ];
    const hdEyeMaleLeft = [
      'kkkkkkk.',
      '#iEEEE#.',
      'I#EiiEE.',
      'I#[ii[[.',
      '.zzzzz..',
    ];
    const hdEyeMaleRight = [
      '.kkkkkkk',
      '.#EEEEi#',
      '.EEiiE#I',
      '.[[ii[#I',
      '..zzzzz.',
    ];

    const hPx = Math.round(headCx * S);
    if (isFemale) {
      const eyNative = Math.round(18.6 * S);
      const browNative = eyNative - 3;

      if (dir === 'S') {
        for (let i = 0; i < 6; i++) {
          const arch = i === 0 ? 1 : 0;
          plotNativePx(hPx - Math.round(5.7 * S) + i, browNative + arch, '6', 'H', 23.7, MAT_FACE);
          plotNativePx(hPx + Math.round(5.7 * S) - i, browNative + arch, '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx - Math.round(5.8 * S), eyNative, hdEyeLeftFemale);
        stampNativeEye(hPx + Math.round(1.4 * S), eyNative, hdEyeRightFemale);
        plotNativePx(hPx, Math.round(22.9 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx - 1, Math.round(24.6 * S), ']', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx, Math.round(24.6 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + 1, Math.round(24.6 * S), ']', 'H', 23.6, MAT_FACE);
      } else if (dir === 'SE') {
        for (let i = 0; i < 5; i++) {
          plotNativePx(hPx - Math.round(4.0 * S) + i, browNative + (i === 0 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        for (let i = 0; i < 4; i++) {
          plotNativePx(hPx + Math.round(1.6 * S) + i, browNative + (i === 3 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx - Math.round(4.1 * S), eyNative, hdEyeLeftFemale);
        stampNativeEye(hPx + Math.round(1.65 * S), eyNative, hdEyeFarFemale);
        plotNativePx(hPx + Math.round(1.0 * S), Math.round(22.8 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(0.45 * S), Math.round(24.5 * S), ']', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(1.0 * S), Math.round(24.5 * S), 'z', 'H', 23.6, MAT_FACE);
      } else if (dir === 'E') {
        for (let i = 0; i < 4; i++) {
          plotNativePx(hPx + Math.round(1.8 * S) + i, browNative + (i === 3 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx + Math.round(1.5 * S), eyNative, hdEyeSideFemale);
        plotNativePx(hPx + Math.round(3.9 * S), Math.round(24.1 * S), ']', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(4.4 * S), Math.round(24.2 * S), 'y', 'H', 23.6, MAT_FACE);
      }
    } else {
      const eyNative = Math.round(20.6 * S);
      const browNative = eyNative - 3;
      if (dir === 'S') {
        for (let i = 0; i < 6; i++) {
          const arch = i === 0 || i === 5 ? 1 : 0;
          plotNativePx(hPx - Math.round(7.0 * S) + i, browNative + arch, '6', 'H', 23.7, MAT_FACE);
          plotNativePx(hPx + Math.round(7.0 * S) - i, browNative + arch, '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx - Math.round(7.3 * S), eyNative, hdEyeMaleLeft);
        stampNativeEye(hPx + Math.round(2.3 * S), eyNative, hdEyeMaleRight);
        plotNativePx(hPx, Math.round(26.1 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx - 1, Math.round(29.0 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx, Math.round(29.0 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + 1, Math.round(29.0 * S), 'z', 'H', 23.6, MAT_FACE);
      } else if (dir === 'SE') {
        for (let i = 0; i < 6; i++) {
          plotNativePx(hPx - Math.round(4.0 * S) + i, browNative + (i === 0 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        for (let i = 0; i < 4; i++) {
          plotNativePx(hPx + Math.round(2.1 * S) + i, browNative + (i === 3 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx - Math.round(4.2 * S), eyNative, hdEyeMaleLeft);
        stampNativeEye(hPx + Math.round(2.0 * S), eyNative, hdEyeMaleRight);
        plotNativePx(hPx + Math.round(2.2 * S), Math.round(26.0 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(1.0 * S), Math.round(27.9 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(1.8 * S), Math.round(28.0 * S), 'z', 'H', 23.6, MAT_FACE);
      } else if (dir === 'E') {
        for (let i = 0; i < 4; i++) {
          plotNativePx(hPx + Math.round(2.4 * S) + i, browNative + (i === 3 ? 1 : 0), '6', 'H', 23.7, MAT_FACE);
        }
        stampNativeEye(hPx + Math.round(2.0 * S), eyNative, hdEyeMaleRight);
        plotNativePx(hPx + Math.round(5.6 * S), Math.round(28.0 * S), 'z', 'H', 23.6, MAT_FACE);
        plotNativePx(hPx + Math.round(6.3 * S), Math.round(28.1 * S), 'z', 'H', 23.6, MAT_FACE);
      }
    }
  }

  // =========================================================================
  // 5. ICONIC FANTASY ANIME OUTFITS & ARMOR TIERS (image_4bca6823 / e4e98525 / 1b4dbf05 / dfa16f0b / 6445dc10)
  // =========================================================================
  const paintOutfit = () => {
    function recolorTagRange(
      yMinL: number,
      yMaxL: number,
      tags: PartTag[],
      fn: (xL: number, yL: number, curTok: string, tag: PartTag) => string | null,
      matId?: number
    ) {
      const py0 = Math.max(1, Math.floor(yMinL * S));
      const py1 = Math.min(res - 2, Math.ceil(yMaxL * S));
      for (let py = py0; py <= py1; py++) {
        const yL = py / S;
        for (let px = 1; px < res - 1; px++) {
          const p = g.part[py][px];
          if (!tags.includes(p) || !isBodyTok(g.tok[py][px])) continue;
          const next = fn(px / S, yL, g.tok[py][px], p);
          if (next) {
            g.tok[py][px] = next;
            if (matId !== undefined) g.mat[py][px] = matId;
          }
        }
      }
    }

    const recolorTag = recolorTagRange;

    const showChoker = hasAmulet || (isFemale && (armorVis === 'silk' || armorVis === 'valkyrie'));
    if (showChoker) {
      const chCx = isDiag ? projX(0, 2.0) : cx;
      recolorTag(
        isFemale ? 27.6 : 31.8,
        isFemale ? 29.8 : 34.2,
        ['T'],
        (xL, yL) => {
          if (isFemale && armorVis === 'silk') {
            if (!isBack && !isSide && Math.abs(xL - chCx) < 0.85) return 'J';
            return yL < 28.2 || yL > 29.3 ? 'J' : pickCloakCel(0.66 - (xL - chCx) * 0.05);
          }
          if (!isBack && !isSide && Math.abs(xL - chCx) < 0.85) return 'J';
          return yL < (isFemale ? 28.7 : 32.8) ? 'e' : 't';
        },
        MAT_TRIM
      );
      if (!isBack && !isSide) {
        const pendY = isFemale ? 31.6 : 36.2;
        plotDot(chCx, pendY, 0.92, 'J', 'T', 18.0, MAT_TRIM);
        plotDot(chCx, pendY, 0.50, armorVis === 'silk' ? 'Z' : 'F', 'T', 18.1, MAT_TRIM);
      }
    }

    if (armorVis === 'bare') return;

    if (armorVis === 'cloth' && isFemale) {
      // image_4bca6823.png Shrine/Arcane Dancer + Double-Breasted Navy Corset + Flared Kimono Bell Sleeves
      const cScx = isDiag ? projX(0, 2.0) : cx;
      recolorTag(
        28.2,
        39.6,
        ['T'],
        (xn, yn) => {
          const adx = Math.abs(xn - cScx);
          if (yn <= 31.8) {
            if (yn < 28.9) return 'J';
            if (!isBack && !isSide && adx < 0.8) return 'F';
            return pickNavyCel(0.66 - (xn - cScx) * 0.04);
          }
          if (yn <= 36.6) {
            if (!isBack && !isSide && adx < 2.6) return null;
            return yn > 35.8 ? 'J' : pickNavyCel(0.62 - (xn - cScx) * 0.04);
          }
          if (!isBack && !isSide && adx >= 5.8) return pickNavyCel(0.56 - (xn - cScx) * 0.04);
          return null;
        },
        MAT_TOP
      );
      if (!isBack && !isSide) {
        plotDot(cScx, 31.2, 0.62, 'F', 'T', 18.5, MAT_TRIM);
      }

      // Pleated White Strapless Bustier
      recolorTag(
        36.6,
        43.8,
        ['T'],
        (xn, yn) => {
          if (isBack && yn > 42.4) return null;
          const adx = Math.abs(xn - cScx);
          const topDip = !isBack && !isSide ? 36.7 + Math.max(0, 2.0 - adx) * 0.52 : 36.7;
          if (yn < topDip) return null;
          if (!isBack && !isSide && adx >= 5.8 && yn < 39.6) return pickNavyCel(0.56);
          if (yn <= topDip + 0.52 || yn >= 43.1) return '&';
          const isFoldShadow = Math.abs(adx - 1.9) < 0.32 || Math.abs(adx - 4.4) < 0.32;
          return isFoldShadow ? '&' : pickSilkCel(0.78 - (xn - cScx) * 0.04 - (yn - 39.5) * 0.04);
        },
        MAT_TOP
      );

      // High-Waist Double-Breasted Navy Corset with Crisp White Trim & Clean Gold Clasps
      recolorTag(
        47.6,
        57.2,
        ['T'],
        (xn, yn) => {
          if (yn <= 48.3 || yn >= 56.4) return yn <= 47.9 || yn >= 56.8 ? '&' : '%';
          if (!isBack && !isSide) {
            const adx = Math.abs(xn - cScx);
            if (Math.abs(yn - 50.8) < 0.40 || Math.abs(yn - 53.8) < 0.40) {
              if (adx < 1.8) return adx < 0.62 ? 'F' : 'J';
            }
          }
          return pickNavyCel(0.62 - (xn - cScx) * 0.04);
        },
        MAT_CORSET
      );

      // Draped Split White Tabard Overskirt + Crimson Cords
      recolorTag(
        57.0,
        71.2,
        ['T', 'A', 'B'],
        (xn, yn) => {
          const adx = Math.abs(xn - cScx);
          if (isSide) {
            if (yn <= 67.6) {
              if (Math.abs(xn - (cx + 1.0)) < 0.70 && yn > 59.5) return 'F';
              return yn > 66.8 ? 'J' : pickSilkCel(0.74 - (xn - cx) * 0.04);
            }
            return null;
          }
          if (!isBack && adx <= 2.0 && yn <= 70.8) {
            return yn >= 70.0 ? 'J' : yn >= 69.1 ? '&' : pickSilkCel(0.76 - (xn - cScx) * 0.04);
          }
          const flapBottom = 68.2 - adx * 0.48;
          if (yn <= flapBottom) {
            if (!isBack && Math.abs(adx - 4.6) < 0.42 && yn >= 59.2) return 'F';
            return flapBottom - yn < 0.66 ? 'J' : pickSilkCel(0.74 - (xn - cScx) * 0.04);
          }
          return null;
        },
        MAT_SKIRT
      );
      if (isSide) {
        fillCurveLimb(cx - 4.4, 59.2, 1.15, cx - 6.0, 66.4, cx - 6.8, 72.4, 0.68, 'C', 11.5, (dx, t) =>
          t > 0.84 ? 'F' : pickSilkCel(0.72 - dx * 0.22), MAT_SKIRT
        );
      }

      // Navy Capelet Sleeves + Crimson Knots + Continuous Diagonal White Bell Sleeves + Fingerless Gloves
      recolorTag(32.8, 45.2, ['R', 'L'], (xn, yn) => {
        if (yn >= 34.6 && yn <= 36.4 && Math.abs(xn - cx) < 8.2) return null;
        return pickNavyCel(0.58 - (xn - cx) * 0.03);
      }, MAT_TOP);
      if (!isBack) {
        for (const s of isSide ? [1] : [-1, 1]) {
          const armTag: 'R' | 'L' = s < 0 ? 'R' : 'L';
          const sx = isSide ? cx + 0.0 : cx + s * (8.1 * wScale);
          plotDot(sx, 37.2, 0.62, 'F', armTag, 17.5, MAT_TRIM);
          fillCurveLimb(sx + s * 0.3, 37.8, 0.34, sx + s * 1.0, 41.2, sx + s * 0.7, 44.8, 0.24, armTag, 17.3, () => 'F', MAT_TRIM);
        }
      }
      const paintBellCuff = (armTag: 'R' | 'L', xElb: number, xWrist: number, yElb: number, yWrist: number) => {
        const zCuff = armTag === 'R' ? (dir === 'NE' ? 10.2 : 16.0) : dir === 'SE' ? 10.2 : 16.0;
        fillScanlineShape(
          yElb,
          yWrist,
          armTag,
          zCuff,
          (yL) => {
            const t = (yL - yElb) / Math.max(1, yWrist - yElb);
            const midX = xElb + (xWrist - xElb) * t;
            const flare = 1.38 + Math.pow(t, 1.35) * 1.75;
            return { l: midX - flare, r: midX + flare };
          },
          (_xn, yL, dx) => {
            const t = (yL - yElb) / Math.max(1, yWrist - yElb);
            if (t >= 0.85) return t >= 0.93 ? 'P' : 'J';
            const crease = Math.abs(Math.abs(dx) - 0.45) < 0.14 ? -0.18 : 0;
            return pickSilkCel(0.74 - dx * 0.22 - t * 0.12 + crease);
          },
          MAT_TOP
        );
      };
      if (isSide) {
        paintBellCuff('R', cx - 1.9, handRX, 45.2, 58.2);
      } else {
        const elbRX = dir === 'SE' ? cx - 9.6 * wScale : dir === 'NE' ? cx - 6.4 * wScale : cx - 10.4 * wScale;
        const elbLX = dir === 'SE' ? cx + 6.4 * wScale : dir === 'NE' ? cx + 9.6 * wScale : cx + 10.4 * wScale;
        paintBellCuff('R', elbRX, handRX, 45.2, 58.2);
        paintBellCuff('L', elbLX, handLX, 45.2, 58.2);
      }
      recolorTag(58.0, 61.2, ['R', 'L'], () => 't', MAT_GLOVE);

      // 3-Row Checkered Lace-Top Thigh-High Stocking (`B`) + Crisp Wedge Heels
      recolorTag(
        67.6,
        106.8,
        ['B'],
        (xn, yn) => {
          if (yn < 68.4) return '%';
          if (yn >= 68.4 && yn <= 73.0) {
            const check = (Math.floor(xn / 1.35) + Math.floor(yn / 1.35)) % 2 === 0;
            return check ? '%' : '=';
          }
          if (yn >= 102.4) return yn <= 103.6 ? 'J' : pickNavyCel(0.56 - (xn - cx) * 0.04);
          return pickSilkCel(0.76 - (xn - (cx + 4.2)) * 0.05);
        },
        MAT_STOCKING
      );
      recolorTag(102.4, 106.8, ['A'], (_xn, yn) => (yn > 105.0 ? '=' : yn <= 103.4 ? 'P' : '%'), MAT_BOOT);
    } else if (armorVis === 'silk') {
      if (isFemale) {
        // image_95fc926f.png Jeweled Fantasy Bikini + Halter Straps + Gold Armlet/Bangles + Hip Sash + Twin Thigh Bands!
        const silkScx = isDiag ? projX(0, 2.0) : cx;
        if (!isBack && !isSide) {
          const cupL = isDiag ? projX(-2.9 * wScale, 2.8) : cx - 3.0 * wScale;
          const cupR = isDiag ? projX(2.9 * wScale, 2.8) : cx + 3.0 * wScale;
          fillCurveLimb(silkScx - 1.25, 29.2, 0.34, cupL, 33.0, cupL, 37.2, 0.34, 'T', 17.5, () => 'J', MAT_TRIM);
          fillCurveLimb(silkScx + 1.25, 29.2, 0.34, cupR, 33.0, cupR, 37.2, 0.34, 'T', 17.5, () => 'J', MAT_TRIM);
        }
        recolorTag(
          36.4,
          44.0,
          ['T'],
          (xn, yn) => {
            if (isBack) {
              if (yn >= 39.8 && yn <= 40.7) return Math.abs(xn - silkScx) < 0.75 ? 'J' : 'e';
              return null;
            }
            if (isSide) {
              if (yn >= 37.2 && yn <= 43.8 && xn >= cx + 0.5) {
                if (yn >= 43.0) return 'J';
                const light = 0.78 - (yn - 39.2) * 0.14 + (xn > cx + 4.8 ? 0.12 : 0);
                return light > 0.78 ? 'C' : pickCloakCel(light);
              }
              if (yn >= 39.8 && yn <= 40.7) return 'J';
              return null;
            }
            const cupL = isDiag ? projX(-2.95 * wScale, 2.8) : cx - 3.05 * wScale;
            const cupR = isDiag ? projX(2.95 * wScale, 2.8) : cx + 3.05 * wScale;
            const dCup = Math.min(Math.abs(xn - cupL), Math.abs(xn - cupR));
            const tY = (yn - 36.4) / 7.2;
            if (tY < 0 || tY > 1) return null;
            const maxHalf = 0.68 + Math.pow(tY, 0.75) * 2.85 * wScale;
            const roundBot = 43.5 - Math.pow(dCup / Math.max(0.8, maxHalf), 2) * 0.85;
            if (dCup <= maxHalf && yn <= roundBot && Math.abs(xn - silkScx) >= 0.45) {
              if (yn >= roundBot - 0.55 || dCup >= maxHalf - 0.48) return 'J';
              const light = 0.82 - (yn - 39.0) * 0.10 - (dCup / Math.max(1, maxHalf)) * 0.18;
              return light > 0.76 ? 'C' : pickCloakCel(light);
            }
            return null;
          },
          MAT_TOP
        );
        if (!isBack && !isSide) {
          plotDot(silkScx, 42.6, 0.68, 'J', 'T', 18.2, MAT_TRIM);
          plotDot(silkScx, 43.8, 0.48, 'Z', 'T', 18.3, MAT_TRIM);
        }

        const maxHipR = (isDiag ? 7.4 : 9.6) * wScale;
        recolorTag(
          54.2,
          62.8,
          ['T', 'A', 'B'],
          (xn, yn) => {
            const adx = Math.abs(xn - silkScx);
            const beltTop = 55.2 - Math.pow(Math.min(1, adx / maxHipR), 1.35) * 1.4;
            const beltBot = 57.2 - Math.pow(Math.min(1, adx / maxHipR), 1.35) * 1.1;
            if (yn >= beltTop && yn <= beltBot) {
              if (!isBack && !isSide && adx < 1.2) return Math.abs(yn - 56.2) < 0.55 ? 'Z' : 'J';
              return yn - beltTop < 0.42 || beltBot - yn < 0.42 ? 'e' : 'J';
            }
            if (yn < beltBot) return null;
            const t = (yn - 56.8) / 5.8;
            const legCutW = isSide ? 4.8 : Math.max(0.85, (1 - Math.pow(t, 1.05) * 0.90) * maxHipR);
            if (!isSide && adx > legCutW) return null;
            if (isSide && yn > 59.6 && xn < cx - 1.2) return null;
            if (!isSide && !isBack && Math.abs(adx - (maxHipR - 1.9)) <= 0.68 && Math.abs(yn - 58.1) <= 0.68) {
              return 'J';
            }
            return pickCloakCel(0.72 - (xn - silkScx) * 0.04 - t * 0.22);
          },
          MAT_CORSET
        );

        // Trailing side waist sash ribbon (`image_95fc926f.png`)
        if (!isSide) {
          const sashX = isDiag ? cx + (dir === 'NE' ? -6.6 : 5.6) * wScale : cx + 8.1 * wScale;
          const sashDir = dir === 'NE' ? -1 : 1;
          plotDot(sashX, 56.2, 0.85, 'J', 'C', 14.3, MAT_TRIM);
          plotDot(sashX, 56.2, 0.42, 'Z', 'C', 14.4, MAT_TRIM);
          fillCurveLimb(sashX, 56.8, 0.85, sashX + sashDir * 2.8, 65.2, sashX + sashDir * 4.4, 76.2, 0.35, 'C', isBack ? 14.2 : 11.4, (dx) =>
            pickCloakCel(0.68 - dx * 0.22), MAT_SKIRT
          );
        } else {
          fillCurveLimb(cx + 0.5, 56.4, 0.9, cx - 2.6, 64.5, cx - 3.6, 75.0, 0.35, 'C', 12.2, (dx) =>
            pickCloakCel(0.68 - dx * 0.22), MAT_SKIRT
          );
        }

        // Gold thigh bands (`image_95fc926f.png`: left high band, right twin stacked gold bands) + left upper-arm gold armlet + wrist bangles
        recolorTag(66.8, 73.6, ['A', 'B'], (xn, yn, _c, tag) => {
          const band1 = yn >= 67.2 && yn <= 68.8;
          const band2 = tag === 'B' && yn >= 71.2 && yn <= 72.4;
          if (!band1 && !band2) return null;
          return Math.abs(xn - cx) < 0.8 || yn < 67.6 ? 'e' : 'J';
        }, MAT_TRIM);
        recolorTag(37.6, 40.4, ['L'], (_xn, yn) => (yn < 38.1 || yn > 39.9 ? 'e' : 'J'), MAT_TRIM);
        recolorTag(54.2, 58.2, ['R', 'L'], (_xn, yn) => {
          if (Math.abs(yn - 54.8) < 0.45 || Math.abs(yn - 57.0) < 0.50) return 'J';
          return null;
        }, MAT_TRIM);
      } else {
        recolorTag(37.5, 57.5, ['T'], (xn, yn) => {
          if (!isBack && !isSide && Math.abs(xn - cx) < 3.4 + (yn - 38) * 0.1) return null;
          if (yn >= 56.2) return 'J';
          return pickArmorCel(0.65 - (xn - cx) * 0.04);
        });
        recolorTag(57.5, 96.0, ['T', 'A', 'B'], (xn, yn) => {
          if (yn <= 60.2) return pickCloakCel(0.62 - (xn - cx) * 0.05);
          return pickArmorCel(0.54 - (xn - cx) * 0.04);
        });
      }
    } else if (armorVis === 'leather') {
      if (isFemale) {
        // image_1b4dbf05.png Dark Charcoal Halter Bodysuit + Smooth Midriff Cutouts + Flowing Crimson Waist Ribbons + Torn Tights
        const lScx = isDiag ? projX(0, 2.0) : cx;
        recolorTag(
          29.6,
          62.8,
          ['T'],
          (xn, yn) => {
            const adx = Math.abs(xn - lScx);
            if (!isBack && !isSide && yn < 36.6) {
              const onStrap = Math.abs(adx - (1.5 + (yn - 29.6) * 0.28)) < 0.62;
              return onStrap ? 't' : null;
            }
            if (isBack && yn < 38.0) return null;
            const plungeDepth = 36.6 + Math.max(0, 2.8 - adx) * 1.15;
            if (!isBack && !isSide && yn <= plungeDepth) return null;
            if (!isBack && !isSide) {
              const tearA = Math.hypot((xn - (lScx - 0.8)) / 1.4, (yn - 46.8) / 0.85) < 1.0;
              const tearB = Math.hypot((xn - (lScx + 1.0)) / 1.1, (yn - 49.6) / 0.75) < 1.0;
              if (tearA || tearB) return null;
            }
            if (yn >= 53.6 && yn <= 56.2) {
              if (!isBack && !isSide && adx < 1.05) return 'J';
              return yn < 54.2 || yn > 55.6 ? 'k' : 'F';
            }
            if (!isBack && !isSide && Math.abs(yn - plungeDepth) <= 0.48) return 'e';
            const sheen = xn - lScx < 1.0 ? 't' : '~';
            return Math.abs(xn - (lScx - 1.9)) < 1.3 && yn < 44 ? 'e' : sheen;
          },
          MAT_TOP
        );
        if (!isSide) {
          const rx0 = dir === 'NE' ? cx - 7.2 * wScale : cx + 7.2 * wScale;
          const rDir = dir === 'NE' ? -1 : 1;
          plotDot(rx0, 54.8, 0.80, 'F', 'C', 14.3, MAT_TRIM);
          plotDot(rx0, 54.8, 0.38, 'J', 'C', 14.4, MAT_TRIM);
          fillCurveLimb(rx0, 55.2, 0.70, rx0 + rDir * 4.8, 62.6, rx0 + rDir * 6.8, 71.5, 0.28, 'C', 14.1, () => 'F', MAT_TRIM);
          fillCurveLimb(rx0, 55.8, 0.62, rx0 + rDir * 3.0, 65.6, rx0 + rDir * 5.0, 76.5, 0.26, 'C', 13.8, () => 'c', MAT_TRIM);
        }
        recolorTag(
          59.8,
          99.5,
          ['A', 'B'],
          (xn, yn, _c, tag) => {
            const midLegX = isDiag
              ? cx + (tag === 'A' ? -2.6 : 2.1)
              : cx + (tag === 'A' ? -5.0 : 5.0) * wScale;
            if (tag === 'B' && yn < 69.6) {
              if (yn >= 68.0) return yn >= 69.0 ? 'J' : 'e';
              return !isSide && Math.abs(xn - midLegX) < 0.45 ? 't' : null;
            }
            const tear1 = Math.hypot((xn - (midLegX - 0.3)) / 1.75, (yn - 74.8) / 1.25) < 1.0;
            const tear2 = Math.hypot((xn - (midLegX + 0.3)) / 1.35, (yn - 85.0) / 0.92) < 1.0;
            if (tag === 'A' && (tear1 || tear2)) return null;
            return Math.abs(xn - midLegX) < 1.05 ? 'e' : 't';
          },
          MAT_STOCKING
        );
        recolorTag(54.2, 58.6, ['R', 'L'], (_xn, yn) => (yn < 55.0 || yn > 57.8 ? 'J' : 't'), MAT_GLOVE);
      } else {
        recolorTag(37.5, 49.5, ['T'], (xn, yn) => {
          if (yn <= 38.3 || yn >= 48.7) return 'J';
          if (!isBack && !isSide && Math.abs(xn - cx) < 0.6 && yn >= 41 && Math.floor(yn * 2) % 3 === 0) return 'J';
          return pickLeatherCel(0.62 - (xn - cx) * 0.05 - (yn - 42) * 0.03);
        });
        recolorTag(57.5, 95.0, ['T', 'A', 'B'], (xn, yn) => {
          if (yn <= 59.5) return Math.abs(xn - cx) < 1.5 ? 'J' : 'e';
          return pickLeatherCel(0.54 - (xn - cx) * 0.04);
        });
        recolorTag(56.8, 62.5, ['R', 'L'], (_xn, yn) => (yn < 57.6 || yn > 61.6 ? 'J' : 'p'));
      }
    } else if (armorVis === 'cloth') {
      recolorTag(37.5, 58.0, ['T'], (xn, yn) => (yn >= 56.8 ? 'J' : pickArmorCel(0.65 - (xn - cx) * 0.04)));
      recolorTag(58.0, 96.0, ['T', 'A', 'B'], (xn, yn) =>
        yn > 94.5 ? 'J' : pickCloakCel(0.58 - (xn - cx) * 0.04)
      );
      recolorTag(56.5, 62.0, ['R', 'L'], (_xn, yn) => (yn < 57.4 || yn > 61.2 ? 'J' : 'a'));
    } else {
      const isValk = armorVis === 'valkyrie';
      const isChain = armorVis === 'chain';
      const isRelic = armorVis === 'relic';
      const isMithril = armorVis === 'mithril';
      const isPlate = armorVis === 'plate';
      const isFemaleDress = isFemale && (isValk || isRelic || isMithril);
      const bScx = isFemale && isDiag ? projX(0, 2.0) : cx;
      const topY = isFemale ? (isValk ? 34.4 : 32.4) : isValk ? 38.6 : 36.4;
      const botY = isFemale ? (isValk ? 46.8 : 53.6) : isValk ? 51.2 : 57.2;

      if (isFemale && isRelic) {
        // Gothic Lolita Corseted Dress (`image_6445dc10.png`)
        recolorTag(
          29.2,
          53.6,
          ['T'],
          (xn, yn) => {
            const adx = Math.abs(xn - bScx);
            if (!isBack && !isSide && yn < 37.2) {
              if (yn <= 31.4) return adx < 0.75 ? 'F' : '%';
              const bib = adx < 2.1 - (yn - 31.4) * 0.25;
              if (bib) return adx < 0.48 && yn > 32.2 ? 'F' : '%';
            }
            if (yn >= 37.0 && yn <= 38.0) return 'F';
            if (yn >= 46.4) {
              if (!isBack && !isSide && adx < 1.7 && Math.floor(yn * 1.4) % 2 === 0) return 'F';
              return yn > 52.8 ? 'J' : adx < 2.1 ? 'e' : 't';
            }
            return pickArmorCel(0.68 - (xn - bScx) * 0.05 - (yn - 40) * 0.04);
          },
          MAT_TOP
        );
        recolorTag(
          69.2,
          106.8,
          ['A', 'B'],
          (xn, yn) => {
            if (yn <= 70.5) return 'F';
            if (yn >= 92.2) return yn <= 93.8 ? 'J' : yn >= 104.5 ? 't' : 'e';
            return Math.abs(xn - cx) < 4.4 ? 't' : 'k';
          },
          MAT_STOCKING
        );
      } else {
        recolorTag(
          topY,
          botY,
          ['T'],
          (xn, yn) => {
            if ((isFemaleDress || (isFemale && (isPlate || isChain))) && !isBack && !isSide) {
              const vPlunge = topY + Math.max(0, 2.7 - Math.abs(xn - bScx)) * (isFemaleDress ? 0.62 : 0.42);
              if (yn < vPlunge) return null;
              if (yn <= vPlunge + 0.56) return 'J';
            }
            if (yn <= topY + 0.70 || yn >= botY - 0.70) return 'J';
            if (!isBack && !isSide && Math.hypot(xn - bScx, yn - (isFemale ? 39.6 : isValk ? 43.4 : 43.8)) < 1.12) return 'Z';
            if (isChain) {
              const mailRing = (Math.round(xn * 2) + Math.round(yn * 2)) % 2 === 0;
              return mailRing ? pickArmorCel(0.76 - (xn - bScx) * 0.05) : pickMetalCel(0.54 - (xn - bScx) * 0.04);
            }
            return pickArmorCel(0.74 - (xn - bScx) * 0.05 - (yn - 39) * 0.04);
          },
          MAT_TOP
        );
      }

      if (isFemale && (isFemaleDress || isPlate || isChain)) {
        // Flared A-line Battle Dress / Plated Faulds & Mail Tassets Skirt
        const skirtTop = 52.6;
        const skirtBot = isRelic ? 73.6 : isMithril ? 71.2 : isValk ? 68.0 : 65.6;
        const waistTrimY = 55.2;
        fillScanlineShape(
          skirtTop,
          skirtBot,
          'T',
          14.0,
          (yL) => {
            const t = (yL - skirtTop) / (skirtBot - skirtTop);
            if (isSide) {
              return { l: cx - 5.2 - t * 6.0, r: cx + 4.2 + t * 5.2 };
            }
            const flare = isRelic ? 9.0 : isPlate || isChain ? 6.2 : 7.8;
            const hwL = (4.8 + Math.pow(t, 0.85) * flare) * wScale * (isDiag ? 0.94 : 1.0);
            const hwR = (4.8 + Math.pow(t, 0.85) * flare) * wScale * (isDiag ? 0.84 : 1.0);
            return { l: bScx - hwL, r: bScx + hwR };
          },
          (xn, yL, dx) => {
            const t = (yL - skirtTop) / (skirtBot - skirtTop);
            if (yL <= waistTrimY) {
              return !isBack && !isSide && Math.abs(xn - bScx) < 1.25 ? (isRelic ? 'F' : 'Z') : 'J';
            }
            const scallop = Math.cos(dx * Math.PI * 5) * 0.032;
            if (isRelic) {
              if (t + scallop >= 0.92) return 'c';
              if (t + scallop >= 0.82) return 'F';
              if (Math.abs(t - 0.74) < 0.03) return 'c';
              const pleat = Math.abs(Math.abs(dx) - 0.34) < 0.07 || Math.abs(Math.abs(dx) - 0.68) < 0.07 ? -0.25 : 0;
              return Math.abs(dx) < 0.24 ? pickArmorCel(0.55 - t * 0.15 + pleat) : dx > 0.2 ? 'k' : 't';
            }
            if (isPlate || isChain) {
              if (t + scallop >= 0.88) return 'J';
              if (!isBack && !isSide && Math.abs(dx) < 0.26) return pickCloakCel(0.68 - t * 0.18);
              const tassetSplit = Math.abs(Math.abs(dx) - 0.50) < 0.07;
              if (tassetSplit) return 'k';
              if (isChain && (Math.round(xn * 2) + Math.round(yL * 2)) % 2 === 0) return 'w';
              return isChain ? pickArmorCel(0.62 - Math.abs(dx) * 0.15) : pickMetalCel(0.68 - Math.abs(dx) * 0.18 - t * 0.12);
            }
            if (isMithril && t + scallop >= 0.90) return '%';
            if (t + scallop >= 0.91) return 'J';
            const pleat = Math.abs(Math.abs(dx) - 0.34) < 0.08 || Math.abs(Math.abs(dx) - 0.68) < 0.08 ? -0.22 : 0;
            return pickArmorCel(0.68 - Math.abs(dx) * 0.16 - t * 0.14 + pleat);
          },
          MAT_SKIRT
        );
        if (isFemaleDress) {
          for (const s of isSide ? ([1] as const) : ([-1, 1] as const)) {
            const sx = isSide ? cx - 0.4 : cx + s * (8.0 * wScale);
            fillEllipse(sx, 35.8, 2.35, 2.35, s < 0 ? 'R' : 'L', 17.6, (dx, dy) =>
              dy > 0.68 ? (isRelic ? 'F' : 'J') : isRelic ? (dx < 0 ? 'e' : 't') : pickArmorCel(0.68 - dx * 0.25 - dy * 0.2), MAT_TOP
            );
          }
        }
        if (isRelic || isMithril) {
          fillScanlineShape(
            39,
            79,
            'C',
            isBack ? 18.6 : 4.6,
            (yL) => {
              const t = (yL - 39) / 40;
              if (isSide) return { l: cx - 4.8 - t * 5.6, r: cx - 1.4 - t * 2.0 };
              const hw = (6.6 + t * 5.0) * wScale;
              return { l: bScx - hw, r: bScx + hw * (isDiag ? 0.72 : 1.0) };
            },
            (_xn, yL, dx) => {
              const t = (yL - 39) / 40;
              if (t > 0.92 && Math.abs(Math.sin(dx * Math.PI * 3)) < 0.4) return null;
              if (t > 0.90) return isRelic ? 'c' : 'J';
              if (Math.abs(dx) > 0.90) return isRelic ? 'c' : 'b';
              return pickCloakCel(0.62 - dx * 0.24 - t * 0.18);
            },
            MAT_SKIRT
          );
        }
      } else {
        recolorTag(57.2, 70.0, ['T', 'A', 'B'], (xn, yn) => {
          if (yn <= 59.6) return Math.abs(xn - bScx) < 1.5 && !isBack ? 'Z' : 'J';
          if (yn >= 68.8) return 'J';
          if (Math.abs(xn - bScx) < 3.0) return pickCloakCel(0.62 - (yn - 62) * 0.04);
          return pickArmorCel(0.58 - (xn - bScx) * 0.04);
        }, MAT_SKIRT);
      }

      recolorTag(
        isFemale ? 53.0 : 56.0,
        isFemale ? 58.6 : 62.2,
        ['R', 'L'],
        (xn, yn) => (yn < (isFemale ? 53.8 : 57.0) || yn > (isFemale ? 57.8 : 61.2) ? 'J' : pickMetalCel(0.62 - (xn - cx > 0 ? 0.15 : -0.1))),
        MAT_GLOVE
      );

      if (!isValk && !(isFemale && isRelic)) {
        recolorTag(
          75.5,
          92.5,
          ['A', 'B'],
          (xn, yn) => (yn > 91.0 ? 'J' : pickMetalCel(0.65 - (xn - cx) * 0.04)),
          MAT_METAL
        );
      }

      if (isBack && isValk) {
        fillScanlineShape(
          isFemale ? 34 : 39,
          88,
          'C',
          18.5,
          (yL) => {
            const topC = isFemale ? 34 : 39;
            const t = (yL - topC) / (88 - topC);
            const hw = (8.6 + t * 7.0) * wScale;
            return { l: cx - hw, r: cx + hw };
          },
          (_xn, yL, dx) => {
            const topC = isFemale ? 34 : 39;
            const t = (yL - topC) / (88 - topC);
            if (t > 0.92 || Math.abs(dx) > 0.88) return 'J';
            return pickCloakCel(0.62 - dx * 0.24 - t * 0.18);
          },
          MAT_SKIRT
        );
      }
    }

    if (
      armorVis === 'valkyrie' ||
      (!isFemale && armorVis === 'leather') ||
      armorVis === 'plate' ||
      armorVis === 'mithril' ||
      armorVis === 'relic' ||
      (isFemale && armorVis === 'chain')
    ) {
      const drawPauldron = (side: -1 | 1) => {
        const px = isSide ? cx - (isFemale ? 0.8 : 0.6) : cx + side * ((isFemale ? 8.3 : 12.0) * wScale);
        fillEllipse(
          px,
          isFemale ? 33.8 : 38.6,
          isFemale ? 2.4 : 3.6,
          isFemale ? 2.0 : 3.0,
          'T',
          18.2,
          (dx, dy) => {
            if (dy > 0.62) return 'J';
            if (Math.hypot(dx - side * 0.3, dy - 0.2) < 0.24) return 'J';
            const light = 0.62 - dx * 0.34 - dy * 0.32;
            return armorVis === 'valkyrie' || armorVis === 'leather' || armorVis === 'chain'
              ? pickMetalCel(light - 0.14)
              : pickArmorCel(light);
          },
          MAT_METAL
        );
      };
      if (isSide) drawPauldron(1);
      else {
        if (!(isDiag && dir === 'SE')) drawPauldron(-1);
        if (!(isDiag && dir === 'NE')) drawPauldron(1);
        if (isDiag) drawPauldron(dir === 'SE' ? -1 : 1);
      }
    }

    const effBoots = bootsVis === 'bare' && armorVis === 'silk' ? 'silk' : bootsVis;
    if (effBoots !== 'bare' && !(armorVis === 'cloth' && isFemale)) {
      if (effBoots === 'silk') {
        recolorTag(
          98.2,
          106.8,
          ['A', 'B'],
          (xn, yn) => {
            if (yn >= 99.2 && yn <= 102.2) {
              return yn < 99.7 || yn > 101.7 ? 'e' : 'J';
            }
            if (yn > 102.2) {
              if (yn >= 105.4) return 'P';
              return Math.abs(xn - cx) < 1.2 || yn <= 103.2 ? 'J' : pickCloakCel(0.68 - (xn - cx) * 0.04);
            }
            return null;
          },
          MAT_BOOT
        );
      } else if (effBoots === 'leather' && isFemale) {
        // Chunky combat boots with thick pale white soles & crisp white straps (`image_1b4dbf05.png`)
        recolorTag(
          92.0,
          106.8,
          ['A', 'B'],
          (xn, yn) => {
            if (yn <= 92.8) return 'e';
            if (yn >= 104.8) return yn >= 106.0 ? '&' : '%';
            if (Math.abs(yn - 95.8) < 0.45 || Math.abs(yn - 99.0) < 0.45 || Math.abs(yn - 102.0) < 0.45) {
              return 'I';
            }
            return Math.abs(xn - cx) < 5.0 ? 't' : 'e';
          },
          MAT_BOOT
        );
      } else {
        const heavy =
          effBoots === 'valkyrie' ||
          effBoots === 'plate' ||
          effBoots === 'mithril' ||
          effBoots === 'chain' ||
          effBoots === 'relic';
        const bStart = heavy ? 85.0 : 93.5;
        recolorTag(
          bStart,
          106.8,
          ['A', 'B'],
          (xn, yn) => {
            if (yn <= bStart + 1.0) return 'J';
            if (yn >= 104.8) return 'N';
            return heavy ? pickArmorCel(0.64 - (xn - cx) * 0.04) : pickLeatherCel(0.60 - (xn - cx) * 0.04);
          },
          MAT_BOOT
        );
      }
    }

    if (hasRing) {
      plotDot(handRX, handRY, 0.65, 'Z', 'R', 19.5, MAT_TRIM);
    }
  };

  paintOutfit();

  // =========================================================================
  // 6. SMOOTH ANIME HAIR, PARTED LOCKS & FLOWING WIND-SWEPT TAILS
  // =========================================================================
  const paintHair = () => {
    const drawCrownAndBangs = () => {
      if (isFemale) {
        // Sleek sculpted anime crown dome (`y=9.0..15.8`, hugs cranium tightly with parted lock volume)
        const crownShift = isSide ? -0.18 : isDiag ? (dir === 'SE' ? 0.20 : -0.25) : 0;
        fillScanlineShape(
          9.0,
          15.8,
          'F',
          23.05,
          (yL) => {
            const dy = (yL - 15.8) / 6.8;
            const domeW = isSide ? 5.95 : isDiag ? 6.7 : 7.1;
            const hw = domeW * Math.sqrt(Math.max(0.14, 1 - Math.min(0.86, dy * dy)));
            return { l: headCx + crownShift - hw, r: headCx + crownShift + (isSide ? hw * 0.86 : dir === 'SE' ? hw * 0.85 : hw) };
          },
          (xn, yL, dx) => {
            const cxDome = headCx + crownShift + (dir === 'SE' ? 0.6 : 0);
            const haloArc = 12.6 + Math.pow(dx * 1.15, 2) * 1.3;
            const isHaloBand = Math.abs(yL - haloArc) < 0.62 && Math.abs(dx) < 0.64;
            const lockGap = Math.abs(Math.abs(xn - cxDome) - 2.2) < 0.35 || Math.abs(Math.abs(xn - cxDome) - 4.4) < 0.35;
            if (isHaloBand && !lockGap) return Math.abs(yL - haloArc) < 0.28 ? '1' : '2';
            return pickHairCel(0.60 - (yL - 9.0) * 0.02 - Math.abs(dx) * 0.14);
          },
          MAT_HAIR
        );

        // Delicate lifted part-crest & anime cowlick (`image_95fc926f.png`) without conical profile peak
        if (!isBack && !isSide) {
          fillCurveLimb(
            headCx + crownShift - 0.5,
            9.6,
            0.62,
            headCx + crownShift - 1.1,
            7.8,
            headCx + crownShift + 0.8,
            8.3,
            0.16,
            'F',
            23.15,
            (_dx, t) => (t < 0.55 ? '2' : '3'),
            MAT_HAIR
          );
          fillCurveLimb(
            headCx + crownShift + 0.4,
            9.8,
            0.52,
            headCx + crownShift + 2.0,
            8.3,
            headCx + crownShift + 3.1,
            9.3,
            0.16,
            'F',
            23.1,
            (_dx, t) => (t < 0.5 ? '2' : '3'),
            MAT_HAIR
          );
        }

        if (!isBack) {
          if (!isSide) {
            const diagShift = isDiag ? 0.75 : 0;
            // Airy forehead veil leaving brows & eyes cleanly unobstructed
            fillScanlineShape(
              11.4,
              15.2,
              'F',
              23.1,
              (yL) => {
                const t = (yL - 11.4) / 3.8;
                const hw = (isDiag ? 6.4 : 6.9) * (1 - t * 0.04);
                return { l: headCx + diagShift * 0.4 - hw, r: headCx + diagShift * 0.4 + hw * (isDiag ? 0.86 : 1.0) };
              },
              (xn, yL, dx) => {
                const t = (yL - 11.4) / 3.8;
                const rib = Math.abs(Math.sin((xn - headCx) * 1.25)) < 0.22 && t > 0.35 ? -0.14 : 0;
                return pickHairCel(0.58 - t * 0.16 - Math.abs(dx) * 0.12 + rib);
              },
              MAT_HAIR
            );

            // Parted sweeping anime bangs + tapered center bridge lock (`image_95fc926f.png`)
            const bangSpecs: readonly [number, number, number, number, number][] = [
              [-5.9, 1.35, -6.9, 17.6, 22.8],
              [-4.0, 1.20, -4.6, 16.0, 17.8],
              [-1.4, 1.05, -2.0, 15.2, 16.8],
              [0.0, 0.82, -0.15, 16.4, 19.4],
              [1.8, 1.10, 2.3, 15.2, 16.8],
              [4.0, 1.20, 4.6, 16.0, 17.8],
              [5.7, 1.35, 6.4, 17.6, 22.4],
            ];
            for (const [bxOff, bRad, cxOff, cyMid, tipY] of bangSpecs) {
              fillCurveLimb(
                headCx + bxOff * 0.72 + diagShift * 0.36,
                13.0,
                bRad,
                headCx + cxOff + diagShift * 0.62,
                cyMid,
                headCx + bxOff * 0.94 + diagShift * 0.76,
                tipY,
                0.20,
                'F',
                23.25,
                (dx, t) => {
                  if (Math.abs(dx) > 0.85 && t > 0.55) return '6';
                  return pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.14);
                },
                MAT_HAIR
              );
            }
            if (hairStyle !== 'spiky' && hairStyle !== 'mohawk') {
              for (const side of [-1, 1] as const) {
                if (isDiag && side > 0) continue;
                fillCurveLimb(
                  headCx + side * 6.3,
                  14.2,
                  1.25,
                  headCx + side * 6.7,
                  21.0,
                  headCx + side * 4.9,
                  27.8,
                  0.22,
                  'F',
                  23.2,
                  (dx, t) => pickHairCel(0.58 - t * 0.26 - dx * 0.14),
                  MAT_HAIR
                );
              }
            }
            if (heritage === 'foxkin') {
              for (const side of [-1, 1] as const) {
                if (isDiag && side > 0) continue;
                fillCurveLimb(
                  headCx + side * 5.8,
                  18.4,
                  1.3,
                  headCx + side * 8.2,
                  20.8,
                  headCx + side * 7.6,
                  24.2,
                  0.24,
                  'F',
                  23.3,
                  (dx, t) => pickHairCel(0.60 - t * 0.22 - Math.abs(dx) * 0.14),
                  MAT_HAIR
                );
              }
            }
            // Signature jewel hairpin clip (`image_95fc926f.png`)
            if (armorVis === 'silk' || armorVis === 'cloth') {
              plotDot(headCx + (isDiag ? -4.8 : 5.2), 13.8, 0.62, armorVis === 'silk' ? 'Z' : 'F', 'F', 23.9, MAT_TRIM);
              plotDot(headCx + (isDiag ? -4.4 : 4.8), 14.0, 0.32, 'J', 'F', 24.0, MAT_TRIM);
            }
          } else {
            // Side profile bangs (`image_95fc926f.png` 2nd figure): crisp brow sweep + tucked cheek lock
            fillCurveLimb(headCx + 0.8, 10.0, 1.55, headCx + 4.4, 13.6, headCx + 4.6, 17.8, 0.22, 'F', 23.15, (dx, t) =>
              t > 0.24 && t < 0.56 ? '2' : pickHairCel(0.60 - t * 0.26 - dx * 0.18), MAT_HAIR
            );
            if (hairStyle !== 'ponytail') {
              fillCurveLimb(headCx - 1.7, 13.4, 2.05, headCx - 3.0, 20.8, headCx - 2.4, 27.8, 0.65, 'F', 23.15, (dx, t) =>
                pickHairCel(0.56 - t * 0.24 - dx * 0.16), MAT_HAIR
              );
            } else {
              fillCurveLimb(headCx - 1.6, 13.0, 1.9, headCx - 3.4, 16.2, headCx - 3.0, 19.6, 0.65, 'F', 23.15, (dx, t) =>
                pickHairCel(0.58 - t * 0.24 - dx * 0.16), MAT_HAIR
              );
            }
            if (armorVis === 'silk') {
              plotDot(headCx - 2.2, 13.0, 0.62, 'Z', 'F', 23.9, MAT_TRIM);
              plotDot(headCx - 1.8, 13.4, 0.34, 'J', 'F', 24.0, MAT_TRIM);
            }
          }
        } else {
          const backShift = dir === 'NE' ? -0.9 : 0;
          const backMaxY = hairStyle === 'ponytail' ? 21.0 : 28.5;
          fillScanlineShape(
            14.2,
            backMaxY,
            'F',
            23.15,
            (yL) => {
              const t = (yL - 14.2) / Math.max(1, backMaxY - 14.2);
              const curve = Math.sin(t * Math.PI * 0.65) * 0.35;
              const hw = (dir === 'NE' ? 6.4 : 7.0) + curve - Math.pow(t, 1.35) * (hairStyle === 'ponytail' ? 2.4 : 2.1);
              return { l: headCx + backShift - hw, r: headCx + backShift + hw };
            },
            (xn, yL, dx) => {
              const t = (yL - 14.2) / Math.max(1, backMaxY - 14.2);
              if (t > 0.10 && t < 0.24 && Math.abs(dx) < 0.65) return t > 0.14 && t < 0.20 ? '1' : '2';
              const rib = Math.abs(Math.sin((xn - headCx) * 1.15)) < 0.20 && t > 0.28 ? -0.18 : 0;
              return pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.16 + rib);
            },
            MAT_HAIR
          );
        }
        return;
      }

      // Male crown & bangs intact
      const crownShift = isSide ? -0.6 : isDiag ? (dir === 'SE' ? 0.4 : -0.4) : 0;
      fillScanlineShape(
        11.0,
        18.2,
        'F',
        23.05,
        (yL) => {
          const dy = (yL - 18.2) / 7.2;
          const domeW = isSide ? 8.8 : isDiag ? 9.6 : 10.0;
          const hw = domeW * Math.sqrt(Math.max(0.12, 1 - Math.min(0.88, dy * dy)));
          return { l: headCx + crownShift - hw, r: headCx + crownShift + (dir === 'SE' ? hw * 0.86 : hw) };
        },
        (xn, yL, dx) => {
          const cxDome = headCx + crownShift + (dir === 'SE' ? 1.0 : 0);
          const haloArc = 14.8 + Math.pow(dx * 1.15, 2) * 1.6;
          const isHaloBand = Math.abs(yL - haloArc) < 0.72 && Math.abs(dx) < 0.62;
          const lockGap = Math.abs(Math.abs(xn - cxDome) - 2.8) < 0.42 || Math.abs(Math.abs(xn - cxDome) - 5.6) < 0.42;
          if (isHaloBand && !lockGap) return Math.abs(yL - haloArc) < 0.34 ? '1' : '2';
          return pickHairCel(0.58 - (yL - 11.2) * 0.02 - Math.abs(dx) * 0.14);
        },
        MAT_HAIR
      );

      if (!isBack) {
        if (!isSide) {
          const diagShift = isDiag ? 1.4 : 0;
          fillScanlineShape(
            14.2,
            18.6,
            'F',
            23.1,
            (yL) => {
              const t = (yL - 14.2) / 4.4;
              const hw = (isDiag ? 8.8 : 9.6) * (1 - t * 0.04);
              return { l: headCx + diagShift * 0.4 - hw, r: headCx + diagShift * 0.4 + hw * (isDiag ? 0.85 : 1.0) };
            },
            (xn, yL, dx) => {
              const t = (yL - 14.2) / 4.4;
              const rib = Math.abs(Math.sin((xn - headCx) * 1.1)) < 0.22 && t > 0.35 ? -0.14 : 0;
              return pickHairCel(0.58 - t * 0.18 - Math.abs(dx) * 0.12 + rib);
            },
            MAT_HAIR
          );

          const bangSpecs: readonly [number, number, number, number, number][] = [
            [-7.2, 1.9, -8.2, 19.8, 24.8],
            [-4.8, 1.85, -5.2, 18.8, 22.0],
            [-2.4, 1.8, -2.6, 18.2, 20.6],
            [-0.1, 1.7, -0.2, 19.4, 23.8],
            [2.3, 1.8, 2.4, 18.2, 20.8],
            [4.6, 1.85, 4.9, 18.8, 22.2],
            [6.8, 1.9, 7.2, 19.8, 24.2],
          ];
          for (const [bxOff, bRad, cxOff, cyMid, tipY] of bangSpecs) {
            fillCurveLimb(
              headCx + bxOff * 0.72 + diagShift * 0.40,
              15.8,
              bRad,
              headCx + cxOff + diagShift * 0.72,
              cyMid,
              headCx + bxOff * 0.90 + diagShift * 0.85,
              tipY,
              0.24,
              'F',
              23.25,
              (dx, t) => {
                if (Math.abs(dx) > 0.85 && t > 0.55) return '6';
                return pickHairCel(0.56 - t * 0.28 - Math.abs(dx) * 0.15);
              },
              MAT_HAIR
            );
          }
          if (hairStyle !== 'spiky' && hairStyle !== 'mohawk') {
            for (const side of [-1, 1] as const) {
              if (isDiag && side > 0) continue;
              fillCurveLimb(
                headCx + side * 8.1,
                16.6,
                1.65,
                headCx + side * 8.6,
                25.0,
                headCx + side * 5.8,
                33.4,
                0.26,
                'F',
                23.2,
                (dx, t) => pickHairCel(0.58 - t * 0.28 - dx * 0.14),
                MAT_HAIR
              );
            }
          }
        } else {
          fillCurveLimb(headCx + 1.6, 12.4, 2.0, headCx + 6.4, 16.4, headCx + 6.3, 21.4, 0.24, 'F', 23.15, (dx, t) =>
            t > 0.24 && t < 0.56 ? '2' : pickHairCel(0.60 - t * 0.28 - dx * 0.18), MAT_HAIR
          );
          if (hairStyle !== 'ponytail') {
            fillCurveLimb(headCx - 2.6, 15.8, 3.0, headCx - 4.2, 24.5, headCx - 3.6, 32.8, 0.9, 'F', 23.15, (dx, t) =>
              pickHairCel(0.56 - t * 0.24 - dx * 0.16), MAT_HAIR
            );
          } else {
            fillCurveLimb(headCx - 2.4, 15.6, 2.8, headCx - 4.8, 19.0, headCx - 4.2, 22.8, 0.85, 'F', 23.15, (dx, t) =>
              pickHairCel(0.58 - t * 0.24 - dx * 0.16), MAT_HAIR
            );
          }
        }
      } else {
        const backShift = dir === 'NE' ? -1.4 : 0;
        const backMaxY = hairStyle === 'ponytail' ? 24.0 : 32.6;
        fillScanlineShape(
          17.2,
          backMaxY,
          'F',
          23.15,
          (yL) => {
            const t = (yL - 17.2) / Math.max(1, backMaxY - 17.2);
            const curve = Math.sin(t * Math.PI * 0.65) * 0.45;
            const hw = (dir === 'NE' ? 8.6 : 9.1) + curve - Math.pow(t, 1.35) * (hairStyle === 'ponytail' ? 3.2 : 2.8);
            return { l: headCx + backShift - hw, r: headCx + backShift + hw };
          },
          (_xn, yL, dx) => {
            const t = (yL - 17.2) / Math.max(1, backMaxY - 17.2);
            return pickHairCel(0.56 - t * 0.24 - Math.abs(dx) * 0.16);
          },
          MAT_HAIR
        );
      }
    };

    drawCrownAndBangs();

    const style = hairStyle;
    if (style === 'long' || style === 'wavy' || style === 'hime_cut' || style === 'wild_mane') {
      if (isFemale) {
        // Dynamic wind-swept anime hair locks (`image_95fc926f.png`!) with seamless crown transition & layered highlight sheen
        const waveAmp = style === 'wavy' || style === 'wild_mane' ? 2.4 : 0.9;
        const maxY = style === 'wild_mane' ? 49 : 52;
        const backZ = isBack ? 23.0 : 5.0;
        const startHairY = dir === 'SE' ? 21.0 : 14.5;
        const dirBackDrift = dir === 'SE' ? -3.4 : dir === 'NE' ? -2.0 : isBack ? 0.4 : 1.4;
        fillScanlineShape(
          startHairY,
          maxY,
          isBack ? 'F' : 'K',
          backZ,
          (yL) => {
            const t = (yL - startHairY) / (maxY - startHairY);
            const flair = Math.sin(t * Math.PI * 0.72) * 3.8;
            const taper = t > 0.72 ? (t - 0.72) * 18 : 0;
            const diagShrink = isDiag ? 0.85 : 1.0;
            const hw = Math.max(1.8, ((isSide ? 4.1 : 7.4) + flair - taper) * diagShrink);
            const sweep = dir === 'SE' ? -t * 7.2 : !isBack && !isSide ? t * 2.5 : 0;
            const mid = isSide
              ? headCx - 2.6 - Math.sin(t * Math.PI * 0.75) * 5.0
              : headCx + dirBackDrift + sweep + Math.sin(t * 4.2) * waveAmp * 0.35;
            return { l: mid - hw, r: mid + hw };
          },
          (_xn, yL, dx) => {
            const t = (yL - startHairY) / (maxY - startHairY);
            if (t > 0.85 && Math.abs(Math.sin(dx * Math.PI * 2.4)) * 0.15 < t - 0.85) return null;
            if (t > 0.22 && t < 0.34 && Math.abs(dx) < 0.58) return '2';
            const rib = Math.abs(Math.abs(dx) - 0.42) < 0.065 && t > 0.25 ? -0.22 : 0;
            const centerCrease = isBack && Math.abs(dx) < 0.06 && t > 0.30 ? -0.20 : 0;
            return pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.15 + rib + centerCrease);
          },
          MAT_HAIR
        );
        // Sculpted flying anime lock tendrils (`image_95fc926f.png` signature wind-swept tips!)
        if (dir === 'SE') {
          fillCurveLimb(headCx - 3.6, 20.5, 2.0, headCx - 11.2, 24.5, headCx - 17.5, 33.5, 0.32, 'K', 5.2, (dx, t) =>
            pickHairCel(0.60 - t * 0.24 - Math.abs(dx) * 0.15), MAT_HAIR
          );
          fillCurveLimb(headCx - 4.2, 26.5, 1.9, headCx - 9.6, 36.5, headCx - 14.0, 46.5, 0.28, 'K', 5.1, (dx, t) =>
            pickHairCel(0.56 - t * 0.26 - Math.abs(dx) * 0.15), MAT_HAIR
          );
        } else if (dir === 'S') {
          fillCurveLimb(headCx + 4.8, 25.5, 1.9, headCx + 10.2, 36.5, headCx + 15.6, 46.5, 0.30, 'K', 5.1, (dx, t) =>
            pickHairCel(0.58 - t * 0.26 - Math.abs(dx) * 0.15), MAT_HAIR
          );
        } else if (isSide) {
          fillCurveLimb(headCx - 3.0, 18.8, 1.75, headCx - 7.8, 28.5, headCx - 11.6, 39.5, 0.30, 'K', 5.2, (dx, t) =>
            pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.15), MAT_HAIR
          );
        }
        if (style === 'hime_cut' && !isBack && !isSide) {
          for (const side of [-1, 1] as const) {
            if (isDiag && side > 0) continue;
            fillCurveLimb(
              headCx + side * 6.2,
              14.4,
              1.3,
              headCx + side * 6.7,
              24.5,
              headCx + side * 5.6,
              33.6,
              0.72,
              'F',
              23.4,
              (_dx, t) => pickHairCel(0.58 - t * 0.24),
              MAT_HAIR
            );
            fillCurveLimb(
              headCx + side * 5.8,
              15.2,
              1.05,
              headCx + side * 8.4,
              15.8,
              headCx + side * 10.2,
              13.8,
              0.24,
              'F',
              23.5,
              (_dx, t) => pickHairCel(0.58 - t * 0.26),
              MAT_HAIR
            );
          }
        }
      } else {
        const waveAmp = style === 'wavy' || style === 'wild_mane' ? 2.2 : 0.5;
        const maxY = style === 'wild_mane' ? 56 : 70;
        const backZ = isBack ? 23.0 : 5.0;
        const dirBackDrift = dir === 'SE' ? -2.2 : dir === 'NE' ? -1.8 : 0;
        fillScanlineShape(
          17.5,
          maxY,
          isBack ? 'F' : 'K',
          backZ,
          (yL) => {
            const t = (yL - 17.5) / (maxY - 17.5);
            const flair = Math.sin(t * Math.PI * 0.75) * 3.6;
            const taper = t > 0.80 ? (t - 0.80) * 16 : 0;
            const diagShrink = isDiag ? 0.86 : 1.0;
            const hw = Math.max(2.0, ((isSide ? 4.6 : 9.4) + flair - taper) * diagShrink);
            const mid = isSide
              ? headCx - 3.2 - Math.sin(t * Math.PI * 0.7) * 4.2
              : headCx + dirBackDrift + Math.sin(t * 4.2) * waveAmp * 0.35;
            return { l: mid - hw, r: mid + hw };
          },
          (_xn, yL, dx) => {
            const t = (yL - 17.5) / (maxY - 17.5);
            if (t > 0.88 && Math.abs(Math.sin(dx * Math.PI * 2.0)) * 0.12 < t - 0.88) return null;
            if (t > 0.28 && t < 0.38 && Math.abs(dx) < 0.52) return '2';
            const softLock = Math.abs(Math.abs(dx) - 0.45) < 0.06 && t > 0.4 ? -0.18 : 0;
            return pickHairCel(0.54 - t * 0.26 - Math.abs(dx) * 0.18 + softLock);
          },
          MAT_HAIR
        );
      }
    } else if (style === 'bob') {
      const bTop = isFemale ? 12.6 : 15.2;
      const bBot = isFemale ? 28.4 : 33.6;
      fillScanlineShape(
        bTop,
        bBot,
        isBack ? 'F' : 'K',
        isBack ? 23.0 : 6.0,
        (yL) => {
          const t = (yL - bTop) / (bBot - bTop);
          const puff = Math.sin(t * Math.PI) * 0.70;
          const tuck = Math.pow(Math.max(0, t - 0.34) / 0.66, 1.35) * (isFemale ? 3.8 : 4.5);
          const hw = (isSide ? (isFemale ? 3.8 : 4.8) : dir === 'NE' ? (isFemale ? 6.4 : 8.6) : isFemale ? 6.8 : 9.2) + puff - tuck;
          const mid = isSide ? headCx - 1.8 : dir === 'NE' ? headCx - 0.9 : headCx;
          return { l: mid - hw, r: mid + hw };
        },
        (_xn, yL, dx) => {
          const t = (yL - bTop) / (bBot - bTop);
          if (t > 0.88 && Math.abs(Math.sin(dx * Math.PI * 2.0)) * 0.12 < t - 0.88) return null;
          return pickHairCel(0.56 - t * 0.24 - Math.abs(dx) * 0.16);
        },
        MAT_HAIR
      );
      if (!isBack && !isSide) {
        plotDot(headCx + (isFemale ? 4.5 : 5.8), isFemale ? 14.2 : 17.4, 0.58, 'F', 'F', 24.1, MAT_TRIM);
        plotDot(headCx + (isFemale ? 4.5 : 5.8), isFemale ? 14.2 : 17.4, 0.30, 'J', 'F', 24.2, MAT_TRIM);
      }
    } else if (style === 'ponytail') {
      const pOff = isFemale ? -2.1 : 0;
      if (isSide) {
        fillCurveLimb(headCx - 3.6, 12.6 + pOff, 1.0, headCx - 5.2, 10.6 + pOff, headCx - 6.4, 9.4 + pOff, 1.25, 'F', 24.2, (dx) =>
          dx < 0 ? '+' : '=', MAT_TRIM
        );
        fillEllipse(headCx - 4.8, 11.8 + pOff, 1.15, 1.0, 'F', 24.4, (dx) => (Math.abs(dx) < 0.4 ? 'O' : 'J'), MAT_TRIM);
        fillScanlineShape(
          10.8 + pOff,
          46.0 + pOff,
          'K',
          21.0,
          (yL) => {
            const t = (yL - (10.8 + pOff)) / 35.2;
            const curveMid = headCx - 4.8 - Math.sin(t * Math.PI * 0.62) * 5.6 - t * 1.2;
            const hw = t < 0.18 ? 1.4 + (t / 0.18) * 1.5 : 2.9 - Math.pow(Math.max(0, t - 0.55) / 0.45, 1.4) * 1.4;
            return { l: curveMid - hw, r: curveMid + hw };
          },
          (_xn, yL, dx) => {
            const t = (yL - (10.8 + pOff)) / 35.2;
            if (t > 0.88 && Math.abs(Math.sin(dx * Math.PI * 2.0)) * 0.12 < t - 0.88) return null;
            if (t < 0.20 && dx > -0.2 && dx < 0.4) return '1';
            const streak = Math.abs(dx + 0.32) < 0.16 && t > 0.25 ? -0.18 : 0;
            return pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.16 + streak);
          },
          MAT_HAIR
        );
      } else {
        const bowX = headCx + (isBack ? 0 : 0.3);
        for (const ws of [-1, 1] as const) {
          fillCurveLimb(
            bowX,
            9.8 + pOff,
            1.0,
            bowX + ws * 2.4,
            8.4 + pOff,
            bowX + ws * 3.8,
            8.2 + pOff,
            1.25,
            'F',
            24.5,
            (dx, t) => (t > 0.80 ? 'J' : Math.abs(dx) < 0.35 ? '+' : '='),
            MAT_TRIM
          );
          if (isBack) {
            fillCurveLimb(bowX, 10.8 + pOff, 0.55, bowX + ws * 1.6, 13.8 + pOff, bowX + ws * 2.5, 16.8 + pOff, 0.32, 'F', 24.4, () => '+', MAT_TRIM);
          }
        }
        fillEllipse(bowX, 9.9 + pOff, 1.05, 0.95, 'F', 24.7, (dx) => (Math.abs(dx) < 0.32 ? 'J' : '+'), MAT_TRIM);
        if (isBack) {
          fillScanlineShape(
            9.2 + pOff,
            46.5 + pOff,
            'F',
            23.6,
            (yL) => {
              const t = (yL - (9.2 + pOff)) / 37.3;
              const hw = 3.2 + Math.sin(t * Math.PI * 0.72) * 1.8 - (t > 0.78 ? (t - 0.78) * 13 : 0);
              return { l: headCx - hw, r: headCx + hw };
            },
            (_xn, yL, dx) => {
              const t = (yL - (9.2 + pOff)) / 37.3;
              if (t > 0.89 && Math.abs(Math.sin(dx * Math.PI * 2.0)) * 0.11 < t - 0.89) return null;
              if (t > 0.16 && t < 0.30 && Math.abs(dx) < 0.48) return '2';
              return pickHairCel(0.58 - t * 0.24 - Math.abs(dx) * 0.18);
            },
            MAT_HAIR
          );
        } else {
          const tailSide = dir === 'SE' ? -1 : 1;
          fillCurveLimb(
            headCx + (dir === 'SE' ? -1.6 : 0.8),
            9.4 + pOff,
            2.1,
            headCx + tailSide * (dir === 'SE' ? 9.4 : 7.2),
            15.5 + pOff,
            headCx + tailSide * (dir === 'SE' ? 8.2 : 6.4),
            42.5 + pOff,
            1.7,
            'K',
            5.5,
            (dx, t) => pickHairCel(0.58 - t * 0.28 - Math.abs(dx) * 0.18),
            MAT_HAIR
          );
          fillCurveLimb(
            headCx + tailSide * (dir === 'SE' ? 8.2 : 6.4),
            41.5 + pOff,
            1.5,
            headCx + tailSide * (dir === 'SE' ? 7.6 : 6.0),
            46.0 + pOff,
            headCx + tailSide * (dir === 'SE' ? 6.6 : 5.4),
            49.5 + pOff,
            0.35,
            'K',
            5.4,
            (dx, t) => pickHairCel(0.48 - t * 0.28 - Math.abs(dx) * 0.2),
            MAT_HAIR
          );
        }
      }
    } else if (style === 'twintails') {
      const twY = isFemale ? 13.0 : 15.6;
      const twXOff = isFemale ? 6.7 : 9.0;
      for (const side of isSide ? ([-1] as const) : ([-1, 1] as const)) {
        const tieX = isSide ? headCx - (isFemale ? 4.4 : 5.8) : headCx + side * twXOff;
        fillEllipse(tieX, twY, isFemale ? 1.15 : 1.4, isFemale ? 1.15 : 1.4, 'F', 24.0, () => 'C', MAT_TRIM);
        fillCurveLimb(
          tieX,
          twY + 1.0,
          isFemale ? 1.95 : 2.4,
          tieX + (isSide ? -4.2 : side * 4.2),
          twY + 18.0,
          tieX + (isSide ? -3.0 : side * 3.1),
          twY + 38.0,
          0.65,
          isBack ? 'F' : 'K',
          isBack ? 23.0 : 6.5,
          (dx, t) => pickHairCel(0.58 - t * 0.30 - Math.abs(dx) * 0.18),
          MAT_HAIR
        );
      }
    } else if (style === 'braids') {
      const brStart = isFemale ? 18.2 : 21.5;
      const brEnd = isFemale ? 46.0 : 54.0;
      for (const side of isSide ? ([-1] as const) : ([-1, 1] as const)) {
        const bx = isSide ? headCx - (isFemale ? 2.8 : 3.6) : headCx + side * (isFemale ? 6.5 : 8.6);
        for (let y = brStart; y <= brEnd; y += 2.2) {
          const wob = Math.sin(y * 0.55) * 0.6;
          fillEllipse(
            bx + wob,
            y,
            isFemale ? 1.12 : 1.4,
            isFemale ? 1.12 : 1.4,
            isBack ? 'F' : 'K',
            19.0,
            (_dx, dy) => (y >= brEnd - 2.8 ? 'C' : pickHairCel(0.56 - dy * 0.24)),
            MAT_HAIR
          );
        }
      }
    } else if (style === 'spiky') {
      const spScale = isFemale ? 0.72 : 1.0;
      const spOff = isFemale ? 0.4 : 0;
      for (const [bx, by, tx, ty] of isFemale
        ? [
            [-6.4, 15.0 + spOff, -9.8, 12.0 + spOff],
            [-5.2, 12.6 + spOff, -8.2, 8.6 + spOff],
            [-2.8, 11.2 + spOff, -4.4, 7.2 + spOff],
            [0.0, 10.6 + spOff, 0.2, 6.8 + spOff],
            [2.8, 11.2 + spOff, 4.4, 7.2 + spOff],
            [5.2, 12.6 + spOff, 8.2, 8.6 + spOff],
            [6.4, 15.0 + spOff, 9.8, 12.0 + spOff],
          ]
        : [
            [-8.0 * spScale, 15.0, -11.4 * spScale, 11.2],
            [-5.8 * spScale, 12.2, -8.8 * spScale, 7.2],
            [-3.0 * spScale, 10.6, -4.4 * spScale, 6.2],
            [0.0, 10.2, 0.2, 5.8],
            [3.0 * spScale, 10.6, 4.4 * spScale, 6.2],
            [5.8 * spScale, 12.2, 8.8 * spScale, 7.2],
            [8.0 * spScale, 15.0, 11.4 * spScale, 11.5],
          ]) {
        fillLimb(headCx + bx, by, isFemale ? 1.45 : 1.9, headCx + tx, ty, 0.30, 'F', 23.5, (dx, t) =>
          pickHairCel(0.46 + t * 0.38 - dx * 0.12), MAT_HAIR
        );
      }
    } else if (style === 'mohawk') {
      fillScanlineShape(
        isFemale ? 4.4 : 6.0,
        isBack ? 26 : 11,
        'F',
        23.8,
        () => ({ l: isSide ? headCx - 2.2 : headCx - 1.8, r: isSide ? headCx + 1.8 : headCx + 1.8 }),
        (_xn, yL) => pickHairCel(0.76 - (yL - 6) * 0.025),
        MAT_HAIR
      );
    } else if (style === 'noble') {
      fillScanlineShape(
        isFemale ? 7.6 : 9.4,
        isFemale ? 9.8 : 11.8,
        'F',
        24.2,
        () => ({ l: headCx - (isFemale ? 4.8 : 6.2), r: headCx + (isFemale ? 4.8 : 6.2) }),
        (_xn, _yL, dx) => (Math.abs(dx) < 0.2 && !isBack ? 'Z' : 'J'),
        MAT_TRIM
      );
    }
  };

  paintHair();

  // =========================================================================
  // 7. HERITAGES (ELF / LUSH KITSUNE FOXKIN) & ORTHOGRAPHIC HEADGEAR
  // =========================================================================
  if (heritage === 'elf') {
    for (const side of isSide ? ([-1] as const) : ([-1, 1] as const)) {
      if (isDiag && !isBack && side > 0) continue;
      const ex = isSide ? headCx - (isFemale ? 1.1 : 1.6) : headCx + side * (isFemale ? 6.2 : 8.4);
      const ey0 = isFemale ? 20.4 : 22.6;
      const ey1 = isFemale ? 18.6 : 20.8;
      const ey2 = isFemale ? 16.8 : 19.2;
      fillCurveLimb(
        ex,
        ey0,
        isFemale ? 1.15 : 1.3,
        ex + side * (isFemale ? 3.4 : 4.0),
        ey1,
        ex + side * (isFemale ? 5.8 : 7.0),
        ey2,
        0.28,
        'H',
        24.5,
        (dx, t, _xL, yL) => {
          const isConch =
            !isBack && t > 0.16 && t < 0.72 && Math.abs(yL - (ey0 - 0.3 - t * 2.0)) < 0.42 && Math.abs(dx) < 0.42;
          return isConch ? 'z' : pickSkinCel(0.54 + t * 0.22);
        },
        MAT_SKIN
      );
    }
  } else if (heritage === 'foxkin') {
    // Plush tall kitsune fox ears with dark fur tips & fluffy cream/blush inner tufts (matching fox beastkin references)
    const fBaseY = isFemale ? 12.8 : 13.6;
    const fMidY = isFemale ? 8.2 : 9.0;
    const fTipY = isFemale ? 4.0 : 5.4;
    for (const side of isSide ? ([-1] as const) : ([-1, 1] as const)) {
      const ex = isSide ? headCx - (isFemale ? 1.4 : 2.0) : headCx + side * (isFemale ? (isDiag ? 3.7 : 4.2) : isDiag ? 4.4 : 4.8);
      fillCurveLimb(
        ex,
        fBaseY,
        isFemale ? 3.4 : 3.6,
        ex + side * (isFemale ? 2.3 : 3.2),
        fMidY,
        ex + side * (isFemale ? 4.2 : 5.6),
        fTipY,
        0.38,
        'H',
        24.8,
        (dx, t) => {
          if (t > 0.78) return '7';
          if (!isBack && Math.abs(dx) < 0.62 && t > 0.06 && t < 0.72) {
            return Math.abs(dx) > 0.34 || t < 0.24 ? 'W' : ']';
          }
          return pickHairCel(0.56 + t * 0.18 - Math.abs(dx) * 0.22);
        },
        MAT_HAIR
      );
    }
    if (!isBack && !isSide) {
      plotDot(headCx + (isFemale ? 4.2 : 5.4), isFemale ? 12.6 : 15.0, 0.68, 'F', 'H', 25.0, MAT_TRIM);
      plotDot(headCx + (isFemale ? 4.2 : 5.4), isFemale ? 12.6 : 15.0, 0.36, 'J', 'H', 25.1, MAT_TRIM);
    }
    // Voluminous cloud-fluffy kitsune fox tail with lush fur puffs & cream-white serrated plume (matching fox beastkin references)
    const tx0 = isBack ? cx - 1.4 : cx - (isFemale ? 6.2 : 7.6);
    const tailZ = isBack ? 13.4 : 4.2;
    fillCurveLimb(
      tx0,
      58.8,
      2.6,
      tx0 - 10.8,
      56.8,
      tx0 - 16.5,
      43.5,
      6.4,
      'C',
      tailZ,
      (dx, t) => {
        if (dx < -0.35) return pickHairCel(0.32);
        return pickHairCel(0.62 - Math.abs(dx) * 0.16 + t * 0.10);
      },
      MAT_HAIR
    );
    fillCurveLimb(
      tx0 - 15.5,
      45.5,
      6.2,
      tx0 - 16.2,
      36.5,
      tx0 - 11.4,
      34.0,
      2.6,
      'C',
      tailZ + 0.1,
      (dx, t) => {
        const serrate = t > 0.38 ? (Math.abs(Math.sin(dx * 5.0)) > 0.55 ? 0.12 : 0) : 0;
        if (t + serrate > 0.42) return dx > 0.42 ? 'S' : 'W';
        return pickHairCel(0.64 - Math.abs(dx) * 0.16);
      },
      MAT_HAIR
    );
    fillCurveLimb(
      tx0 - 12.4,
      35.5,
      3.0,
      tx0 - 14.4,
      32.5,
      tx0 - 11.2,
      32.0,
      0.8,
      'C',
      tailZ + 0.15,
      (dx) => (dx > 0.35 ? 'S' : 'W'),
      MAT_HAIR
    );
  }

  if (headVis && headVis !== 'bare' && headVis !== 'silk' && headVis !== 'cloth') {
    if (headVis === 'valkyrie' || headVis === 'mithril') {
      const bandShift = isSide ? -0.5 : dir === 'SE' ? 0.9 : dir === 'NE' ? -0.9 : 0;
      const archBase = isFemale ? 11.4 : 13.2;
      fillScanlineShape(
        isFemale ? 9.0 : 11.2,
        isFemale ? 14.4 : 16.8,
        'H',
        25.2,
        () => {
          const hw = isFemale ? (isSide ? 6.0 : isDiag ? 6.6 : 7.0) : isSide ? 7.8 : isDiag ? 8.6 : 9.0;
          return { l: headCx - hw, r: headCx + hw };
        },
        (xn, yL) => {
          const relX = (xn - (headCx + bandShift)) / (isFemale ? 6.8 : 8.8);
          const curveY = archBase + relX * relX * (isFemale ? 1.8 : 2.2);
          if (Math.abs(yL - curveY) > 0.62) return null;
          if (!isBack && Math.abs(xn - (headCx + bandShift)) < 0.65) return 'Z';
          return headVis === 'mithril' ? 'C' : Math.abs(yL - curveY) < 0.28 ? 'w' : 'J';
        },
        MAT_TRIM
      );
      if (headVis === 'valkyrie') {
        for (const side of isSide ? ([-1] as const) : ([-1, 1] as const)) {
          if (isDiag && !isBack && side > 0) continue;
          const wx = isSide ? headCx - (isFemale ? 2.0 : 2.6) : headCx + side * (isFemale ? 6.4 : 8.6);
          fillCurveLimb(
            wx,
            isFemale ? 16.8 : 19.6,
            1.15,
            wx + side * 2.8,
            isFemale ? 12.4 : 14.8,
            wx + side * 4.2,
            isFemale ? 8.2 : 10.2,
            0.32,
            'H',
            25.4,
            (_dx, t) => (t > 0.48 ? '%' : 'w'),
            MAT_TRIM
          );
          fillCurveLimb(
            wx + side * 0.35,
            isFemale ? 18.2 : 21.0,
            0.8,
            wx + side * 2.4,
            isFemale ? 15.2 : 17.8,
            wx + side * 3.5,
            isFemale ? 12.6 : 15.0,
            0.24,
            'H',
            25.35,
            (_dx, t) => (t > 0.48 ? '%' : 'w'),
            MAT_TRIM
          );
        }
      }
    } else if (headVis === 'plate' || headVis === 'chain') {
      if (isFemale) {
        const bandShift = isSide ? -0.5 : dir === 'SE' ? 0.9 : dir === 'NE' ? -0.9 : 0;
        fillScanlineShape(
          9.0,
          14.2,
          'H',
          25.2,
          () => {
            const hw = isSide ? 5.9 : isDiag ? 6.5 : 6.9;
            return { l: headCx - hw, r: headCx + hw };
          },
          (xn, yL, dx) => {
            const relX = (xn - (headCx + bandShift)) / 6.7;
            const curveY = 11.6 + relX * relX * 1.7;
            const centerPeak = !isBack && Math.abs(relX) < 0.22 ? 0.58 - Math.abs(relX) * 2.4 : 0;
            if (Math.abs(yL - (curveY - centerPeak * 0.5)) > 0.50 + centerPeak) return null;
            if (!isBack && Math.abs(xn - (headCx + bandShift)) < 0.58 && yL >= curveY - 0.45) return 'Z';
            return headVis === 'plate' && Math.abs(yL - curveY) > 0.32 ? 'J' : pickMetalCel(0.75 - Math.abs(dx) * 0.22);
          },
          MAT_METAL
        );
      } else {
        fillEllipse(
          headCx,
          10.2,
          8.6,
          4.2,
          'H',
          25.2,
          (dx, dy) => (dy > 0.6 ? 'J' : pickMetalCel(0.72 - dx * 0.28 - dy * 0.2)),
          MAT_METAL
        );
      }
    } else if (headVis === 'relic') {
      const bandShift = isSide ? -0.4 : dir === 'SE' ? 0.7 : dir === 'NE' ? -0.7 : 0;
      const spires: readonly [number, number, number, number][] = isSide
        ? [[-3.0, 10.2, -3.6, 6.8], [-0.8, 9.2, -0.8, 5.4], [1.8, 9.6, 2.4, 6.2]]
        : [
            [-4.2, 10.2, -5.0, 6.6],
            [-2.0, 9.4, -2.3, 5.6],
            [0.0, 9.0, 0.0, 4.6],
            [2.0, 9.4, 2.3, 5.6],
            [4.2, 10.2, 5.0, 6.6],
          ];
      fillScanlineShape(
        8.2,
        12.4,
        'H',
        25.2,
        () => ({ l: headCx - (isSide ? 4.5 : 5.2), r: headCx + (isSide ? 4.5 : 5.2) }),
        (xn, yL) => {
          const relX = (xn - (headCx + bandShift)) / 5.0;
          const curveY = 10.0 + relX * relX * 1.2;
          if (Math.abs(yL - curveY) > 0.75) return null;
          return !isBack && Math.abs(xn - (headCx + bandShift)) < 0.62 ? 'F' : 't';
        },
        MAT_METAL
      );
      for (const [bx, by, tx, ty] of spires) {
        fillLimb(
          headCx + bandShift + bx,
          by,
          0.90,
          headCx + bandShift + tx,
          ty,
          0.28,
          'H',
          25.4,
          (_dx, t) => (t > 0.70 ? 'c' : 't'),
          MAT_METAL
        );
      }
    }
  }

  const rig: SculptedRig = {
    res,
    tokens: g.tok,
    parts: g.part,
    hx: Math.round(headCx * S),
    eyeY: eyeYNorm < 0 ? -1 : Math.round(eyeYNorm * S),
    shoulderY: Math.round((isFemale ? 33.4 : 38.0) * S),
    hipY: Math.round((isFemale ? 61.5 : 63.5) * S),
    footY: Math.round(106.8 * S),
    legSplitX: Math.round(cx * S),
    handRX: Math.round(handRX * S),
    handRY: Math.round(handRY * S),
    handLX: Math.round(handLX * S),
    handLY: Math.round(handLY * S),
  };

  if (hairStyle === 'side_ponytail') {
    paintSidePonytail(rig, dir, isFemale);
  }

  sealOutlines(rig.tokens, rig.parts, res, g.mat);

  return rig;
}

function paintSidePonytail(rig: SculptedRig, dir: CanonicalDir, isFemale = false) {
  const { res, tokens: g, parts } = rig;
  const S = res / 112;
  const isBack = dir === 'N' || dir === 'NE' || dir === 'NW';
  const side = dir === 'S' || dir === 'SE' || dir === 'W' ? 1 : -1;
  const offW = isFemale ? 6.0 : 7.8;
  const tieX = (dir === 'W' ? 58 : dir === 'E' ? 52 : 56 + side * offW) * S;
  const tieY = (isFemale ? 13.8 : 16.0) * S;
  const tieR = Math.round((isFemale ? 1.3 : 1.6) * S);
  for (let y = Math.round(tieY - tieR); y <= Math.round(tieY + tieR); y++) {
    for (let x = Math.round(tieX - tieR); x <= Math.round(tieX + tieR); x++) {
      if ((x - tieX) * (x - tieX) + (y - tieY) * (y - tieY) <= tieR * tieR && x > 1 && x < res - 1 && y > 1 && y < res - 1) {
        g[y][x] = 'F';
        parts[y][x] = 'F';
      }
    }
  }
  const tailLen = Math.round((isFemale ? 33 : 38) * S);
  for (let i = 0; i <= tailLen; i++) {
    const t = i / tailLen;
    const py = Math.round(tieY + i);
    const sway = Math.sin(t * Math.PI * 0.8) * (isFemale ? 3.2 : 3.8) * S + t * 2.0 * S;
    const pxCenter = tieX + side * sway;
    const rad = (t < 0.72 ? (isFemale ? 2.0 : 2.4) - t * 0.5 : Math.max(0.4, (1 - t) * 4.5)) * S;
    for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++) {
      const px = Math.round(pxCenter + dx);
      if (px < 1 || px >= res - 1 || py < 1 || py >= res - 1) continue;
      if (g[py][px] === '.' || INK_SET.has(g[py][px]) || isBack) {
        g[py][px] = pickHairCel(0.58 - t * 0.30 - Math.abs(dx / Math.max(1, rad)) * 0.18);
        parts[py][px] = isBack ? 'F' : 'K';
      }
    }
  }
}

/** Razor-crisp 1px context-aware outer outline + clean internal garment/hair seam pass */
function sealOutlines(g: string[][], parts: PartTag[][], res: number, mat?: number[][]) {
  const snap = g.map((r) => [...r]);
  for (let y = 1; y < res - 1; y++) {
    for (let x = 1; x < res - 1; x++) {
      if (snap[y][x] !== '.') continue;
      let neighborTok = '';
      let neighborPart: PartTag = 'T';
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const ch = snap[y + dy][x + dx];
        if (isBodyTok(ch)) {
          neighborTok = ch;
          neighborPart = parts[y + dy][x + dx] !== '.' ? parts[y + dy][x + dx] : 'T';
          break;
        }
      }
      if (!neighborTok) continue;
      if (SKIN_OUTLINE_SET.has(neighborTok)) {
        g[y][x] = 'd';
      } else if (HAIR_OUTLINE_SET.has(neighborTok)) {
        g[y][x] = '@';
      } else if (SILK_OUTLINE_SET.has(neighborTok)) {
        g[y][x] = '$';
      } else {
        g[y][x] = '#';
      }
      parts[y][x] = neighborPart;
    }
  }

  // Crisp 1px internal garment/hair overlap seams (only along broad edges >=2px thick so thin straps/eyes never darken!)
  if (!mat) return;
  for (let y = 1; y < res - 1; y++) {
    for (let x = 1; x < res - 1; x++) {
      const mA = mat[y][x];
      if (mA <= MAT_SKIN || mA === MAT_FACE || mA === MAT_TRIM) continue;
      const tok = snap[y][x];
      if (!isBodyTok(tok) || tok === 'J' || tok === 'F' || tok === 'Z') continue;
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const mB = mat[y + dy][x + dx];
        if (mB === 0 || mB === mA || mB === MAT_FACE || mB === MAT_TRIM) continue;
        // Skip internal seam if opposite pixel isn't same material (keeps thin 1px details crisp)
        if (mat[y - dy][x - dx] !== mA) continue;
        // Hair overlapping lower forehead/cheek -> dark hair ink tip line; Cloth/Armor overlapping skin/other garment -> seam
        if (mA === MAT_HAIR && mB === MAT_SKIN && dy > 0) {
          g[y][x] = '6';
          break;
        }
        if (mA >= MAT_TOP && mA <= MAT_METAL) {
          const touchesContrastLayer = mB === MAT_SKIN || (mB >= MAT_TOP && mB <= MAT_METAL);
          if (touchesContrastLayer) {
            g[y][x] = SILK_OUTLINE_SET.has(tok) ? '$' : 'k';
            break;
          }
        }
      }
    }
  }
}
