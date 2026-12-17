import {
  ArmorTierVisual,
  BodyType,
  CharacterGender,
  CharacterHeritage,
  HairStyle,
  OffhandVisual,
  WeaponStyle,
} from '../types/game';
import { buildSculptedRig, PartTag, SculptedRig } from './pixelSculptor';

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

const INK_SET = new Set(['#', 'k', 'K', 'd', '@', '$']);

function isBodyPixel(ch: string): boolean {
  return ch !== '.' && !INK_SET.has(ch);
}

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

  // Calibrated HD Anime Pixel ramps (`image_4bca6823.png` / `image_e4e98525.png` / `image_dfa16f0b.png`)
  const hair1 = mixRgb(shadeRgb(hairBase, 82, 12), [255, 250, 238], 0.38);
  const hair2 = shadeRgb(hairBase, 44, 8);
  const hair3 = shadeRgb(hairBase, 16, 4);
  const hair4 = hairBase;
  const hair5 = shadeRgb(hairBase, -26, -6);
  const hair6 = mixRgb(shadeRgb(hairBase, -52, -10), [36, 15, 52], 0.48);
  const hair7 = mixRgb(shadeRgb(hairBase, -72, -12), [22, 10, 36], 0.68);

  const skinW = mixRgb(skinBase, [255, 252, 246], 0.78);
  const skinS = mixRgb(skinBase, [255, 242, 232], 0.44);
  const skinf = shadeRgb(skinBase, 10, 2);
  const skins = skinBase;
  const skinz = mixRgb(skinBase, [214, 114, 98], 0.42);
  const skiny = mixRgb(skinBase, [172, 74, 70], 0.58);
  const skinx = mixRgb(skinBase, [136, 54, 56], 0.66);
  const skinX = mixRgb(skinBase, [100, 38, 44], 0.74);
  // Warm plum-mahogany outline ink for lush anime figure definition (`image_95fc926f.png`)
  const skind = mixRgb(skinBase, [74, 24, 34], 0.82);
  const skinq = mixRgb(skinBase, [126, 54, 52], 0.62);
  const hairInk = mixRgb(shadeRgb(hairBase, -78, -10), [28, 12, 40], 0.60);

  const cloakHi = shadeRgb(cloakBase, 40, 4);
  const cloakMid = cloakBase;
  const cloakSh = shadeRgb(cloakBase, -30, -6);
  const cloakDk = mixRgb(shadeRgb(cloakBase, -54, -8), [28, 14, 42], 0.50);

  const armHi = shadeRgb(armorBase, 40, 4);
  const armMid = armorBase;
  const armSh = shadeRgb(armorBase, -30, -6);
  const armDk = mixRgb(shadeRgb(armorBase, -56, -8), [26, 15, 40], 0.50);

  const bootHi = shadeRgb(bootBase, 30, 4);
  const bootMid = bootBase;
  const bootSh = shadeRgb(bootBase, -28, -4);
  const bootDk = mixRgb(shadeRgb(bootBase, -54, -8), [24, 11, 30], 0.48);

  const trimHi = mixRgb(shadeRgb(trimBase, 40, 6), [255, 250, 232], 0.30);
  const trimMid = trimBase;
  const trimSh = shadeRgb(trimBase, -34, -4);

  const ink0: RGB = [18, 12, 28];
  const ink1: RGB = [34, 22, 48];
  const ink2: RGB = [54, 34, 72];

  return {
    '#': ink0,
    k: ink1,
    K: ink2,
    '@': hairInk,
    $: [88, 82, 124],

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

    // Eyes & Soft Anime Lip/Blush Tint
    E: eyeBase,
    '[': mixRgb(eyeBase, [255, 255, 255], 0.58),
    ']': mixRgb(skinBase, [242, 118, 130], 0.42),
    I: [254, 254, 255],
    i: [20, 13, 32],

    // Crisp Silk White & Royal Navy (`image_4bca6823.png`)
    '%': [253, 251, 255],
    '&': [224, 222, 242],
    '*': [172, 172, 206],
    '+': [46, 82, 144],
    '=': [24, 48, 96],
    '~': [14, 26, 58],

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

    // Headgear & signature dark steel / ruby tokens
    h: headBase,
    H: shadeRgb(headBase, 28, 4),
    o: shadeRgb(headBase, -32, -6),
    O: [224, 236, 250],
    e: [74, 84, 108],
    t: [38, 44, 62],
    M: [255, 134, 146],
    F: [226, 38, 60],
  };
}


/** Assemble clean, rest-pose 128x128 or 256x256 sculpted token template for any character customization + direction */
const REST_TEMPLATE_CACHE = new Map<string, SculptedRig>();

function getRestTemplate(
  cfg: CharacterRenderConfig,
  dir: CanonicalDir,
  res: number
): SculptedRig {
  const key = [
    res,
    cfg.gender || 'female',
    cfg.heritage || 'human',
    cfg.bodyType,
    cfg.hairStyle,
    cfg.armorVisual,
    cfg.bootsVisual || '',
    cfg.headVisual || '',
    cfg.hasAmulet ? '1' : '0',
    cfg.hasRing ? '1' : '0',
    dir,
  ].join('|');

  const hit = REST_TEMPLATE_CACHE.get(key);
  if (hit) return hit;

  const armorVis = cfg.armorVisual || 'bare';
  const bootsVis = cfg.bootsVisual || (armorVis === 'bare' ? 'bare' : armorVis);
  const rig = buildSculptedRig(
    res,
    cfg.gender || 'female',
    cfg.bodyType || 'athletic',
    dir,
    cfg.hairStyle || 'long',
    armorVis,
    bootsVis,
    cfg.headVisual,
    cfg.heritage,
    Boolean(cfg.hasAmulet),
    Boolean(cfg.hasRing)
  );

  if (REST_TEMPLATE_CACHE.size > 480) {
    const first = REST_TEMPLATE_CACHE.keys().next().value;
    if (first) REST_TEMPLATE_CACHE.delete(first);
  }
  REST_TEMPLATE_CACHE.set(key, rig);
  return rig;
}

// =========================================================================
// 128x128 & 256x256 DUAL-RESOLUTION COMPOSITOR + GEAR + 1:1 PIXEL DRAWER
// =========================================================================

class FrameBuffer {
  readonly w: number;
  readonly h: number;
  readonly r: Uint8Array;
  readonly g: Uint8Array;
  readonly b: Uint8Array;
  readonly a: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.r = new Uint8Array(w * h);
    this.g = new Uint8Array(w * h);
    this.b = new Uint8Array(w * h);
    this.a = new Uint8Array(w * h);
  }

  plot(x: number, y: number, col: RGB) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    const i = iy * this.w + ix;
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
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    for (let i = 0; i < this.w * this.h; i++) {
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

/** Paint a 1px dark outline around pixels belonging strictly to `points` (newly drawn gear/weapon/slash) */
function drawOutlinedGearPixels(
  fb: FrameBuffer,
  points: { x: number; y: number; col: RGB; outline?: boolean }[]
) {
  const placed = new Set<number>();
  for (const pt of points) {
    const ix = Math.round(pt.x);
    const iy = Math.round(pt.y);
    if (ix < 1 || ix >= fb.w - 1 || iy < 1 || iy >= fb.h - 1) continue;
    if (pt.outline !== false) placed.add(iy * fb.w + ix);
  }
  for (const key of placed) {
    const px = key % fb.w;
    const py = Math.floor(key / fb.w);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nx = px + dx;
      const ny = py + dy;
      const nk = ny * fb.w + nx;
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
  res: number,
  walkIdx: number,
  attackIdx: number,
  idleIdx: number
): HTMLCanvasElement {
  const S = res / 112;
  const RS = res / 112;
  const pad = Math.round(12 * S);
  const bufW = res + pad * 2;
  const bufH = res + pad * 2;
  const fb = new FrameBuffer(bufW, bufH);

  const tmpl = getRestTemplate(cfg, dir, res);
  const rest = tmpl.tokens;
  const parts = tmpl.parts;
  const pal = buildTokenPalette(cfg);
  const isSideDir = dir === 'E' || dir === 'W';

  const eyeRow = tmpl.eyeY;
  const centerX = tmpl.hx;
  const shoulderY = tmpl.shoulderY;
  const hipY = tmpl.hipY;

  const isWalking = walkIdx > 0;
  const isAttacking = attackIdx > 0;
  const isBlinking = !isWalking && !isAttacking && idleIdx === 6 && eyeRow >= 0;

  const [ux, uy] = DIR_VEC[dir];
  const wAng = (walkIdx / 8) * Math.PI * 2;
  const strideSin = isWalking ? Math.sin(wAng) : 0;

  const upperDY = Math.round(
    (isAttacking
      ? [0, 1, 1, 0, 1, 1, 0, 0][attackIdx]
      : isWalking
      ? walkIdx % 4 === 1 || walkIdx % 4 === 3 ? -1 : 0
      : idleIdx >= 2 && idleIdx <= 5 ? -1 : 0) * S
  );

  const lungeDX = isAttacking ? Math.round(ux * [0, -1, -2, 3, 4, 4, 2, 1][attackIdx] * S) : 0;

  let rLegDX = 0;
  let rLegDY = 0;
  let lLegDX = 0;
  let lLegDY = 0;
  if (isWalking) {
    const lPhase = Math.sin(wAng);
    const rPhase = -lPhase;
    const strideX = (Math.abs(ux) > 0.35 ? (ux >= 0 ? 3 : -3) : 1.5) * S;
    lLegDX = Math.round(lPhase * strideX);
    rLegDX = Math.round(rPhase * strideX);
    lLegDY = Math.round((lPhase > 0.35 ? -2 : 0) * S);
    rLegDY = Math.round((rPhase > 0.35 ? -2 : 0) * S);
    if (Math.abs(ux) < 0.25) {
      lLegDY = Math.round((walkIdx === 1 || walkIdx === 2 ? -3 : walkIdx === 3 ? -1 : 0) * S);
      rLegDY = Math.round((walkIdx === 5 || walkIdx === 6 ? -3 : walkIdx === 7 ? -1 : 0) * S);
      lLegDX = 0;
      rLegDX = 0;
    }
  }
  const hipSplitY = hipY + Math.round(2 * S);

  if (isAttacking) {
    const spread = [0, 2, 2, 4, 4, 4, 2, 0][attackIdx] * S;
    const dirSign = ux >= 0 ? 1 : -1;
    lLegDX = lungeDX + Math.round(Math.abs(ux) > 0.25 ? dirSign * spread : -2 * S);
    rLegDX = lungeDX - Math.round(Math.abs(ux) > 0.25 ? dirSign * Math.min(2 * S, spread) : -2 * S);
  }

  const capeSwayDX = Math.round((isWalking ? strideSin * 2 : isAttacking ? 0 : idleIdx >= 4 ? 1 : 0) * S);
  const armSwingY_R = Math.round((isWalking ? (strideSin > 0.45 ? -2 : strideSin < -0.45 ? 2 : 0) : 0) * S);
  const armSwingY_L = Math.round((isWalking ? (strideSin < -0.45 ? -2 : strideSin > 0.45 ? 2 : 0) : 0) * S);
  const armSwingX_Side = Math.round((isWalking && isSideDir ? strideSin * 2 : 0) * S);

  // 1. Back hair ('K') & Cape/Tail ('C') strictly behind body
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const ch = rest[y][x];
      if (ch === '.') continue;
      const p = parts[y][x];
      if (p === 'K') {
        fb.plotToken(pad + x + lungeDX, pad + y + upperDY, ch, pal);
      } else if (p === 'C') {
        const sx = y >= Math.round(56 * S) ? capeSwayDX : 0;
        fb.plotToken(pad + x + lungeDX + sx, pad + y + upperDY, ch, pal);
        if (sx !== 0) fb.plotToken(pad + x + lungeDX, pad + y + upperDY, ch, pal);
      }
    }
  }

  // 2. Rigid Legs ('A' and 'B')
  const drawRigLeg = (tag: 'A' | 'B', dx: number, dy: number) => {
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        if (parts[y][x] !== tag) continue;
        const ch = rest[y][x];
        if (ch === '.') continue;
        fb.plotToken(pad + x + dx, pad + y + dy, ch, pal);
        if (y === hipSplitY && isBodyPixel(ch)) {
          for (let fy = 1; fy <= Math.round(3 * S); fy++) {
            fb.plotToken(pad + x + dx, pad + y + dy - fy, ch, pal);
          }
        }
      }
    }
  };
  if (dir === 'E' || dir === 'SE' || dir === 'NE') {
    drawRigLeg('B', lLegDX, lLegDY);
    drawRigLeg('A', rLegDX, rLegDY);
  } else {
    drawRigLeg('A', rLegDX, rLegDY);
    drawRigLeg('B', lLegDX, lLegDY);
  }

  // 3. Intact Torso + Pelvis + Head + Front Hair ('T', 'H', 'F')
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const p = parts[y][x];
      if (p !== 'T' && p !== 'H' && p !== 'F') continue;
      let ch = rest[y][x];
      if (ch === '.') continue;

      if (isBlinking && eyeRow >= 0 && Math.abs(y - eyeRow) <= Math.round(2.0 * S)) {
        const isIrisOrGlare = ch === 'E' || ch === '[' || ch === 'I' || ch === 'i';
        const isNoseCenter = Math.abs(x - centerX) <= Math.round(0.9 * S) && (dir === 'S' || dir === 'SE' || dir === 'SW');
        if (isIrisOrGlare && !isNoseCenter) {
          ch = Math.abs(y - eyeRow) < 0.75 * S ? 'i' : 's';
        }
      }
      fb.plotToken(pad + x + lungeDX, pad + y + upperDY, ch, pal);
    }
  }

  // 4. Connected Arms ('R' and 'L')
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const p = parts[y][x];
      if (p !== 'R' && p !== 'L') continue;
      const ch = rest[y][x];
      if (ch === '.') continue;
      const adx = armSwingX_Side;
      const ady = p === 'R' ? armSwingY_R : armSwingY_L;
      fb.plotToken(pad + x + lungeDX + adx, pad + y + upperDY + ady, ch, pal);
    }
  }

  // 5. Exact Hand Joints + Offhand + Weapon + Kinetic Slash
  const handOnLeftScreen = dir === 'S' || dir === 'SW' || dir === 'W' || dir === 'NW';
  const baseHandX = pad + lungeDX + (handOnLeftScreen ? tmpl.handRX : tmpl.handLX);
  const baseHandY = pad + upperDY + (handOnLeftScreen ? tmpl.handRY : tmpl.handLY);

  let wpnHandX = baseHandX;
  let wpnHandY = baseHandY;
  let bladeAngle = dir === 'E' || dir === 'SE' || dir === 'NE' ? 0.85 : -2.25;

  if (isAttacking) {
    const reach = [0, -3, -5, 4, 7, 7, 4, 1][attackIdx] * S;
    const lift = [0, -7, -10, -1, 1, 3, 1, 0][attackIdx] * S;
    wpnHandX = baseHandX + Math.round(ux * reach + (handOnLeftScreen ? -1.5 * S : 1.5 * S));
    wpnHandY = baseHandY + Math.round(lift);

    const shOff = Math.round((cfg.gender === 'male' ? 11.5 : 8.4) * RS);
    const shX = pad + lungeDX + (handOnLeftScreen ? centerX - shOff : centerX + shOff);
    const shY = pad + upperDY + shoulderY + Math.round(1.0 * RS);
    const armPts: { x: number; y: number; col: RGB }[] = [];
    const steps = Math.round(14 * S);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const bx = shX + (wpnHandX - shX) * t;
      const by = shY + (wpnHandY - shY) * t;
      const col = cfg.armorVisual === 'bare' || cfg.armorVisual === 'silk' ? pal.s : pal.b;
      for (let w = -Math.round(S); w <= Math.round(S); w++) {
        armPts.push({ x: bx, y: by + w, col: w < 0 ? pal.S : w > 0 ? pal.y : col });
      }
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
    const ohX = pad + lungeDX + (handOnLeftScreen ? tmpl.handLX : tmpl.handRX);
    const ohY = pad + upperDY + (handOnLeftScreen ? tmpl.handLY : tmpl.handRY);
    const oCol = parseHex(cfg.offhandTint || ARMOR_PALETTES[cfg.armorVisual].main);
    const oTrim = pal.J;
    const pts: { x: number; y: number; col: RGB }[] = [];
    if (cfg.offhandVisual === 'shield') {
      const rw = Math.round(6 * S);
      const rh = Math.round(8 * S);
      for (let dy = -rh; dy <= rh; dy++) {
        for (let dx = -rw; dx <= rw; dx++) {
          if (Math.abs(dx) >= rw - S && Math.abs(dy) >= rh - 2 * S) continue;
          if (dy >= rh - 2 * S && Math.abs(dx) > rh - dy + 2 * S) continue;
          const border = Math.abs(dx) >= rw - 1 || dy <= -rh + 1 || dy >= rh - 1;
          const boss = dx * dx + dy * dy <= 3 * S * S;
          pts.push({
            x: ohX + dx,
            y: ohY + dy,
            col: border || boss ? oTrim : dx < 0 ? shadeRgb(oCol, 32) : shadeRgb(oCol, -18),
          });
        }
      }
    } else if (cfg.offhandVisual === 'tome') {
      const rw = Math.round(4 * S);
      const rh = Math.round(6 * S);
      for (let dy = -rh; dy <= rh; dy++) {
        for (let dx = -rw; dx <= rw; dx++) {
          const emblem = Math.abs(dx) <= S && Math.abs(dy) <= S;
          pts.push({ x: ohX + dx, y: ohY + dy, col: emblem ? oTrim : dx <= -rw + 1 ? shadeRgb(oCol, -30) : oCol });
        }
      }
    } else if (cfg.offhandVisual === 'orb') {
      const r = Math.round(4 * S);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r) {
            const hl = dx <= -S && dy <= -S && dx * dx + dy * dy <= 4 * S * S;
            pts.push({ x: ohX + dx, y: ohY - Math.round(2 * S) + dy, col: hl ? [254, 254, 254] : oCol });
          }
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
    const wDk = shadeRgb(wCol, -36);
    const wWhite: RGB = [245, 250, 255];
    const pts: { x: number; y: number; col: RGB }[] = [];

    const addLocal = (lx: number, ly: number, col: RGB) => {
      const rx = wpnHandX + lx * S * Math.cos(bladeAngle) - ly * S * Math.sin(bladeAngle);
      const ry = wpnHandY + lx * S * Math.sin(bladeAngle) + ly * S * Math.cos(bladeAngle);
      pts.push({ x: rx, y: ry, col });
    };

    const stepInc = 0.45;
    if (wStyle === 'sword' || wStyle === 'greatsword' || wStyle === 'dagger') {
      const len = wStyle === 'greatsword' ? 25 : wStyle === 'sword' ? 18 : 11;
      for (let d = -2; d <= len; d += stepInc) {
        if (d < 0) {
          addLocal(d, 0, pal.J);
        } else if (d <= 3.5) {
          addLocal(d, 0, Math.floor(d) % 2 === 0 ? pal.P : pal.p);
        } else if (d >= 3.8 && d <= 4.8) {
          for (let g = -3; g <= 3; g += stepInc) addLocal(d, g, Math.abs(g) < 1 ? wIce : pal.J);
        } else {
          const taper = d > len - 2.5 ? 0.5 : 1;
          const halfW = (wStyle === 'greatsword' ? 1.5 : 0.9) * taper;
          for (let g = -halfW; g <= halfW; g += stepInc) {
            const col = g < -halfW * 0.4 || d >= len - 1.2 ? wWhite : g > halfW * 0.4 ? wDk : d % 4 < 2 ? wIce : wCol;
            addLocal(d, g, col);
          }
        }
      }
    } else if (wStyle === 'axe') {
      for (let d = -3; d <= 19; d += stepInc) addLocal(d, 0, d >= 17 ? pal.J : pal.P);
      for (let d = 12; d <= 20; d += stepInc) {
        for (let g = 1.2; g <= 6.5; g += stepInc) {
          if (Math.abs(d - 16) + (6.5 - g) * 0.9 <= 5.2) addLocal(d, g, g >= 5.5 ? wWhite : g >= 4 ? wIce : wCol);
        }
      }
    } else if (wStyle === 'staff') {
      for (let d = -6; d <= 22; d += stepInc) addLocal(d, 0, d < -5 || d >= 20 ? pal.J : pal.P);
      const staffGem = parseHex(cfg.weaponGlow || cfg.weaponTint || '#60A5FA');
      for (let dy = -2.2; dy <= 2.2; dy += stepInc) {
        for (let dx = 21.8; dx <= 26.2; dx += stepInc) {
          const dist = Math.hypot(dx - 24, dy);
          if (dist <= 2.3) addLocal(dx, dy, dx <= 23.2 && dy <= -0.4 ? wWhite : staffGem);
        }
      }
    } else if (wStyle === 'bow') {
      for (let g = -11; g <= 11; g += stepInc) {
        const bend = Math.round(Math.abs(g) * 0.35);
        addLocal(3.5 - bend, g, Math.abs(g) < 3 ? pal.J : pal.P);
        addLocal(2.5 - bend, g, pal.P);
        addLocal(-1.5, g, wWhite);
      }
    }
    drawOutlinedGearPixels(fb, pts);

    if (isAttacking && attackIdx >= 3 && attackIdx <= 5 && wStyle !== 'staff' && wStyle !== 'bow') {
      const slashCol = parseHex(cfg.weaponGlow || cfg.weaponTint || '#7DD3FC');
      const slashDk = mixRgb(slashCol, [75, 34, 93], 0.6);
      const rad = (wStyle === 'greatsword' ? 32 : wStyle === 'dagger' ? 18 : 26) * S;
      const dirSign = ux >= -0.1 ? 1 : -1;
      for (let off = -1.0; off <= 0.45; off += 0.03 / S) {
        const a = bladeAngle - dirSign * off;
        const sx = wpnHandX + Math.cos(a) * rad;
        const sy = wpnHandY + Math.sin(a) * rad;
        fb.plot(sx, sy, Math.abs(off) < 0.25 ? wWhite : slashCol);
        fb.plot(sx - dirSign * S, sy, Math.abs(off) < 0.4 ? slashCol : slashDk);
        fb.plot(sx - dirSign * 2 * S, sy, slashDk);
      }
    }
  }

  // 6. Emotes ('shy', 'happy', 'angry')
  const emote = cfg.emote || 'none';
  if (emote !== 'none') {
    const pulse = (idleIdx & 1) * 2 * S;
    const exCenter = pad + centerX + lungeDX;
    const eyHead = pad + upperDY + (eyeRow >= 0 ? eyeRow : Math.round(26 * RS));

    if (emote === 'shy') {
      const blush: RGB = [238, 124, 118];
      if (uy > -0.35) {
        for (let b = -6; b <= 6; b++) {
          if (Math.abs(b) >= 4) {
            fb.plot(exCenter + Math.round(b * S), eyHead + Math.round(3 * S), blush);
          }
        }
      }
      const ew: RGB = [254, 254, 254];
      const ec1: RGB = [192, 223, 237];
      const ec2: RGB = [125, 211, 252];
      for (const [px, py, col] of [
        [-19, -11, ec1], [-18, -10, ew], [-17, -9, ew], [-21, 2, ew], [-20, 3, ec2],
        [16, -11, ec1], [17, -10, ew], [18, -9, ew], [19, 2, ew], [20, 3, ec2],
      ] as [number, number, RGB][]) {
        const sx = exCenter + Math.round((px + (px < 0 ? -pulse : pulse)) * S);
        const sy = eyHead + Math.round(py * S);
        fb.plot(sx, sy, col);
        if (S >= 2) fb.plot(sx + 1, sy, col);
      }
    } else if (emote === 'happy') {
      const dy = pulse ? -2 * S : 0;
      const hx = exCenter + Math.round(14 * S);
      const hy = eyHead - Math.round(18 * S) + dy;
      const heart = [
        '.###.###.',
        '#PLL#PPP#',
        '#PLPPPPP#',
        '#PPPPPPP#',
        '.#PPPPP#.',
        '..#PPP#..',
        '...#P#...',
        '....#....',
      ];
      for (let y = 0; y < heart.length; y++) {
        for (let x = 0; x < heart[y].length; x++) {
          const ch = heart[y][x];
          if (ch === '.') continue;
          const col: RGB = ch === '#' ? [13, 8, 22] : ch === 'L' ? [254, 205, 211] : [244, 114, 182];
          fb.plot(hx + Math.round((x - 4) * S), hy + Math.round((y - 3) * S), col);
        }
      }
    } else if (emote === 'angry') {
      const vx = exCenter + Math.round(14 * S);
      const vy = eyHead - Math.round(14 * S) - pulse;
      const red: RGB = [239, 68, 68];
      for (const [px, py] of [[-2, -2], [2, -2], [-1, -1], [1, -1], [0, 0], [-2, 2], [2, 2]]) {
        fb.plot(vx + Math.round(px * S), vy + Math.round(py * S), red);
      }
    }
  }

  return fb.toCanvas();
}

const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 1200;

function getCachedSprite(cfg: CharacterRenderConfig, dir: CanonicalDir, res: number): HTMLCanvasElement {
  const isWalking = Math.abs(cfg.walkPhase) > 0.05;
  const walkIdx = isWalking ? Math.floor(((cfg.walkPhase % (Math.PI * 2)) / (Math.PI * 2)) * 8 + 8) % 8 : 0;
  const attackIdx = cfg.attackSwing > 0.02 ? Math.min(7, Math.max(1, Math.ceil((1 - cfg.attackSwing) * 7))) : 0;
  const idleIdx =
    walkIdx === 0 && attackIdx === 0 && cfg.idlePhase !== undefined
      ? Math.floor(cfg.idlePhase * 3.2) % 8
      : 0;

  const key = [
    res,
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

  const canvas = renderAnimatedSprite(cfg, dir, res, walkIdx, attackIdx, idleIdx);
  if (SPRITE_CACHE.size >= MAX_CACHE) {
    const oldest = SPRITE_CACHE.keys().next().value;
    if (oldest) SPRITE_CACHE.delete(oldest);
  }
  SPRITE_CACHE.set(key, canvas);
  return canvas;
}

/**
 * Draws a crisp nearest-neighbor HD pixel anime character anchored cleanly at feet (screenX, screenY).
 * Native 184x184 HD pixel-art grid rendered at crisp 2x integer blocks in Creator/Menu
 * and smoothly scaled in the isometric world & mini avatars.
 */
export function drawPolishedPixelCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  cfg: CharacterRenderConfig
) {
  const dir = getDir8(cfg.facingX, cfg.facingY);
  const rawScale = cfg.scale ?? 2;
  const res = 224;
  const S = res / 112;
  const pad = Math.round(12 * S);
  const pxScale = rawScale >= 3.0 ? 1.52 : rawScale * 0.25;

  const sprite = getCachedSprite(cfg, dir, res);
  const bufW = res + pad * 2;
  const bufH = res + pad * 2;
  const footY = Math.round(107.0 * S) + pad;

  const bodyScaleW = cfg.bodyType === 'slender' ? 0.94 : cfg.bodyType === 'heroic' ? 1.07 : cfg.bodyType === 'stout' ? 1.12 : 1.0;
  const sx = Math.round(screenX);
  const sy = Math.round(screenY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const shW = Math.round((cfg.gender === 'male' ? 16 : 14) * rawScale * bodyScaleW);
  const shH = Math.max(4, Math.round(4.5 * rawScale));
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

  const drawW = Math.round(bufW * pxScale * bodyScaleW);
  const drawH = Math.round(bufH * pxScale);
  const anchorX = Math.round((bufW / 2) * pxScale * bodyScaleW);
  const anchorY = Math.round(footY * pxScale);

  ctx.translate(sx, sy);
  ctx.drawImage(sprite, -anchorX, -anchorY, drawW, drawH);

  ctx.restore();
}
