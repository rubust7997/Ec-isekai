export type Rarity = 'Common' | 'Magic' | 'Rare' | 'Relic' | 'Artifact';

export type EquipSlot = 'mainhand' | 'offhand' | 'head' | 'chest' | 'boots' | 'ring' | 'amulet';

export type WeaponStyle = 'sword' | 'greatsword' | 'dagger' | 'staff' | 'axe' | 'bow';
export type ArmorTierVisual = 'bare' | 'silk' | 'cloth' | 'leather' | 'valkyrie' | 'chain' | 'plate' | 'mithril' | 'relic';
export type OffhandVisual = 'none' | 'shield' | 'tome' | 'orb';

export type BiomeId = 'slime_caverns' | 'sunken_ruins' | 'crimson_sanctum' | 'frostbound_spire';

export type GuildRank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export type TimeOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export type DistrictId = 'palace' | 'plaza' | 'artisan' | 'slums';

export type BodyType = 'athletic' | 'slender' | 'stout' | 'heroic';
export type HairStyle =
  | 'spiky'
  | 'long'
  | 'twintails'
  | 'ponytail'
  | 'side_ponytail'
  | 'hime_cut'
  | 'braids'
  | 'wavy'
  | 'bob'
  | 'noble'
  | 'wild_mane'
  | 'mohawk';
export type CharacterHeritage = 'human' | 'elf' | 'foxkin';
export type CharacterGender = 'male' | 'female';

export interface HeroAppearance {
  name: string;
  gender?: CharacterGender;
  heritage?: CharacterHeritage;
  bodyType: BodyType;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  cloakColor: string;
  startingOutfit: ArmorTierVisual;
}

export interface SummonedTitle {
  id: string;
  name: string;
  originLore: string;
  bonusStats: Partial<HeroStats>;
  goldBonus: number;
}

export interface InnateTrait {
  id: string;
  name: string;
  description: string;
  effectType: 'mana_sovereign' | 'appraisal' | 'bloodlust' | 'silver_tongue' | 'iron_body';
  statBonus: Partial<HeroStats>;
}

export interface StartingSkillSet {
  id: string;
  name: string;
  archetype: string;
  description: string;
  startingWeapon: WeaponStyle;
  unlockedSkillIds: string[];
}

export interface HeroStats {
  str: number;
  agi: number;
  int: number;
  vit: number;
  luk: number;
}

export interface SkillNode {
  id: string;
  name: string;
  branch: 'Vanguard' | 'Arcana' | 'Shadow';
  tier: 1 | 2 | 3;
  isActive: boolean;
  maxRank: number;
  manaCost: number;
  cooldownMs: number;
  description: string;
  color: string;
  hotkeyHint?: string;
}

export interface ItemStats {
  atk?: number;
  matk?: number;
  def?: number;
  hp?: number;
  mp?: number;
  critChance?: number;
  moveSpeed?: number;
  lifesteal?: number;
  str?: number;
  agi?: number;
  int?: number;
  vit?: number;
  luk?: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  levelReq: number;
  value: number;
  stats: ItemStats;
  weaponStyle?: WeaponStyle;
  armorVisual?: ArmorTierVisual;
  offhandVisual?: OffhandVisual;
  visualTint?: string;
  glowColor?: string;
  lore?: string;
}

export type ConsumableType = 'potion' | 'food' | 'cure' | 'gift' | 'material';

export interface ConsumableItem {
  id: string;
  templateId: string;
  name: string;
  type: ConsumableType;
  rarity: Rarity;
  quantity: number;
  value: number;
  description: string;
  healHp?: number;
  healMp?: number;
  restoreHunger?: number;
  curesIllness?: IllnessId | 'all';
  buffEffect?: {
    id: string;
    name: string;
    atkBonus?: number;
    defBonus?: number;
    critBonus?: number;
    hpRegen?: number;
    xpMultiplier?: number;
    durationTicks: number;
  };
  giftTags?: string[];
}

export interface DungeonArtifact {
  id: string;
  name: string;
  biome: BiomeId;
  powerRank: number;
  prosperityValue: number;
  warScoreValue: number;
  description: string;
  relicEquipment: EquipmentItem;
}

export type IllnessId = 'slime_rot' | 'abyssal_chill' | 'blood_fever' | 'mana_exhaustion';

export interface ActiveIllness {
  id: IllnessId;
  name: string;
  description: string;
  statPenalty: string;
  cureName: string;
}

export interface ActiveBuff {
  id: string;
  name: string;
  atkBonus: number;
  defBonus: number;
  critBonus: number;
  hpRegen: number;
  xpMultiplier: number;
  remainingTicks: number;
}

export interface Faction {
  id: string;
  name: string;
  motto: string;
  color: string;
  secondaryColor: string;
  capitalCityId: string;
  militaryPower: number;
  treasury: number;
  warScore: number;
  status: 'Rising' | 'Dominant' | 'Struggling' | 'Fallen';
  playerRankTitle: string;
  reputation: number;
}

export interface CityBuilding {
  id: string;
  name: string;
  type: 'palace' | 'guild' | 'blacksmith' | 'tavern' | 'apothecary' | 'bathhouse' | 'market' | 'house' | 'shrine' | 'slum_tent' | 'statue';
  district: DistrictId;
  minTier: 1 | 2 | 3;
  x: number;
  y: number;
  width: number;
  height: number;
  interactLabel: string;
  actionType: 'guild' | 'blacksmith' | 'tavern' | 'apothecary' | 'bathhouse' | 'market' | 'house' | 'palace' | 'shrine' | 'gossip';
}

export interface City {
  id: string;
  name: string;
  regionName: string;
  factionId: string;
  prosperity: number; // 0 to 300: 0-99 Tier 1, 100-199 Tier 2, 200+ Tier 3
  tier: 1 | 2 | 3;
  layoutSeed: number;
  biomeNearby: BiomeId;
  mapX: number; // Overworld SVG coord (0-1000)
  mapY: number; // Overworld SVG coord (0-600)
  description: string;
  ruined: boolean;
  population: number;
}

export interface NpcScheduleSlot {
  morning: DistrictId;
  afternoon: DistrictId;
  evening: DistrictId;
  night: DistrictId;
}

export interface GameNpc {
  id: string;
  name: string;
  title: string;
  role: 'guild_master' | 'blacksmith' | 'archmage' | 'rival' | 'guard' | 'merchant' | 'citizen' | 'noble' | 'healer' | 'companion';
  cityId: string; // 'home' means follows player's current capital/city or specific city
  portraitUrl?: string;
  isRomanceable: boolean;
  isRecruitable: boolean;
  affinity: number; // 0 to 100
  romanceStage: 0 | 1 | 2 | 3; // 0 Stranger, 1 Warm, 2 Heart-to-Heart, 3 Bonded
  unlockedEvents: string[];
  likedTags: string[];
  combatArchetype?: 'knight' | 'mage' | 'rogue' | 'priestess';
  supportPerk: string;
  schedule: NpcScheduleSlot;
  appearance: {
    gender?: CharacterGender;
    skinTone: string;
    hairColor: string;
    hairStyle?: HairStyle;
    eyeColor?: string;
    heritage?: CharacterHeritage;
    outfitColor: string;
    accentColor: string;
    weaponStyle: WeaponStyle;
    armorVisual: ArmorTierVisual;
  };
  greetings: Record<TimeOfDay, string>;
  rumors: string[];
}

export interface PartyBanner {
  partyName: string;
  registered: boolean;
  shieldShape: 'heater' | 'kite' | 'crest';
  primaryColor: string;
  secondaryColor: string;
  emblem: 'sword' | 'crown' | 'flame' | 'crescent' | 'wolf';
}

export interface GuildQuest {
  id: string;
  title: string;
  minRank: GuildRank;
  biome: BiomeId;
  targetType: 'kill' | 'boss' | 'artifact' | 'war';
  targetCount: number;
  progress: number;
  rewardGold: number;
  rewardXp: number;
  rewardGuildPoints: number;
  description: string;
  completed: boolean;
  claimed: boolean;
}

export interface HousingState {
  owned: boolean;
  cityId: string | null;
  tier: 1 | 2 | 3 | 4;
  furniture: {
    bedLevel: number; // 0-3
    weaponRackLevel: number; // 0-3
    alchemyTableLevel: number; // 0-3
    hotSpringLevel: number; // 0-2
  };
  stash: EquipmentItem[];
  materialStock: number;
}

export interface TerritoryWarEvent {
  id: string;
  dungeonName: string;
  biome: BiomeId;
  nearCityId: string;
  dayRemaining: number; // Starts at 3.0 days
  attackerFactionId: string;
  defenderFactionId: string;
  controlMeter: number; // -100 (defender) to +100 (attacker), 0 neutral
  bannerPlantedByFactionId: string | null;
  active: boolean;
  winnerFactionId: string | null;
}

export interface MonsterTemplate {
  id: string;
  name: string;
  race: string;
  subrace: string;
  biome: BiomeId;
  tier: 'Minion' | 'Veteran' | 'Elite' | 'Boss';
  baseHp: number;
  baseAtk: number;
  speed: number;
  xpReward: number;
  goldReward: number;
  color: string;
  accentColor: string;
  behavior: 'melee' | 'ranged' | 'charger' | 'splitter' | 'caster';
  inflictsIllness?: IllnessId;
  size: number;
}

export interface DungeonMonster {
  uid: string;
  template: MonsterTemplate;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  affix?: 'Vampiric' | 'Hasted' | 'Molten' | 'Arcane' | 'Armored';
  state: 'idle' | 'chase' | 'attack' | 'cooldown';
  attackTimer: number;
  hitFlash: number;
  factionTag?: string; // For rival faction war squads!
}

export interface DungeonTile {
  x: number;
  y: number;
  type: 'void' | 'floor' | 'wall' | 'corridor' | 'water' | 'lava' | 'control_zone' | 'sanctum';
  explored: boolean;
  roomType?: 'entry' | 'normal' | 'treasure' | 'shrine' | 'trap' | 'boss';
}

export interface DungeonInteractable {
  id: string;
  type: 'crate' | 'barrel' | 'chest' | 'shrine' | 'trap' | 'core' | 'banner_pedestal' | 'lore_tablet' | 'exit_portal';
  x: number;
  y: number;
  hp?: number;
  used: boolean;
  label: string;
  data?: string;
}

export interface GroundLoot {
  id: string;
  x: number;
  y: number;
  kind: 'gold' | 'equipment' | 'consumable' | 'artifact';
  amount?: number;
  equipment?: EquipmentItem;
  consumable?: ConsumableItem;
  artifact?: DungeonArtifact;
  rarity: Rarity;
}

export interface DungeonInstance {
  id: string;
  name: string;
  biome: BiomeId;
  floor: number;
  width: number;
  height: number;
  tiles: DungeonTile[][];
  monsters: DungeonMonster[];
  interactables: DungeonInteractable[];
  loot: GroundLoot[];
  spawnX: number;
  spawnY: number;
  bossDefeated: boolean;
  coreExtracted: boolean;
  isWarDungeon: boolean;
  warEventId?: string;
  controlZoneCenter?: { x: number; y: number };
}

export interface WorldEventLog {
  id: string;
  day: number;
  text: string;
  category: 'war' | 'kingdom' | 'guild' | 'romance' | 'story';
}

export interface CGSceneData {
  id: string;
  title: string;
  npcId: string;
  npcName: string;
  imageUrl?: string;
  fallbackMood: 'hotspring' | 'forge' | 'library' | 'tavern' | 'cottage';
  lines: string[];
  rewardText: string;
}
