import {
  ArmorTierVisual,
  BodyType,
  CharacterGender,
  CharacterHeritage,
  HairStyle,
  OffhandVisual,
  WeaponStyle,
} from '../types/game';
import { FEMALE_BARE_S, FEMALE_BIKINI_SE, WALK_TEMPLATES_64 } from './spriteTemplates';

export type CharacterEmote = 'none' | 'shy' | 'happy' | 'angry';
export type CanonicalDir = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export interface CharacterRenderConfig {
  gender?: CharacterGender;
  bodyType: BodyType;
  heritage?: CharacterHeritage;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  cloakColor: string;
  armorVisual: ArmorTierVisual;
  armorTint?: string;
  bootsVisual?: ArmorTierVisual;
  bootsTint?: string;
  headVisual?: ArmorTierVisual;
  headTint?: string;
  weaponStyle?: WeaponStyle;
  weaponTint?: string;
  weaponGlow?: string;
  offhandVisual?: OffhandVisual;
  offhandTint?: string;
  hasAmulet?: boolean;
  hasRing?: boolean;
  facingX: number; // -1..1
  facingY: number; // -1..1
  walkPhase: number;
  attackSwing: number; // 0..1
  idlePhase?: number;
  emote?: CharacterEmote;
  scale?: number;
}

const TMPL_SIZE = 64;
const PAD = 6;
const BUF_W = TMPL_SIZE + PAD * 2; // 76
const BUF_H = TMPL_SIZE + PAD * 2; // 76
const FOOT_Y = 62 + PAD; // 68

type RGB = [number, number, number];
const HEX_CACHE = new Map<string, RGB>();

function parseHex(hex: string): RGB {
  const hit = HEX_CACHE.get(hex);
  if (hit) return hit;
  const c = hex.replace('#', '');
  if (c.length !== 6) return [196, 154, 132];
  const n = parseInt(c, 16);
  const res: RGB = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  HEX_CACHE.set(hex, res);
  return res;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function shadeRgb([r, g, b]: RGB, lumDelta: number, warmShift = 0): RGB {
  return [
    clampByte(r + lumDelta + (lumDelta < 0 ? warmShift * 0.3 : warmShift)),
    clampByte(g + lumDelta + (lumDelta > 0 ? warmShift * 0.14 : 0)),
    clampByte(b + lumDelta + (lumDelta < 0 ? Math.abs(warmShift) * 0.52 : -warmShift * 0.28)),
  ];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    clampByte(a[0] + (b[0] - a[0]) * t),
    clampByte(a[1] + (b[1] - a[1]) * t),
    clampByte(a[2] + (b[2] - a[2]) * t),
  ];
}

const ARMOR_PALETTES: Record<
  ArmorTierVisual,
  { main: string; trim: string; tabard: string; pant: string; boot: string; metal: string; gem: string }
> = {
  bare: { main: '#C98A74', trim: '#B87B68', tabard: '#B24C9B', pant: '#323854', boot: '#8D5242', metal: '#D0DBE6', gem: '#67E8F9' },
  silk: { main: '#5D799E', trim: '#E5B45B', tabard: '#B24C9B', pant: '#3A2848', boot: '#8D5242', metal: '#E7F0F4', gem: '#67E8F9' },
  cloth: { main: '#4A7BC0', trim: '#EAC06E', tabard: '#7B468E', pant: '#323752', boot: '#7D453B', metal: '#D0DBE6', gem: '#38BDF8' },
  leather: { main: '#9C5C40', trim: '#E2A560', tabard: '#9A2E3F', pant: '#383C4F', boot: '#6F3B32', metal: '#C6B7AA', gem: '#4ADE80' },
  valkyrie: { main: '#5B7DA6', trim: '#E8B85C', tabard: '#8F4E98', pant: '#313754', boot: '#465475', metal: '#D8E3EE', gem: '#38E8D8' },
  chain: { main: '#8294AC', trim: '#E7F0F4', tabard: '#4A6FA5', pant: '#333852', boot: '#525C78', metal: '#E2EBF4', gem: '#38BDF8' },
  plate: { main: '#92A2BA', trim: '#F4C14B', tabard: '#A6283B', pant: '#454F6E', boot: '#5B6684', metal: '#EBF3FA', gem: '#38BDF8' },
  mithril: { main: '#469CE4', trim: '#E7F0F4', tabard: '#2C4D8C', pant: '#264173', boot: '#3A6AB6', metal: '#EEF6FC', gem: '#9ADDF6' },
  relic: { main: '#9E2440', trim: '#F7C446', tabard: '#5E2448', pant: '#2B1B2E', boot: '#662C2B', metal: '#C4B0AD', gem: '#FDE047' },
};

function getDir8(fx: number, fy: number): CanonicalDir {
  const len = Math.hypot(fx, fy);
  if (len < 0.01) return 'S';
  const deg = (Math.atan2(fy, fx) * 180) / Math.PI;
  if (deg >= -22.5 && deg < 22.5) return 'E';
  if (deg >= 22.5 && deg < 67.5) return 'SE';
  if (deg >= 67.5 && deg < 112.5) return 'S';
  if (deg >= 112.5 && deg < 157.5) return 'SW';
  if (deg >= 157.5 || deg < -157.5) return 'W';
  if (deg >= -157.5 && deg < -112.5) return 'NW';
  if (deg >= -112.5 && deg < -67.5) return 'N';
  return 'NE';
}

const DIR_VEC: Record<CanonicalDir, [number, number]> = {
  S: [0, 1],
  SE: [Math.SQRT1_2, Math.SQRT1_2],
  E: [1, 0],
  NE: [Math.SQRT1_2, -Math.SQRT1_2],
  N: [0, -1],
  NW: [-Math.SQRT1_2, -Math.SQRT1_2],
  W: [-1, 0],
  SW: [-Math.SQRT1_2, Math.SQRT1_2],
};

// Anatomical metadata in 64x64 template space
interface DirMeta {
  hx: number; // horizontal center of face/torso
  eyeY: number; // row of iris/catchlight pixels (-1 if facing back)
  shoulderY: number;
  hipY: number; // belt / top-of-legs boundary
  legSplitX: number; // horizontal divider between right & left leg (for S/N/SE/SW/NE/NW)
  isSide: boolean; // true for E / W
}

const DIR_META: Record<CanonicalDir, DirMeta> = {
  S: { hx: 29, eyeY: 11, shoulderY: 17, hipY: 36, legSplitX: 30, isSide: false },
  SE: { hx: 31, eyeY: 11, shoulderY: 17, hipY: 36, legSplitX: 31, isSide: false },
  E: { hx: 31, eyeY: 11, shoulderY: 17, hipY: 36, legSplitX: 30, isSide: true },
  NE: { hx: 31, eyeY: -1, shoulderY: 17, hipY: 36, legSplitX: 30, isSide: false },
  N: { hx: 30, eyeY: -1, shoulderY: 17, hipY: 36, legSplitX: 30, isSide: false },
  NW: { hx: 33, eyeY: -1, shoulderY: 17, hipY: 36, legSplitX: 33, isSide: false },
  W: { hx: 29, eyeY: 10, shoulderY: 17, hipY: 36, legSplitX: 29, isSide: true },
  SW: { hx: 30, eyeY: 11, shoulderY: 17, hipY: 36, legSplitX: 30, isSide: false },
};

const SKIN_SET = new Set(['W', 'S', 'f', 's', 'z', 'y', 'x', 'X', 'd', 'q']);
const HAIR_SET = new Set(['1', '2', '3', '4', '5', '6', '7']);
const INK_SET = new Set(['#', 'k', 'K']);
const BOW_OR_CLOAK_SET = new Set(['C', 'c', 'u', 'v', 'U', 'V', 'L', 'Q', 'R']);
const ARMOR_SET = new Set(['A', 'a', 'B', 'b', 'm', 'D', 'g', 'w', 'n', 'Z', 'P', 'p', 'r', 'J', 'j', 'l', 'G', 'N', '_']);

type TokenPalette = Record<string, RGB>;

function buildTokenPalette(cfg: CharacterRenderConfig): TokenPalette {
  const armorVis = cfg.armorVisual || 'valkyrie';
  const bootsVis = cfg.bootsVisual || (armorVis === 'bare' ? 'bare' : armorVis);
  const headVis = cfg.headVisual || armorVis;

  const aPal = ARMOR_PALETTES[armorVis] || ARMOR_PALETTES.valkyrie;
  const bPal = ARMOR_PALETTES[bootsVis] || aPal;
  const hPal = ARMOR_PALETTES[headVis] || aPal;

  const skinBase = parseHex(cfg.skinTone || '#F5C4A2');
  const hairBase = parseHex(cfg.hairColor || '#6B4850');
  const eyeBase = parseHex(cfg.eyeColor === '#000000' ? '#4FA8D8' : cfg.eyeColor || '#4FA8D8');
  const cloakBase = parseHex(cfg.cloakColor || aPal.tabard);
  const armorBase = parseHex(cfg.armorTint || aPal.main);
  const bootBase = parseHex(cfg.bootsTint || bPal.boot);
  const trimBase = parseHex(aPal.trim);
  const metalBase = parseHex(aPal.metal);
  const headBase = parseHex(cfg.headTint || hPal.main);
  const gemCol = parseHex(aPal.gem);

  // Calibrated PixelLab ramps (matching preview_6d9a128a, south-east_4e6a391a, south_7d255d44)
  const hair1 = mixRgb(shadeRgb(hairBase, 68, 10), [255, 246, 232], 0.25);
  const hair2 = shadeRgb(hairBase, 38, 6);
  const hair3 = shadeRgb(hairBase, 14, 3);
  const hair4 = hairBase;
  const hair5 = shadeRgb(hairBase, -24, -6);
  const hair6 = mixRgb(shadeRgb(hairBase, -48, -10), [42, 20, 56], 0.42);
  const hair7 = mixRgb(shadeRgb(hairBase, -66, -12), [28, 12, 42], 0.65);

  const skinW = mixRgb(skinBase, [255, 250, 242], 0.68);
  const skinS = mixRgb(skinBase, [255, 238, 220], 0.35);
  const skinf = shadeRgb(skinBase, 8, 2);
  const skins = skinBase;
  const skinz = mixRgb(skinBase, [226, 134, 104], 0.32);
  const skiny = mixRgb(skinBase, [202, 106, 86], 0.44);
  const skinx = mixRgb(skinBase, [168, 76, 68], 0.56);
  const skinX = mixRgb(skinBase, [132, 56, 58], 0.64);
  const skind = mixRgb(skinBase, [96, 40, 48], 0.72);
  const skinq = mixRgb(skinBase, [68, 28, 38], 0.8);

  const cloakHi = shadeRgb(cloakBase, 36, 4);
  const cloakMid = cloakBase;
  const cloakSh = shadeRgb(cloakBase, -28, -6);
  const cloakDk = mixRgb(shadeRgb(cloakBase, -52, -8), [32, 16, 46], 0.48);

  const armHi = shadeRgb(armorBase, 34, 4);
  const armMid = armorBase;
  const armSh = shadeRgb(armorBase, -30, -6);
  const armDk = mixRgb(shadeRgb(armorBase, -56, -8), [30, 18, 44], 0.48);

  const bootHi = shadeRgb(bootBase, 26, 4);
  const bootMid = bootBase;
  const bootSh = shadeRgb(bootBase, -28, -4);
  const bootDk = mixRgb(shadeRgb(bootBase, -54, -8), [28, 14, 34], 0.45);

  const trimHi = mixRgb(shadeRgb(trimBase, 36, 6), [255, 250, 230], 0.25);
  const trimMid = trimBase;
  const trimSh = shadeRgb(trimBase, -34, -4);

  const ink0: RGB = [13, 8, 22];
  const ink1: RGB = [32, 18, 46];
  const ink2: RGB = [48, 28, 66];

  return {
    '#': ink0,
    k: ink1,
    K: ink2,

    // Hair
    '1': hair1,
    '2': hair2,
    '3': hair3,
    '4': hair4,
    '5': hair5,
    '6': hair6,
    '7': hair7,

    // Skin
    W: skinW,
    S: skinS,
    f: skinf,
    s: skins,
    z: skinz,
    y: skiny,
    x: skinx,
    X: skinX,
    d: skind,
    q: skinq,

    // Eyes
    E: eyeBase,
    I: [254, 254, 254],
    i: [24, 14, 36],

    // Armor & metal
    A: armHi,
    a: armMid,
    B: armDk,
    b: armSh,
    m: armDk,
    D: mixRgb(armMid, metalBase, 0.45),
    g: mixRgb(armSh, metalBase, 0.3),
    w: metalBase,
    n: shadeRgb(metalBase, -26, -4),
    Z: gemCol,
    T: gemCol,

    // Leather, trim & boots
    P: bootMid,
    p: bootSh,
    r: bootHi,
    J: trimHi,
    j: trimMid,
    l: trimSh,
    G: trimHi,
    N: bootDk,
    _: trimMid,

    // Cloak, bow & silk
    C: cloakHi,
    c: cloakDk,
    U: cloakMid,
    u: cloakMid,
    V: cloakSh,
    v: cloakSh,
    L: cloakDk,
    Q: cloakDk,
    R: mixRgb(cloakHi, trimMid, 0.35),

    // Headgear extra tokens
    h: headBase,
    H: shadeRgb(headBase, 28, 4),
    o: shadeRgb(headBase, -32, -6),
  };
}

function mirrorRow(row: string): string {
  return [...row].reverse().join('');
}

function mirrorGrid(grid: string[]): string[] {
  return grid.map(mirrorRow);
}

/** Mutable 64x64 token grid helper */
function cloneGrid(rows: string[]): string[][] {
  return rows.map((r) => [...r]);
}

function setTok(g: string[][], x: number, y: number, ch: string) {
  if (x >= 0 && x < TMPL_SIZE && y >= 0 && y < TMPL_SIZE) g[y][x] = ch;
}

function getTok(g: string[][], x: number, y: number): string {
  if (x < 0 || x >= TMPL_SIZE || y < 0 || y >= TMPL_SIZE) return '.';
  return g[y][x];
}

function isOpaque(ch: string): boolean {
  return ch !== '.';
}

function isBodyPixel(ch: string): boolean {
  return ch !== '.' && !INK_SET.has(ch);
}

/** Cleanly outline ONLY pixels matching `mask[y][x]` into adjacent `.` empty background pixels */
function outlineNewPixels(g: string[][], mask: boolean[][]) {
  for (let y = 1; y < TMPL_SIZE - 1; y++) {
    for (let x = 1; x < TMPL_SIZE - 1; x++) {
      if (!mask[y][x] || !isBodyPixel(g[y][x])) continue;
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < TMPL_SIZE && ny >= 0 && ny < TMPL_SIZE && g[ny][nx] === '.') {
          g[ny][nx] = '#';
        }
      }
    }
  }
}

/** Pick skin shade token matched to neighboring luminance when converting cloth/armor to bare skin */
function inferSkinToken(tok: string, y: number, hx: number, x: number): string {
  if (SKIN_SET.has(tok)) return tok;
  if (tok === 'A' || tok === 'w' || tok === 'J' || tok === 'G' || tok === 'r' || tok === 'C') {
    return Math.abs(x - hx) <= 2 ? 'S' : 'f';
  }
  if (tok === 'a' || tok === 'U' || tok === 'u' || tok === 'D' || tok === 'R') {
    return y < 27 ? 's' : 'z';
  }
  if (tok === 'b' || tok === 'p' || tok === 'V' || tok === 'v' || tok === 'j' || tok === 'l') {
    return 'y';
  }
  return 'x';
}

/** Cleanly prune orphaned ink pixels or tiny <5px disconnected specks after trimming hair/cape */
function cleanOrphanSpecksAndInk(g: string[][]) {
  // Pass 1: BFS connected components of body pixels; keep only components >= 6px
  const visited = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
  for (let y = 0; y < TMPL_SIZE; y++) {
    for (let x = 0; x < TMPL_SIZE; x++) {
      if (visited[y][x] || !isBodyPixel(g[y][x])) continue;
      const comp: [number, number][] = [];
      const queue: [number, number][] = [[x, y]];
      visited[y][x] = true;
      while (queue.length > 0) {
        const [cx, cy] = queue.pop()!;
        comp.push([cx, cy]);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 0 && nx < TMPL_SIZE && ny >= 0 && ny < TMPL_SIZE && !visited[ny][nx] && isBodyPixel(g[ny][nx])) {
              visited[ny][nx] = true;
              queue.push([nx, ny]);
            }
          }
        }
      }
      if (comp.length < 6) {
        for (const [px, py] of comp) g[py][px] = '.';
      }
    }
  }
  // Pass 2: remove any outline ink pixels that no longer touch any body pixel
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < TMPL_SIZE; y++) {
      for (let x = 0; x < TMPL_SIZE; x++) {
        if (!INK_SET.has(g[y][x])) continue;
        let hasBody = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (isBodyPixel(getTok(g, x + dx, y + dy))) hasBody = true;
          }
        }
        if (!hasBody) g[y][x] = '.';
      }
    }
  }
}

/** Strip purple hairbow & stray clip pixels cleanly on top of head */
function stripHairBow(g: string[][], keepDirBow = false) {
  if (keepDirBow) return;
  for (let y = 0; y <= 11; y++) {
    for (let x = 18; x <= 44; x++) {
      const ch = g[y][x];
      if (
        BOW_OR_CLOAK_SET.has(ch) ||
        ch === 'T' ||
        (y <= 9 && (ch === 'I' || ch === 'G' || ch === '_' || ch === 'l' || ch === 'S' || ch === 'a'))
      ) {
        g[y][x] = '.';
      }
    }
  }
  // Cleanly fill where right-side bow overlapped scalp & strip lingering bow ink past crown edge
  for (let y = 2; y <= 10; y++) {
    for (let x = 33; x <= 42; x++) {
      if (x >= 38) g[y][x] = '.';
      else if (g[y][x] === '.' && y >= 5 && y <= 9 && x <= 36) g[y][x] = y <= 7 ? '4' : '5';
    }
  }
  cleanOrphanSpecksAndInk(g);
}

/** Strip tiny stray 'I' or 'q' specks hanging outside body silhouette in FEMALE_BIKINI_SE */
function stripStrayAirSpecks(g: string[][]) {
  cleanOrphanSpecksAndInk(g);
}

/** Dress bare female S sprite (`FEMALE_BARE_S`) neatly in Silk Dancer bikini + armlets + garter + sash + sandals */
function dressBareFemaleAsSilkS(g: string[][]) {
  // 1. Halter straps (y=17..20) leading to bust cups
  for (const [x, y, t] of [
    [26, 17, 'b'], [34, 17, 'b'],
    [25, 18, 'A'], [35, 18, 'a'],
    [24, 19, 'A'], [25, 19, 'a'], [34, 19, 'A'], [35, 19, 'a'],
    [24, 20, 'A'], [25, 20, 'A'], [34, 20, 'a'], [35, 20, 'b'],
  ] as [number, number, string][]) {
    if (isBodyPixel(g[y][x])) g[y][x] = t;
  }

  // 2. Sculpted bikini cups (y=21..25) + gold clasp at center (30,23)
  for (let y = 21; y <= 25; y++) {
    for (let x = 23; x <= 37; x++) {
      if (!isBodyPixel(g[y][x])) continue;
      const inLeftCup = (y === 21 && x >= 24 && x <= 28) || (y === 22 && x >= 23 && x <= 29) || (y === 23 && x >= 23 && x <= 29) || (y === 24 && x >= 24 && x <= 29) || (y === 25 && x >= 25 && x <= 28);
      const inRightCup = (y === 21 && x >= 32 && x <= 36) || (y === 22 && x >= 31 && x <= 37) || (y === 23 && x >= 31 && x <= 37) || (y === 24 && x >= 31 && x <= 36) || (y === 25 && x >= 32 && x <= 35);
      if (y === 23 && x === 30) g[y][x] = 'J';
      else if (y === 24 && x === 30) g[y][x] = 'b';
      else if (inLeftCup || inRightCup) {
        g[y][x] = y <= 22 ? 'A' : y === 23 ? 'a' : 'b';
      }
    }
  }

  // 3. Exposed midriff (y=26..31 stays bare skin!), then high-cut side-tie briefs (y=32..37)
  for (let y = 32; y <= 37; y++) {
    const halfW = y === 32 ? 7 : y === 33 ? 6 : y === 34 ? 5 : y === 35 ? 3 : y === 36 ? 2 : 1;
    for (let x = 30 - halfW; x <= 30 + halfW; x++) {
      if (!isBodyPixel(g[y][x])) continue;
      if (y === 32 && Math.abs(x - 30) === halfW) g[y][x] = 'A';
      else if (y === 32 && Math.abs(x - 30) <= 1) g[y][x] = 'J';
      else g[y][x] = y <= 33 ? 'a' : 'b';
    }
  }

  // 4. Asymmetrical armlets matching south-east_4e6a391a.png
  for (const [y, x0, x1] of [
    [25, 21, 22], [31, 19, 20], [34, 18, 19],
    [28, 38, 40], [34, 41, 42],
  ] as [number, number, number][]) {
    for (let x = x0; x <= x1; x++) {
      if (isBodyPixel(g[y][x])) g[y][x] = x === x0 ? 'A' : 'a';
    }
  }

  // 5. Left thigh garter (y=41..42, right side x=32..36)
  for (let y = 41; y <= 42; y++) {
    for (let x = 33; x <= 37; x++) {
      if (isBodyPixel(g[y][x])) g[y][x] = y === 41 ? 'A' : 'b';
    }
  }

  // 6. Sheer dancer hip sash framing outer hips/thighs behind waist (never covering front thighs!)
  const sashMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
  for (let y = 34; y <= 49; y++) {
    const t = (y - 34) / 15;
    const outDist = Math.round(11 + t * 5);
    const width = y > 46 ? 1 : 2;
    for (const side of [-1, 1] as const) {
      for (let w = 0; w < width; w++) {
        const px = 30 + side * (outDist + w);
        if (px > 1 && px < 62 && g[y][px] === '.') {
          g[y][px] = w === 0 ? (t < 0.4 ? 'C' : 'u') : 'V';
          sashMask[y][px] = true;
        }
      }
    }
  }
  outlineNewPixels(g, sashMask);

  // 7. Strapped gladiator sandals (y=53..61)
  for (const y of [53, 55, 57, 59, 60, 61]) {
    for (let x = 19; x <= 41; x++) {
      if (!isBodyPixel(g[y][x])) continue;
      if (y >= 59) g[y][x] = y === 61 ? 'p' : x % 2 === 0 ? 'P' : 'r';
      else g[y][x] = 'P';
    }
  }
}

/** Dress bare female S sprite cleanly with PixelLab boots when bootsVisual !== 'bare' */
function applyBootsOnBareS(g: string[][], bootsVis: ArmorTierVisual) {
  if (bootsVis === 'bare') return;
  const isMetal = bootsVis === 'plate' || bootsVis === 'mithril' || bootsVis === 'valkyrie' || bootsVis === 'chain';
  for (let y = 51; y <= 61; y++) {
    for (let x = 19; x <= 41; x++) {
      if (!isBodyPixel(g[y][x])) continue;
      if (y <= 52) g[y][x] = isMetal ? 'w' : 'J';
      else if (y >= 59) g[y][x] = x % 2 === 0 ? 'P' : 'p';
      else g[y][x] = isMetal ? (x < 28 || (x >= 35 && x <= 38) ? 'a' : 'b') : 'P';
    }
  }
}

/** Add anime hair crown + bangs + back locks cleanly onto bare head S (nose/eyes untouched!) */
function applyHairOntoBareS(g: string[][], hairStyle: HairStyle) {
  // Replace bare scalp y=6..10 tokens (4/3) into hair + expand natural hair crown y=3..10
  for (let y = 6; y <= 10; y++) {
    for (let x = 25; x <= 35; x++) {
      if (g[y][x] === '3' || g[y][x] === '4') {
        g[y][x] = y === 6 ? '5' : y === 7 ? '4' : y === 8 ? '2' : '3';
      }
    }
  }

  const hairMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
  const paintHair = (x: number, y: number, tok: string) => {
    if (x < 1 || x >= TMPL_SIZE - 1 || y < 1 || y >= TMPL_SIZE - 1) return;
    g[y][x] = tok;
    hairMask[y][x] = true;
  };

  // Sculpted upper crown dome & sweeping parted anime bangs (NEVER below y=11, NEVER touching eyes/nose!)
  const crownRows: [number, number, number][] = [
    [3, 28, 32],
    [4, 26, 34],
    [5, 25, 35],
    [6, 24, 36],
    [7, 23, 37],
    [8, 23, 37],
    [9, 23, 37],
    [10, 23, 37],
  ];
  for (const [y, x0, x1] of crownRows) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.abs(x - 30);
      if (y === 10 && dx >= 2 && dx <= 3) continue; // gentle arched forehead bangs reveal eyes naturally
      const tok =
        y === 7 && dx <= 4
          ? '1'
          : y <= 5
          ? dx <= 2 ? '3' : '4'
          : y <= 8
          ? dx <= 3 ? '2' : '4'
          : dx <= 1 ? '3' : '5';
      if (g[y][x] === '.' || g[y][x] === '#' || HAIR_SET.has(g[y][x])) {
        paintHair(x, y, tok);
      }
    }
  }
  // Curved center V-lock & outer temple swoops at y=11
  for (const [x, tok] of [[24, '4'], [25, '3'], [29, '3'], [30, '2'], [31, '3'], [35, '3'], [36, '4']] as [number, string][]) {
    if (g[11][x] === '.' || g[11][x] === '#' || HAIR_SET.has(g[11][x])) paintHair(x, 11, tok);
  }

  // Sweeping center & cheek sidelock bangs (only over empty pixels at sides x=24..25 & x=35..36)
  for (let y = 10; y <= 16; y++) {
    for (const sx of [24, 25, 35, 36]) {
      if (g[y][sx] === '.' || g[y][sx] === '#') {
        paintHair(sx, y, y <= 12 ? '3' : y <= 14 ? '4' : '6');
      }
    }
  }

  // Add flowing back-hair strictly into empty pixels behind shoulders/arms (NEVER overwriting skin/arms!)
  const plotAirHair = (x: number, y: number, tok: string) => {
    if (x < 2 || x >= TMPL_SIZE - 2 || y < 2 || y >= TMPL_SIZE - 2) return;
    if (g[y][x] === '.') paintHair(x, y, tok);
  };

  if (hairStyle === 'spiky' || hairStyle === 'wild_mane') {
    for (const [x0, y0, dx, len] of [
      [25, 5, -1, 3],
      [28, 4, -1, 3],
      [32, 4, 1, 3],
      [35, 5, 1, 3],
    ]) {
      for (let s = 0; s < len; s++) {
        const px = x0 + Math.round(dx * s * 0.6);
        const py = y0 - s;
        plotAirHair(px, py, s === len - 1 ? '1' : '3');
        if (s < len - 1) plotAirHair(px - dx, py, '4');
      }
    }
  } else if (hairStyle === 'mohawk') {
    for (let y = 0; y <= 4; y++) {
      for (let x = 28; x <= 32; x++) {
        if (Math.abs(x - 30) <= (y <= 1 ? 1 : 2)) plotAirHair(x, y, y <= 1 ? '1' : '3');
      }
    }
  }

  if (hairStyle === 'long' || hairStyle === 'wavy' || hairStyle === 'hime_cut' || hairStyle === 'wild_mane') {
    const waveMul = hairStyle === 'wavy' || hairStyle === 'wild_mane' ? 2 : 1;
    for (let y = 11; y <= 34; y++) {
      const t = (y - 11) / 23;
      const wing = Math.round(t * 7) + (waveMul === 2 ? Math.round(Math.sin(t * 5) * 1.5) : 0);
      for (let ox = 23 - wing; ox <= 24; ox++) {
        plotAirHair(ox, y, ox <= 24 - wing + 1 ? '6' : t < 0.45 ? '4' : '5');
      }
      for (let ox = 36; ox <= 37 + wing; ox++) {
        plotAirHair(ox, y, ox >= 36 + wing - 1 ? '6' : t < 0.45 ? '4' : '5');
      }
    }
  } else if (hairStyle === 'twintails') {
    for (const side of [-1, 1] as const) {
      plotAirHair(30 + side * 6, 8, 'C');
      plotAirHair(30 + side * 7, 8, 'C');
      for (let y = 9; y <= 36; y++) {
        const t = (y - 9) / 27;
        const cx = 30 + side * (8 + Math.round(Math.sin(t * 2.4) * 3));
        const hw = y < 32 ? 2 : 1;
        for (let dx = -hw; dx <= hw; dx++) {
          plotAirHair(cx + dx, y, dx === 0 && t < 0.55 ? '2' : Math.abs(dx) === hw ? '6' : '4');
        }
      }
    }
  } else if (hairStyle === 'bob') {
    for (let y = 11; y <= 20; y++) {
      const w = y < 17 ? 3 : 2;
      for (const side of [-1, 1] as const) {
        for (let i = 0; i < w; i++) {
          plotAirHair(30 + side * (6 + i), y, i === 0 ? '3' : '5');
        }
      }
    }
  } else if (hairStyle === 'braids') {
    for (const side of [-1, 1] as const) {
      for (let y = 12; y <= 33; y++) {
        const cx = 30 + side * 7 + (y % 3 === 0 ? side : 0);
        plotAirHair(cx, y, y >= 31 ? 'C' : y % 2 === 0 ? '2' : '5');
        plotAirHair(cx + side, y, y >= 31 ? 'C' : '6');
      }
    }
  } else if (hairStyle === 'ponytail' || hairStyle === 'side_ponytail') {
    const startX = hairStyle === 'side_ponytail' ? 37 : 36;
    for (let y = 10; y <= 31; y++) {
      const cx = startX + Math.round(((y - 10) / 21) * 4);
      plotAirHair(cx, y, y === 10 ? 'C' : '3');
      plotAirHair(cx + 1, y, '5');
    }
  } else if (hairStyle === 'noble') {
    for (let x = 26; x <= 34; x++) {
      paintHair(x, 6, x === 30 ? 'T' : 'J');
    }
  }

  outlineNewPixels(g, hairMask);
}

/** Transform generic WALK_TEMPLATES_64 sprite (`dir`) into clean Bare or Silk Dancer or Armored Tier */
function customizeWalkTemplate(
  g: string[][],
  dir: CanonicalDir,
  cfg: CharacterRenderConfig
) {
  const armorVis = cfg.armorVisual || 'valkyrie';
  const bootsVis = cfg.bootsVisual || (armorVis === 'bare' ? 'bare' : armorVis);
  const gender: CharacterGender = cfg.gender || 'female';
  const isMale = gender === 'male';
  const meta = DIR_META[dir];
  const hx = meta.hx;
  const shoulderY = meta.shoulderY;
  const hipY = meta.hipY;

  stripHairBow(g, !isMale && cfg.headVisual === 'valkyrie' && armorVis === 'valkyrie');

  // 1. Hair style reshaping for WALK_TEMPLATES_64 views
  const hs = cfg.hairStyle || 'long';
  const isBackView = dir === 'N' || dir === 'NE' || dir === 'NW';
  const isShortStyle = hs === 'bob' || hs === 'spiky' || hs === 'mohawk' || hs === 'ponytail' || hs === 'side_ponytail' || hs === 'twintails' || hs === 'braids';

  if (isShortStyle) {
    // Cleanly trim wide lower cloak-hair below y=18 (in front/side) or y=22 (in back) ONLY where arms/body aren't lost
    const cutY = isBackView ? (hs === 'bob' ? 23 : 19) : 18;
    for (let y = cutY; y <= 34; y++) {
      for (let x = 0; x < TMPL_SIZE; x++) {
        if (HAIR_SET.has(g[y][x])) {
          if (isBackView && y <= cutY + 1 && Math.abs(x - hx) <= 6) {
            g[y][x] = '6';
          } else {
            g[y][x] = '.';
          }
        }
      }
    }
    cleanOrphanSpecksAndInk(g);
    // Re-seal clean exterior outline right along the trimmed edge!
    const trimMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
    for (let y = cutY - 2; y <= cutY + 2; y++) {
      for (let x = 1; x < TMPL_SIZE - 1; x++) {
        if (isBodyPixel(g[y][x])) trimMask[y][x] = true;
      }
    }
    outlineNewPixels(g, trimMask);
  }

  // Add distinct silhouettes for Twintails / Ponytail / Spiky / Mohawk / Braids
  const hairAddMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
  const addHair = (x: number, y: number, tok: string) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= TMPL_SIZE - 1 || iy < 1 || iy >= TMPL_SIZE - 1) return;
    if (g[iy][ix] === '.' || INK_SET.has(g[iy][ix])) {
      g[iy][ix] = tok;
      hairAddMask[iy][ix] = true;
    }
  };

  if (hs === 'mohawk') {
    for (let y = 0; y <= 5; y++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) <= (y <= 1 ? 1 : 2)) addHair(hx + dx, y, y <= 1 ? '1' : '3');
      }
    }
  } else if (hs === 'spiky' || hs === 'wild_mane') {
    for (const [x0, y0, dx, len] of [
      [hx - 4, 3, -1, 3],
      [hx - 1, 2, -1, 3],
      [hx + 2, 2, 1, 3],
      [hx + 5, 3, 1, 3],
    ]) {
      for (let s = 0; s < len; s++) {
        const px = x0 + Math.round(dx * s * 0.6);
        const py = y0 - s;
        addHair(px, py, s === len - 1 ? '1' : '3');
        if (s < len - 1) addHair(px - dx, py, '4');
      }
    }
  } else if (hs === 'twintails') {
    const offsets = dir === 'E' || dir === 'W' ? [dir === 'E' ? -7 : 7] : [-9, 9];
    for (const ox of offsets) {
      addHair(hx + ox * 0.7, 9, 'C');
      for (let y = 10; y <= 34; y++) {
        const t = (y - 10) / 24;
        const cx = Math.round(hx + ox + Math.sin(t * 2.5) * (ox > 0 ? 2 : -2));
        for (let wx = -1; wx <= 1; wx++) addHair(cx + wx, y, wx === 0 && t < 0.6 ? '2' : '5');
      }
    }
  } else if (hs === 'ponytail' || hs === 'side_ponytail') {
    const tailX = hs === 'side_ponytail' ? hx + 6 : dir === 'E' ? hx - 7 : dir === 'W' ? hx + 7 : hx;
    if (dir !== 'S') {
      addHair(tailX, 9, 'C');
      for (let y = 10; y <= 33; y++) {
        const sw = dir === 'E' ? -Math.round((y - 10) * 0.22) : dir === 'W' ? Math.round((y - 10) * 0.22) : 0;
        for (let wx = -1; wx <= 2; wx++) addHair(tailX + sw + wx, y, wx === 0 ? '2' : '4');
      }
    } else {
      for (let y = 13; y <= 30; y++) {
        addHair(hx + 7, y, '4');
        addHair(hx + 8, y, '6');
      }
    }
  } else if (hs === 'braids') {
    for (const side of [-1, 1] as const) {
      for (let y = 14; y <= 33; y++) {
        const bx = hx + side * 6 + (y % 3 === 0 ? side : 0);
        addHair(bx, y, y >= 31 ? 'C' : y % 2 === 0 ? '2' : '5');
      }
    }
  }
  outlineNewPixels(g, hairAddMask);

  // 2. Outfit transformation (`bare`, `silk`, `cloth`, `plate..relic`) & Gender anatomy (`male` vs `female`)
  if (armorVis === 'bare' && !isMale) {
    // Strip cape/skirt overhang outside core body legs (y >= 31) cleanly!
    for (let y = 27; y <= 52; y++) {
      for (let x = 0; x < TMPL_SIZE; x++) {
        const ch = g[y][x];
        if (BOW_OR_CLOAK_SET.has(ch) && (y >= 38 || Math.abs(x - hx) > 6)) {
          g[y][x] = '.';
        }
      }
    }
    // Re-tone torso/hip armor pixels smoothly to natural skin without changing body contour!
    for (let y = shoulderY - 1; y <= 46; y++) {
      for (let x = 0; x < TMPL_SIZE; x++) {
        const ch = g[y][x];
        if (ARMOR_SET.has(ch) || BOW_OR_CLOAK_SET.has(ch)) {
          g[y][x] = inferSkinToken(ch, y, hx, x);
        }
      }
    }
    if (bootsVis === 'bare') {
      for (let y = 47; y <= 62; y++) {
        for (let x = 0; x < TMPL_SIZE; x++) {
          if (ARMOR_SET.has(g[y][x]) || BOW_OR_CLOAK_SET.has(g[y][x])) {
            g[y][x] = inferSkinToken(g[y][x], y, hx, x);
          }
        }
      }
    }
    stripStrayAirSpecks(g);
    const cleanMask = Array.from({ length: TMPL_SIZE }, (_, yy) =>
      Array.from({ length: TMPL_SIZE }, (_, xx) => yy >= 26 && isBodyPixel(g[yy][xx]))
    );
    outlineNewPixels(g, cleanMask);
  } else if (armorVis === 'silk' && !isMale) {
    // Silk Dancer across side/back views: bikini top (y<=24), bare midriff (y=25..31), high-cut briefs (y=32..36), sheer sash wings!
    for (let y = 25; y <= 31; y++) {
      for (let x = hx - 6; x <= hx + 6; x++) {
        if (ARMOR_SET.has(g[y][x]) || BOW_OR_CLOAK_SET.has(g[y][x])) {
          g[y][x] = inferSkinToken(g[y][x], y, hx, x);
        }
      }
    }
    for (let y = 37; y <= 47; y++) {
      for (let x = hx - 5; x <= hx + 5; x++) {
        if (ARMOR_SET.has(g[y][x])) g[y][x] = inferSkinToken(g[y][x], y, hx, x);
      }
    }
    if (bootsVis === 'bare' || bootsVis === 'silk') {
      // Strapped sandals look on calves/ankles
      for (let y = 48; y <= 57; y++) {
        for (let x = 0; x < TMPL_SIZE; x++) {
          if (ARMOR_SET.has(g[y][x]) || BOW_OR_CLOAK_SET.has(g[y][x])) {
            g[y][x] = y % 3 === 0 ? 'P' : inferSkinToken(g[y][x], y, hx, x);
          }
        }
      }
    }
  } else if (armorVis === 'cloth') {
    // Scholar/Mage robes: extend soft cloak-skirt down smoothly over mid-thighs (y=38..48) without any gaps!
    const skirtMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
    for (let y = 38; y <= 48; y++) {
      for (let x = hx - 8; x <= hx + 8; x++) {
        if (SKIN_SET.has(g[y][x])) {
          g[y][x] = y === 48 ? 'J' : Math.abs(x - hx) <= 2 ? 'u' : 'V';
          skirtMask[y][x] = true;
        }
      }
    }
    outlineNewPixels(g, skirtMask);
  } else if (armorVis === 'plate' || armorVis === 'mithril' || armorVis === 'relic' || armorVis === 'chain') {
    // Full armored greaves over bare thigh skin (y=41..53)
    for (let y = 41; y <= 53; y++) {
      for (let x = hx - 9; x <= hx + 9; x++) {
        if (SKIN_SET.has(g[y][x])) {
          g[y][x] = Math.abs(x - hx) <= 3 ? 'a' : 'b';
        }
      }
    }
  }

  // 3. Masculine Male Silhouette Transform (`gender === 'male'`)
  if (isMale) {
    // Remove female bust cleavage skin (y=17..26) -> turn into muscular pecs (bare/silk) or solid cuirass!
    for (let y = 17; y <= 26; y++) {
      for (let x = hx - 6; x <= hx + 6; x++) {
        if (SKIN_SET.has(g[y][x]) && y >= 18) {
          if (armorVis === 'bare' || (armorVis === 'silk' && Math.abs(x - hx) <= 2)) {
            g[y][x] = Math.abs(x - hx) === 0 ? 'y' : 's';
          } else {
            g[y][x] = y <= 19 ? 'J' : Math.abs(x - hx) <= 2 ? 'A' : 'a';
          }
        }
      }
    }
    if (armorVis === 'bare') {
      // Bare chested warrior + dark warrior shorts/pants
      for (let y = 17; y <= 34; y++) {
        for (let x = hx - 8; x <= hx + 8; x++) {
          if (ARMOR_SET.has(g[y][x]) || BOW_OR_CLOAK_SET.has(g[y][x])) {
            g[y][x] = Math.abs(x - hx) === 0 ? 'y' : inferSkinToken(g[y][x], y, hx, x);
          }
        }
      }
      for (let y = 35; y <= 46; y++) {
        for (let x = hx - 8; x <= hx + 8; x++) {
          if (SKIN_SET.has(g[y][x]) || ARMOR_SET.has(g[y][x])) {
            g[y][x] = Math.abs(x - hx) <= 2 ? 'b' : 'B';
          }
        }
      }
    } else {
      // Trousers/greaves instead of bare thighs + remove fluttering dress skirt cape wings & border trim on non-cloaked sets
      const keepCape = armorVis === 'cloth' || armorVis === 'valkyrie' || armorVis === 'relic' || armorVis === 'mithril';
      for (let y = 34; y <= 53; y++) {
        for (let x = 0; x < TMPL_SIZE; x++) {
          const ch = g[y][x];
          const isOuterWing = !keepCape && (BOW_OR_CLOAK_SET.has(ch) || ((ch === 'l' || ch === 'R') && y >= 43)) && Math.abs(x - hx) >= 6;
          if (isOuterWing) {
            g[y][x] = '.';
          } else if (SKIN_SET.has(ch)) {
            g[y][x] = Math.abs(x - hx) <= 3 ? 'b' : 'B';
          }
        }
      }
    }
    // Broaden upper torso/shoulders cleanly by +1px outward on non-profile views (sealed strictly on new edge!)
    if (!meta.isSide) {
      const shExpand = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
      const snap = g.map((r) => [...r]);
      for (let y = 18; y <= 28; y++) {
        for (let x = 2; x < TMPL_SIZE - 2; x++) {
          if (isBodyPixel(snap[y][x]) && (snap[y][x - 1] === '.' || INK_SET.has(snap[y][x - 1])) && x < hx) {
            g[y][x - 1] = armorVis === 'bare' ? 's' : 'a';
            shExpand[y][x - 1] = true;
          }
          if (isBodyPixel(snap[y][x]) && (snap[y][x + 1] === '.' || INK_SET.has(snap[y][x + 1])) && x > hx) {
            g[y][x + 1] = armorVis === 'bare' ? 'y' : 'b';
            shExpand[y][x + 1] = true;
          }
        }
      }
      outlineNewPixels(g, shExpand);
    }
  }
  cleanOrphanSpecksAndInk(g);
}

/** Add pointed Elf ears, fluffy Foxkin ears + tail, and subtle Headgear strictly over clean rest template */
function applyHeritageAndHeadgear(
  g: string[][],
  dir: CanonicalDir,
  cfg: CharacterRenderConfig
) {
  const meta = DIR_META[dir];
  const hx = meta.hx;
  const addMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
  const paint = (x: number, y: number, tok: string) => {
    if (x < 1 || x >= TMPL_SIZE - 1 || y < 1 || y >= TMPL_SIZE - 1) return;
    g[y][x] = tok;
    addMask[y][x] = true;
  };

  if (cfg.heritage === 'elf') {
    for (const side of [-1, 1] as const) {
      if (dir === 'E' && side === -1) continue;
      if (dir === 'W' && side === 1) continue;
      paint(hx + side * 6, 11, 's');
      paint(hx + side * 7, 10, 'f');
      paint(hx + side * 8, 9, 'S');
    }
  } else if (cfg.heritage === 'foxkin') {
    for (const side of [-1, 1] as const) {
      const ex = hx + side * 4;
      paint(ex, 2, '2');
      paint(ex - side, 3, '4');
      paint(ex, 3, 'S');
      paint(ex + side, 3, '5');
      paint(ex - side, 4, '3');
      paint(ex, 4, 's');
      paint(ex + side, 4, '5');
    }
    // Fluffy white-tipped tail curving cleanly behind right hip
    const tailSide = dir === 'E' ? -1 : 1;
    const pts: [number, number, string][] = [
      [hx + tailSide * 7, 37, '5'], [hx + tailSide * 8, 36, '4'], [hx + tailSide * 9, 35, '3'],
      [hx + tailSide * 10, 34, '2'], [hx + tailSide * 10, 33, 'S'], [hx + tailSide * 11, 32, 'W'],
      [hx + tailSide * 9, 36, '5'], [hx + tailSide * 10, 35, '4'],
    ];
    for (const [tx, ty, tok] of pts) {
      if (g[ty]?.[tx] === '.') paint(tx, ty, tok);
    }
  }

  // Headgear
  const hv = cfg.headVisual;
  if (hv && hv !== 'bare' && hv !== 'silk') {
    if (hv === 'valkyrie' || hv === 'mithril') {
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.abs(dx) <= 1) paint(hx + dx, 6, 'T');
        else paint(hx + dx, 6, 'J');
      }
      if (hv === 'valkyrie') {
        for (const side of [-1, 1] as const) {
          paint(hx + side * 5, 5, 'w');
          paint(hx + side * 6, 3, 'w');
          paint(hx + side * 6, 4, 'H');
          paint(hx + side * 7, 2, 'I');
        }
      }
    } else if (hv === 'cloth') {
      // Crisp PixelLab pointed witch/mage hat
      for (let dx = -8; dx <= 8; dx++) paint(hx + dx, 6, Math.abs(dx) <= 3 ? 'J' : 'h');
      for (let y = 1; y <= 5; y++) {
        const hw = Math.max(1, 5 - (5 - y));
        for (let dx = -hw; dx <= hw; dx++) paint(hx + dx - (y <= 2 ? 1 : 0), y, y === 5 ? 'J' : dx < 0 ? 'H' : 'h');
      }
    } else if (hv === 'plate' || hv === 'chain') {
      for (let y = 2; y <= 6; y++) {
        const hw = y === 2 ? 3 : 5;
        for (let dx = -hw; dx <= hw; dx++) paint(hx + dx, y, dx < 0 ? 'w' : 'n');
      }
      paint(hx, 0, 'C');
      paint(hx, 1, 'C');
    } else if (hv === 'leather') {
      for (let y = 2; y <= 6; y++) {
        const hw = y === 2 ? 4 : 5;
        for (let dx = -hw; dx <= hw; dx++) paint(hx + dx, y, 'P');
      }
    } else if (hv === 'relic') {
      for (const side of [-1, 1] as const) {
        paint(hx + side * 4, 3, 'J');
        paint(hx + side * 5, 2, 'J');
        paint(hx + side * 6, 1, 'w');
      }
    }
  }

  outlineNewPixels(g, addMask);
}

/** Assemble clean, rest-pose 64x64 token template for any character customization + direction */
const REST_TEMPLATE_CACHE = new Map<string, string[][]>();

function getRestTemplate(cfg: CharacterRenderConfig, dir: CanonicalDir): string[][] {
  const key = [
    cfg.gender || 'female',
    cfg.heritage || 'human',
    cfg.bodyType,
    cfg.hairStyle,
    cfg.armorVisual,
    cfg.bootsVisual || '',
    cfg.headVisual || '',
    dir,
  ].join('|');

  const hit = REST_TEMPLATE_CACHE.get(key);
  if (hit) return hit;

  const isFemale = (cfg.gender || 'female') === 'female';
  const armorVis = cfg.armorVisual || 'valkyrie';
  let g: string[][];

  if (isFemale && armorVis === 'bare') {
    if (dir === 'S') {
      g = cloneGrid(FEMALE_BARE_S);
      applyHairOntoBareS(g, cfg.hairStyle || 'long');
      applyBootsOnBareS(g, cfg.bootsVisual || 'bare');
    } else if (dir === 'SE' || dir === 'SW') {
      const seGrid = cloneGrid(FEMALE_BIKINI_SE);
      stripStrayAirSpecks(seGrid);
      for (let y = 0; y < TMPL_SIZE; y++) {
        for (let x = 0; x < TMPL_SIZE; x++) {
          const ch = seGrid[y][x];
          if (ch === 'T') seGrid[y][x] = '4';
          else if (ch === 'I' && (y < 10 || x < 24)) seGrid[y][x] = '.';
          else if (ARMOR_SET.has(ch) || ch === 'A' || ch === 'a' || ch === 'B' || ch === 'b') {
            if (y < 53 || (cfg.bootsVisual || 'bare') === 'bare') {
              seGrid[y][x] = inferSkinToken(ch, y, 31, x);
            }
          }
        }
      }
      g = dir === 'SW' ? mirrorGrid(seGrid.map((r) => r.join(''))).map((r) => [...r]) : seGrid;
    } else {
      g = cloneGrid(WALK_TEMPLATES_64[dir][0]);
      customizeWalkTemplate(g, dir, cfg);
    }
  } else if (isFemale && armorVis === 'silk') {
    if (dir === 'SE' || dir === 'SW') {
      const seGrid = cloneGrid(FEMALE_BIKINI_SE);
      stripStrayAirSpecks(seGrid);
      for (let y = 0; y < TMPL_SIZE; y++) {
        for (let x = 0; x < TMPL_SIZE; x++) {
          if (seGrid[y][x] === 'I' && (y < 10 || x < 24)) seGrid[y][x] = '.';
          if (seGrid[y][x] === 'T' && y < 10) seGrid[y][x] = 'J';
        }
      }
      // Subtle flowing translucent hip sash trailing from right/back waist
      const sashMask = Array.from({ length: TMPL_SIZE }, () => Array(TMPL_SIZE).fill(false));
      for (let y = 34; y <= 48; y++) {
        const x = 19 - Math.round(((y - 34) / 14) * 3);
        if (seGrid[y][x] === '.') {
          seGrid[y][x] = y < 40 ? 'C' : 'u';
          seGrid[y][x + 1] = 'V';
          sashMask[y][x] = true;
          sashMask[y][x + 1] = true;
        }
      }
      outlineNewPixels(seGrid, sashMask);
      g = dir === 'SW' ? mirrorGrid(seGrid.map((r) => r.join(''))).map((r) => [...r]) : seGrid;
    } else if (dir === 'S') {
      g = cloneGrid(FEMALE_BARE_S);
      applyHairOntoBareS(g, cfg.hairStyle || 'long');
      dressBareFemaleAsSilkS(g);
    } else {
      g = cloneGrid(WALK_TEMPLATES_64[dir][0]);
      customizeWalkTemplate(g, dir, cfg);
    }
  } else {
    g = cloneGrid(WALK_TEMPLATES_64[dir][0]);
    customizeWalkTemplate(g, dir, cfg);
  }

  applyHeritageAndHeadgear(g, dir, cfg);

  if (REST_TEMPLATE_CACHE.size > 400) {
    const first = REST_TEMPLATE_CACHE.keys().next().value;
    if (first) REST_TEMPLATE_CACHE.delete(first);
  }
  REST_TEMPLATE_CACHE.set(key, g);
  return g;
}

// =========================================================================
// RIGGED ANIMATION ENGINE: ZERO-TEAR SOLID SUB-PART COMPOSITING + WEAPON + FX
// =========================================================================

class FrameBuffer {
  readonly r = new Uint8Array(BUF_W * BUF_H);
  readonly g = new Uint8Array(BUF_W * BUF_H);
  readonly b = new Uint8Array(BUF_W * BUF_H);
  readonly a = new Uint8Array(BUF_W * BUF_H);

  plot(x: number, y: number, col: RGB) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= BUF_W || iy < 0 || iy >= BUF_H) return;
    const i = iy * BUF_W + ix;
    this.r[i] = col[0];
    this.g[i] = col[1];
    this.b[i] = col[2];
    this.a[i] = 255;
  }

  plotToken(x: number, y: number, tok: string, pal: TokenPalette) {
    if (tok === '.') return;
    const col = pal[tok];
    if (!col) return;
    this.plot(x, y, col);
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = BUF_W;
    c.height = BUF_H;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(BUF_W, BUF_H);
    for (let i = 0; i < BUF_W * BUF_H; i++) {
      if (!this.a[i]) continue;
      const o = i * 4;
      img.data[o] = this.r[i];
      img.data[o + 1] = this.g[i];
      img.data[o + 2] = this.b[i];
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

/** Paint a 1px dark outline around pixels belonging strictly to `mask` (newly drawn gear/weapon/slash) */
function drawOutlinedGearPixels(
  fb: FrameBuffer,
  points: { x: number; y: number; col: RGB; outline?: boolean }[]
) {
  const placed = new Set<number>();
  for (const pt of points) {
    const ix = Math.round(pt.x);
    const iy = Math.round(pt.y);
    if (ix < 1 || ix >= BUF_W - 1 || iy < 1 || iy >= BUF_H - 1) continue;
    if (pt.outline !== false) placed.add(iy * BUF_W + ix);
  }
  // Outline only on background/transparent pixels adjacent to THIS gear
  for (const key of placed) {
    const px = key % BUF_W;
    const py = Math.floor(key / BUF_W);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nx = px + dx;
      const ny = py + dy;
      const nk = ny * BUF_W + nx;
      if (!placed.has(nk) && !fb.a[nk]) {
        fb.plot(nx, ny, [13, 8, 22]);
      }
    }
  }
  for (const pt of points) {
    fb.plot(pt.x, pt.y, pt.col);
  }
}

function renderAnimatedSprite(
  cfg: CharacterRenderConfig,
  dir: CanonicalDir,
  walkIdx: number,
  attackIdx: number,
  idleIdx: number
): HTMLCanvasElement {
  const fb = new FrameBuffer();
  const rest = getRestTemplate(cfg, dir);
  const pal = buildTokenPalette(cfg);
  const meta = DIR_META[dir];

  const isBareFemaleS = (cfg.gender || 'female') === 'female' && cfg.armorVisual === 'bare' && dir === 'S';
  const isSilkFemaleS = (cfg.gender || 'female') === 'female' && cfg.armorVisual === 'silk' && dir === 'S';
  const eyeRow = isBareFemaleS || isSilkFemaleS ? 12 : meta.eyeY;
  const centerX = isBareFemaleS || isSilkFemaleS ? 30 : meta.hx;
  const shoulderY = meta.shoulderY;
  const hipY = meta.hipY;

  const isWalking = walkIdx > 0;
  const isAttacking = attackIdx > 0;
  const isBlinking = !isWalking && !isAttacking && idleIdx === 6 && eyeRow >= 0;

  // Compute crisp integer offsets (NO non-uniform row shearing -> ZERO tearing!)
  const [ux, uy] = DIR_VEC[dir];
  const wAng = (walkIdx / 8) * Math.PI * 2;
  const strideSin = isWalking ? Math.sin(wAng) : 0;

  // Breathing / stride bounce (solid integer -1 or 0)
  const upperDY = isAttacking
    ? [0, 1, 1, 0, 1, 1, 0, 0][attackIdx]
    : isWalking
    ? walkIdx % 4 === 1 || walkIdx % 4 === 3 ? -1 : 0
    : idleIdx >= 2 && idleIdx <= 5 ? -1 : 0;

  const lungeDX = isAttacking ? Math.round(ux * [0, -1, -2, 2, 3, 3, 2, 1][attackIdx]) : 0;

  // Left/Right leg rigid step offsets
  let rLegDX = 0;
  let rLegDY = 0;
  let lLegDX = 0;
  let lLegDY = 0;
  if (isWalking) {
    const lPhase = Math.sin(wAng);
    const rPhase = -lPhase;
    const strideX = Math.abs(ux) > 0.35 ? (ux >= 0 ? 2 : -2) : 1;
    lLegDX = Math.round(lPhase * strideX);
    rLegDX = Math.round(rPhase * strideX);
    lLegDY = lPhase > 0.35 ? -1 : 0;
    rLegDY = rPhase > 0.35 ? -1 : 0;
    // Slight ground plant separation in S/N views
    if (Math.abs(ux) < 0.25) {
      lLegDY = walkIdx === 1 || walkIdx === 2 ? -2 : walkIdx === 3 ? -1 : 0;
      rLegDY = walkIdx === 5 || walkIdx === 6 ? -2 : walkIdx === 7 ? -1 : 0;
      lLegDX = 0;
    }
  }
  // Pelvis / belt / skirt boundary sits at y = 39 so upper torso owns full hips, and legs tuck cleanly 3px behind y = 37..39!
  const hipSplitY = hipY + 3; // 39

  if (isAttacking) {
    const spread = [0, 1, 1, 2, 2, 2, 1, 0][attackIdx];
    const dirSign = ux >= 0 ? 1 : -1;
    lLegDX = lungeDX + (Math.abs(ux) > 0.25 ? dirSign * spread : -1);
    rLegDX = lungeDX - (Math.abs(ux) > 0.25 ? dirSign * Math.min(1, spread) : -1);
  } else if (isWalking) {
    lLegDX = Math.round(lLegDX);
    rLegDX = Math.round(rLegDX);
  }

  const chestHalfW = cfg.gender === 'male' ? 8 : 7;

  // Layer 1: Rigid Left & Right Legs (y = 39..63) with upward 3px hip-joint tuck behind pelvis/skirt so ZERO gap opens!
  const drawLegBlock = (side: 'L' | 'R', dx: number, dy: number) => {
    for (let y = hipSplitY; y < TMPL_SIZE; y++) {
      for (let x = 0; x < TMPL_SIZE; x++) {
        const ch = rest[y][x];
        if (ch === '.') continue;
        const isCapeWing = BOW_OR_CLOAK_SET.has(ch) && Math.abs(x - centerX) >= 7;
        if (isCapeWing) continue;

        const belongs = side === 'R' ? x <= meta.legSplitX : x > meta.legSplitX;
        if (!belongs) continue;

        fb.plotToken(PAD + x + dx, PAD + y + dy, ch, pal);
        // 3px upward hip-joint bridge behind pelvis/skirt
        if (y === hipSplitY && isBodyPixel(ch)) {
          fb.plotToken(PAD + x + dx, PAD + y + dy - 1, ch, pal);
          fb.plotToken(PAD + x + dx, PAD + y + dy - 2, ch, pal);
          fb.plotToken(PAD + x + dx, PAD + y + dy - 3, ch, pal);
        }
      }
    }
  };

  drawLegBlock('R', rLegDX, rLegDY);
  drawLegBlock('L', lLegDX, lLegDY);

  // Layer 2: Cape Wings (outer cloth/sash anchored solidly to lungeDX, swaying gently on idle/walk with 1px inner seal!)
  const capeSwayDX = isWalking ? Math.round(strideSin) : isAttacking ? 0 : idleIdx >= 4 ? 1 : 0;
  for (let y = shoulderY + 6; y < TMPL_SIZE; y++) {
    for (let x = 0; x < TMPL_SIZE; x++) {
      const ch = rest[y][x];
      if (ch === '.') continue;
      const isCapeWing = BOW_OR_CLOAK_SET.has(ch) && Math.abs(x - centerX) >= 7 && y >= 37;
      if (!isCapeWing) continue;
      fb.plotToken(PAD + x + lungeDX + capeSwayDX, PAD + y + upperDY, ch, pal);
      if (capeSwayDX !== 0) {
        fb.plotToken(PAD + x + lungeDX, PAD + y + upperDY, ch, pal);
      }
    }
  }

  // Layer 3: Solid Upper Body (Head + Neck + Torso + Pelvis/Skirt + Arms) shifted strictly as ONE intact rigid block!
  const armSwingL = isWalking ? Math.round(-strideSin * 1.2) : 0;
  const armSwingR = isWalking ? Math.round(strideSin * 1.2) : 0;

  for (let y = 0; y <= hipSplitY; y++) {
    for (let x = 0; x < TMPL_SIZE; x++) {
      let ch = rest[y][x];
      if (ch === '.') continue;

      if (isBlinking && (y === eyeRow || y === eyeRow - 1)) {
        const isIrisOrGlare = ch === 'E' || ch === 'I' || ch === 'i';
        const isNoseCenter = Math.abs(x - centerX) <= 1 && (dir === 'S' || dir === 'SE' || dir === 'SW');
        if (isIrisOrGlare && !isNoseCenter) {
          ch = y === eyeRow ? 'i' : 's';
        }
      }

      let ax = 0;
      if (y >= shoulderY + 9 && y <= hipY && Math.abs(x - centerX) >= chestHalfW && !BOW_OR_CLOAK_SET.has(ch)) {
        ax = x < centerX ? armSwingR : armSwingL;
      }

      fb.plotToken(PAD + x + lungeDX + ax, PAD + y + upperDY, ch, pal);

      // Waist-seam bridge when upper torso rises `-1px`
      if (y === hipSplitY && upperDY < 0) {
        fb.plotToken(PAD + x + lungeDX, PAD + y, ch, pal);
      }
    }
  }

  // Layer 4: Amulet chest glint
  if (cfg.hasAmulet && uy > -0.35) {
    fb.plot(PAD + centerX + lungeDX, PAD + shoulderY + 3 + upperDY, parseHex(ARMOR_PALETTES[cfg.armorVisual].gem));
  }

  // Layer 5: Hand Joints + Offhand + Weapon + Kinetic Crescent Slash
  // Weapon hand position anchored cleanly in front of right wrist (swapped symmetrically on W/NW/SW)
  const handOnLeftScreen = dir === 'S' || dir === 'SW' || dir === 'W' || dir === 'NW';
  const baseHandX =
    PAD +
    lungeDX +
    (dir === 'S' ? 20 : dir === 'SE' ? 25 : dir === 'E' ? 32 : dir === 'NE' ? 37 : dir === 'N' ? 39 : dir === 'NW' ? 25 : dir === 'W' ? 28 : 22);
  const baseHandY = PAD + upperDY + 39;

  // Dynamic attack reach & swing angle
  let wpnHandX = baseHandX + (handOnLeftScreen ? armSwingR : armSwingL);
  let wpnHandY = baseHandY;
  let bladeAngle = dir === 'E' || dir === 'SE' || dir === 'NE' ? 0.85 : -2.25;

  if (isAttacking) {
    const reach = [0, -2, -3, 3, 5, 5, 3, 1][attackIdx];
    const lift = [0, -5, -7, -1, 1, 2, 1, 0][attackIdx];
    wpnHandX = baseHandX + Math.round(ux * reach + (handOnLeftScreen ? -1 : 1));
    wpnHandY = baseHandY + lift;

    // Draw clean connected shaded arm bridge from shoulder/elbow to lunged weapon hand
    const shX = PAD + lungeDX + (handOnLeftScreen ? centerX - 6 : centerX + 6);
    const shY = PAD + upperDY + shoulderY + 5;
    const armPts: { x: number; y: number; col: RGB }[] = [];
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const bx = shX + (wpnHandX - shX) * t;
      const by = shY + (wpnHandY - shY) * t;
      const col = cfg.armorVisual === 'bare' || cfg.armorVisual === 'silk' ? pal.s : pal.b;
      armPts.push({ x: bx, y: by, col });
      armPts.push({ x: bx, y: by + 1, col: pal.y });
    }
    drawOutlinedGearPixels(fb, armPts);

    const dirSign = ux >= -0.1 ? 1 : -1;
    const atkAngles = [0, -2.5, -2.8, -0.5, 0.45, 1.05, 1.3, 1.45];
    bladeAngle = dirSign >= 0 ? atkAngles[attackIdx] : Math.PI - atkAngles[attackIdx];
  } else if (cfg.weaponStyle === 'staff' || cfg.weaponStyle === 'bow') {
    bladeAngle = -Math.PI / 2;
  }

  // Offhand gear (Shield / Tome / Orb)
  if (cfg.offhandVisual && cfg.offhandVisual !== 'none') {
    const ohX = PAD + lungeDX + (handOnLeftScreen ? centerX + 9 : centerX - 9);
    const ohY = PAD + upperDY + 37;
    const oCol = parseHex(cfg.offhandTint || ARMOR_PALETTES[cfg.armorVisual].main);
    const oTrim = pal.J;
    const pts: { x: number; y: number; col: RGB }[] = [];
    if (cfg.offhandVisual === 'shield') {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (Math.abs(dx) === 3 && Math.abs(dy) >= 3) continue;
          const border = Math.abs(dx) === 3 || Math.abs(dy) === 4;
          pts.push({ x: ohX + dx, y: ohY + dy, col: border ? oTrim : dx < 0 ? shadeRgb(oCol, 28) : oCol });
        }
      }
    } else if (cfg.offhandVisual === 'tome') {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          pts.push({ x: ohX + dx, y: ohY + dy, col: dx === 0 && dy === 0 ? oTrim : oCol });
        }
      }
    } else if (cfg.offhandVisual === 'orb') {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy <= 4) pts.push({ x: ohX + dx, y: ohY - 1 + dy, col: dx < 0 && dy < 0 ? [254, 254, 254] : oCol });
        }
      }
    }
    drawOutlinedGearPixels(fb, pts);
  }

  // Weapon (sword, greatsword, dagger, axe, staff, bow)
  if (cfg.weaponStyle) {
    const wStyle = cfg.weaponStyle;
    const wCol = parseHex(cfg.weaponTint || '#8FA8C8');
    const wIce = shadeRgb(wCol, 45);
    const wWhite: RGB = [245, 250, 255];
    const pts: { x: number; y: number; col: RGB }[] = [];

    const addLocal = (lx: number, ly: number, col: RGB) => {
      const rx = wpnHandX + lx * Math.cos(bladeAngle) - ly * Math.sin(bladeAngle);
      const ry = wpnHandY + lx * Math.sin(bladeAngle) + ly * Math.cos(bladeAngle);
      pts.push({ x: rx, y: ry, col });
    };

    if (wStyle === 'sword' || wStyle === 'greatsword' || wStyle === 'dagger') {
      const len = wStyle === 'greatsword' ? 16 : wStyle === 'sword' ? 11 : 7;
      for (let d = 0; d <= len; d += 0.5) {
        if (d <= 2) {
          addLocal(d, 0, pal.P);
        } else if (d === 2.5 || d === 3) {
          for (let g = -2; g <= 2; g += 0.5) addLocal(d, g, Math.abs(g) < 0.6 ? wIce : pal.J);
        } else {
          const halfW = wStyle === 'greatsword' ? 1 : 0.5;
          for (let g = -halfW; g <= halfW; g += 0.5) {
            addLocal(d, g, g < 0 || d >= len - 1 ? wWhite : d % 2 === 0 ? wIce : wCol);
          }
        }
      }
    } else if (wStyle === 'axe') {
      for (let d = -2; d <= 12; d += 0.5) addLocal(d, 0, d >= 11 ? pal.J : pal.P);
      for (let d = 8; d <= 13; d += 0.5) {
        for (let g = 1; g <= 4; g += 0.5) {
          if (Math.abs(d - 10.5) + (4 - g) <= 3.5) addLocal(d, g, g >= 3.5 ? wWhite : wCol);
        }
      }
    } else if (wStyle === 'staff') {
      for (let d = -4; d <= 14; d += 0.5) addLocal(d, 0, d === -4 || d === 13 ? pal.J : pal.P);
      const staffGem = parseHex(cfg.weaponGlow || cfg.weaponTint || '#60A5FA');
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = 14; dx <= 16; dx++) addLocal(dx, dy, dx === 14 && dy === -1 ? wWhite : staffGem);
      }
    } else if (wStyle === 'bow') {
      for (let g = -7; g <= 7; g += 0.5) {
        const bend = Math.round(Math.abs(g) * 0.35);
        addLocal(2 - bend, g, Math.abs(g) < 2 ? pal.J : pal.P);
        addLocal(-1, g, wWhite);
      }
    }
    drawOutlinedGearPixels(fb, pts);

    // 3-band glowing kinetic slash arc at melee impact frames (3..5)
    if (isAttacking && attackIdx >= 3 && attackIdx <= 5 && wStyle !== 'staff' && wStyle !== 'bow') {
      const slashCol = parseHex(cfg.weaponGlow || cfg.weaponTint || '#7DD3FC');
      const slashDk = mixRgb(slashCol, [75, 34, 93], 0.6);
      const rad = wStyle === 'greatsword' ? 16 : wStyle === 'dagger' ? 9 : 13;
      const dirSign = ux >= -0.1 ? 1 : -1;
      for (let off = -0.95; off <= 0.45; off += 0.08) {
        const a = bladeAngle - dirSign * off;
        const sx = wpnHandX + Math.cos(a) * rad;
        const sy = wpnHandY + Math.sin(a) * rad;
        fb.plot(sx, sy, Math.abs(off) < 0.25 ? wWhite : slashCol);
        fb.plot(sx - dirSign, sy, Math.abs(off) < 0.45 ? slashCol : slashDk);
      }
    }
  }

  // Layer 6: Emotes ('shy', 'happy', 'angry') drawn cleanly over cheek & brow!
  const emote = cfg.emote || 'none';
  if (emote !== 'none') {
    const pulse = idleIdx & 1;
    const exCenter = PAD + centerX + lungeDX;
    const eyHead = PAD + upperDY + 12;

    if (emote === 'shy') {
      // Soft PixelLab rose cheek blush + animated cyan/white sweatdrops from south-east_4e6a391a.png!
      const blush: RGB = [238, 124, 118];
      if (uy > -0.35) {
        fb.plot(exCenter - 3, eyHead + 1, blush);
        fb.plot(exCenter - 2, eyHead + 1, blush);
        fb.plot(exCenter + 2, eyHead + 1, blush);
        fb.plot(exCenter + 3, eyHead + 1, blush);
      }
      const ew: RGB = [254, 254, 254];
      const ec1: RGB = [192, 223, 237];
      const ec2: RGB = [125, 211, 252];
      const d = pulse;
      for (const [px, py, col] of [
        [exCenter - 10 - d, eyHead - 6, ec1],
        [exCenter - 9 - d, eyHead - 5, ew],
        [exCenter - 8 - d, eyHead - 4, ew],
        [exCenter - 11 - d, eyHead + 1, ew],
        [exCenter - 10 - d, eyHead + 2, ec2],
        [exCenter + 8 + d, eyHead - 6, ec1],
        [exCenter + 9 + d, eyHead - 5, ew],
        [exCenter + 10 + d, eyHead + 1, ew],
        [exCenter + 10 + d, eyHead + 2, ec2],
      ] as [number, number, RGB][]) {
        fb.plot(px, py, col);
      }
    } else if (emote === 'happy') {
      const dy = pulse === 1 ? -1 : 0;
      const hx = exCenter + 7;
      const hy = eyHead - 9 + dy;
      const heart = [
        '.##.##.',
        '#PL#PP#',
        '#PPPPP#',
        '.#PPP#.',
        '..#P#..',
        '...#...',
      ];
      for (let y = 0; y < heart.length; y++) {
        for (let x = 0; x < heart[y].length; x++) {
          const ch = heart[y][x];
          if (ch === '.') continue;
          const col: RGB = ch === '#' ? [13, 8, 22] : ch === 'L' ? [254, 205, 211] : [244, 114, 182];
          fb.plot(hx + x - 3, hy + y - 2, col);
        }
      }
      fb.plot(exCenter - 8, eyHead - 7 - dy, [253, 224, 71]);
    } else if (emote === 'angry') {
      const vx = exCenter + 7;
      const vy = eyHead - 7 - pulse;
      const red: RGB = [239, 68, 68];
      const hi: RGB = [252, 165, 165];
      for (const [px, py, col] of [
        [vx - 1, vy - 1, red],
        [vx + 1, vy - 1, red],
        [vx - 2, vy, hi],
        [vx, vy, [13, 8, 22]],
        [vx + 2, vy, hi],
        [vx - 1, vy + 1, red],
        [vx + 1, vy + 1, red],
      ] as [number, number, RGB][]) {
        fb.plot(px, py, col);
      }
    }
  }

  return fb.toCanvas();
}

const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 1200;

function getCachedSprite(cfg: CharacterRenderConfig, dir: CanonicalDir): HTMLCanvasElement {
  const isWalking = Math.abs(cfg.walkPhase) > 0.05;
  const walkIdx = isWalking ? Math.floor(((cfg.walkPhase % (Math.PI * 2)) / (Math.PI * 2)) * 8 + 8) % 8 : 0;
  const attackIdx = cfg.attackSwing > 0.02 ? Math.min(7, Math.max(1, Math.ceil((1 - cfg.attackSwing) * 7))) : 0;
  const idleIdx =
    walkIdx === 0 && attackIdx === 0 && cfg.idlePhase !== undefined
      ? Math.floor(cfg.idlePhase * 3.2) % 8
      : 0;

  const key = [
    cfg.gender || 'female',
    cfg.heritage || 'human',
    cfg.bodyType,
    cfg.skinTone,
    cfg.hairStyle,
    cfg.hairColor,
    cfg.eyeColor,
    cfg.cloakColor,
    cfg.armorVisual,
    cfg.armorTint || '',
    cfg.bootsVisual || '',
    cfg.bootsTint || '',
    cfg.headVisual || '',
    cfg.headTint || '',
    cfg.weaponStyle || '',
    cfg.weaponTint || '',
    cfg.weaponGlow || '',
    cfg.offhandVisual || '',
    cfg.offhandTint || '',
    cfg.hasAmulet ? '1' : '0',
    cfg.hasRing ? '1' : '0',
    cfg.emote || 'none',
    dir,
    walkIdx,
    attackIdx,
    idleIdx,
  ].join('|');

  const hit = SPRITE_CACHE.get(key);
  if (hit) return hit;

  const canvas = renderAnimatedSprite(cfg, dir, walkIdx, attackIdx, idleIdx);
  if (SPRITE_CACHE.size >= MAX_CACHE) {
    const oldest = SPRITE_CACHE.keys().next().value;
    if (oldest) SPRITE_CACHE.delete(oldest);
  }
  SPRITE_CACHE.set(key, canvas);
  return canvas;
}

/**
 * Draws the PixelLab-template rigged 8-directional character anchored cleanly at feet (screenX, screenY).
 */
export function drawPolishedPixelCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  cfg: CharacterRenderConfig
) {
  const dir = getDir8(cfg.facingX, cfg.facingY);
  const sprite = getCachedSprite(cfg, dir);

  const rawScale = cfg.scale ?? 2;
  const bodyScaleW = cfg.bodyType === 'slender' ? 0.94 : cfg.bodyType === 'heroic' ? 1.07 : cfg.bodyType === 'stout' ? 1.12 : 1.0;
  const sx = Math.round(screenX);
  const sy = Math.round(screenY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const shW = Math.round((cfg.gender === 'male' ? 21 : 18) * rawScale * bodyScaleW);
  const shH = Math.max(4, Math.round(5.5 * rawScale));
  ctx.fillStyle = 'rgba(10, 7, 16, 0.45)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, shW / 2, shH / 2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (cfg.weaponGlow) {
    ctx.strokeStyle = cfg.weaponGlow;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1, Math.round(1.2 * rawScale));
    ctx.beginPath();
    ctx.ellipse(sx, sy, shW * 0.65, shH * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const drawW = Math.round(BUF_W * rawScale * bodyScaleW);
  const drawH = Math.round(BUF_H * rawScale);
  const anchorX = Math.round((BUF_W / 2) * rawScale * bodyScaleW);
  const anchorY = Math.round(FOOT_Y * rawScale);

  ctx.translate(sx, sy);
  ctx.drawImage(sprite, -anchorX, -anchorY, drawW, drawH);

  ctx.restore();
}
