import React, { useEffect, useRef } from 'react';
import { BIOME_CONFIG, ILLNESS_CATALOG, SKILL_TREE } from '../data/worldData';
import {
  ActiveIllness,
  City,
  CityBuilding,
  DungeonArtifact,
  DungeonInstance,
  DungeonInteractable,
  DungeonMonster,
  EquipmentItem,
  EquipSlot,
  GameNpc,
  GroundLoot,
  HeroAppearance,
  HeroStats,
  IllnessId,
  InnateTrait,
  SkillNode,
  TimeOfDay,
} from '../types/game';
import { CityLayout, generateConsumable, generateDungeonArtifact, generateEquipment, nextId } from '../utils/generators';
import {
  type CharacterEmote,
  drawBitmapGrid,
  drawIsometricCharacter,
  drawIsometricMonster,
  drawIsoTileDiamond,
  drawIsoWallBlock,
  gridToIso,
  INK,
  isoToGrid,
  RARITY_COLORS,
} from '../utils/isoRenderer';
import { soundFX } from '../utils/sound';

export interface DerivedCombatStats {
  maxHp: number;
  maxMp: number;
  atk: number;
  matk: number;
  def: number;
  critChance: number;
  moveSpeed: number;
  lifesteal: number;
}

interface IsometricCanvasProps {
  mode: 'city' | 'dungeon';
  city: City;
  cityLayout: CityLayout;
  cityNpcs: { npc: GameNpc; x: number; y: number }[];
  dungeon: DungeonInstance | null;
  appearance: HeroAppearance;
  equipped: Partial<Record<EquipSlot, EquipmentItem>>;
  derivedStats: DerivedCombatStats;
  heroStats: HeroStats;
  innateTrait: InnateTrait;
  skillRanks: Record<string, number>;
  activeSkills: SkillNode[];
  hp: number;
  mp: number;
  timeOfDay: TimeOfDay;
  companions: GameNpc[];
  playerFactionColor: string;
  playerFactionId: string;
  onUpdateVitals: (hp: number, mp: number) => void;
  onGainRewards: (xp: number, gold: number) => void;
  onPickupEquipment: (item: EquipmentItem) => void;
  onPickupConsumable: (item: ReturnType<typeof generateConsumable>) => void;
  onExtractArtifact: (artifact: DungeonArtifact) => void;
  onPlantWarBanner: () => void;
  onWarControlTick: (delta: number) => void;
  onInflictIllness: (illness: ActiveIllness) => void;
  onQuestProgress: (type: 'kill' | 'boss' | 'artifact' | 'war', biome: string) => void;
  onInteractBuilding: (building: CityBuilding) => void;
  onTalkNpc: (npc: GameNpc) => void;
  onExitDungeon: () => void;
  onPlayerDefeated: () => void;
  onUseQuickPotion: () => void;
  onBannerToast: (msg: string) => void;
  skillTriggerRef: React.MutableRefObject<((skillId: string) => void) | null>;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  scale: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  fromPlayer: boolean;
  color: string;
  radius: number;
  life: number;
  piercing?: boolean;
}

export const IsometricCanvas: React.FC<IsometricCanvasProps> = (props) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Mutable simulation state inside ref for smooth 60fps loop
  const simRef = useRef({
    px: 16,
    py: 16,
    targetX: null as number | null,
    targetY: null as number | null,
    facingX: 1,
    facingY: 1,
    walkPhase: 0,
    idlePhase: 0,
    manualEmote: 'none' as CharacterEmote,
    manualEmoteTimer: 0,
    attackSwing: 0,
    attackCooldown: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    skillCooldowns: {} as Record<string, number>,
    keys: new Set<string>(),
    mouseGridX: 16,
    mouseGridY: 16,
    particles: [] as Particle[],
    texts: [] as FloatingText[],
    projectiles: [] as Projectile[],
    companionPositions: [] as { x: number; y: number; atkTimer: number; walkPhase: number; swing: number; facingX: number; facingY: number }[],
    warTickAccum: 0,
    hpLocal: props.hp,
    mpLocal: props.mp,
    lastMode: props.mode,
    lastDungeonId: props.dungeon?.id || '',
    lastCityId: props.city.id,
  });

  // Sync vitals from props when external heal/food/rest occurs
  useEffect(() => {
    simRef.current.hpLocal = props.hp;
    simRef.current.mpLocal = props.mp;
  }, [props.hp, props.mp]);

  // Reset player position when switching city/dungeon
  useEffect(() => {
    const s = simRef.current;
    if (props.mode === 'dungeon' && props.dungeon && s.lastDungeonId !== props.dungeon.id) {
      s.px = props.dungeon.spawnX;
      s.py = props.dungeon.spawnY;
      s.targetX = null;
      s.targetY = null;
      s.projectiles = [];
      s.particles = [];
      s.texts = [];
      s.lastDungeonId = props.dungeon.id;
    } else if (props.mode === 'city' && (s.lastMode !== 'city' || s.lastCityId !== props.city.id)) {
      s.px = 16;
      s.py = 16;
      s.targetX = null;
      s.targetY = null;
      s.projectiles = [];
      s.particles = [];
      s.lastCityId = props.city.id;
    }
    s.lastMode = props.mode;
  }, [props.mode, props.dungeon?.id, props.city.id]);

  // Helper to spawn floating text
  const addText = (x: number, y: number, text: string, color: string, scale = 1) => {
    simRef.current.texts.push({ x, y, text, color, life: 1.0, scale });
  };

  const spawnBurst = (x: number, y: number, color: string, count = 10) => {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.5;
      simRef.current.particles.push({
        x,
        y,
        z: 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.5 + Math.random() * 2.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  };

  // Expose skill activation for HUD hotbar buttons & keys 1-4
  const triggerSkill = (skillId: string) => {
    const p = propsRef.current;
    const s = simRef.current;
    if (p.mode !== 'dungeon' || !p.dungeon) {
      p.onBannerToast('Combat skills can only be unleashed inside Dungeons.');
      return;
    }
    const skill = SKILL_TREE.find((sk) => sk.id === skillId);
    if (!skill || !skill.isActive) return;
    const rank = p.skillRanks[skillId] || 1;
    const now = performance.now();
    if ((s.skillCooldowns[skillId] || 0) > now) return;
    if (s.mpLocal < skill.manaCost) {
      addText(s.px, s.py, 'Low Mana', '#60A5FA', 0.95);
      return;
    }

    s.mpLocal = Math.max(0, s.mpLocal - skill.manaCost);
    s.skillCooldowns[skillId] = now + skill.cooldownMs;
    s.attackSwing = 1;

    const dx = s.mouseGridX - s.px;
    const dy = s.mouseGridY - s.py;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    s.facingX = ux;
    s.facingY = uy;

    const manaBonus = p.innateTrait.effectType === 'mana_sovereign' ? 1.25 : 1;
    const leyRank = p.skillRanks['leyline_mastery'] || 0;
    const spellScale = (1 + rank * 0.22 + leyRank * 0.08) * manaBonus;
    const physScale = 1 + rank * 0.22;

    if (skill.id === 'frost_lance') {
      soundFX.playSpell();
      s.projectiles.push({
        x: s.px,
        y: s.py,
        vx: ux * 11,
        vy: uy * 11,
        damage: Math.round(p.derivedStats.matk * 1.65 * spellScale),
        fromPlayer: true,
        color: '#38BDF8',
        radius: 0.45,
        life: 1.4,
        piercing: true,
      });
      spawnBurst(s.px, s.py, '#7DD3FC', 8);
    } else if (skill.id === 'phantom_volley') {
      soundFX.playSlash();
      [-0.26, 0, 0.26].forEach((offset) => {
        const ang = Math.atan2(uy, ux) + offset;
        s.projectiles.push({
          x: s.px,
          y: s.py,
          vx: Math.cos(ang) * 10,
          vy: Math.sin(ang) * 10,
          damage: Math.round(p.derivedStats.atk * 1.15 * physScale),
          fromPlayer: true,
          color: '#34D399',
          radius: 0.35,
          life: 1.1,
        });
      });
    } else if (skill.id === 'cleave_arc') {
      soundFX.playSlash();
      spawnBurst(s.px + ux * 1.1, s.py + uy * 1.1, '#F97316', 14);
      damageNearbyMonsters(s.px + ux * 0.8, s.py + uy * 0.8, 2.3, Math.round(p.derivedStats.atk * 1.75 * physScale));
    } else if (skill.id === 'whirlwind_tempest') {
      soundFX.playSlash();
      spawnBurst(s.px, s.py, '#FBBF24', 20);
      damageNearbyMonsters(s.px, s.py, 2.8, Math.round(p.derivedStats.atk * 2.1 * physScale));
    } else if (skill.id === 'arcane_nova') {
      soundFX.playSpell();
      spawnBurst(s.px, s.py, '#818CF8', 24);
      damageNearbyMonsters(s.px, s.py, 3.3, Math.round(p.derivedStats.matk * 2.1 * spellScale));
    } else if (skill.id === 'shadow_step') {
      soundFX.playCrit();
      const nx = s.px + ux * 3.2;
      const ny = s.py + uy * 3.2;
      if (isDungeonWalkable(p.dungeon, nx, ny)) {
        s.px = nx;
        s.py = ny;
      }
      spawnBurst(s.px, s.py, '#F43F5E', 16);
      damageNearbyMonsters(s.px, s.py, 2.2, Math.round((p.derivedStats.atk * 2.2 + p.heroStats.agi * 2) * physScale), true);
    } else if (skill.id === 'sovereign_slam') {
      soundFX.playHit();
      spawnBurst(s.px, s.py, '#D4A34B', 26);
      damageNearbyMonsters(s.px, s.py, 3.6, Math.round(p.derivedStats.atk * 2.7 * physScale));
      const heal = Math.round(p.derivedStats.maxHp * 0.12);
      s.hpLocal = Math.min(p.derivedStats.maxHp, s.hpLocal + heal);
      addText(s.px, s.py, `+${heal} HP`, '#34D399', 1.1);
    } else if (skill.id === 'meteor_judgment') {
      soundFX.playSpell();
      const tx = Math.abs(dx) < 6 ? s.mouseGridX : s.px + ux * 5;
      const ty = Math.abs(dy) < 6 ? s.mouseGridY : s.py + uy * 5;
      spawnBurst(tx, ty, '#F43F5E', 32);
      damageNearbyMonsters(tx, ty, 3.4, Math.round(p.derivedStats.matk * 3.1 * spellScale));
    } else if (skill.id === 'holy_aegis') {
      soundFX.playSpell();
      const heal = Math.round(p.derivedStats.maxHp * 0.35);
      s.hpLocal = Math.min(p.derivedStats.maxHp, s.hpLocal + heal);
      addText(s.px, s.py, `+${heal} Sanctuary`, '#FDE047', 1.2);
      spawnBurst(s.px, s.py, '#FDE047', 20);
      damageNearbyMonsters(s.px, s.py, 2.8, Math.round(p.derivedStats.matk * 1.4 * spellScale));
    }

    p.onUpdateVitals(s.hpLocal, s.mpLocal);
  };

  propsRef.current.skillTriggerRef.current = triggerSkill;

  const isDungeonWalkable = (dng: DungeonInstance, x: number, y: number): boolean => {
    const gx = Math.floor(x);
    const gy = Math.floor(y);
    if (gx < 0 || gy < 0 || gx >= dng.width || gy >= dng.height) return false;
    const t = dng.tiles[gy][gx].type;
    return t !== 'void' && t !== 'wall';
  };

  const isCityWalkable = (layout: CityLayout, x: number, y: number): boolean => {
    if (x < 1.5 || y < 1.5 || x > layout.width - 1.5 || y > layout.height - 1.5) return false;
    for (const b of layout.buildings) {
      if (b.minTier > propsRef.current.city.tier) continue;
      if (x >= b.x - 0.15 && x <= b.x + b.width + 0.15 && y >= b.y - 0.15 && y <= b.y + b.height + 0.15) {
        return false;
      }
    }
    return true;
  };

  const handleMonsterDeath = (mob: DungeonMonster) => {
    const p = propsRef.current;
    const dng = p.dungeon;
    if (!dng) return;

    const appraisalGold = p.innateTrait.effectType === 'appraisal' ? 1.2 : 1.0;
    const goldDrop = Math.round(mob.template.goldReward * appraisalGold);
    p.onGainRewards(mob.template.xpReward, goldDrop);
    addText(mob.x, mob.y, `+${mob.template.xpReward} XP`, '#A78BFA', 0.9);
    spawnBurst(mob.x, mob.y, mob.template.color, 16);

    p.onQuestProgress('kill', dng.biome);

    if (mob.factionTag && dng.isWarDungeon) {
      p.onWarControlTick(18);
      p.onQuestProgress('war', dng.biome);
      addText(mob.x, mob.y - 0.3, '+18% War Control', '#FBBF24', 1.1);
    }

    // Splitter behavior
    if (mob.template.behavior === 'splitter' && !mob.uid.includes('mini')) {
      for (let i = 0; i < 2; i++) {
        dng.monsters.push({
          uid: nextId('mini'),
          template: { ...mob.template, name: 'Gel Spawnling', tier: 'Minion', size: 0.55, behavior: 'melee', xpReward: 10, goldReward: 5 },
          x: mob.x + (i === 0 ? -0.6 : 0.6),
          y: mob.y + 0.3,
          hp: Math.round(mob.maxHp * 0.28),
          maxHp: Math.round(mob.maxHp * 0.28),
          atk: Math.round(mob.atk * 0.6),
          speed: mob.speed * 1.15,
          state: 'chase',
          attackTimer: 0.4,
          hitFlash: 0,
        });
      }
    }

    // Drop loot
    const luckBonus = p.heroStats.luk + (p.innateTrait.effectType === 'appraisal' ? 12 : 0);
    const dropRoll = Math.random();
    if (mob.template.tier === 'Boss') {
      dng.bossDefeated = true;
      p.onQuestProgress('boss', dng.biome);
      const eq = generateEquipment(dng.floor + 1, luckBonus + 15, 'Relic');
      dng.loot.push({ id: nextId('loot'), x: mob.x, y: mob.y, kind: 'equipment', equipment: eq, rarity: eq.rarity });
      const eq2 = generateEquipment(dng.floor, luckBonus + 8, 'Rare');
      dng.loot.push({ id: nextId('loot'), x: mob.x + 0.6, y: mob.y + 0.4, kind: 'equipment', equipment: eq2, rarity: eq2.rarity });
      soundFX.playLoot(true);
      p.onBannerToast(`${mob.template.name} defeated! Approach the Dungeon Core to extract the Artifact.`);
    } else if (dropRoll < 0.38 || mob.affix) {
      const eq = generateEquipment(dng.floor, luckBonus, mob.affix ? 'Magic' : undefined);
      dng.loot.push({ id: nextId('loot'), x: mob.x, y: mob.y, kind: 'equipment', equipment: eq, rarity: eq.rarity });
      soundFX.playLoot(eq.rarity === 'Rare' || eq.rarity === 'Relic');
    } else if (dropRoll < 0.65) {
      const cons = generateConsumable(undefined, 1);
      dng.loot.push({ id: nextId('loot'), x: mob.x, y: mob.y, kind: 'consumable', consumable: cons, rarity: cons.rarity });
    }
  };

  const damageNearbyMonsters = (cx: number, cy: number, radius: number, baseDamage: number, forceCrit = false) => {
    const p = propsRef.current;
    const dng = p.dungeon;
    if (!dng) return;
    const s = simRef.current;

    let hitAny = false;
    for (let i = dng.monsters.length - 1; i >= 0; i--) {
      const mob = dng.monsters[i];
      const dist = Math.hypot(mob.x - cx, mob.y - cy);
      if (dist <= radius) {
        hitAny = true;
        const isCrit = forceCrit || Math.random() < p.derivedStats.critChance;
        const dmg = Math.round(baseDamage * (isCrit ? 1.75 : 1) * (mob.affix === 'Armored' ? 0.8 : 1));
        mob.hp -= dmg;
        mob.hitFlash = 0.14;
        addText(mob.x, mob.y, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#FBBF24' : '#F8FAFC', isCrit ? 1.25 : 1);
        spawnBurst(mob.x, mob.y, isCrit ? '#FBBF24' : '#EF4444', 6);

        if (p.derivedStats.lifesteal > 0) {
          const heal = Math.max(1, Math.round(dmg * p.derivedStats.lifesteal));
          s.hpLocal = Math.min(p.derivedStats.maxHp, s.hpLocal + heal);
        }

        if (mob.hp <= 0) {
          dng.monsters.splice(i, 1);
          handleMonsterDeath(mob);
        }
      }
    }

    // Also smash crates/barrels in radius!
    for (const inter of dng.interactables) {
      if ((inter.type === 'crate' || inter.type === 'barrel') && !inter.used) {
        if (Math.hypot(inter.x - cx, inter.y - cy) <= radius) {
          inter.used = true;
          soundFX.playHit();
          spawnBurst(inter.x, inter.y, '#B45309', 10);
          if (Math.random() < 0.65) {
            const cons = generateConsumable(Math.random() < 0.5 ? 'hp_potion' : 'hearty_stew', 1);
            dng.loot.push({ id: nextId('loot'), x: inter.x, y: inter.y, kind: 'consumable', consumable: cons, rarity: cons.rarity });
          } else {
            p.onGainRewards(0, 18 + dng.floor * 8);
            addText(inter.x, inter.y, `+${18 + dng.floor * 8}g`, '#FBBF24', 1);
          }
        }
      }
    }

    if (hitAny) {
      soundFX.playHit();
    }
  };

  const handleInteractAction = (inter?: DungeonInteractable) => {
    const p = propsRef.current;
    const s = simRef.current;

    if (p.mode === 'city') {
      // Find closest NPC first, then building
      let closestNpc: { npc: GameNpc; dist: number } | null = null;
      for (const entry of p.cityNpcs) {
        const d = Math.hypot(entry.x - s.px, entry.y - s.py);
        if (d < 2.3 && (!closestNpc || d < closestNpc.dist)) {
          closestNpc = { npc: entry.npc, dist: d };
        }
      }
      if (closestNpc) {
        soundFX.playClick();
        p.onTalkNpc(closestNpc.npc);
        return;
      }

      let closestBld: { b: CityBuilding; dist: number } | null = null;
      for (const b of p.cityLayout.buildings) {
        if (b.minTier > p.city.tier) continue;
        const bx = b.x + b.width / 2;
        const by = b.y + b.height / 2;
        const d = Math.hypot(bx - s.px, by - s.py);
        if (d < Math.max(b.width, b.height) * 0.9 + 1.8 && (!closestBld || d < closestBld.dist)) {
          closestBld = { b, dist: d };
        }
      }
      if (closestBld) {
        soundFX.playClick();
        p.onInteractBuilding(closestBld.b);
      }
      return;
    }

    // Dungeon interactables
    const dng = p.dungeon;
    if (!dng) return;

    // Pick up nearby loot first
    for (let i = dng.loot.length - 1; i >= 0; i--) {
      const l = dng.loot[i];
      if (Math.hypot(l.x - s.px, l.y - s.py) < 2.2) {
        dng.loot.splice(i, 1);
        if (l.kind === 'equipment' && l.equipment) {
          p.onPickupEquipment(l.equipment);
          soundFX.playLoot(l.rarity === 'Rare' || l.rarity === 'Relic');
          addText(s.px, s.py, `${l.equipment.name}`, RARITY_COLORS[l.rarity], 1.05);
        } else if (l.kind === 'consumable' && l.consumable) {
          p.onPickupConsumable(l.consumable);
          soundFX.playLoot(false);
          addText(s.px, s.py, `+1 ${l.consumable.name}`, '#34D399', 0.95);
        } else if (l.kind === 'gold' && l.amount) {
          p.onGainRewards(0, l.amount);
          soundFX.playCoin();
        }
      }
    }

    const target =
      inter ||
      dng.interactables.find((it) => !it.used && Math.hypot(it.x - s.px, it.y - s.py) < 2.4);
    if (!target) return;

    if (target.type === 'exit_portal') {
      soundFX.playSpell();
      p.onExitDungeon();
    } else if (target.type === 'chest') {
      target.used = true;
      soundFX.playLoot(true);
      const eq = generateEquipment(dng.floor, p.heroStats.luk + 10, 'Magic');
      dng.loot.push({ id: nextId('loot'), x: target.x + 0.4, y: target.y + 0.4, kind: 'equipment', equipment: eq, rarity: eq.rarity });
      p.onGainRewards(25, 45 + dng.floor * 15);
      addText(target.x, target.y, 'Chest Opened!', '#FBBF24', 1.1);
    } else if (target.type === 'shrine') {
      target.used = true;
      soundFX.playSpell();
      s.hpLocal = p.derivedStats.maxHp;
      s.mpLocal = p.derivedStats.maxMp;
      p.onUpdateVitals(s.hpLocal, s.mpLocal);
      addText(target.x, target.y, 'Full Blessing Restored', '#38BDF8', 1.15);
    } else if (target.type === 'lore_tablet') {
      target.used = true;
      soundFX.playClick();
      p.onBannerToast(target.data || 'Ancient inscriptions hum with forgotten history.');
      p.onGainRewards(35, 0);
    } else if (target.type === 'banner_pedestal') {
      target.used = true;
      soundFX.playWarHorn();
      p.onPlantWarBanner();
      addText(target.x, target.y, 'FACTION BANNER PLANTED!', '#F59E0B', 1.3);
    } else if (target.type === 'core') {
      if (!dng.bossDefeated) {
        p.onBannerToast('Defeat the Sanctum Boss before extracting the Dungeon Core!');
        return;
      }
      target.used = true;
      dng.coreExtracted = true;
      soundFX.playLevelUp();
      const artifact = generateDungeonArtifact(dng.biome, dng.floor);
      p.onQuestProgress('artifact', dng.biome);
      p.onExtractArtifact(artifact);
    }
  };

  // Input listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      simRef.current.keys.add(k);

      if (k === 'e') {
        handleInteractAction();
      } else if (k === 'f') {
        const s = simRef.current;
        const p = propsRef.current;
        if (p.mode === 'dungeon' && p.dungeon && s.attackCooldown <= 0) {
          s.attackCooldown = 0.34;
          s.attackSwing = 1;
          const dx = s.mouseGridX - s.px;
          const dy = s.mouseGridY - s.py;
          const len = Math.hypot(dx, dy) || 1;
          s.facingX = dx / len;
          s.facingY = dy / len;
          const weapon = p.equipped.mainhand?.weaponStyle || 'sword';
          if (weapon === 'staff' || weapon === 'bow') {
            soundFX.playSpell();
            s.projectiles.push({
              x: s.px,
              y: s.py,
              vx: (dx / len) * 9.5,
              vy: (dy / len) * 9.5,
              damage: weapon === 'staff' ? p.derivedStats.matk : p.derivedStats.atk,
              fromPlayer: true,
              color: weapon === 'staff' ? '#38BDF8' : '#FBBF24',
              radius: 0.35,
              life: 1.2,
            });
          } else {
            soundFX.playSlash();
            spawnBurst(s.px + (dx / len) * 1.0, s.py + (dy / len) * 1.0, '#E2E8F0', 5);
            damageNearbyMonsters(s.px + (dx / len) * 0.9, s.py + (dy / len) * 0.9, 2.0, p.derivedStats.atk);
          }
        }
      } else if (k === 'q') {
        propsRef.current.onUseQuickPotion();
      } else if (k === ' ') {
        e.preventDefault();
        const s = simRef.current;
        const p = propsRef.current;
        const now = performance.now();
        if (s.dashCooldown <= now) {
          s.dashCooldown = now + 1800;
          s.invulnTimer = 0.35;
          const nx = s.px + s.facingX * 2.2;
          const ny = s.py + s.facingY * 2.2;
          if (p.mode === 'dungeon' && p.dungeon && isDungeonWalkable(p.dungeon, nx, ny)) {
            s.px = nx;
            s.py = ny;
            spawnBurst(s.px, s.py, '#93C5FD', 8);
          } else if (p.mode === 'city' && isCityWalkable(p.cityLayout, nx, ny)) {
            s.px = nx;
            s.py = ny;
          }
        }
      } else if (k === 't') {
        const s = simRef.current;
        const order: CharacterEmote[] = ['shy', 'happy', 'angry', 'none'];
        const next = order[(order.indexOf(s.manualEmote) + 1) % order.length];
        s.manualEmote = next;
        s.manualEmoteTimer = next === 'none' ? 0 : 4.5;
        if (next !== 'none') {
          const label = next === 'shy' ? 'Blush!' : next === 'happy' ? 'Sparkle!' : 'Fierce!';
          addText(s.px, s.py, label, next === 'happy' ? '#F472B6' : next === 'angry' ? '#F87171' : '#7DD3FC', 0.9);
        }
      } else if (['1', '2', '3', '4'].includes(k)) {
        const idx = parseInt(k, 10) - 1;
        const sk = propsRef.current.activeSkills[idx];
        if (sk) triggerSkill(sk.id);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main 60fps loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Resize canvas cleanly to container
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) || canvas.height !== Math.floor(rect.height)) {
        canvas.width = Math.max(320, Math.floor(rect.width));
        canvas.height = Math.max(240, Math.floor(rect.height));
      }

      const p = propsRef.current;
      const s = simRef.current;

      // 1. Player Movement (WASD in isometric screen space + click target)
      let mvX = 0;
      let mvY = 0;
      if (s.keys.has('w') || s.keys.has('arrowup')) {
        mvX -= 1;
        mvY -= 1;
      }
      if (s.keys.has('s') || s.keys.has('arrowdown')) {
        mvX += 1;
        mvY += 1;
      }
      if (s.keys.has('a') || s.keys.has('arrowleft')) {
        mvX -= 1;
        mvY += 1;
      }
      if (s.keys.has('d') || s.keys.has('arrowright')) {
        mvX += 1;
        mvY -= 1;
      }

      if (mvX !== 0 || mvY !== 0) {
        s.targetX = null;
        s.targetY = null;
      } else if (s.targetX !== null && s.targetY !== null) {
        const dx = s.targetX - s.px;
        const dy = s.targetY - s.py;
        if (Math.hypot(dx, dy) < 0.25) {
          s.targetX = null;
          s.targetY = null;
        } else {
          mvX = dx;
          mvY = dy;
        }
      }

      if (mvX !== 0 || mvY !== 0) {
        const len = Math.hypot(mvX, mvY) || 1;
        const ux = mvX / len;
        const uy = mvY / len;
        const spd = p.derivedStats.moveSpeed * dt;
        const tryX = s.px + ux * spd;
        const tryY = s.py + uy * spd;

        const canWalk = (tx: number, ty: number) =>
          p.mode === 'dungeon' && p.dungeon
            ? isDungeonWalkable(p.dungeon, tx, ty)
            : isCityWalkable(p.cityLayout, tx, ty);

        if (canWalk(tryX, s.py)) s.px = tryX;
        if (canWalk(s.px, tryY)) s.py = tryY;

        s.facingX = ux - uy;
        s.facingY = ux + uy;
        s.walkPhase += dt * 12;
      } else {
        s.walkPhase = 0;
      }

      s.idlePhase += dt;
      if (s.manualEmoteTimer > 0) {
        s.manualEmoteTimer = Math.max(0, s.manualEmoteTimer - dt);
        if (s.manualEmoteTimer === 0) s.manualEmote = 'none';
      }
      if (s.attackSwing > 0) s.attackSwing = Math.max(0, s.attackSwing - dt * 3.4);
      if (s.attackCooldown > 0) s.attackCooldown = Math.max(0, s.attackCooldown - dt);
      if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);

      // Update companion positions smoothly behind hero
      while (s.companionPositions.length < p.companions.length) {
        s.companionPositions.push({ x: s.px - 1, y: s.py - 1, atkTimer: 0, walkPhase: 0, swing: 0, facingX: 1, facingY: 1 });
      }
      s.companionPositions.length = p.companions.length;

      // 2. Dungeon Simulation (Fog, Traps, Auto-Loot Gold, Monsters, Projectiles, Companions)
      if (p.mode === 'dungeon' && p.dungeon) {
        const dng = p.dungeon;

        // Reveal fog of war
        const pgx = Math.floor(s.px);
        const pgy = Math.floor(s.py);
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            const tile = dng.tiles[pgy + dy]?.[pgx + dx];
            if (tile && dx * dx + dy * dy <= 28) tile.explored = true;
          }
        }

        // Control Zone check in War Dungeon
        if (dng.isWarDungeon && dng.controlZoneCenter) {
          if (Math.hypot(s.px - dng.controlZoneCenter.x, s.py - dng.controlZoneCenter.y) < 2.2) {
            s.warTickAccum += dt;
            if (s.warTickAccum >= 1.5) {
              s.warTickAccum = 0;
              p.onWarControlTick(4);
              addText(s.px, s.py - 0.5, '+4% Zone Control', '#D4A34B', 0.9);
            }
          }
        }

        // Traps & auto-loot pickup on walk-over
        for (const inter of dng.interactables) {
          if (inter.type === 'trap' && !inter.used && Math.hypot(inter.x - s.px, inter.y - s.py) < 0.85) {
            inter.used = true;
            const trapDmg = Math.max(4, Math.round(14 - p.derivedStats.def * 0.4));
            s.hpLocal = Math.max(1, s.hpLocal - trapDmg);
            p.onUpdateVitals(s.hpLocal, s.mpLocal);
            soundFX.playHit();
            addText(s.px, s.py, `-${trapDmg} Spike Trap`, '#EF4444', 1.1);
          }
        }

        // Companion AI in Dungeon
        s.companionPositions.forEach((cp, idx) => {
          const compNpc = p.companions[idx];
          if (!compNpc) return;
          cp.swing = Math.max(0, cp.swing - dt * 4);
          cp.atkTimer = Math.max(0, cp.atkTimer - dt);

          // Find nearest monster within 6 tiles
          let nearest: DungeonMonster | null = null;
          let minDist = 6.5;
          for (const m of dng.monsters) {
            const d = Math.hypot(m.x - cp.x, m.y - cp.y);
            if (d < minDist) {
              minDist = d;
              nearest = m;
            }
          }

          if (nearest && minDist > 1.4 && compNpc.combatArchetype !== 'mage' && compNpc.combatArchetype !== 'priestess') {
            const ux = (nearest.x - cp.x) / minDist;
            const uy = (nearest.y - cp.y) / minDist;
            cp.x += ux * 3.1 * dt;
            cp.y += uy * 3.1 * dt;
            cp.facingX = ux - uy;
            cp.facingY = ux + uy;
            cp.walkPhase += dt * 10;
          } else {
            const followX = s.px - (idx + 1) * 0.9;
            const followY = s.py + (idx % 2 === 0 ? 0.8 : -0.8);
            const fd = Math.hypot(followX - cp.x, followY - cp.y);
            if (fd > 1.1) {
              const fx = (followX - cp.x) / fd;
              const fy = (followY - cp.y) / fd;
              cp.x += fx * 3.8 * dt;
              cp.y += fy * 3.8 * dt;
              cp.facingX = fx - fy;
              cp.facingY = fx + fy;
              cp.walkPhase += dt * 10;
            } else {
              cp.walkPhase = 0;
              if (nearest) {
                const ux = nearest.x - cp.x;
                const uy = nearest.y - cp.y;
                cp.facingX = ux - uy;
                cp.facingY = ux + uy;
              } else {
                cp.facingX = s.facingX;
                cp.facingY = s.facingY;
              }
            }
          }

          if (cp.atkTimer <= 0) {
            if (compNpc.combatArchetype === 'priestess' && s.hpLocal < p.derivedStats.maxHp * 0.8) {
              cp.atkTimer = 3.5;
              cp.swing = 1;
              const heal = Math.round(12 + p.derivedStats.maxHp * 0.08);
              s.hpLocal = Math.min(p.derivedStats.maxHp, s.hpLocal + heal);
              p.onUpdateVitals(s.hpLocal, s.mpLocal);
              addText(s.px, s.py, `+${heal} (${compNpc.name.split(' ')[0]})`, '#34D399', 0.9);
            } else if (nearest) {
              cp.atkTimer = 1.25;
              cp.swing = 1;
              const ux = nearest.x - cp.x;
              const uy = nearest.y - cp.y;
              cp.facingX = ux - uy;
              cp.facingY = ux + uy;
              const compDmg = Math.round((p.derivedStats.atk + p.derivedStats.matk) * 0.32);
              if (compNpc.combatArchetype === 'mage' || compNpc.combatArchetype === 'priestess') {
                s.projectiles.push({
                  x: cp.x,
                  y: cp.y,
                  vx: ((nearest.x - cp.x) / minDist) * 8.5,
                  vy: ((nearest.y - cp.y) / minDist) * 8.5,
                  damage: compDmg,
                  fromPlayer: true,
                  color: '#A78BFA',
                  radius: 0.35,
                  life: 1.0,
                });
              } else if (minDist < 2.1) {
                nearest.hp -= compDmg;
                nearest.hitFlash = 0.12;
                addText(nearest.x, nearest.y, `${compDmg}`, '#93C5FD', 0.9);
                if (nearest.hp <= 0) {
                  const idxM = dng.monsters.indexOf(nearest);
                  if (idxM >= 0) dng.monsters.splice(idxM, 1);
                  handleMonsterDeath(nearest);
                }
              }
            }
          }
        });

        // Monster AI
        for (const mob of dng.monsters) {
          if (mob.hitFlash > 0) mob.hitFlash = Math.max(0, mob.hitFlash - dt);
          if (mob.attackTimer > 0) mob.attackTimer = Math.max(0, mob.attackTimer - dt);

          const dx = s.px - mob.x;
          const dy = s.py - mob.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 8.5) {
            mob.state = 'chase';
            const speedMod = mob.affix === 'Hasted' ? 1.35 : 1;
            const preferredDist = mob.template.behavior === 'ranged' || mob.template.behavior === 'caster' ? 3.8 : 1.15;

            if (dist > preferredDist) {
              const nx = mob.x + (dx / dist) * mob.speed * speedMod * dt;
              const ny = mob.y + (dy / dist) * mob.speed * speedMod * dt;
              if (isDungeonWalkable(dng, nx, mob.y)) mob.x = nx;
              if (isDungeonWalkable(dng, mob.x, ny)) mob.y = ny;
            } else if (mob.attackTimer <= 0) {
              mob.attackTimer = mob.template.tier === 'Boss' ? 1.15 : 1.45;
              if (mob.template.behavior === 'ranged' || mob.template.behavior === 'caster') {
                s.projectiles.push({
                  x: mob.x,
                  y: mob.y,
                  vx: (dx / dist) * 6.5,
                  vy: (dy / dist) * 6.5,
                  damage: mob.atk,
                  fromPlayer: false,
                  color: mob.template.accentColor,
                  radius: 0.35,
                  life: 1.5,
                });
              } else if (s.invulnTimer <= 0) {
                const dmg = Math.max(2, Math.round(mob.atk - p.derivedStats.def * 0.45));
                s.hpLocal = Math.max(0, s.hpLocal - dmg);
                p.onUpdateVitals(s.hpLocal, s.mpLocal);
                soundFX.playHit();
                addText(s.px, s.py, `-${dmg}`, '#EF4444', 1.05);

                if (mob.affix === 'Vampiric') {
                  mob.hp = Math.min(mob.maxHp, mob.hp + Math.round(dmg * 0.5));
                }

                // Illness infliction chance
                if (mob.template.inflictsIllness && Math.random() < (p.innateTrait.effectType === 'iron_body' ? 0.08 : 0.16)) {
                  const id = mob.template.inflictsIllness as IllnessId;
                  const info = ILLNESS_CATALOG[id];
                  p.onInflictIllness({ id, ...info });
                }

                if (s.hpLocal <= 0) {
                  p.onPlayerDefeated();
                }
              }
            }
          }
        }

        // Projectiles update
        for (let i = s.projectiles.length - 1; i >= 0; i--) {
          const pr = s.projectiles[i];
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.life -= dt;

          if (pr.life <= 0 || !isDungeonWalkable(dng, pr.x, pr.y)) {
            s.projectiles.splice(i, 1);
            continue;
          }

          if (pr.fromPlayer) {
            let hit = false;
            for (let mIdx = dng.monsters.length - 1; mIdx >= 0; mIdx--) {
              const mob = dng.monsters[mIdx];
              if (Math.hypot(mob.x - pr.x, mob.y - pr.y) < pr.radius + 0.55) {
                const isCrit = Math.random() < p.derivedStats.critChance;
                const dmg = Math.round(pr.damage * (isCrit ? 1.7 : 1));
                mob.hp -= dmg;
                mob.hitFlash = 0.12;
                addText(mob.x, mob.y, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#FBBF24' : '#38BDF8', isCrit ? 1.2 : 0.95);
                spawnBurst(pr.x, pr.y, pr.color, 6);
                if (mob.hp <= 0) {
                  dng.monsters.splice(mIdx, 1);
                  handleMonsterDeath(mob);
                }
                hit = true;
                if (!pr.piercing) break;
              }
            }
            if (hit && !pr.piercing) s.projectiles.splice(i, 1);
          } else {
            if (s.invulnTimer <= 0 && Math.hypot(s.px - pr.x, s.py - pr.y) < 0.65) {
              const dmg = Math.max(2, Math.round(pr.damage - p.derivedStats.def * 0.45));
              s.hpLocal = Math.max(0, s.hpLocal - dmg);
              p.onUpdateVitals(s.hpLocal, s.mpLocal);
              soundFX.playHit();
              addText(s.px, s.py, `-${dmg}`, '#EF4444', 1);
              s.projectiles.splice(i, 1);
              if (s.hpLocal <= 0) p.onPlayerDefeated();
            }
          }
        }
      } else {
        // City mode companion follow
        s.companionPositions.forEach((cp, idx) => {
          const followX = s.px - (idx + 1) * 1.0;
          const followY = s.py + (idx % 2 === 0 ? 0.9 : -0.9);
          const fd = Math.hypot(followX - cp.x, followY - cp.y);
          if (fd > 0.6) {
            const fx = (followX - cp.x) / fd;
            const fy = (followY - cp.y) / fd;
            cp.x += fx * 3.8 * dt;
            cp.y += fy * 3.8 * dt;
            cp.facingX = fx - fy;
            cp.facingY = fx + fy;
            cp.walkPhase += dt * 10;
          } else {
            cp.walkPhase = 0;
            cp.facingX = s.facingX;
            cp.facingY = s.facingY;
          }
        });
      }

      // Passive MP regen
      if (s.mpLocal < p.derivedStats.maxMp) {
        const regen = (p.innateTrait.effectType === 'mana_sovereign' ? 4.5 : 2.2) * dt;
        s.mpLocal = Math.min(p.derivedStats.maxMp, s.mpLocal + regen);
      }

      // Update particles & floating texts
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z = Math.max(0, pt.z + pt.vz * dt * 8);
        pt.vz -= dt * 6;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.texts.length - 1; i >= 0; i--) {
        s.texts[i].life -= dt * 1.1;
        if (s.texts[i].life <= 0) s.texts.splice(i, 1);
      }

      // 3. RENDER ISOMETRIC PIXEL-ART SCENE
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#090B10';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const camIso = gridToIso(s.px, s.py);
      const offsetX = Math.round(canvas.width / 2 - camIso.sx);
      const offsetY = Math.round(canvas.height / 2 - camIso.sy);

      ctx.save();
      ctx.translate(offsetX, offsetY);

      const timeSec = now / 1000;

      if (p.mode === 'city') {
        renderCityScene(ctx, timeSec);
      } else if (p.dungeon) {
        renderDungeonScene(ctx, p.dungeon, timeSec);
      }

      ctx.restore();

      // 4. Mini-Map Overlay (top-right corner inside canvas)
      renderMiniMap(ctx, canvas.width);

      animId = requestAnimationFrame(step);
    };

    const renderCityScene = (ctx: CanvasRenderingContext2D, timeSec: number) => {
      const p = propsRef.current;
      const s = simRef.current;
      const layout = p.cityLayout;
      const tier = p.city.tier;

      // Ground tiles (Palace marble -> Plaza cobble -> Artisan brick -> Slums mud)
      for (let y = 0; y < layout.height; y++) {
        for (let x = 0; x < layout.width; x++) {
          if (Math.abs(x - s.px) > 15 || Math.abs(y - s.py) > 15) continue;
          const iso = gridToIso(x, y);
          let fill = '#27241F';
          let stroke = 'rgba(0,0,0,0.18)';

          if (y < 10) {
            // Palace District
            fill = tier === 3 ? ((x + y) % 2 === 0 ? '#3E475B' : '#475268') : '#29303E';
          } else if (y < 18) {
            // Plaza District
            fill = tier >= 2 ? ((x + y) % 2 === 0 ? '#2D3442' : '#343C4D') : '#2B2620';
          } else if (x < 22) {
            // Artisan Quarter
            fill = tier >= 2 ? '#292D36' : '#26211B';
          } else {
            // Slums
            fill = tier === 3 ? '#2B2B30' : '#211B16';
          }

          // Main roads
          if (x === 16 || x === 17 || y === 16 || y === 17) {
            fill = tier === 3 ? '#5A5042' : tier === 2 ? '#3F4452' : '#342A21';
          }

          const speckle =
            (x * 7 + y * 13) % 5 === 0
              ? tier >= 2
                ? 'rgba(255,255,255,0.08)'
                : 'rgba(18,12,8,0.35)'
              : undefined;
          drawIsoTileDiamond(ctx, iso.sx, iso.sy, fill, stroke, speckle);
        }
      }

      // Depth-sorted entities: Buildings + NPCs + Companions + Hero
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      for (const b of layout.buildings) {
        if (b.minTier > tier) continue;
        const cx = b.x + b.width / 2;
        const cy = b.y + b.height / 2;
        const near = Math.hypot(cx - s.px, cy - s.py) < Math.max(b.width, b.height) * 0.9 + 1.8;

        drawables.push({
          depth: cx + cy,
          draw: () => {
            // Render building footprint blocks
            for (let by = b.y; by < b.y + b.height; by++) {
              for (let bx = b.x; bx < b.x + b.width; bx++) {
                const iso = gridToIso(bx, by);
                const h = b.type === 'palace' ? 48 : b.type === 'statue' ? 38 : b.type === 'shrine' ? 28 : 34;
                const roof =
                  b.type === 'palace'
                    ? '#D4A34B'
                    : b.type === 'guild'
                    ? '#1E6B4B'
                    : b.type === 'blacksmith'
                    ? '#7C2D12'
                    : b.type === 'tavern'
                    ? '#854D0E'
                    : b.type === 'bathhouse'
                    ? '#0E7490'
                    : b.type === 'apothecary'
                    ? '#4338CA'
                    : b.type === 'house'
                    ? '#6B442A'
                    : b.type === 'statue'
                    ? '#CBD5E1'
                    : '#475569';
                const wallL = tier === 1 && b.type !== 'palace' ? '#4B3626' : '#333C4D';
                const wallR = tier === 1 && b.type !== 'palace' ? '#362519' : '#232A38';
                const showWin = bx === b.x && by === b.y + b.height - 1 && b.type !== 'statue' && b.type !== 'shrine';
                drawIsoWallBlock(ctx, iso.sx, iso.sy, h, roof, wallL, wallR, showWin, b.type !== 'statue');
              }
            }

            // Building Nameplate
            const topIso = gridToIso(cx, cy);
            ctx.save();
            ctx.font = near ? '600 12px "Plus Jakarta Sans", sans-serif' : '500 11px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            const label = near ? `[E] ${b.interactLabel}` : b.name;
            const tw = ctx.measureText(label).width + 14;
            ctx.fillStyle = near ? 'rgba(212, 163, 75, 0.95)' : 'rgba(11, 13, 19, 0.78)';
            ctx.beginPath();
            ctx.roundRect(topIso.sx - tw / 2, topIso.sy - 62, tw, 20, 4);
            ctx.fill();
            ctx.fillStyle = near ? '#0B0D13' : '#EAE6DF';
            ctx.fillText(label, topIso.sx, topIso.sy - 48);
            ctx.restore();
          },
        });
      }

      // NPCs in City
      for (const entry of p.cityNpcs) {
        const { npc, x, y } = entry;
        const near = Math.hypot(x - s.px, y - s.py) < 2.3;
        drawables.push({
          depth: x + y,
          draw: () => {
            const iso = gridToIso(x, y);
            const dx = s.px - x;
            const dy = s.py - y;
            drawIsometricCharacter(ctx, iso.sx, iso.sy + 12, {
              gender: npc.appearance.gender || (npc.isRomanceable ? 'female' : 'male'),
              bodyType: 'athletic',
              heritage: npc.appearance.heritage || 'human',
              skinTone: npc.appearance.skinTone,
              hairStyle: npc.appearance.hairStyle || (npc.isRomanceable ? 'long' : 'noble'),
              hairColor: npc.appearance.hairColor,
              eyeColor: npc.appearance.eyeColor || '#22C55E',
              cloakColor: npc.appearance.accentColor,
              armorVisual: npc.appearance.armorVisual,
              armorTint: npc.appearance.outfitColor,
              bootsVisual: npc.appearance.armorVisual,
              weaponStyle: npc.appearance.weaponStyle,
              facingX: dx - dy,
              facingY: dx + dy,
              walkPhase: 0,
              attackSwing: 0,
              scale: 2,
            });
            ctx.save();
            ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            const tag = near ? `[E] Talk: ${npc.name}` : npc.name;
            ctx.fillStyle = near ? '#FBBF24' : npc.isRomanceable ? '#F472B6' : '#CBD5E1';
            ctx.fillText(tag, iso.sx, iso.sy - 104);
            ctx.restore();
          },
        });
      }

      // Companions + Player
      appendPartyDrawables(drawables);
      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

      renderFloatingTexts(ctx);
    };

    const renderDungeonScene = (ctx: CanvasRenderingContext2D, dng: DungeonInstance, timeSec: number) => {
      const s = simRef.current;
      const biome = BIOME_CONFIG[dng.biome];

      // Floor tiles pass
      for (let y = 0; y < dng.height; y++) {
        for (let x = 0; x < dng.width; x++) {
          if (Math.abs(x - s.px) > 15 || Math.abs(y - s.py) > 15) continue;
          const tile = dng.tiles[y][x];
          if (tile.type === 'void' || tile.type === 'wall' || !tile.explored) continue;
          const iso = gridToIso(x, y);
          let fill = (x + y) % 2 === 0 ? biome.floorColorA : biome.floorColorB;
          if (tile.type === 'sanctum') fill = '#2D1A2B';
          if (tile.type === 'control_zone') fill = 'rgba(212, 163, 75, 0.35)';
          const dSpeckle = (x * 11 + y * 3) % 4 === 0 ? 'rgba(255,255,255,0.06)' : undefined;
          drawIsoTileDiamond(ctx, iso.sx, iso.sy, fill, 'rgba(0,0,0,0.28)', dSpeckle);
        }
      }

      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      // Walls
      for (let y = 0; y < dng.height; y++) {
        for (let x = 0; x < dng.width; x++) {
          if (Math.abs(x - s.px) > 14 || Math.abs(y - s.py) > 14) continue;
          const tile = dng.tiles[y][x];
          if (tile.type === 'wall' && tile.explored) {
            drawables.push({
              depth: x + y,
              draw: () => {
                const iso = gridToIso(x, y);
                drawIsoWallBlock(ctx, iso.sx, iso.sy, 26, biome.wallTop, biome.wallSide, '#0D1119');
              },
            });
          }
        }
      }

      // Interactables
      for (const inter of dng.interactables) {
        if (!dng.tiles[Math.floor(inter.y)]?.[Math.floor(inter.x)]?.explored) continue;
        if (Math.abs(inter.x - s.px) > 14 || Math.abs(inter.y - s.py) > 14) continue;
        const near = Math.hypot(inter.x - s.px, inter.y - s.py) < 2.4;

        drawables.push({
          depth: inter.x + inter.y,
          draw: () => {
            const iso = gridToIso(inter.x, inter.y);
            ctx.save();
            ctx.translate(Math.round(iso.sx), Math.round(iso.sy + 14));
            if (inter.type === 'crate' || inter.type === 'barrel') {
              if (!inter.used) {
                const grid =
                  inter.type === 'barrel'
                    ? ['..oooooo..', '.oLLLLLLo.', 'oTTmmmmTTo', 'ommmmmmmmo', 'oTTddddTTo', '.oddddddo.', '..oooooo..']
                    : ['.oooooooo.', 'oLLLLLLLLo', 'ommmddmmmo', 'ommddddmmo', 'ommmddmmmo', 'oddddddddo', '.oooooooo.'];
                drawBitmapGrid(ctx, 0, 0, 2, grid, {
                  o: INK,
                  L: '#D48C46',
                  m: inter.type === 'crate' ? '#9A5B25' : '#7C3F18',
                  d: '#522B12',
                  T: '#94A3B8',
                });
              }
            } else if (inter.type === 'chest') {
              drawBitmapGrid(
                ctx,
                0,
                0,
                2,
                ['..oooooooo..', '.oLLLLLLLLo.', 'oGGmmmmmmGGo', 'oGmmttttmmGo', 'omddddddddmo', '.oooooooooo.'],
                {
                  o: INK,
                  L: inter.used ? '#64748B' : '#FEF08A',
                  m: inter.used ? '#475569' : '#D4A34B',
                  d: inter.used ? '#334155' : '#854D0E',
                  G: inter.used ? '#64748B' : '#F59E0B',
                  t: '#FFFFFF',
                }
              );
            } else if (inter.type === 'shrine') {
              drawBitmapGrid(
                ctx,
                0,
                0,
                2,
                ['...oo...', '..oGGo..', '.oGbbGo.', '.obbbbo.', '..obbo..', '.oSSSSo.', 'oSSSSSSo', '.oooooo.'],
                {
                  o: INK,
                  G: inter.used ? '#64748B' : '#E0F2FE',
                  b: inter.used ? '#475569' : '#38BDF8',
                  S: '#64748B',
                }
              );
            } else if (inter.type === 'exit_portal') {
              drawBitmapGrid(
                ctx,
                0,
                0,
                2,
                ['...oooo...', '.ooGbbGoo.', 'oGbbbbbbGo', 'obbbGGbbbo', 'obbbGGbbbo', 'oGbbbbbbGo', '.ooGbbGoo.', '...oooo...'],
                { o: INK, b: '#0284C7', G: '#7DD3FC' }
              );
            } else if (inter.type === 'core') {
              const pShift = Math.round(Math.sin(timeSec * 4) * 2);
              drawBitmapGrid(
                ctx,
                0,
                pShift - 4,
                2,
                ['...oo...', '..oGGo..', '.oGmmGo.', 'oGmGGmGo', 'oGmmmmGo', '.omddmo.', '..oddo..', '...oo...'],
                {
                  o: INK,
                  G: inter.used ? '#64748B' : '#FEF08A',
                  m: inter.used ? '#475569' : '#F59E0B',
                  d: inter.used ? '#334155' : '#B45309',
                }
              );
            } else if (inter.type === 'banner_pedestal') {
              drawBitmapGrid(
                ctx,
                0,
                0,
                2,
                ['.oo......', 'opffffffo', 'opfffffo.', 'opfffoo..', 'opooo....', 'op.......', 'op.......', '.o.......'],
                {
                  o: INK,
                  p: '#CBD5E1',
                  f: inter.used ? propsRef.current.playerFactionColor : '#64748B',
                }
              );
            } else if (inter.type === 'trap') {
              drawBitmapGrid(
                ctx,
                0,
                2,
                2,
                ['..oooooo..', '.oRooooRo.', '..oooooo..'],
                { o: INK, R: inter.used ? '#475569' : '#EF4444' }
              );
            } else if (inter.type === 'lore_tablet') {
              drawBitmapGrid(
                ctx,
                0,
                0,
                2,
                ['..oooo..', '.oSSSSo.', '.oSrrSo.', '.oSSSSo.', '.oSrrSo.', '.oSSSSo.', '..oooo..'],
                { o: INK, S: '#64748B', r: '#38BDF8' }
              );
            }

            if (near && !inter.used && inter.type !== 'trap') {
              ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = '#FDE047';
              ctx.fillText(`[E] ${inter.label}`, 0, -40);
            }
            ctx.restore();
          },
        });
      }

      // Ground Loot with Contoured Pixel Gems & Rarity Beams!
      for (const loot of dng.loot) {
        drawables.push({
          depth: loot.x + loot.y,
          draw: () => {
            const iso = gridToIso(loot.x, loot.y);
            const col = RARITY_COLORS[loot.rarity];
            ctx.save();
            ctx.translate(Math.round(iso.sx), Math.round(iso.sy + 14));
            if (loot.rarity !== 'Common') {
              ctx.globalAlpha = 0.5;
              ctx.fillStyle = col;
              ctx.fillRect(-1, -44, 2, 38);
              ctx.globalAlpha = 1;
            }
            drawBitmapGrid(ctx, 0, 0, 2, ['..oo..', '.oGco.', 'oGccco', '.occo.', '..oo..'], {
              o: INK,
              c: col,
              G: '#FFFFFF',
            });
            ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            const nm = loot.equipment?.name || loot.consumable?.name || 'Loot';
            ctx.fillStyle = col;
            ctx.fillText(`[E] ${nm}`, 0, -16);
            ctx.restore();
          },
        });
      }

      // Monsters
      for (const mob of dng.monsters) {
        if (!dng.tiles[Math.floor(mob.y)]?.[Math.floor(mob.x)]?.explored) continue;
        drawables.push({
          depth: mob.x + mob.y,
          draw: () => {
            const iso = gridToIso(mob.x, mob.y);
            drawIsometricMonster(ctx, iso.sx, iso.sy + 14, mob, timeSec);
          },
        });
      }

      appendPartyDrawables(drawables);
      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

      // Contoured Pixel Projectiles & Particles
      for (const pr of s.projectiles) {
        const iso = gridToIso(pr.x, pr.y);
        drawBitmapGrid(ctx, Math.round(iso.sx), Math.round(iso.sy + 4), 2, ['.oo.', 'oGco', 'occo', '.oo.'], {
          o: INK,
          c: pr.color,
          G: '#FFFFFF',
        });
      }
      for (const pt of s.particles) {
        const iso = gridToIso(pt.x, pt.y);
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        const psz = Math.max(2, Math.round(pt.size));
        ctx.fillRect(Math.round(iso.sx), Math.round(iso.sy - pt.z), psz, psz);
        ctx.restore();
      }

      renderFloatingTexts(ctx);
    };

    const appendPartyDrawables = (drawables: { depth: number; draw: () => void }[]) => {
      const p = propsRef.current;
      const s = simRef.current;

      // Companions
      s.companionPositions.forEach((cp, idx) => {
        const comp = p.companions[idx];
        if (!comp) return;
        drawables.push({
          depth: cp.x + cp.y,
          draw: () => {
            const iso = gridToIso(cp.x, cp.y);
            drawIsometricCharacter(ctx, iso.sx, iso.sy + 14, {
              gender: comp.appearance.gender || (comp.isRomanceable ? 'female' : 'male'),
              bodyType: 'athletic',
              heritage: comp.appearance.heritage || 'human',
              skinTone: comp.appearance.skinTone,
              hairStyle: comp.appearance.hairStyle || 'long',
              hairColor: comp.appearance.hairColor,
              eyeColor: comp.appearance.eyeColor || '#22C55E',
              cloakColor: comp.appearance.accentColor,
              armorVisual: comp.appearance.armorVisual,
              armorTint: comp.appearance.outfitColor,
              bootsVisual: comp.appearance.armorVisual,
              weaponStyle: comp.appearance.weaponStyle,
              facingX: cp.facingX,
              facingY: cp.facingY,
              walkPhase: cp.walkPhase,
              attackSwing: cp.swing,
              idlePhase: s.idlePhase + idx * 0.45,
              emote:
                cp.swing > 0.35
                  ? 'angry'
                  : comp.affinity >= 75 && cp.walkPhase === 0 && Math.sin(s.idlePhase * 0.8 + idx) > 0.65
                  ? 'happy'
                  : 'none',
              scale: 2,
            });
            ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#93C5FD';
            ctx.fillText(comp.name.split(' ')[0], iso.sx, iso.sy - 104);
          },
        });
      });

      // Hero with Visible Equipped Armor, Weapon, Offhand, Glow, Living Idle & Emotes!
      const heroArmorVis = p.equipped.chest ? p.equipped.chest.armorVisual || p.appearance.startingOutfit : 'bare';
      const heroEmote: CharacterEmote =
        s.manualEmote !== 'none'
          ? s.manualEmote
          : s.attackSwing > 0.35
          ? 'angry'
          : heroArmorVis === 'bare' && s.walkPhase === 0 && Math.sin(s.idlePhase * 0.7) > 0.55
          ? 'shy'
          : 'none';

      drawables.push({
        depth: s.px + s.py,
        draw: () => {
          const iso = gridToIso(s.px, s.py);
          drawIsometricCharacter(ctx, iso.sx, iso.sy + 14, {
            gender: p.appearance.gender || 'male',
            bodyType: p.appearance.bodyType,
            heritage: p.appearance.heritage || 'human',
            skinTone: p.appearance.skinTone,
            hairStyle: p.appearance.hairStyle,
            hairColor: p.appearance.hairColor,
            eyeColor: p.appearance.eyeColor,
            cloakColor: p.appearance.cloakColor,
            armorVisual: heroArmorVis,
            armorTint: p.equipped.chest?.visualTint,
            bootsVisual: p.equipped.boots ? p.equipped.boots.armorVisual || 'leather' : 'bare',
            bootsTint: p.equipped.boots?.visualTint,
            headVisual: p.equipped.head?.armorVisual,
            headTint: p.equipped.head?.visualTint,
            weaponStyle: p.equipped.mainhand?.weaponStyle,
            weaponTint: p.equipped.mainhand?.visualTint,
            weaponGlow: p.equipped.mainhand?.glowColor,
            offhandVisual: p.equipped.offhand?.offhandVisual || 'none',
            offhandTint: p.equipped.offhand?.visualTint,
            hasAmulet: Boolean(p.equipped.amulet),
            hasRing: Boolean(p.equipped.ring),
            facingX: s.facingX,
            facingY: s.facingY,
            walkPhase: s.walkPhase,
            attackSwing: s.attackSwing,
            idlePhase: s.idlePhase,
            emote: heroEmote,
            scale: 2,
          });
        },
      });
    };

    const renderFloatingTexts = (ctx: CanvasRenderingContext2D) => {
      for (const ft of simRef.current.texts) {
        const iso = gridToIso(ft.x, ft.y);
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life);
        ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#090B10';
        ctx.fillText(ft.text, iso.sx + 1, iso.sy - 46 - (1 - ft.life) * 24 + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, iso.sx, iso.sy - 46 - (1 - ft.life) * 24);
        ctx.restore();
      }
    };

    const renderMiniMap = (ctx: CanvasRenderingContext2D, canvasW: number) => {
      const p = propsRef.current;
      const s = simRef.current;
      const size = 128;
      const mx = canvasW - size - 16;
      const my = 16;

      ctx.save();
      ctx.fillStyle = 'rgba(11, 13, 19, 0.82)';
      ctx.strokeStyle = 'rgba(212, 163, 75, 0.35)';
      ctx.lineWidth = 1;
      ctx.fillRect(mx, my, size, size);
      ctx.strokeRect(mx, my, size, size);

      if (p.mode === 'dungeon' && p.dungeon) {
        const dng = p.dungeon;
        const cell = size / dng.width;
        for (let y = 0; y < dng.height; y++) {
          for (let x = 0; x < dng.width; x++) {
            const t = dng.tiles[y][x];
            if (!t.explored || t.type === 'void') continue;
            ctx.fillStyle = t.type === 'wall' ? '#334155' : t.type === 'sanctum' ? '#701A75' : '#1E293B';
            ctx.fillRect(mx + x * cell, my + y * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
        for (const m of dng.monsters) {
          if (!dng.tiles[Math.floor(m.y)]?.[Math.floor(m.x)]?.explored) continue;
          ctx.fillStyle = m.template.tier === 'Boss' ? '#F59E0B' : '#EF4444';
          ctx.fillRect(mx + m.x * cell - 1, my + m.y * cell - 1, 3, 3);
        }
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(mx + s.px * cell - 2, my + s.py * cell - 2, 4, 4);
      } else {
        const cell = size / p.cityLayout.width;
        for (const b of p.cityLayout.buildings) {
          if (b.minTier > p.city.tier) continue;
          ctx.fillStyle = b.type === 'palace' ? '#D4A34B' : '#475569';
          ctx.fillRect(mx + b.x * cell, my + b.y * cell, b.width * cell, b.height * cell);
        }
        for (const n of p.cityNpcs) {
          ctx.fillStyle = n.npc.isRomanceable ? '#F472B6' : '#94A3B8';
          ctx.fillRect(mx + n.x * cell - 1, my + n.y * cell - 1, 2.5, 2.5);
        }
        ctx.fillStyle = '#34D399';
        ctx.fillRect(mx + s.px * cell - 2, my + s.py * cell - 2, 4, 4);
      }
      ctx.restore();
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handlePointer = (e: React.MouseEvent<HTMLCanvasElement>, isClick: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const s = simRef.current;
    const p = propsRef.current;
    const camIso = gridToIso(s.px, s.py);
    const worldIsoX = sx - canvas.width / 2 + camIso.sx;
    const worldIsoY = sy - canvas.height / 2 + camIso.sy;
    const { gx, gy } = isoToGrid(worldIsoX, worldIsoY);

    s.mouseGridX = gx;
    s.mouseGridY = gy;

    if (!isClick) return;

    if (p.mode === 'city') {
      // Did user click an NPC?
      for (const entry of p.cityNpcs) {
        if (Math.hypot(entry.x - gx, entry.y - gy) < 1.3) {
          if (Math.hypot(entry.x - s.px, entry.y - s.py) < 3.0) {
            soundFX.playClick();
            p.onTalkNpc(entry.npc);
            return;
          }
          s.targetX = entry.x;
          s.targetY = entry.y;
          return;
        }
      }
      // Did user click a building?
      for (const b of p.cityLayout.buildings) {
        if (b.minTier > p.city.tier) continue;
        if (gx >= b.x - 0.5 && gx <= b.x + b.width + 0.5 && gy >= b.y - 0.5 && gy <= b.y + b.height + 0.5) {
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2;
          if (Math.hypot(cx - s.px, cy - s.py) < Math.max(b.width, b.height) + 2.2) {
            soundFX.playClick();
            p.onInteractBuilding(b);
            return;
          }
          s.targetX = cx;
          s.targetY = b.y + b.height + 0.8;
          return;
        }
      }
      s.targetX = gx;
      s.targetY = gy;
    } else if (p.dungeon) {
      // Right-click or Shift/Click near monster -> Attack! Otherwise basic slash or move
      const clickedMob = p.dungeon.monsters.find((m) => Math.hypot(m.x - gx, m.y - gy) < 1.3);
      if (clickedMob || e.button === 2) {
        if (s.attackCooldown <= 0) {
          s.attackCooldown = 0.36;
          s.attackSwing = 1;
          const dx = gx - s.px;
          const dy = gy - s.py;
          const len = Math.hypot(dx, dy) || 1;
          s.facingX = dx / len;
          s.facingY = dy / len;

          const weapon = p.equipped.mainhand?.weaponStyle || 'sword';
          if (weapon === 'staff' || weapon === 'bow') {
            soundFX.playSpell();
            s.projectiles.push({
              x: s.px,
              y: s.py,
              vx: (dx / len) * 9.5,
              vy: (dy / len) * 9.5,
              damage: weapon === 'staff' ? p.derivedStats.matk : p.derivedStats.atk,
              fromPlayer: true,
              color: weapon === 'staff' ? '#38BDF8' : '#FBBF24',
              radius: 0.35,
              life: 1.2,
            });
          } else {
            soundFX.playSlash();
            spawnBurst(s.px + (dx / len) * 1.0, s.py + (dy / len) * 1.0, '#E2E8F0', 5);
            damageNearbyMonsters(s.px + (dx / len) * 0.9, s.py + (dy / len) * 0.9, 2.0, p.derivedStats.atk);
          }
        }
      } else {
        // Basic attack if clicking close OR move to tile
        const inter = p.dungeon.interactables.find((it) => !it.used && Math.hypot(it.x - gx, it.y - gy) < 1.2);
        if (inter && Math.hypot(inter.x - s.px, inter.y - s.py) < 2.5) {
          handleInteractAction(inter);
          return;
        }
        s.targetX = gx;
        s.targetY = gy;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onMouseMove={(e) => handlePointer(e, false)}
      onMouseDown={(e) => handlePointer(e, true)}
      onContextMenu={(e) => {
        e.preventDefault();
        handlePointer(e, true);
      }}
      style={{ imageRendering: 'pixelated' }}
      className="w-full h-full block cursor-crosshair select-none"
    />
  );
};
