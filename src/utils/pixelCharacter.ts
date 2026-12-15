import {
  ArmorTierVisual,
  BodyType,
  CharacterGender,
  CharacterHeritage,
  HairStyle,
  OffhandVisual,
  WeaponStyle,
} from '../types/game';
import { CanonicalDir, SPRITE_TEMPLATES_64 } from './spriteTemplates';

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
  scale?: number;
}

const BUF_W = 72;
const BUF_H = 74;
const OX = 12; // 48x64 grid starts at x=12..59
const OY = 4; // 48x64 grid starts at y=4..67 (feet row 62 -> y=66)
const CX = 36;
const FOOT_Y = 66;
const INK_HEX = '#0A0612';
const INK_RGB: [number, number, number] = [10, 6, 18];

function parseHex(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  if (c.length !== 6) return [180, 160, 150];
  const n = parseInt(c, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(6, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function shade(hex: string, lumDelta: number, warmShift = 0): string {
  const [r, g, b] = parseHex(hex);
  const nr = r + lumDelta + (lumDelta < 0 ? warmShift * 0.4 : warmShift);
  const ng = g + lumDelta + (lumDelta > 0 ? warmShift * 0.12 : 0);
  const nb = b + lumDelta + (lumDelta < 0 ? Math.abs(warmShift) * 0.55 : -warmShift * 0.35);
  return toHex(nr, ng, nb);
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

const ARMOR_BASE_COLORS: Record<
  ArmorTierVisual,
  { main: string; trim: string; tabard: string; pant: string; boot: string; gem: string }
> = {
  bare: { main: '#B83B5E', trim: '#F4C14B', tabard: '#A6263A', pant: '#2A2238', boot: '#8C5B44', gem: '#F472B6' },
  silk: { main: '#BE3468', trim: '#F7C948', tabard: '#E11D64', pant: '#42193B', boot: '#D4A34B', gem: '#7DD3FC' },
  cloth: { main: '#3D3068', trim: '#F2BC46', tabard: '#A6263A', pant: '#23284A', boot: '#8C4326', gem: '#38BDF8' },
  leather: { main: '#57362A', trim: '#EBB344', tabard: '#9E2A38', pant: '#2C2A3B', boot: '#6E331E', gem: '#4ADE80' },
  valkyrie: { main: '#B6C3D8', trim: '#F7C948', tabard: '#B91C3C', pant: '#253046', boot: '#96A5C2', gem: '#38BDF8' },
  chain: { main: '#64748B', trim: '#E2E8F0', tabard: '#2C4D7A', pant: '#283247', boot: '#475569', gem: '#38BDF8' },
  plate: { main: '#8290A8', trim: '#F4C14B', tabard: '#A6263A', pant: '#2B3548', boot: '#525E75', gem: '#38BDF8' },
  mithril: { main: '#2B8FD4', trim: '#EAF3FC', tabard: '#1E3A70', pant: '#1B3259', boot: '#24528E', gem: '#7DD3FC' },
  relic: { main: '#8A1C34', trim: '#F7C446', tabard: '#4D0E24', pant: '#240D18', boot: '#591426', gem: '#FDE047' },
};

function buildTokenMap(cfg: CharacterRenderConfig): Record<string, string> {
  const skin = cfg.skinTone || '#F1C6AA';
  const hair = cfg.hairColor || '#D97724';
  const armorCfg = ARMOR_BASE_COLORS[cfg.armorVisual || 'cloth'];
  const aBase = cfg.armorTint || armorCfg.main;
  const cloak = cfg.cloakColor || '#483060';
  const eye = cfg.eyeColor === '#000000' ? '#22C55E' : cfg.eyeColor || '#22C55E';

  return {
    '#': INK_HEX,

    // 5-stop hair ramp preserving warm/cool hue shifts
    '1': shade(hair, 78, 16),
    '2': shade(hair, 36, 10),
    '3': hair,
    '4': shade(hair, -38, -8),
    '5': shade(hair, -74, -14),

    // Fox ear inner / silver fluff
    F: '#B43048',
    f: '#BAC0D4',

    // 4-stop silky skin ramp, cheek blush, and warm contour shadow
    Q: shade(skin, 34, 6),
    S: shade(skin, 16, 4),
    s: skin,
    u: mixHex(skin, '#EA6B66', 0.38),
    m: mixHex(skin, '#84443D', 0.36),

    // Gleaming eyes
    W: '#F1F5F9',
    w: '#9AA0BC',
    E: shade(eye, 26),
    e: shade(eye, -34),
    p: shade(eye, -76),

    // Armor main ramp
    A: shade(aBase, 38, 4),
    a: aBase,
    z: shade(aBase, -36, -6),

    // Cape silk ramp
    C: shade(cloak, 58, 4),
    c: cloak,
    k: shade(cloak, -36, -6),

    // Gold / silver trim
    G: shade(armorCfg.trim, 36, 6),
    g: shade(armorCfg.trim, -34, 4),

    // Gemstones
    J: shade(armorCfg.gem, 52),
    j: armorCfg.gem,

    // Crimson tabard & accents
    R: shade(armorCfg.tabard, 26),
    r: shade(armorCfg.tabard, -32),

    // Leather pouch & straps
    B: shade(armorCfg.boot, 38, 8),
    b: shade(armorCfg.boot, -28, 4),

    // Trousers / thighs
    T: shade(armorCfg.pant, 20),
    t: armorCfg.pant,
  };
}

function buildBootTokenMap(cfg: CharacterRenderConfig, tok: Record<string, string>): Record<string, string> {
  const bVis = cfg.bootsVisual || cfg.armorVisual || 'leather';
  if (bVis === 'bare') {
    return {
      B: tok['S'],
      b: tok['s'],
      G: tok['S'],
      g: tok['m'],
      a: tok['S'],
      z: tok['s'],
      A: tok['S'],
      R: tok['s'],
      r: tok['m'],
    };
  }
  const bCfg = ARMOR_BASE_COLORS[bVis];
  const base = cfg.bootsTint || bCfg.boot;
  return {
    B: shade(base, 40, 8),
    b: shade(base, -28, 4),
    G: shade(bCfg.trim, 34, 6),
    g: shade(bCfg.trim, -30, 4),
    A: shade(base, 28, 4),
    a: base,
    z: shade(base, -34, -4),
    R: bVis === 'silk' ? shade(bCfg.main, 22) : shade(base, 14),
    r: shade(base, -24),
  };
}

function getDir8(fx: number, fy: number): { dir: CanonicalDir; mirror: boolean } {
  const len = Math.hypot(fx, fy);
  if (len < 0.01) return { dir: 'S', mirror: false };
  const deg = (Math.atan2(fy, fx) * 180) / Math.PI;
  if (deg >= -22.5 && deg < 22.5) return { dir: 'E', mirror: false };
  if (deg >= 22.5 && deg < 67.5) return { dir: 'SE', mirror: false };
  if (deg >= 67.5 && deg < 112.5) return { dir: 'S', mirror: false };
  if (deg >= 112.5 && deg < 157.5) return { dir: 'SE', mirror: true };
  if (deg >= 157.5 || deg < -157.5) return { dir: 'E', mirror: true };
  if (deg >= -157.5 && deg < -112.5) return { dir: 'NE', mirror: true };
  if (deg >= -112.5 && deg < -67.5) return { dir: 'N', mirror: false };
  return { dir: 'NE', mirror: false };
}

class PixelSurface {
  readonly data = new Uint8ClampedArray(BUF_W * BUF_H * 4);
  private colorCache = new Map<string, [number, number, number]>();

  private rgb(hex: string): [number, number, number] {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = parseHex(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  px(x: number, y: number, hex: string) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= BUF_W - 1 || iy < 1 || iy >= BUF_H - 1) return;
    const [r, g, b] = this.rgb(hex);
    const idx = (iy * BUF_W + ix) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = 255;
  }

  hasPx(x: number, y: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= BUF_W || iy < 0 || iy >= BUF_H) return false;
    return this.data[(iy * BUF_W + ix) * 4 + 3] > 0;
  }

  clearPx(x: number, y: number) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= BUF_W || iy < 0 || iy >= BUF_H) return;
    this.data[(iy * BUF_W + ix) * 4 + 3] = 0;
  }

  rect(x: number, y: number, w: number, h: number, hex: string) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, hex);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.px(ix0, iy0, hex);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  /** Seals any exposed non-ink edge pixels with crisp 1px dark RPG outline */
  sealOuterOutline() {
    const alphaSnap = new Uint8Array(BUF_W * BUF_H);
    for (let i = 0; i < BUF_W * BUF_H; i++) {
      alphaSnap[i] = this.data[i * 4 + 3] > 0 ? 1 : 0;
    }
    const [or, og, ob] = INK_RGB;
    for (let y = 0; y < BUF_H; y++) {
      for (let x = 0; x < BUF_W; x++) {
        const pIdx = y * BUF_W + x;
        if (alphaSnap[pIdx]) continue;
        const touch =
          (x > 0 && alphaSnap[pIdx - 1]) ||
          (x < BUF_W - 1 && alphaSnap[pIdx + 1]) ||
          (y > 0 && alphaSnap[pIdx - BUF_W]) ||
          (y < BUF_H - 1 && alphaSnap[pIdx + BUF_W]);
        if (touch) {
          const dIdx = pIdx * 4;
          this.data[dIdx] = or;
          this.data[dIdx + 1] = og;
          this.data[dIdx + 2] = ob;
          this.data[dIdx + 3] = 255;
        }
      }
    }
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = BUF_W;
    c.height = BUF_H;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(BUF_W, BUF_H);
    img.data.set(this.data);
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

function inFoxEarZone(dir: CanonicalDir, x: number, y: number): boolean {
  if (dir === 'S' || dir === 'N') {
    return (y <= 8 && x <= 18) || (y <= 8 && x >= 29) || (y <= 10 && (x <= 15 || x >= 32));
  }
  if (dir === 'SE') {
    return (y <= 8 && x <= 19) || (y <= 8 && x >= 28) || (y <= 10 && x >= 31);
  }
  if (dir === 'NE') {
    return (y <= 9 && x <= 20) || (y <= 8 && x >= 29);
  }
  // E profile
  return y <= 7 && x >= 15 && x <= 31;
}

function drawWeaponOnSurface(
  s: PixelSurface,
  hx: number,
  hy: number,
  cfg: CharacterRenderConfig,
  tok: Record<string, string>,
  dir: CanonicalDir,
  swingPhase: number
) {
  const style = cfg.weaponStyle;
  if (!style) return;
  const blade = cfg.weaponTint || '#DCE7F5';
  const bladeHi = '#FFFFFF';
  const bladeSh = shade(blade, -42);
  const hilt = tok['G'];
  const grip = '#7A4728';
  const swing = swingPhase > 0 ? Math.sin(swingPhase * Math.PI) : 0;

  const behind = dir === 'N' || dir === 'NE';
  const ang =
    swing > 0
      ? -1.05 + swing * 2.25
      : behind
      ? -0.45
      : style === 'staff'
      ? 0.14
      : -0.38;

  const plotRot = (lx: number, ly: number, col: string) => {
    const rx = Math.round(hx + lx * Math.cos(ang) - ly * Math.sin(ang));
    const ry = Math.round(hy + lx * Math.sin(ang) + ly * Math.cos(ang));
    s.px(rx, ry, col);
  };

  if (style === 'sword' || style === 'greatsword') {
    const len = style === 'greatsword' ? 19 : 14;
    const thick = style === 'greatsword' ? 2 : 1;
    plotRot(0, 2, hilt);
    plotRot(0, 1, grip);
    for (let gx = -2; gx <= 2; gx++) plotRot(gx, -1, gx === 0 ? tok['J'] : hilt);
    for (let by = -2; by >= -len; by--) {
      plotRot(0, by, by % 3 === 0 ? bladeHi : blade);
      plotRot(1, by, by > -len + 2 ? bladeSh : bladeHi);
      if (thick > 1) plotRot(-1, by, blade);
    }
    plotRot(0, -len - 1, bladeHi);
  } else if (style === 'dagger') {
    plotRot(0, 1, grip);
    for (let gx = -1; gx <= 1; gx++) plotRot(gx, 0, hilt);
    for (let by = -1; by >= -8; by--) {
      plotRot(0, by, by % 2 === 0 ? bladeHi : blade);
      plotRot(1, by, bladeSh);
    }
  } else if (style === 'staff') {
    for (let sy = 5; sy >= -14; sy--) {
      plotRot(0, sy, sy === 5 || sy === -13 ? hilt : grip);
      plotRot(1, sy, '#542D18');
    }
    const gemCol = cfg.weaponTint || tok['j'];
    for (let oy = -18; oy <= -15; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        plotRot(ox, oy, ox === 0 && oy === -17 ? '#FFFFFF' : ox === -1 ? shade(gemCol, 42) : gemCol);
      }
    }
    plotRot(-2, -16, hilt);
    plotRot(2, -16, hilt);
  } else if (style === 'axe') {
    for (let sy = 5; sy >= -15; sy--) plotRot(0, sy, sy === -15 ? hilt : grip);
    for (let ay = -15; ay <= -9; ay++) {
      for (let ax = 1; ax <= 5; ax++) {
        if (Math.abs(ay + 12) + (5 - ax) <= 4) {
          plotRot(ax, ay, ax >= 4 ? bladeHi : ax === 3 ? blade : bladeSh);
        }
      }
    }
  } else if (style === 'bow') {
    for (let by = -10; by <= 6; by++) {
      const curve = Math.round(Math.abs(by + 2) * 0.35);
      plotRot(2 - curve, by, Math.abs(by + 2) < 2 ? hilt : grip);
      plotRot(-1, by, '#E2E8F0');
    }
  }

  // Pixel slash crescent trail on attack
  if (swing > 0.22 && !behind) {
    const slash = cfg.weaponGlow || cfg.weaponTint || '#F8FAFC';
    for (let i = -7; i <= 7; i++) {
      const sx = hx + 7 + Math.round(Math.cos(i * 0.17) * 5);
      const sy = hy - 3 + Math.round(i * 1.15);
      s.px(sx, sy, Math.abs(i) < 3 ? '#FFFFFF' : slash);
      s.px(sx - 1, sy, slash);
    }
  }
}

function drawOffhandOnSurface(
  s: PixelSurface,
  ox: number,
  oy: number,
  cfg: CharacterRenderConfig,
  tok: Record<string, string>
) {
  if (!cfg.offhandVisual || cfg.offhandVisual === 'none') return;
  const oTint = cfg.offhandTint;
  if (cfg.offhandVisual === 'shield') {
    const face = oTint || tok['a'];
    s.rect(ox - 3, oy - 4, 7, 8, tok['g']);
    s.rect(ox - 2, oy - 3, 5, 6, face);
    s.rect(ox - 2, oy - 3, 3, 3, shade(face, 34));
    s.px(ox, oy, tok['J']);
    s.px(ox, oy + 1, tok['j']);
  } else if (cfg.offhandVisual === 'tome') {
    const cover = oTint || '#5B21B6';
    s.rect(ox - 2, oy - 3, 5, 6, shade(cover, -18));
    s.rect(ox - 1, oy - 2, 3, 4, shade(cover, 24));
    s.rect(ox - 2, oy - 3, 5, 1, tok['G']);
    s.px(ox, oy, '#FDE047');
  } else if (cfg.offhandVisual === 'orb') {
    const orb = oTint || tok['j'];
    s.rect(ox - 1, oy - 2, 3, 4, orb);
    s.rect(ox - 2, oy - 1, 5, 2, orb);
    s.px(ox - 1, oy - 1, '#FFFFFF');
    s.px(ox, oy - 1, shade(orb, 48));
  }
}

function inNecklineZone(dir: CanonicalDir, x: number, y: number): boolean {
  if (dir === 'S') {
    return ((y >= 22 && y <= 25) && x >= 22 && x <= 25) || ((y >= 26 && y <= 28) && x >= 23 && x <= 24);
  }
  if (dir === 'SE') return y >= 22 && y <= 28 && x >= 24 && x <= 26;
  if (dir === 'E') return y >= 22 && y <= 28 && x >= 27 && x <= 28;
  return false;
}

function inShoulderZone(dir: CanonicalDir, x: number, y: number): boolean {
  if (y < 24 || y > 25) return false;
  if (dir === 'S') return x <= 18 || x >= 29;
  if (dir === 'SE') return x <= 16 || x >= 31;
  if (dir === 'E') return x >= 18 && x <= 22;
  if (dir === 'N') return x <= 15 || x >= 32;
  return x >= 26 && x <= 31;
}

function inUpperArmZone(dir: CanonicalDir, x: number, y: number): boolean {
  if (y < 26 || y > 34) return false;
  if (dir === 'S' || dir === 'SE') return x <= 15 || x >= 32;
  if (dir === 'E') return x >= 18 && x <= 22;
  if (dir === 'N') return x <= 14 || x >= 33;
  return x >= 27 && x <= 32;
}

function inMidriffZone(dir: CanonicalDir, x: number, y: number): boolean {
  if (y < 29 || y > 36) return false;
  if (dir === 'S') return x >= 20 && x <= 27;
  if (dir === 'SE') return x >= 21 && x <= 29;
  if (dir === 'E') return x >= 23 && x <= 28;
  return false;
}

function inThighZone(dir: CanonicalDir, x: number, y: number, startY: number): boolean {
  if (y < startY || y > 51) return false;
  if (dir === 'S' || dir === 'N') return (x >= 16 && x <= 22) || (x >= 25 && x <= 31);
  if (dir === 'SE') return (x >= 18 && x <= 23) || (x >= 27 && x <= 32);
  if (dir === 'E') return x >= 21 && x <= 29;
  return x >= 22 && x <= 31;
}

function drawSpriteToSurface(
  cfg: CharacterRenderConfig,
  dir: CanonicalDir,
  walkIdx: number, // 0..3
  attackFrame: number // 0..3
): PixelSurface {
  const s = new PixelSurface();
  const tok = buildTokenMap(cfg);
  const bootTok = buildBootTokenMap(cfg, tok);
  const grid = SPRITE_TEMPLATES_64[dir];
  const heritage = cfg.heritage || 'human';
  const gender: CharacterGender = cfg.gender || 'female';
  const isMale = gender === 'male';
  const armorVis = cfg.armorVisual || 'cloth';
  const isLongHair =
    cfg.hairStyle === 'long' ||
    cfg.hairStyle === 'ponytail' ||
    cfg.hairStyle === 'twintails' ||
    cfg.hairStyle === 'side_ponytail' ||
    cfg.hairStyle === 'hime_cut' ||
    cfg.hairStyle === 'braids' ||
    cfg.hairStyle === 'wavy';

  const bobY = walkIdx === 1 || walkIdx === 3 ? -1 : 0;
  const stride = walkIdx === 1 ? 1 : walkIdx === 3 ? -1 : 0;

  // Optional Fox Tail behind cape/body for foxkin (anchored cleanly at rear hip y=40)
  if (heritage === 'foxkin' && (dir === 'E' || dir === 'SE' || dir === 'NE' || dir === 'N')) {
    const tailSway = stride;
    const tx = dir === 'N' ? CX + tailSway : CX - 13;
    const ty = OY + 40 + bobY + tailSway;
    s.rect(tx - 3, ty - 2, 7, 5, tok['3']);
    s.rect(tx - 2, ty - 3, 5, 2, tok['2']);
    s.px(tx - 3, ty - 1, '#F8FAFC');
    s.px(tx - 2, ty - 2, '#F8FAFC');
    s.px(tx - 3, ty, '#E2E8F0');
  }

  // Weapon BEHIND torso if facing N or NE
  const swingPhase = attackFrame / 3;
  if (dir === 'N' || dir === 'NE') {
    drawWeaponOnSurface(s, CX + 12, OY + 35 + bobY, cfg, tok, dir, swingPhase);
  }

  // Paint the 48x64 master pixel grid with gender, outfit/skin exposure, boots, heritage & hairstyle modulation
  for (let y = 0; y < 64; y++) {
    const row = grid[y];
    const isUpper = y <= 50;
    const yOff = isUpper ? bobY : 0;

    for (let x = 0; x < 48; x++) {
      let ch = row[x];
      if (ch === '.') continue;

      // 1. Strip fox ears for human / elf heritage, keep smooth rounded crown
      if (heritage !== 'foxkin') {
        if (inFoxEarZone(dir, x, y)) continue;
        if (ch === 'F') ch = '3';
        else if (ch === 'f') ch = '2';
      }

      const isHair = ch === '1' || ch === '2' || ch === '3' || ch === '4' || ch === '5';
      const isSkin = ch === 'S' || ch === 's' || ch === 'u';
      const isCape = ch === 'C' || ch === 'c' || ch === 'k';

      // 2. Male vs Female Facial & Armor Anatomical Styling
      if (isMale) {
        if (ch === 'u' && y <= 21) {
          const isMouth =
            (dir === 'S' && y === 20 && (x === 23 || x === 24)) ||
            (dir === 'SE' && y === 20 && x >= 25 && x <= 27);
          ch = isMouth ? 'm' : 'S';
        }
        // Closed armored gorget only when wearing heavier enclosed chest armor
        const isOpenChestArmor = armorVis === 'bare' || armorVis === 'silk' || armorVis === 'valkyrie';
        if ((ch === 'S' || ch === 's') && y >= 22 && y <= 27 && !isOpenChestArmor) {
          ch = y === 23 ? 'g' : 'a';
        }
        // Short crisp warrior/noble hair silhouette (unless a longer style is chosen)
        if (isHair && !isLongHair) {
          if (dir === 'S' && y >= 19 && y <= 21 && (x <= 19 || x >= 28)) {
            if (y === 21 && (x <= 16 || x >= 31)) ch = 'a';
            else continue;
          } else if (dir === 'SE' && y >= 19 && y <= 21 && (x <= 18 || x >= 30)) {
            if (y === 21 && x <= 16) ch = 'a';
            else continue;
          } else if (dir === 'E' && y >= 20 && y <= 23 && (x <= 22 || x >= 28)) {
            continue;
          } else if (dir === 'N' && y >= 20 && y <= 26) {
            if (x >= 16 && x <= 31 && y >= 21) ch = y >= 23 ? 'k' : 'R';
            else continue;
          } else if (dir === 'NE' && y >= 20 && y <= 25) {
            if (x >= 18 && x <= 28 && y >= 22) ch = y >= 24 ? 'k' : 'R';
            else continue;
          }
        }
      }

      // 3. Fantasy Outfit / Armor Skin Exposure Layer (matching equipped chest piece!)
      if (y >= 22 && y <= 51 && ch !== '#' && !isHair && !isCape) {
        if (!isMale) {
          if (armorVis === 'bare') {
            if (inShoulderZone(dir, x, y) || inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = y <= 26 ? 'S' : 's';
            } else if (inMidriffZone(dir, x, y) || (y === 37 && dir === 'S' && x >= 21 && x <= 26)) {
              ch = x % 3 === 0 ? 'S' : 's';
            } else if (inThighZone(dir, x, y, 42)) {
              ch = x < 24 ? 'S' : 's';
            } else if ((y === 27 || y === 28) && (dir === 'S' || dir === 'SE' || dir === 'E')) {
              ch = 'R';
            }
          } else if (armorVis === 'silk') {
            if (inShoulderZone(dir, x, y) || inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = y <= 26 ? 'S' : 's';
            } else if (inMidriffZone(dir, x, y)) {
              ch = y === 33 && ((dir === 'S' && x === 24) || (dir === 'SE' && x === 25)) ? 'm' : 'S';
            } else if (inThighZone(dir, x, y, 42)) {
              ch = x < 24 ? 'S' : 's';
            }
          } else if (armorVis === 'valkyrie') {
            if (inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = y <= 26 ? 'S' : 's';
            } else if (inMidriffZone(dir, x, y)) {
              ch = y === 33 && ((dir === 'S' && x === 24) || (dir === 'SE' && x === 25)) ? 'm' : 'S';
            } else if (inThighZone(dir, x, y, 42)) {
              ch = x < 24 ? 'S' : 's';
            }
          } else if (armorVis === 'leather') {
            if (inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = y <= 27 ? 'S' : 's';
            } else if (inMidriffZone(dir, x, y) && y >= 32) {
              ch = 'S';
            } else if (inThighZone(dir, x, y, 43)) {
              ch = x < 24 ? 'S' : 's';
            }
          } else if (armorVis === 'cloth') {
            if (inNecklineZone(dir, x, y)) {
              ch = 'S';
            } else if (inUpperArmZone(dir, x, y) && y >= 28) {
              ch = 'S';
            } else if (inThighZone(dir, x, y, 44)) {
              ch = x < 24 ? 'S' : 's';
            }
          } else if (armorVis === 'relic') {
            if (inNecklineZone(dir, x, y) || (inUpperArmZone(dir, x, y) && y <= 27)) {
              ch = 'S';
            } else if (inThighZone(dir, x, y, 44)) {
              ch = x < 24 ? 'S' : 's';
            }
          } else if (armorVis === 'mithril') {
            if (inThighZone(dir, x, y, 46)) {
              ch = x < 24 ? 'S' : 's';
            }
          }
        } else {
          // Male athletic skin exposure for bare / silk / valkyrie / leather
          if (armorVis === 'bare') {
            if (inShoulderZone(dir, x, y) || inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = y <= 26 ? 'S' : 's';
            } else if (
              y >= 24 &&
              y <= 36 &&
              ((dir === 'S' && x >= 19 && x <= 28) ||
                (dir === 'SE' && x >= 20 && x <= 29) ||
                (dir === 'E' && x >= 23 && x <= 29))
            ) {
              ch = y === 27 && (x === 22 || x === 25) ? 'm' : y <= 28 ? 'S' : 's';
            }
          } else if (armorVis === 'silk') {
            if (inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = 'S';
            } else if (
              y >= 26 &&
              y <= 35 &&
              ((dir === 'S' && x >= 22 && x <= 25) || (dir === 'SE' && x >= 24 && x <= 27))
            ) {
              ch = 'S';
            }
          } else if (armorVis === 'valkyrie') {
            if (inUpperArmZone(dir, x, y) || inNecklineZone(dir, x, y)) {
              ch = 'S';
            } else if (inMidriffZone(dir, x, y)) {
              ch = y <= 32 ? 'S' : 's';
            }
          } else if (armorVis === 'leather') {
            if (inUpperArmZone(dir, x, y) && y >= 28) {
              ch = 's';
            }
          }
        }
        if (isSkin && ch === 'u' && y >= 22) ch = 's';
      }

      // 4. Hair Style grid trims
      if (cfg.hairStyle === 'bob' && y >= 20 && y <= 25 && isHair) {
        if (dir === 'N' || dir === 'NE' || (dir === 'E' && x < 23)) continue;
      }
      if (cfg.hairStyle === 'mohawk' && y <= 13 && isHair) {
        if (x < 20 || x > 27) continue;
      }
      if (cfg.hairStyle === 'hime_cut' && y >= 22 && isHair && (dir === 'S' || dir === 'SE')) {
        if (x >= 18 && x <= 29) continue;
      }

      // 4b. Curvy Female Hourglass Negative-Space Carve (pinches ribcage/waist between arms & torso!)
      if (!isMale) {
        if (dir === 'S') {
          if (
            (y === 29 && (x === 17 || x === 30)) ||
            (y >= 30 && y <= 31 && ((x >= 16 && x <= 18) || (x >= 29 && x <= 31)))
          ) {
            continue;
          }
        } else if (dir === 'SE') {
          if (y >= 29 && y <= 32 && (x === 19 || x === 30)) {
            continue;
          }
        } else if (dir === 'N' && !isCape) {
          if (y >= 29 && y <= 32 && (x === 15 || x === 16 || x === 31 || x === 32)) {
            continue;
          }
        }
      }

      // 5. Walk stride modulation on lower legs & boots (rows 51..63)
      let xOut = OX + x;
      let yOut = OY + y + yOff;
      if (y >= 51 && stride !== 0) {
        const isLeftBoot = x < 24;
        if (dir === 'S' || dir === 'N') {
          if (isLeftBoot && stride > 0) yOut -= 1;
          if (!isLeftBoot && stride < 0) yOut -= 1;
        } else {
          if (isLeftBoot) xOut -= stride;
          else {
            xOut += stride;
            if (stride > 0) yOut -= 1;
          }
        }
      }

      // 6. Male V-Taper Shoulders & Sturdy Greaves vs Female Pinched Waist & Curvy Hip/Thigh Flare
      let bridgeX: number | null = null;
      if (isMale) {
        if (y >= 24 && y <= 30) {
          if (dir === 'S' || dir === 'N') {
            if (x <= 20) xOut -= 1;
            else if (x >= 27) xOut += 1;
            if (x === 21) bridgeX = xOut - 1;
            else if (x === 26) bridgeX = xOut + 1;
          } else if (dir === 'SE' || dir === 'NE') {
            if (x <= 18) xOut -= 1;
            else if (x >= 30) xOut += 1;
            if (x === 19) bridgeX = xOut - 1;
            else if (x === 29) bridgeX = xOut + 1;
          } else if (dir === 'E') {
            if (x >= 27) xOut += 1;
            if (x === 26) bridgeX = xOut + 1;
          }
        } else if (y >= 36 && y <= 43) {
          if (dir === 'S' || dir === 'N') {
            if (x <= 19) xOut -= 1;
            else if (x >= 28) xOut += 1;
            if (x === 20) bridgeX = xOut - 1;
            else if (x === 27) bridgeX = xOut + 1;
          }
        } else if (y >= 52 && y <= 60 && (dir === 'S' || dir === 'N')) {
          if (x <= 17) xOut -= 1;
          else if (x >= 30) xOut += 1;
          if (x === 18) bridgeX = xOut - 1;
          else if (x === 29) bridgeX = xOut + 1;
        }
      } else {
        // Female Hourglass Waist Pinch (y=32..35) & Curvy Hip/Thigh Flare (y=38..46)
        if (dir === 'S' && y >= 32 && y <= 35) {
          if (x === 20) xOut += 1;
          else if (x === 27) xOut -= 1;
        } else if (dir === 'S' && y >= 38 && y <= 46) {
          if (x >= 16 && x <= 18) xOut -= 1;
          else if (x >= 29 && x <= 31) xOut += 1;
          if (x === 19) bridgeX = xOut - 1;
          else if (x === 28) bridgeX = xOut + 1;
        } else if (dir === 'SE' && y >= 38 && y <= 46) {
          if (x >= 16 && x <= 18) xOut -= 1;
          else if (x >= 30 && x <= 32) xOut += 1;
          if (x === 19) bridgeX = xOut - 1;
          else if (x === 29) bridgeX = xOut + 1;
        }
      }

      let bridgeBodyX: number | null = null;
      if (cfg.bodyType === 'stout' && y >= 24 && y <= 44) {
        if (x < 20) xOut -= 1;
        else if (x > 27) xOut += 1;
        if (x === 20) bridgeBodyX = xOut - 1;
        else if (x === 27) bridgeBodyX = xOut + 1;
      } else if (cfg.bodyType === 'heroic' && y >= 24 && y <= 36) {
        if (x < 18) xOut -= 1;
        else if (x > 29) xOut += 1;
        if (x === 18) bridgeBodyX = xOut - 1;
        else if (x === 29) bridgeBodyX = xOut + 1;
      } else if (cfg.bodyType === 'slender' && y >= 25 && y <= 44) {
        if (x < 17) xOut += 1;
        else if (x > 30) xOut -= 1;
      }

      // Dedicated Boot Palette Sync (y >= 52 keeps hip pouch separate!)
      const col = y >= 52 && ch !== '#' && bootTok[ch] ? bootTok[ch] : tok[ch];
      if (col) {
        s.px(xOut, yOut, col);
        if (bridgeX !== null) s.px(bridgeX, yOut, col);
        if (bridgeBodyX !== null) s.px(bridgeBodyX, yOut, col);
      }
    }
  }

  // Expressive Anime Eye Catchlights (rows 15..17)
  if (dir === 'S') {
    s.px(OX + 20, OY + 16 + bobY, '#FFFFFF');
    s.px(OX + 27, OY + 16 + bobY, '#FFFFFF');
  } else if (dir === 'SE') {
    s.px(OX + 22, OY + 16 + bobY, '#FFFFFF');
    s.px(OX + 29, OY + 16 + bobY, '#FFFFFF');
  } else if (dir === 'E') {
    s.px(OX + 26, OY + 17 + bobY, '#FFFFFF');
  }

  // Sculpted Anatomical Curves & Outfit Micro-Details (48x64 full-body landmarks!)
  if (!isMale) {
    if (dir === 'S') {
      // Sculpted thigh specular sheen & inner thigh contour (rows 44..48)
      if (
        armorVis === 'bare' ||
        armorVis === 'silk' ||
        armorVis === 'valkyrie' ||
        armorVis === 'leather' ||
        armorVis === 'cloth' ||
        armorVis === 'relic'
      ) {
        s.rect(OX + 17, OY + 44 + bobY, 2, 3, tok['Q']);
        s.rect(OX + 29, OY + 44 + bobY, 2, 3, tok['Q']);
        s.rect(OX + 20, OY + 45 + bobY, 1, 2, tok['m']);
        s.rect(OX + 27, OY + 45 + bobY, 1, 2, tok['m']);
      }
      // Sculpted Bustline, Cleavage, Slim Midriff & Outfit Details
      if (armorVis === 'bare') {
        s.px(OX + 21, OY + 25 + bobY, tok['Q']);
        s.px(OX + 26, OY + 25 + bobY, tok['Q']);
        s.rect(OX + 20, OY + 26 + bobY, 3, 2, tok['R']);
        s.rect(OX + 25, OY + 26 + bobY, 3, 2, tok['R']);
        s.px(OX + 21, OY + 26 + bobY, '#FDA4AF');
        s.px(OX + 26, OY + 26 + bobY, '#FDA4AF');
        s.px(OX + 23, OY + 26 + bobY, tok['m']);
        s.px(OX + 24, OY + 26 + bobY, tok['m']);
        s.px(OX + 23, OY + 27 + bobY, tok['G']);
        s.px(OX + 24, OY + 27 + bobY, tok['G']);
        s.rect(OX + 20, OY + 29 + bobY, 3, 1, tok['m']);
        s.rect(OX + 25, OY + 29 + bobY, 3, 1, tok['m']);
        // Toned midriff & navel
        s.rect(OX + 22, OY + 31 + bobY, 4, 3, tok['Q']);
        s.px(OX + 24, OY + 34 + bobY, tok['m']);
        // Tie-side bikini bottoms + gold hip rings
        s.rect(OX + 18, OY + 38 + bobY, 12, 2, tok['r']);
        s.rect(OX + 21, OY + 39 + bobY, 6, 3, tok['R']);
        s.px(OX + 17, OY + 38 + bobY, tok['G']);
        s.px(OX + 30, OY + 38 + bobY, tok['G']);
      } else if (armorVis === 'silk') {
        // Gold choker, plunging silk cups, belly chain, thigh garter
        s.rect(OX + 22, OY + 23 + bobY, 4, 1, tok['G']);
        s.px(OX + 23, OY + 24 + bobY, tok['J']);
        s.rect(OX + 20, OY + 26 + bobY, 3, 2, tok['R']);
        s.rect(OX + 25, OY + 26 + bobY, 3, 2, tok['R']);
        s.px(OX + 21, OY + 26 + bobY, '#F9A8D4');
        s.px(OX + 26, OY + 26 + bobY, '#F9A8D4');
        s.px(OX + 23, OY + 26 + bobY, tok['m']);
        s.px(OX + 24, OY + 26 + bobY, tok['m']);
        s.rect(OX + 20, OY + 29 + bobY, 3, 1, tok['m']);
        s.rect(OX + 25, OY + 29 + bobY, 3, 1, tok['m']);
        s.rect(OX + 22, OY + 31 + bobY, 4, 2, tok['Q']);
        s.px(OX + 24, OY + 33 + bobY, tok['m']);
        // Dipping golden belly chain & thigh garter strap
        s.line(OX + 20, OY + 35 + bobY, OX + 23, OY + 36 + bobY, tok['G']);
        s.line(OX + 27, OY + 35 + bobY, OX + 24, OY + 36 + bobY, tok['G']);
        s.px(OX + 23, OY + 36 + bobY, tok['J']);
        s.rect(OX + 17, OY + 46 + bobY, 4, 1, tok['R']);
        s.px(OX + 18, OY + 46 + bobY, tok['G']);
      } else if (armorVis === 'valkyrie') {
        // Gleaming bikini-plate bust gleam + bare waist + thigh-high stockings
        s.rect(OX + 20, OY + 26 + bobY, 3, 2, tok['A']);
        s.rect(OX + 25, OY + 26 + bobY, 3, 2, tok['A']);
        s.px(OX + 21, OY + 26 + bobY, '#FFFFFF');
        s.px(OX + 26, OY + 26 + bobY, '#FFFFFF');
        s.px(OX + 23, OY + 26 + bobY, tok['m']);
        s.px(OX + 24, OY + 26 + bobY, tok['m']);
        s.rect(OX + 20, OY + 29 + bobY, 3, 1, tok['m']);
        s.rect(OX + 25, OY + 29 + bobY, 3, 1, tok['m']);
        s.rect(OX + 22, OY + 31 + bobY, 4, 3, tok['Q']);
        s.px(OX + 24, OY + 34 + bobY, tok['m']);
        s.rect(OX + 17, OY + 48 + bobY, 4, 3, tok['t']);
        s.rect(OX + 27, OY + 48 + bobY, 4, 3, tok['t']);
        s.rect(OX + 17, OY + 48 + bobY, 4, 1, tok['G']);
        s.rect(OX + 27, OY + 48 + bobY, 4, 1, tok['G']);
      } else if (armorVis === 'leather' || armorVis === 'cloth' || armorVis === 'relic') {
        s.px(OX + 21, OY + 26 + bobY, tok['A']);
        s.px(OX + 26, OY + 26 + bobY, tok['A']);
        s.px(OX + 23, OY + 27 + bobY, tok['G']);
        s.px(OX + 24, OY + 27 + bobY, tok['G']);
        // Sleek thigh-high stocking cuffs
        s.rect(OX + 17, OY + 49 + bobY, 4, 2, tok['t']);
        s.rect(OX + 27, OY + 49 + bobY, 4, 2, tok['t']);
        s.px(OX + 18, OY + 49 + bobY, tok['G']);
        s.px(OX + 29, OY + 49 + bobY, tok['G']);
      }
    } else if (dir === 'SE') {
      if (armorVis === 'bare' || armorVis === 'silk' || armorVis === 'valkyrie') {
        s.rect(OX + 22, OY + 26 + bobY, 2, 2, armorVis === 'valkyrie' ? tok['A'] : tok['R']);
        s.px(OX + 22, OY + 26 + bobY, armorVis === 'valkyrie' ? '#FFFFFF' : '#FDA4AF');
        s.px(OX + 24, OY + 26 + bobY, tok['m']);
        s.rect(OX + 26, OY + 26 + bobY, 2, 2, armorVis === 'valkyrie' ? tok['A'] : tok['R']);
        s.rect(OX + 22, OY + 29 + bobY, 5, 1, tok['m']);
        s.rect(OX + 23, OY + 31 + bobY, 3, 2, tok['Q']);
        s.rect(OX + 18, OY + 44 + bobY, 3, 3, tok['Q']);
        s.rect(OX + 28, OY + 44 + bobY, 2, 3, tok['Q']);
      }
    } else if (dir === 'E') {
      // Side profile bust projection, narrow waist notch & rounded lower back/hip curve!
      const bustCol =
        armorVis === 'bare' || armorVis === 'silk'
          ? tok['R']
          : armorVis === 'valkyrie'
          ? tok['A']
          : tok['a'];
      s.px(OX + 29, OY + 26 + bobY, bustCol);
      s.px(OX + 29, OY + 27 + bobY, bustCol);
      s.px(OX + 29, OY + 28 + bobY, tok['z']);
      s.px(OX + 28, OY + 26 + bobY, armorVis === 'valkyrie' ? '#FFFFFF' : tok['A']);
      if (armorVis === 'bare' || armorVis === 'silk' || armorVis === 'valkyrie') {
        s.rect(OX + 26, OY + 31 + bobY, 2, 3, tok['Q']);
        s.px(OX + 26, OY + 29 + bobY, tok['m']);
      }
      // Curved hip/thigh projection
      s.px(OX + 18, OY + 39 + bobY, armorVis === 'bare' ? tok['r'] : tok['z']);
      s.px(OX + 18, OY + 40 + bobY, armorVis === 'bare' ? tok['s'] : tok['a']);
    }
  } else {
    // Male Face & Athletic Pectoral/Ab Sculpting
    if (dir === 'S') {
      for (const bx of [18, 19, 20, 27, 28, 29]) {
        s.px(OX + bx, OY + 15 + bobY, INK_HEX);
      }
      s.px(OX + 20, OY + 20 + bobY, tok['s']);
      s.px(OX + 27, OY + 20 + bobY, tok['s']);
      s.px(OX + 20, OY + 21 + bobY, INK_HEX);
      s.px(OX + 27, OY + 21 + bobY, INK_HEX);
      if (armorVis === 'bare' || armorVis === 'valkyrie' || armorVis === 'silk') {
        s.rect(OX + 20, OY + 26 + bobY, 3, 1, tok['Q']);
        s.rect(OX + 25, OY + 26 + bobY, 3, 1, tok['Q']);
        s.rect(OX + 20, OY + 27 + bobY, 3, 1, tok['m']);
        s.rect(OX + 25, OY + 27 + bobY, 3, 1, tok['m']);
        s.px(OX + 23, OY + 30 + bobY, tok['m']);
        s.px(OX + 24, OY + 30 + bobY, tok['m']);
        s.px(OX + 23, OY + 32 + bobY, tok['Q']);
        s.px(OX + 24, OY + 34 + bobY, tok['m']);
      }
    } else if (dir === 'SE') {
      for (const bx of [20, 21, 22, 28, 29, 30]) {
        s.px(OX + bx, OY + 15 + bobY, INK_HEX);
      }
      s.px(OX + 22, OY + 20 + bobY, tok['s']);
      s.px(OX + 28, OY + 20 + bobY, tok['s']);
    } else if (dir === 'E') {
      for (const bx of [25, 26, 27]) {
        s.px(OX + bx, OY + 15 + bobY, INK_HEX);
      }
    }
  }

  // Smooth rounded hair crown dome for Human / Elf (seamless curve across rows 5..8)
  if (heritage !== 'foxkin' && cfg.hairStyle !== 'mohawk') {
    const spans: Array<[number, number, number, string]> =
      dir === 'E'
        ? [
            [6, 19, 28, tok['4']],
            [7, 18, 29, tok['3']],
            [8, 17, 30, tok['2']],
          ]
        : [
            [5, 19, 28, tok['4']],
            [6, 17, 30, tok['3']],
            [7, 16, 31, tok['3']],
            [8, 16, 31, tok['2']],
          ];
    for (const [cy, x0, x1, col] of spans) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!s.hasPx(OX + cx, OY + cy + bobY)) s.px(OX + cx, OY + cy + bobY, col);
      }
    }
    // Pointed Elven Ears peeking cleanly out from sides (rows 12..16)
    if (heritage === 'elf') {
      if (dir === 'S' || dir === 'N') {
        s.line(OX + 13, OY + 16 + bobY, OX + 10, OY + 13 + bobY, tok['S']);
        s.px(OX + 12, OY + 16 + bobY, tok['s']);
        s.line(OX + 34, OY + 16 + bobY, OX + 37, OY + 13 + bobY, tok['S']);
        s.px(OX + 35, OY + 16 + bobY, tok['s']);
      } else if (dir === 'SE' || dir === 'NE') {
        s.line(OX + 13, OY + 16 + bobY, OX + 10, OY + 13 + bobY, tok['S']);
        s.px(OX + 12, OY + 16 + bobY, tok['s']);
      } else {
        s.line(OX + 24, OY + 16 + bobY, OX + 20, OY + 13 + bobY, tok['S']);
        s.px(OX + 22, OY + 16 + bobY, tok['s']);
      }
    }
  }

  // 12 Hair Style Signatures
  const fullHelm = cfg.headVisual === 'plate' || cfg.headVisual === 'relic' || cfg.headVisual === 'chain';
  if (!fullHelm) {
    const sway = stride;
    if (cfg.hairStyle === 'spiky') {
      s.line(CX - 5, OY + 5 + bobY, CX - 8, OY + 1 + bobY, tok['2']);
      s.line(CX - 4, OY + 5 + bobY, CX - 7, OY + 2 + bobY, tok['3']);
      s.line(CX + 4, OY + 5 + bobY, CX + 7, OY + 1 + bobY, tok['2']);
      s.line(CX + 3, OY + 5 + bobY, CX + 6, OY + 2 + bobY, tok['3']);
    } else if (cfg.hairStyle === 'mohawk') {
      s.rect(CX - 2, OY + 1 + bobY, 4, 5, tok['2']);
      s.rect(CX - 1, OY + 2 + bobY, 2, 3, tok['1']);
    } else if (cfg.hairStyle === 'wild_mane') {
      s.line(CX - 6, OY + 6 + bobY, CX - 11, OY + 2 + bobY, tok['2']);
      s.line(CX + 5, OY + 6 + bobY, CX + 10, OY + 2 + bobY, tok['2']);
      s.line(CX - 1, OY + 5 + bobY, CX - 2, OY + 1 + bobY, tok['1']);
      s.rect(CX - 12, OY + 14 + bobY, 2, 5, tok['4']);
      s.rect(CX + 10, OY + 14 + bobY, 2, 5, tok['4']);
    } else if (cfg.hairStyle === 'ponytail') {
      const px0 = dir === 'E' ? CX - 10 : dir === 'SE' ? CX - 10 : CX;
      if (dir !== 'S') {
        s.rect(px0 - 2 + sway, OY + 12 + bobY, 4, 15, tok['3']);
        s.rect(px0 - 1 + sway, OY + 13 + bobY, 2, 12, tok['2']);
        s.rect(px0 - 1, OY + 11 + bobY, 3, 2, tok['G']);
      } else {
        s.rect(CX - 2, OY + 3 + bobY, 4, 3, tok['2']);
        s.rect(CX - 1, OY + 5 + bobY, 2, 1, tok['G']);
      }
    } else if (cfg.hairStyle === 'twintails') {
      if (dir === 'S' || dir === 'N' || dir === 'SE' || dir === 'NE') {
        s.rect(CX - 14 + sway, OY + 13 + bobY, 3, 15, tok['3']);
        s.rect(CX - 13 + sway, OY + 14 + bobY, 2, 12, tok['2']);
        s.rect(CX - 12, OY + 12 + bobY, 2, 2, tok['R']);
        s.px(CX - 12, OY + 12 + bobY, tok['G']);
      }
      if (dir === 'S' || dir === 'N' || dir === 'E') {
        const rx = dir === 'E' ? CX - 11 : CX + 11;
        s.rect(rx + sway, OY + 13 + bobY, 3, 15, tok['3']);
        s.rect(rx + sway, OY + 14 + bobY, 2, 12, tok['2']);
        s.rect(rx, OY + 12 + bobY, 2, 2, tok['R']);
        s.px(rx + 1, OY + 12 + bobY, tok['G']);
      }
    } else if (cfg.hairStyle === 'side_ponytail') {
      const sx0 = dir === 'E' ? CX - 10 : CX + 9;
      s.rect(sx0 + sway, OY + 13 + bobY, 4, 16, tok['3']);
      s.rect(sx0 + 1 + sway, OY + 14 + bobY, 2, 13, tok['2']);
      s.rect(sx0, OY + 12 + bobY, 3, 2, tok['R']);
      s.px(sx0 + 1, OY + 12 + bobY, tok['G']);
    } else if (cfg.hairStyle === 'hime_cut') {
      if (dir === 'S' || dir === 'SE') {
        s.rect(CX - 9, OY + 16 + bobY, 2, 11, tok['2']);
        s.rect(CX + 7, OY + 16 + bobY, 2, 11, tok['2']);
        s.rect(CX - 6, OY + 13 + bobY, 12, 2, tok['1']);
      }
    } else if (cfg.hairStyle === 'braids') {
      for (let by = 0; by < 12; by++) {
        const c = by % 2 === 0 ? tok['2'] : tok['4'];
        if (dir === 'S' || dir === 'SE') s.rect(CX - 10 + (by % 2), OY + 16 + by + bobY, 2, 1, c);
        if (dir === 'S') s.rect(CX + 8 - (by % 2), OY + 16 + by + bobY, 2, 1, c);
        if (dir === 'N' || dir === 'NE') s.rect(CX - 5, OY + 15 + by + bobY, 2, 1, c);
      }
      if (dir === 'S' || dir === 'SE') s.px(CX - 9, OY + 28 + bobY, tok['R']);
      if (dir === 'S') s.px(CX + 8, OY + 28 + bobY, tok['R']);
    } else if (cfg.hairStyle === 'wavy') {
      if (dir !== 'E') {
        s.rect(CX - 12, OY + 14 + bobY, 2, 11, tok['3']);
        s.rect(CX + 10, OY + 14 + bobY, 2, 11, tok['3']);
        s.px(CX - 13, OY + 19 + bobY, tok['2']);
        s.px(CX + 12, OY + 19 + bobY, tok['2']);
      }
    } else if (cfg.hairStyle === 'noble') {
      s.rect(CX - 6, OY + 9 + bobY, 12, 1, tok['G']);
      s.px(CX, OY + 9 + bobY, tok['J']);
    }
  }

  // Equipped Headgear Overlay (every head item tier visible!)
  if (cfg.headVisual) {
    const hv = cfg.headVisual;
    if (hv === 'plate' || hv === 'relic' || hv === 'chain') {
      const hMain = cfg.headTint || (hv === 'relic' ? '#9E1F34' : hv === 'chain' ? '#64748B' : '#94A3B8');
      const hHi = shade(hMain, 48);
      const hSh = shade(hMain, -40);
      s.rect(CX - 7, OY + 6 + bobY, 14, 7, hMain);
      s.rect(CX - 5, OY + 5 + bobY, 10, 4, hHi);
      s.rect(CX - 7, OY + 12 + bobY, 14, 2, tok['G']);
      if (dir !== 'N') {
        s.rect(CX - 8, OY + 13 + bobY, 2, 6, hSh);
        if (dir === 'S') s.rect(CX + 6, OY + 13 + bobY, 2, 6, hSh);
      }
      if (hv === 'relic') {
        s.line(CX - 6, OY + 8 + bobY, CX - 10, OY + 2 + bobY, tok['G']);
        s.line(CX + 5, OY + 8 + bobY, CX + 9, OY + 2 + bobY, tok['G']);
        s.rect(CX - 2, OY + 2 + bobY, 4, 3, '#DC2626');
      }
    } else if (hv === 'leather') {
      const hood = cfg.headTint || '#5C3828';
      const hoodHi = shade(hood, 32);
      s.rect(CX - 8, OY + 5 + bobY, 16, 5, hood);
      s.rect(CX - 6, OY + 4 + bobY, 12, 3, hoodHi);
      s.rect(CX - 9, OY + 9 + bobY, 2, 9, hood);
      if (dir === 'S' || dir === 'N') s.rect(CX + 7, OY + 9 + bobY, 2, 9, hood);
    } else if (hv === 'cloth') {
      const hat = cfg.headTint || '#3D3068';
      s.rect(CX - 8, OY + 7 + bobY, 16, 3, hat);
      s.rect(CX - 5, OY + 4 + bobY, 10, 3, shade(hat, 34));
      s.rect(CX - 7, OY + 9 + bobY, 14, 1, tok['G']);
      s.line(CX + 5, OY + 7 + bobY, CX + 8, OY + 3 + bobY, '#F8FAFC');
    } else if (hv === 'valkyrie') {
      const band = cfg.headTint || tok['G'];
      s.rect(CX - 6, OY + 10 + bobY, 12, 1, band);
      s.px(CX, OY + 10 + bobY, tok['J']);
      s.line(CX - 7, OY + 11 + bobY, CX - 12, OY + 5 + bobY, '#F8FAFC');
      s.line(CX - 7, OY + 12 + bobY, CX - 11, OY + 7 + bobY, band);
      if (dir === 'S' || dir === 'N') {
        s.line(CX + 6, OY + 11 + bobY, CX + 11, OY + 5 + bobY, '#F8FAFC');
        s.line(CX + 6, OY + 12 + bobY, CX + 10, OY + 7 + bobY, band);
      }
    } else if (hv === 'silk') {
      const rib = cfg.headTint || '#E11D64';
      s.rect(CX - 8, OY + 7 + bobY, 4, 3, rib);
      s.px(CX - 6, OY + 8 + bobY, tok['G']);
      s.line(CX - 8, OY + 10 + bobY, CX - 10, OY + 13 + bobY, shade(rib, 30));
    } else if (hv === 'mithril' && dir !== 'N') {
      s.rect(CX - 6, OY + 10 + bobY, 12, 1, cfg.headTint || '#7DD3FC');
      s.px(CX, OY + 10 + bobY, '#FFFFFF');
    }
  }

  // Equipped Amulet Pendant & Ring Sparkle
  if (cfg.hasAmulet && dir !== 'N') {
    s.px(CX, OY + 24 + bobY, tok['G']);
    s.px(CX, OY + 25 + bobY, tok['J']);
  }
  if (cfg.hasRing && (dir === 'S' || dir === 'SE')) {
    s.px(CX - 12, OY + 36 + bobY, tok['G']);
  }

  // Foreground Offhand & Weapon (when facing S / SE / E)
  if (dir === 'S' || dir === 'SE' || dir === 'E') {
    if (dir === 'S') drawOffhandOnSurface(s, CX + 13, OY + 36 + bobY, cfg, tok);
    else if (dir === 'SE') drawOffhandOnSurface(s, CX + 12, OY + 35 + bobY, cfg, tok);
    const handX = dir === 'E' ? CX + 4 : CX - 12;
    const handY = OY + 37 + bobY;
    drawWeaponOnSurface(s, handX, handY, cfg, tok, dir, swingPhase);
  }

  // Ensure every pixel addition (human crown, elf ears, hairstyles, gear, weapons, tails) has crisp 1px dark RPG contour!
  s.sealOuterOutline();
  return s;
}

const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 520;

function getCachedSprite(cfg: CharacterRenderConfig, dir: CanonicalDir): HTMLCanvasElement {
  const isWalking = Math.abs(cfg.walkPhase) > 0.05;
  const walkIdx = isWalking ? Math.floor(((cfg.walkPhase % (Math.PI * 2)) / (Math.PI * 2)) * 4 + 4) % 4 : 0;
  const attackFrame = cfg.attackSwing > 0 ? Math.min(3, Math.ceil(cfg.attackSwing * 3)) : 0;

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
    cfg.offhandVisual || '',
    cfg.offhandTint || '',
    cfg.hasAmulet ? '1' : '0',
    cfg.hasRing ? '1' : '0',
    dir,
    walkIdx,
    attackFrame,
  ].join('|');

  const hit = SPRITE_CACHE.get(key);
  if (hit) return hit;

  const surf = drawSpriteToSurface(cfg, dir, walkIdx, attackFrame);
  const canvas = surf.toCanvas();
  if (SPRITE_CACHE.size >= MAX_CACHE) {
    const oldest = SPRITE_CACHE.keys().next().value;
    if (oldest) SPRITE_CACHE.delete(oldest);
  }
  SPRITE_CACHE.set(key, canvas);
  return canvas;
}

/**
 * Draws an 8-directional 48x64 high-detail cel-shaded pixel character centered at feet (screenX, screenY).
 */
export function drawPolishedPixelCharacter(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  cfg: CharacterRenderConfig
) {
  const { dir, mirror } = getDir8(cfg.facingX, cfg.facingY);
  const sprite = getCachedSprite(cfg, dir);

  const scale = cfg.scale ?? 1.25;
  const sx = Math.round(screenX);
  const sy = Math.round(screenY);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // Ground shadow
  const shW = Math.round(20 * scale);
  const shH = Math.max(3, Math.round(6 * scale));
  ctx.fillStyle = 'rgba(10, 7, 16, 0.45)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, shW / 2, shH / 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Enchantment / Relic Floor Rune
  if (cfg.weaponGlow) {
    ctx.strokeStyle = cfg.weaponGlow;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1, Math.round(1.5 * scale));
    ctx.beginPath();
    ctx.ellipse(sx, sy, shW * 0.65, shH * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const drawW = Math.round(BUF_W * scale);
  const drawH = Math.round(BUF_H * scale);
  const anchorX = Math.round(CX * scale);
  const anchorY = Math.round(FOOT_Y * scale);

  ctx.translate(sx, sy);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -anchorX, -anchorY, drawW, drawH);

  ctx.restore();
}
