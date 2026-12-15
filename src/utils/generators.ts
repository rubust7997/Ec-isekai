import { MONSTER_TEMPLATES, SHOP_CONSUMABLES } from '../data/worldData';
import {
  ArmorTierVisual,
  BiomeId,
  City,
  CityBuilding,
  ConsumableItem,
  DistrictId,
  DungeonArtifact,
  DungeonInstance,
  DungeonInteractable,
  DungeonMonster,
  DungeonTile,
  EquipmentItem,
  EquipSlot,
  GameNpc,
  GuildQuest,
  GuildRank,
  OffhandVisual,
  Rarity,
  TerritoryWarEvent,
  WeaponStyle,
} from '../types/game';

let uidCounter = 100;
export function nextId(prefix = 'id'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFIXES: { name: string; minRarity: Rarity; stats: Record<string, number>; tint?: string }[] = [
  { name: 'Sturdy', minRarity: 'Common', stats: { def: 3, hp: 12 } },
  { name: 'Keen', minRarity: 'Common', stats: { atk: 4 } },
  { name: 'Apprentice', minRarity: 'Common', stats: { matk: 4, mp: 10 } },
  { name: 'Vampiric', minRarity: 'Magic', stats: { atk: 6, lifesteal: 0.04 }, tint: '#C93B4A' },
  { name: 'Arcane', minRarity: 'Magic', stats: { matk: 8, int: 2, mp: 18 }, tint: '#4DA6E8' },
  { name: 'Shadowstep', minRarity: 'Magic', stats: { agi: 3, critChance: 0.05, moveSpeed: 0.1 }, tint: '#34C39A' },
  { name: 'Mithril-Forged', minRarity: 'Rare', stats: { atk: 10, def: 6, vit: 2 }, tint: '#93C5FD' },
  { name: 'Sovereign', minRarity: 'Rare', stats: { atk: 11, matk: 11, str: 2, int: 2 }, tint: '#D4A34B' },
  { name: 'Abyssal', minRarity: 'Relic', stats: { atk: 16, matk: 14, lifesteal: 0.06, critChance: 0.08 }, tint: '#E11D48' },
  { name: 'Astral-Blessed', minRarity: 'Relic', stats: { matk: 18, mp: 35, hp: 45, luk: 4 }, tint: '#38BDF8' },
];

const SUFFIXES: { name: string; minRarity: Rarity; stats: Record<string, number> }[] = [
  { name: 'of the Boar', minRarity: 'Common', stats: { vit: 2, hp: 15 } },
  { name: 'of Focus', minRarity: 'Common', stats: { int: 2, mp: 12 } },
  { name: 'of Swiftness', minRarity: 'Magic', stats: { agi: 3, moveSpeed: 0.12 } },
  { name: 'of Ruin', minRarity: 'Magic', stats: { atk: 7, critChance: 0.04 } },
  { name: 'of Fortune', minRarity: 'Rare', stats: { luk: 5, critChance: 0.06 } },
  { name: 'of the Citadel', minRarity: 'Rare', stats: { def: 9, hp: 40 } },
  { name: 'of Dragonfire', minRarity: 'Relic', stats: { atk: 14, matk: 10, str: 4 } },
  { name: 'of Eternity', minRarity: 'Relic', stats: { hp: 65, mp: 35, vit: 4, int: 3 } },
];

const BASE_ITEMS: {
  slot: EquipSlot;
  name: string;
  weaponStyle?: WeaponStyle;
  armorVisual?: ArmorTierVisual;
  offhandVisual?: OffhandVisual;
  baseStats: Record<string, number>;
  minLevel: number;
}[] = [
  { slot: 'mainhand', name: 'Iron Longsword', weaponStyle: 'sword', baseStats: { atk: 9 }, minLevel: 1 },
  { slot: 'mainhand', name: 'Knight Claymore', weaponStyle: 'greatsword', baseStats: { atk: 13, vit: 1 }, minLevel: 2 },
  { slot: 'mainhand', name: 'Nightfang Dirk', weaponStyle: 'dagger', baseStats: { atk: 8, critChance: 0.06, agi: 2 }, minLevel: 1 },
  { slot: 'mainhand', name: 'Runewood Staff', weaponStyle: 'staff', baseStats: { matk: 12, mp: 15 }, minLevel: 1 },
  { slot: 'mainhand', name: 'Berserker Battleaxe', weaponStyle: 'axe', baseStats: { atk: 14, str: 2 }, minLevel: 3 },
  { slot: 'mainhand', name: 'Windrunner Bow', weaponStyle: 'bow', baseStats: { atk: 10, agi: 3, critChance: 0.05 }, minLevel: 2 },
  { slot: 'offhand', name: 'Oak Kite Shield', offhandVisual: 'shield', baseStats: { def: 6, hp: 20 }, minLevel: 1 },
  { slot: 'offhand', name: 'Adept Spellbook', offhandVisual: 'tome', baseStats: { matk: 7, mp: 20 }, minLevel: 1 },
  { slot: 'offhand', name: 'Astral Resonator Orb', offhandVisual: 'orb', baseStats: { matk: 9, critChance: 0.04 }, minLevel: 3 },
  { slot: 'chest', name: 'Silk Dancer Garb', armorVisual: 'silk', baseStats: { def: 3, agi: 3, mp: 14 }, minLevel: 1 },
  { slot: 'chest', name: 'Traveller Tunic', armorVisual: 'cloth', baseStats: { def: 4, mp: 12 }, minLevel: 1 },
  { slot: 'chest', name: 'Scout Crop-Leathers', armorVisual: 'leather', baseStats: { def: 7, agi: 2 }, minLevel: 1 },
  { slot: 'chest', name: 'Valkyrie Bikini-Plate', armorVisual: 'valkyrie', baseStats: { def: 13, str: 2, critChance: 0.04 }, minLevel: 3 },
  { slot: 'chest', name: 'Guild Chainmail', armorVisual: 'chain', baseStats: { def: 11, hp: 25 }, minLevel: 3 },
  { slot: 'chest', name: 'Aurelian Plate Cuirass', armorVisual: 'plate', baseStats: { def: 16, hp: 45 }, minLevel: 5 },
  { slot: 'chest', name: 'Mithril Sovereign Coat', armorVisual: 'mithril', baseStats: { def: 20, hp: 55, matk: 8 }, minLevel: 7 },
  { slot: 'head', name: 'Starlight Silk Ribbon', armorVisual: 'silk', baseStats: { def: 2, luk: 2, mp: 10 }, minLevel: 1 },
  { slot: 'head', name: 'Leather Hood', armorVisual: 'leather', baseStats: { def: 3, agi: 1 }, minLevel: 1 },
  { slot: 'head', name: 'Valkyrie Winged Diadem', armorVisual: 'valkyrie', baseStats: { def: 5, critChance: 0.04, str: 2 }, minLevel: 2 },
  { slot: 'head', name: 'Iron Barbute Helm', armorVisual: 'plate', baseStats: { def: 6, hp: 18 }, minLevel: 2 },
  { slot: 'head', name: 'Starlight Circlet', armorVisual: 'mithril', baseStats: { def: 4, matk: 8, mp: 18 }, minLevel: 3 },
  { slot: 'boots', name: 'Silk Ribbon Sandals', armorVisual: 'silk', baseStats: { def: 2, moveSpeed: 0.12, agi: 2 }, minLevel: 1 },
  { slot: 'boots', name: 'Delver Greaves', armorVisual: 'leather', baseStats: { def: 3, moveSpeed: 0.08 }, minLevel: 1 },
  { slot: 'boots', name: 'Vanguard Sabatons', armorVisual: 'plate', baseStats: { def: 7, hp: 20 }, minLevel: 3 },
  { slot: 'boots', name: 'Mithril Striders', armorVisual: 'mithril', baseStats: { def: 6, moveSpeed: 0.14, mp: 12 }, minLevel: 4 },
  { slot: 'ring', name: 'Silver Signet', baseStats: { luk: 2, critChance: 0.03 }, minLevel: 1 },
  { slot: 'amulet', name: 'Heartstone Pendant', baseStats: { hp: 25, mp: 15 }, minLevel: 1 },
];

const RARITY_ORDER: Rarity[] = ['Common', 'Magic', 'Rare', 'Relic', 'Artifact'];

export function rollRarity(floor: number, bonusLuck = 0, guaranteedMin: Rarity = 'Common'): Rarity {
  const roll = Math.random() * 100 + floor * 4 + bonusLuck * 1.3;
  let result: Rarity = 'Common';
  if (roll > 112) result = 'Relic';
  else if (roll > 84) result = 'Rare';
  else if (roll > 50) result = 'Magic';
  if (RARITY_ORDER.indexOf(result) < RARITY_ORDER.indexOf(guaranteedMin)) {
    return guaranteedMin;
  }
  return result;
}

export function generateEquipment(level: number, bonusLuck = 0, forcedRarity?: Rarity, forcedSlot?: EquipSlot): EquipmentItem {
  const rarity = forcedRarity || rollRarity(Math.max(1, level / 2), bonusLuck);
  const candidates = BASE_ITEMS.filter((b) => (!forcedSlot || b.slot === forcedSlot) && b.minLevel <= Math.max(2, level + 2));
  const base = candidates[Math.floor(Math.random() * candidates.length)] || BASE_ITEMS[0];

  const rarityIdx = RARITY_ORDER.indexOf(rarity);
  const mult = 1 + rarityIdx * 0.42 + (level - 1) * 0.14;

  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries(base.baseStats)) {
    stats[k] = k === 'critChance' || k === 'moveSpeed' ? Number((v * (1 + rarityIdx * 0.2)).toFixed(2)) : Math.round(v * mult);
  }

  let name = base.name;
  let tint: string | undefined;

  if (rarityIdx >= 1) {
    const validPref = PREFIXES.filter((p) => RARITY_ORDER.indexOf(p.minRarity) <= rarityIdx);
    const pref = validPref[Math.floor(Math.random() * validPref.length)];
    if (pref) {
      name = `${pref.name} ${name}`;
      tint = pref.tint;
      for (const [k, v] of Object.entries(pref.stats)) {
        const scaled = k === 'critChance' || k === 'moveSpeed' || k === 'lifesteal' ? v : Math.round(v * (1 + (level - 1) * 0.1));
        stats[k] = Number(((stats[k] || 0) + scaled).toFixed(2));
      }
    }
  }

  if (rarityIdx >= 2) {
    const validSuf = SUFFIXES.filter((s) => RARITY_ORDER.indexOf(s.minRarity) <= rarityIdx);
    const suf = validSuf[Math.floor(Math.random() * validSuf.length)];
    if (suf) {
      name = `${name} ${suf.name}`;
      for (const [k, v] of Object.entries(suf.stats)) {
        const scaled = k === 'critChance' || k === 'moveSpeed' ? v : Math.round(v * (1 + (level - 1) * 0.1));
        stats[k] = Number(((stats[k] || 0) + scaled).toFixed(2));
      }
    }
  }

  const armorVisual: ArmorTierVisual | undefined =
    base.slot === 'chest' && rarity === 'Relic'
      ? 'relic'
      : base.slot === 'chest' && rarity === 'Rare' && base.armorVisual === 'cloth'
      ? 'mithril'
      : base.armorVisual;

  const glowColor =
    rarity === 'Artifact'
      ? '#F59E0B'
      : rarity === 'Relic'
      ? '#E11D48'
      : rarity === 'Rare'
      ? '#D4A34B'
      : rarity === 'Magic'
      ? '#4DA6E8'
      : undefined;

  return {
    id: nextId('eq'),
    name,
    slot: base.slot,
    rarity,
    levelReq: Math.max(1, level),
    value: Math.round((25 + level * 15) * (1 + rarityIdx * 1.1)),
    stats,
    weaponStyle: base.weaponStyle,
    armorVisual,
    offhandVisual: base.offhandVisual,
    visualTint: tint,
    glowColor,
  };
}

export function generateConsumable(templateId?: string, qty = 1): ConsumableItem {
  const tpl = templateId
    ? SHOP_CONSUMABLES.find((c) => c.templateId === templateId) || SHOP_CONSUMABLES[0]
    : SHOP_CONSUMABLES[Math.floor(Math.random() * SHOP_CONSUMABLES.length)];
  return {
    ...tpl,
    id: nextId('cons'),
    quantity: qty,
  };
}

const ARTIFACT_NAMES: Record<BiomeId, string[]> = {
  slime_caverns: ['Crown of the Primordial Ooze', 'Emerald Symbiote Core', 'Alchemist Heart of Verdure'],
  sunken_ruins: ['Trident Shard of Thalassia', 'Abyssal Tide-Pearl', 'Aegis of the Drowned Choir'],
  crimson_sanctum: ['Bloodmoon Chalice of Carmilla', 'Hellfire Pact Sigil', 'Obsidian Wingblade'],
  frostbound_spire: ['Glacial Star-Prism', 'Heart of the Eternal Winter', 'Runeblade of Rimepeaks'],
};

export function generateDungeonArtifact(biome: BiomeId, floor: number): DungeonArtifact {
  const names = ARTIFACT_NAMES[biome];
  const name = names[Math.floor(Math.random() * names.length)];
  const weaponChoices: WeaponStyle[] = biome === 'sunken_ruins' ? ['staff', 'sword'] : biome === 'crimson_sanctum' ? ['greatsword', 'dagger'] : ['sword', 'staff', 'axe'];
  const wStyle = weaponChoices[Math.floor(Math.random() * weaponChoices.length)];
  const powerRank = 30 + floor * 12;

  const relicEquipment: EquipmentItem = {
    id: nextId('art_eq'),
    name: `${name} (Bound Relic)`,
    slot: 'mainhand',
    rarity: 'Artifact',
    levelReq: Math.max(1, floor),
    value: 450 + floor * 120,
    weaponStyle: wStyle,
    glowColor: '#F59E0B',
    visualTint: '#F59E0B',
    stats: {
      atk: 18 + floor * 4,
      matk: 18 + floor * 4,
      critChance: 0.1,
      lifesteal: 0.06,
      str: 3 + Math.floor(floor / 2),
      int: 3 + Math.floor(floor / 2),
      luk: 4,
    },
    lore: `Extracted from the deepest sanctum of ${biome.replace('_', ' ')}. Pulses with ancient world-mana.`,
  };

  return {
    id: nextId('artifact'),
    name,
    biome,
    powerRank,
    prosperityValue: 42 + floor * 8,
    warScoreValue: 55 + floor * 10,
    description: 'A sovereign Dungeon Core relic. Keep it for immense personal combat power, or donate it to transform your faction city.',
    relicEquipment,
  };
}

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  kind: 'entry' | 'normal' | 'treasure' | 'shrine' | 'trap' | 'boss';
}

export function generateProceduralDungeon(
  biome: BiomeId,
  floor: number,
  playerLevel: number,
  warEvent?: TerritoryWarEvent | null,
  playerFactionId?: string
): DungeonInstance {
  const width = 44;
  const height = 44;
  const tiles: DungeonTile[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      x,
      y,
      type: 'void',
      explored: false,
    }))
  );

  const rooms: Room[] = [];
  const targetRooms = 8 + Math.min(4, floor);

  for (let attempt = 0; attempt < 90 && rooms.length < targetRooms; attempt++) {
    const w = 5 + Math.floor(Math.random() * 5);
    const h = 5 + Math.floor(Math.random() * 5);
    const x = 2 + Math.floor(Math.random() * (width - w - 4));
    const y = 2 + Math.floor(Math.random() * (height - h - 4));

    const overlaps = rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y);
    if (!overlaps) {
      rooms.push({
        x,
        y,
        w,
        h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2),
        kind: 'normal',
      });
    }
  }

  // Assign set-piece room types
  if (rooms.length > 0) rooms[0].kind = 'entry';
  if (rooms.length > 1) rooms[rooms.length - 1].kind = 'boss';
  if (rooms.length > 3) rooms[1].kind = 'shrine';
  if (rooms.length > 4) rooms[2].kind = 'treasure';
  if (rooms.length > 5) rooms[3].kind = 'trap';

  // Carve rooms
  for (const room of rooms) {
    for (let ry = room.y; ry < room.y + room.h; ry++) {
      for (let rx = room.x; rx < room.x + room.w; rx++) {
        tiles[ry][rx].type = room.kind === 'boss' ? 'sanctum' : 'floor';
        tiles[ry][rx].roomType = room.kind;
      }
    }
  }

  // Connect rooms with L-corridors (drunken slight jogs)
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    let cx = a.cx;
    let cy = a.cy;
    while (cx !== b.cx) {
      if (tiles[cy][cx].type === 'void') tiles[cy][cx].type = 'corridor';
      if (tiles[cy + 1]?.[cx]?.type === 'void') tiles[cy + 1][cx].type = 'corridor';
      cx += cx < b.cx ? 1 : -1;
    }
    while (cy !== b.cy) {
      if (tiles[cy][cx].type === 'void') tiles[cy][cx].type = 'corridor';
      if (tiles[cy]?.[cx + 1]?.type === 'void') tiles[cy][cx + 1].type = 'corridor';
      cy += cy < b.cy ? 1 : -1;
    }
  }

  // Surround walkable tiles with walls
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (tiles[y][x].type === 'void') {
        let touchesFloor = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nt = tiles[y + dy][x + dx].type;
            if (nt === 'floor' || nt === 'corridor' || nt === 'sanctum' || nt === 'control_zone') {
              touchesFloor = true;
            }
          }
        }
        if (touchesFloor) tiles[y][x].type = 'wall';
      }
    }
  }

  const entryRoom = rooms[0] || { cx: 6, cy: 6, x: 4, y: 4, w: 6, h: 6, kind: 'entry' as const };
  const bossRoom = rooms[rooms.length - 1] || entryRoom;

  const isWarDungeon = Boolean(warEvent && warEvent.active && warEvent.biome === biome);
  if (isWarDungeon) {
    // Paint entrance control zone tiles
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = tiles[entryRoom.cy + dy]?.[entryRoom.cx + dx];
        if (t && t.type === 'floor') t.type = 'control_zone';
      }
    }
  }

  const interactables: DungeonInteractable[] = [];
  const monsters: DungeonMonster[] = [];
  const pool = MONSTER_TEMPLATES.filter((m) => m.biome === biome);
  const minions = pool.filter((m) => m.tier === 'Minion' || m.tier === 'Veteran');
  const elites = pool.filter((m) => m.tier === 'Elite' || m.tier === 'Veteran');
  const bossTpl = pool.find((m) => m.tier === 'Boss') || pool[pool.length - 1];

  const levelScale = 1 + (floor - 1) * 0.25 + Math.max(0, playerLevel - 1) * 0.08;

  // Exit portal at spawn
  interactables.push({
    id: nextId('portal'),
    type: 'exit_portal',
    x: entryRoom.cx - 1,
    y: entryRoom.cy - 1,
    used: false,
    label: 'Return Portal to Surface',
  });

  // Populate each room
  rooms.forEach((room, idx) => {
    if (room.kind === 'entry') {
      interactables.push({
        id: nextId('lore'),
        type: 'lore_tablet',
        x: room.cx + 1,
        y: room.cy - 1,
        used: false,
        label: 'Ancient Stone Tablet',
        data: `Carved runes tell of ${biome.replace('_', ' ')} floor ${floor}. Seek the Core beyond the Sanctum.`,
      });
      if (isWarDungeon && warEvent && playerFactionId) {
        // Rival faction vanguard squad near control zone
        const rivalFaction = warEvent.attackerFactionId === playerFactionId ? warEvent.defenderFactionId : warEvent.attackerFactionId;
        for (let k = 0; k < 2; k++) {
          const tpl = elites[0] || minions[0];
          monsters.push({
            uid: nextId('war_mob'),
            template: { ...tpl, name: `Rival Vanguard (${rivalFaction.replace('_', ' ')})`, tier: 'Elite' },
            x: room.cx + (k === 0 ? 1.5 : -1.5),
            y: room.cy + 1.5,
            hp: Math.round(tpl.baseHp * levelScale * 1.15),
            maxHp: Math.round(tpl.baseHp * levelScale * 1.15),
            atk: Math.round(tpl.baseAtk * levelScale),
            speed: tpl.speed,
            affix: 'Armored',
            state: 'idle',
            attackTimer: 0,
            hitFlash: 0,
            factionTag: rivalFaction,
          });
        }
      }
      return;
    }

    if (room.kind === 'shrine') {
      interactables.push({
        id: nextId('shrine'),
        type: 'shrine',
        x: room.cx,
        y: room.cy,
        used: false,
        label: 'Goddess Healing Shrine',
      });
    }

    if (room.kind === 'treasure') {
      interactables.push({
        id: nextId('chest'),
        type: 'chest',
        x: room.cx,
        y: room.cy,
        used: false,
        label: 'Gilded Dungeon Chest',
      });
      interactables.push({
        id: nextId('barrel'),
        type: 'barrel',
        x: room.x + 1,
        y: room.y + 1,
        hp: 20,
        used: false,
        label: 'Supply Barrel',
      });
    }

    if (room.kind === 'trap') {
      interactables.push({
        id: nextId('trap'),
        type: 'trap',
        x: room.cx,
        y: room.cy,
        used: false,
        label: 'Spike Floor Trap',
      });
      interactables.push({
        id: nextId('chest'),
        type: 'chest',
        x: room.x + room.w - 2,
        y: room.y + 1,
        used: false,
        label: 'Vault Chest',
      });
    }

    if (room.kind === 'boss') {
      monsters.push({
        uid: nextId('boss'),
        template: bossTpl,
        x: room.cx + 0.5,
        y: room.cy + 0.5,
        hp: Math.round(bossTpl.baseHp * levelScale),
        maxHp: Math.round(bossTpl.baseHp * levelScale),
        atk: Math.round(bossTpl.baseAtk * levelScale),
        speed: bossTpl.speed,
        affix: floor >= 2 ? 'Arcane' : undefined,
        state: 'idle',
        attackTimer: 0,
        hitFlash: 0,
      });

      interactables.push({
        id: nextId('core'),
        type: 'core',
        x: room.cx,
        y: room.y + 1,
        used: false,
        label: 'Dungeon Artifact Core',
      });

      if (isWarDungeon) {
        interactables.push({
          id: nextId('banner'),
          type: 'banner_pedestal',
          x: room.cx - 1.5,
          y: room.y + 1,
          used: false,
          label: 'Plant Faction War Banner',
        });
      }
      return;
    }

    // Normal room: crates + monster pack
    if (Math.random() < 0.75) {
      interactables.push({
        id: nextId('crate'),
        type: Math.random() < 0.5 ? 'crate' : 'barrel',
        x: room.x + 1,
        y: room.y + room.h - 2,
        hp: 15,
        used: false,
        label: 'Wooden Crate',
      });
    }

    const packCount = 2 + Math.floor(Math.random() * 3);
    const affixes: DungeonMonster['affix'][] = ['Vampiric', 'Hasted', 'Molten', 'Arcane', 'Armored'];
    for (let m = 0; m < packCount; m++) {
      const useElite = m === 0 && idx % 2 === 1 && elites.length > 0;
      const tpl = useElite
        ? elites[Math.floor(Math.random() * elites.length)]
        : minions[Math.floor(Math.random() * minions.length)];
      const mx = room.x + 1 + Math.random() * Math.max(1, room.w - 2);
      const my = room.y + 1 + Math.random() * Math.max(1, room.h - 2);
      const isChamp = useElite && Math.random() < 0.55;
      monsters.push({
        uid: nextId('mob'),
        template: tpl,
        x: mx,
        y: my,
        hp: Math.round(tpl.baseHp * levelScale * (isChamp ? 1.35 : 1)),
        maxHp: Math.round(tpl.baseHp * levelScale * (isChamp ? 1.35 : 1)),
        atk: Math.round(tpl.baseAtk * levelScale * (isChamp ? 1.2 : 1)),
        speed: tpl.speed,
        affix: isChamp ? affixes[Math.floor(Math.random() * affixes.length)] : undefined,
        state: 'idle',
        attackTimer: 0,
        hitFlash: 0,
      });
    }
  });

  const biomeNames: Record<BiomeId, string> = {
    slime_caverns: 'Slime Caverns',
    sunken_ruins: 'Sunken Ruins',
    crimson_sanctum: 'Crimson Sanctum',
    frostbound_spire: 'Frostbound Spire',
  };

  return {
    id: nextId('dng'),
    name: warEvent ? `${warEvent.dungeonName} (War Zone)` : `${biomeNames[biome]} — Depth ${floor}`,
    biome,
    floor,
    width,
    height,
    tiles,
    monsters,
    interactables,
    loot: [],
    spawnX: entryRoom.cx + 0.5,
    spawnY: entryRoom.cy + 0.5,
    bossDefeated: false,
    coreExtracted: false,
    isWarDungeon,
    warEventId: warEvent?.id,
    controlZoneCenter: isWarDungeon ? { x: entryRoom.cx + 0.5, y: entryRoom.cy + 0.5 } : undefined,
  };
}

export interface CityLayout {
  width: number;
  height: number;
  buildings: CityBuilding[];
  districtZones: { id: DistrictId; name: string; x: number; y: number; w: number; h: number }[];
  localNpcs: GameNpc[];
}

export function generateCityLayout(city: City, playerHasHouseInCity: boolean): CityLayout {
  const rng = mulberry32(city.layoutSeed + city.tier * 7);
  const width = 34;
  const height = 34;

  // Each city has a distinct layout orientation rotated/shifted by layoutSeed
  const flipX = city.layoutSeed % 2 === 1;
  const px = (val: number) => (flipX ? width - val - 4 : val);

  const buildings: CityBuilding[] = [
    {
      id: `${city.id}_palace`,
      name: city.tier === 3 ? 'Grand Marble Citadel' : city.tier === 2 ? 'Stone Keep & War Hall' : 'Timber Command Post',
      type: 'palace',
      district: 'palace',
      minTier: 1,
      x: px(14),
      y: 4,
      width: 5,
      height: 4,
      interactLabel: 'Palace & Faction Audience',
      actionType: 'palace',
    },
    {
      id: `${city.id}_guild`,
      name: 'Adventurers Guild Hall',
      type: 'guild',
      district: 'plaza',
      minTier: 1,
      x: px(9),
      y: 12,
      width: 4,
      height: 3,
      interactLabel: 'Adventurers Guild & Quests',
      actionType: 'guild',
    },
    {
      id: `${city.id}_market`,
      name: city.tier >= 2 ? 'Grand Provision Market' : 'Ration & Supply Cart',
      type: 'market',
      district: 'plaza',
      minTier: 1,
      x: px(19),
      y: 12,
      width: 3,
      height: 3,
      interactLabel: 'Food & Provision Market',
      actionType: 'market',
    },
    {
      id: `${city.id}_blacksmith`,
      name: city.tier >= 2 ? 'Runic Forge & Armory' : 'Sooty Anvil Shed',
      type: 'blacksmith',
      district: 'artisan',
      minTier: 1,
      x: px(5),
      y: 19,
      width: 4,
      height: 3,
      interactLabel: 'Blacksmith & Gear Shop',
      actionType: 'blacksmith',
    },
    {
      id: `${city.id}_apothecary`,
      name: 'Saintess Apothecary',
      type: 'apothecary',
      district: 'artisan',
      minTier: 1,
      x: px(12),
      y: 20,
      width: 3,
      height: 3,
      interactLabel: 'Remedies & Alchemy',
      actionType: 'apothecary',
    },
    {
      id: `${city.id}_tavern`,
      name: 'The Gilded Griffin Tavern',
      type: 'tavern',
      district: 'plaza',
      minTier: 1,
      x: px(20),
      y: 19,
      width: 4,
      height: 3,
      interactLabel: 'Tavern & Rumors',
      actionType: 'tavern',
    },
    {
      id: `${city.id}_bathhouse`,
      name: 'Cedar Hot Springs',
      type: 'bathhouse',
      district: 'artisan',
      minTier: 2,
      x: px(14),
      y: 25,
      width: 4,
      height: 3,
      interactLabel: 'Hot Springs & Relaxation',
      actionType: 'bathhouse',
    },
    {
      id: `${city.id}_house`,
      name: playerHasHouseInCity ? 'Your Residence' : 'Dilapidated Cottage (For Sale)',
      type: 'house',
      district: 'slums',
      minTier: 1,
      x: px(25),
      y: 25,
      width: 3,
      height: 3,
      interactLabel: playerHasHouseInCity ? 'Enter Your House' : 'Inspect Cottage',
      actionType: 'house',
    },
    {
      id: `${city.id}_shrine`,
      name: 'World-Tree Shrine',
      type: 'shrine',
      district: 'palace',
      minTier: 1,
      x: px(6),
      y: 6,
      width: 2,
      height: 2,
      interactLabel: 'Shrine of Blessing',
      actionType: 'shrine',
    },
  ];

  if (city.tier === 3) {
    buildings.push({
      id: `${city.id}_statue`,
      name: 'Heroic Marble Monument',
      type: 'statue',
      district: 'plaza',
      minTier: 3,
      x: px(15),
      y: 14,
      width: 2,
      height: 2,
      interactLabel: 'Admire Capital Monument',
      actionType: 'shrine',
    });
  }

  // Generate city-specific talkable citizens/guards/beggars so every city has unique people!
  const localNames = [
    ['Alden', 'Baker'],
    ['Mirelle', 'Silk Weaver'],
    ['Garrick', 'Gate Sentinel'],
    ['Sera', 'Flower Peddler'],
    ['Vane', 'Slum Tinker'],
    ['Elena', 'Palace Scribe'],
  ];
  const localNpcs: GameNpc[] = localNames.slice(0, 3 + city.tier).map(([n, job], idx) => {
    const districts: DistrictId[] = ['plaza', 'artisan', 'slums', 'palace'];
    const d = districts[(idx + Math.floor(rng() * 2)) % districts.length];
    return {
      id: `${city.id}_local_${idx}`,
      name: `${n} of ${city.name}`,
      title: job,
      role: idx === 2 ? 'guard' : 'citizen',
      cityId: city.id,
      isRomanceable: false,
      isRecruitable: idx === 2 || idx === 4,
      affinity: 10 + Math.floor(rng() * 15),
      romanceStage: 0,
      unlockedEvents: [],
      likedTags: ['sweet', 'ale'],
      combatArchetype: idx === 2 ? 'knight' : 'rogue',
      supportPerk: idx === 2 ? 'Local Watchman Shield' : 'Streetwise Scavenger',
      schedule: { morning: d, afternoon: d, evening: 'plaza', night: 'slums' },
      appearance: {
        skinTone: idx % 2 === 0 ? '#F2D0BA' : '#D9A78A',
        hairColor: ['#4A3222', '#C58C3E', '#2A2E3B', '#8B3A3A'][idx % 4],
        outfitColor: ['#475569', '#3F6212', '#7C2D12', '#1E3A8A'][idx % 4],
        accentColor: '#D4A34B',
        weaponStyle: idx === 2 ? 'sword' : 'dagger',
        armorVisual: idx === 2 ? 'chain' : 'cloth',
      },
      greetings: {
        Morning: `Welcome to ${city.name}! Life here is ${city.tier === 3 ? 'golden and prosperous' : city.tier === 2 ? 'lively and hopeful' : 'tough, but we endure'}.`,
        Afternoon: `Have you walked down from the Palace to the Slums? Every corner of ${city.name} has its own rhythm.`,
        Evening: `Folks gather near the plaza once the dungeon torches light up.`,
        Night: `Be careful around the outskirts after dark—monsters creep close when prosperity dips.`,
      },
      rumors: [
        `${city.name} relies on adventurers bringing back dungeon relics to upgrade our walls.`,
        `When a 3-day dungeon war starts, even merchants sharpen their knives.`,
      ],
    };
  });

  const districtZones: CityLayout['districtZones'] = [
    { id: 'palace', name: 'Palace District', x: 2, y: 2, w: 30, h: 8 },
    { id: 'plaza', name: 'Guild & Market Plaza', x: 2, y: 10, w: 30, h: 8 },
    { id: 'artisan', name: 'Artisan & Bathhouse Quarter', x: 2, y: 18, w: 20, h: 12 },
    { id: 'slums', name: 'Outer Slums & Cottage Row', x: 22, y: 18, w: 10, h: 12 },
  ];

  return { width, height, buildings, districtZones, localNpcs };
}

export function generateGuildQuests(rank: GuildRank): GuildQuest[] {
  const rankMult = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'].indexOf(rank) + 1;
  return [
    {
      id: nextId('q'),
      title: 'Cull the Cavern Oozes',
      minRank: 'F',
      biome: 'slime_caverns',
      targetType: 'kill',
      targetCount: 5 + rankMult * 2,
      progress: 0,
      rewardGold: 110 + rankMult * 45,
      rewardXp: 85 + rankMult * 35,
      rewardGuildPoints: 65 + rankMult * 20,
      description: 'Defeat monsters inside the Verdant Slime Caverns to keep trade routes clear.',
      completed: false,
      claimed: false,
    },
    {
      id: nextId('q'),
      title: 'Subjugate a Sanctum Boss',
      minRank: 'F',
      biome: rankMult >= 3 ? 'crimson_sanctum' : 'sunken_ruins',
      targetType: 'boss',
      targetCount: 1,
      progress: 0,
      rewardGold: 220 + rankMult * 75,
      rewardXp: 160 + rankMult * 55,
      rewardGuildPoints: 130 + rankMult * 30,
      description: 'Slay a Dungeon Boss in the depths and report back to Seraphina.',
      completed: false,
      claimed: false,
    },
    {
      id: nextId('q'),
      title: 'Relic Extraction Mandate',
      minRank: 'E',
      biome: 'slime_caverns',
      targetType: 'artifact',
      targetCount: 1,
      progress: 0,
      rewardGold: 260 + rankMult * 80,
      rewardXp: 200 + rankMult * 60,
      rewardGuildPoints: 160 + rankMult * 35,
      description: 'Extract any Dungeon Core Artifact and decide its fate.',
      completed: false,
      claimed: false,
    },
  ];
}
