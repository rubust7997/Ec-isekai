import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArtifactDecisionModal,
  InventoryModal,
  SkillTreeModal,
} from './components/CharacterPanels';
import {
  CGViewerModal,
  CityServiceModal,
  GuildModal,
  NpcDialogueModal,
  PartyBannerSvg,
} from './components/CityAndGuildPanels';
import { DerivedCombatStats, IsometricCanvas } from './components/IsometricCanvas';
import { InGameMenuModal } from './components/InGameMenuModal';
import { CharacterCreator, TitleScreen } from './components/TitleAndCreator';
import { WorldMapModal } from './components/WorldMapModal';
import {
  ASSETS,
  BIOME_CONFIG,
  GUILD_RANKS,
  INITIAL_CITIES,
  INITIAL_FACTIONS,
  INITIAL_NPCS,
  INNATE_TRAITS,
  SKILL_TREE,
  STORY_CHAPTERS,
  SUMMONED_TITLES,
} from './data/worldData';
import {
  ActiveBuff,
  ActiveIllness,
  BiomeId,
  CGSceneData,
  City,
  CityBuilding,
  ConsumableItem,
  DistrictId,
  DungeonArtifact,
  DungeonInstance,
  EquipmentItem,
  EquipSlot,
  Faction,
  GameNpc,
  GuildQuest,
  GuildRank,
  HeroAppearance,
  HeroStats,
  HousingState,
  InnateTrait,
  PartyBanner,
  StartingSkillSet,
  SummonedTitle,
  TerritoryWarEvent,
  TimeOfDay,
  WorldEventLog,
} from './types/game';
import {
  generateCityLayout,
  generateConsumable,
  generateEquipment,
  generateGuildQuests,
  generateProceduralDungeon,
  nextId,
} from './utils/generators';
import { soundFX } from './utils/sound';

const SAVE_KEY = 'aethelgard_isekai_save_v1';
const TIMES_ORDER: TimeOfDay[] = ['Morning', 'Afternoon', 'Evening', 'Night'];

interface SavedGameState {
  appearance: HeroAppearance;
  titleId: string;
  traitId: string;
  playerFactionId: string;
  currentCityId: string;
  day: number;
  timeIdx: number;
  level: number;
  xp: number;
  gold: number;
  hunger: number;
  hp: number;
  mp: number;
  stats: HeroStats;
  statPoints: number;
  skillPoints: number;
  skillRanks: Record<string, number>;
  hotbarSkillIds: string[];
  equipped: Partial<Record<EquipSlot, EquipmentItem>>;
  inventoryEquip: EquipmentItem[];
  consumables: ConsumableItem[];
  artifacts: DungeonArtifact[];
  illnesses: ActiveIllness[];
  buffs: ActiveBuff[];
  cities: City[];
  factions: Faction[];
  npcs: GameNpc[];
  companions: string[];
  banner: PartyBanner;
  guildPoints: number;
  quests: GuildQuest[];
  housing: HousingState;
  warEvents: TerritoryWarEvent[];
  worldLogs: WorldEventLog[];
  storyChapter: number;
  dungeonsCleared: number;
  artifactsHandled: number;
  warsContested: number;
}

export default function App() {
  const [screen, setScreen] = useState<'title' | 'creator' | 'play'>('title');
  const [hasSave, setHasSave] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  });

  // Core Game State
  const [game, setGame] = useState<SavedGameState | null>(null);
  const [mode, setMode] = useState<'city' | 'dungeon'>('city');
  const [dungeon, setDungeon] = useState<DungeonInstance | null>(null);

  // Modals & Overlays
  const [activeModal, setActiveModal] = useState<
    | null
    | 'menu'
    | 'world_map'
    | 'inventory'
    | 'skills'
    | 'guild'
    | 'story'
    | 'blacksmith'
    | 'market'
    | 'apothecary'
    | 'tavern'
    | 'palace'
    | 'bathhouse'
    | 'house'
    | 'shrine'
  >(null);
  const [talkingNpcId, setTalkingNpcId] = useState<string | null>(null);
  const [pendingArtifact, setPendingArtifact] = useState<DungeonArtifact | null>(null);
  const [activeCg, setActiveCg] = useState<CGSceneData | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const skillTriggerRef = useRef<((skillId: string) => void) | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Persist save to localStorage automatically
  useEffect(() => {
    if (game && screen === 'play') {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(game));
        setHasSave(true);
      } catch {
        // Ignore quota errors
      }
    }
  }, [game, screen]);

  // Keyboard toggle for Handheld Adventurer Slate Menu (Escape / Tab / M)
  useEffect(() => {
    if (screen !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'Escape') {
        if (activeCg) setActiveCg(null);
        else if (talkingNpcId) setTalkingNpcId(null);
        else if (activeModal) setActiveModal(null);
        else setActiveModal('menu');
      } else if (e.key === 'Tab' || (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey)) {
        if (e.key === 'Tab') e.preventDefault();
        if (!talkingNpcId && !pendingArtifact && !activeCg) {
          setActiveModal((cur) => (cur === 'menu' ? null : 'menu'));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, activeModal, talkingNpcId, pendingArtifact, activeCg]);

  const handleLoadGame = () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedGameState;
        setGame(parsed);
        setMode('city');
        setDungeon(null);
        setScreen('play');
      }
    } catch {
      showToast('Could not read saved chronicle.');
    }
  };

  const handleCreateHero = (cfg: {
    appearance: HeroAppearance;
    title: SummonedTitle;
    trait: InnateTrait;
    skillSet: StartingSkillSet;
    startingFactionId: string;
    startingCityId: string;
  }) => {
    const baseStats: HeroStats = {
      str: 8 + (cfg.title.bonusStats.str || 0) + (cfg.trait.statBonus.str || 0),
      agi: 8 + (cfg.title.bonusStats.agi || 0) + (cfg.trait.statBonus.agi || 0),
      int: 8 + (cfg.title.bonusStats.int || 0) + (cfg.trait.statBonus.int || 0),
      vit: 8 + (cfg.title.bonusStats.vit || 0) + (cfg.trait.statBonus.vit || 0),
      luk: 8 + (cfg.title.bonusStats.luk || 0) + (cfg.trait.statBonus.luk || 0),
    };

    const startingWeapon = generateEquipment(1, 5, 'Magic', 'mainhand');
    startingWeapon.weaponStyle = cfg.skillSet.startingWeapon;
    startingWeapon.name =
      cfg.skillSet.startingWeapon === 'staff'
        ? 'Starbound Initiate Staff'
        : cfg.skillSet.startingWeapon === 'dagger'
        ? 'Shadowfang Twinblade'
        : 'Otherworlder Longsword';

    const isMaleHero = (cfg.appearance.gender || 'male') === 'male';
    const outfitLabelMap: Record<string, string> = isMaleHero
      ? {
          silk: 'Prince Open-Silk Vest',
          cloth: 'Arcane Battlemage Coat',
          leather: 'Rogue Open-Collar Leathers',
          valkyrie: 'Gladiator Champion Plate',
          chain: 'Guild Chainmail',
        }
      : {
          silk: 'Silk Dancer Garb',
          cloth: 'Traveller Tunic',
          leather: 'Scout Crop-Leathers',
          valkyrie: 'Valkyrie Bikini-Plate',
          chain: 'Guild Chainmail',
        };

    const startingChest =
      cfg.appearance.startingOutfit !== 'bare'
        ? (() => {
            const c = generateEquipment(1, 0, 'Common', 'chest');
            c.armorVisual = cfg.appearance.startingOutfit;
            c.name = outfitLabelMap[cfg.appearance.startingOutfit] || c.name;
            return c;
          })()
        : undefined;

    const startingBoots =
      cfg.appearance.startingOutfit !== 'bare'
        ? (() => {
            const b = generateEquipment(1, 0, 'Common', 'boots');
            b.armorVisual = cfg.appearance.startingOutfit;
            b.name =
              cfg.appearance.startingOutfit === 'silk'
                ? isMaleHero
                  ? 'Prince Silk Boots'
                  : 'Silk Ribbon Sandals'
                : cfg.appearance.startingOutfit === 'valkyrie'
                ? isMaleHero
                  ? 'Gladiator Greaves'
                  : 'Valkyrie Greaves'
                : 'Delver Greaves';
            return b;
          })()
        : undefined;

    const startingHead =
      cfg.appearance.startingOutfit !== 'bare' && cfg.appearance.startingOutfit !== 'leather'
        ? (() => {
            const h = generateEquipment(1, 0, 'Common', 'head');
            h.armorVisual = cfg.appearance.startingOutfit;
            h.name =
              cfg.appearance.startingOutfit === 'valkyrie'
                ? 'Valkyrie Winged Tiara'
                : cfg.appearance.startingOutfit === 'cloth'
                ? 'Enchantress Pointed Hat'
                : cfg.appearance.startingOutfit === 'silk'
                ? 'Silk Hair Ribbon'
                : 'Vanguard Circlet';
            return h;
          })()
        : undefined;

    const skillRanks: Record<string, number> = {};
    cfg.skillSet.unlockedSkillIds.forEach((id) => {
      skillRanks[id] = 1;
    });

    const initialWar: TerritoryWarEvent = {
      id: nextId('war'),
      dungeonName: 'Borderland Abyss Rift',
      biome: 'slime_caverns',
      nearCityId: 'oakhaven',
      dayRemaining: 3.0,
      attackerFactionId: cfg.startingFactionId,
      defenderFactionId: cfg.startingFactionId === 'crimson_covenant' ? 'aurelia' : 'crimson_covenant',
      controlMeter: 0,
      bannerPlantedByFactionId: null,
      active: true,
      winnerFactionId: null,
    };

    const newState: SavedGameState = {
      appearance: cfg.appearance,
      titleId: cfg.title.id,
      traitId: cfg.trait.id,
      playerFactionId: cfg.startingFactionId,
      currentCityId: cfg.startingCityId,
      day: 1,
      timeIdx: 0,
      level: 1,
      xp: 0,
      gold: 180 + cfg.title.goldBonus,
      hunger: 100,
      hp: 150,
      mp: 90,
      stats: baseStats,
      statPoints: 2,
      skillPoints: 1,
      skillRanks,
      hotbarSkillIds: [...cfg.skillSet.unlockedSkillIds],
      equipped: {
        mainhand: startingWeapon,
        ...(startingHead ? { head: startingHead } : {}),
        ...(startingChest ? { chest: startingChest } : {}),
        ...(startingBoots ? { boots: startingBoots } : {}),
      },
      inventoryEquip: cfg.appearance.startingOutfit === 'bare' ? [generateEquipment(1, 0, 'Common', 'chest')] : [],
      consumables: [
        generateConsumable('hp_potion', 3),
        generateConsumable('hearty_stew', 2),
        generateConsumable('charcoal_draught', 1),
        generateConsumable('gift_bouquet', 1),
      ],
      artifacts: [],
      illnesses: [],
      buffs: [],
      cities: INITIAL_CITIES.map((c) => ({ ...c })),
      factions: INITIAL_FACTIONS.map((f) => ({ ...f })),
      npcs: INITIAL_NPCS.map((n) => ({ ...n })),
      companions: [],
      banner: {
        partyName: `${cfg.appearance.name.split(' ')[0]}'s Vanguard`,
        registered: false,
        shieldShape: 'heater',
        primaryColor: INITIAL_FACTIONS.find((f) => f.id === cfg.startingFactionId)?.color || '#D4A34B',
        secondaryColor: '#0B0D13',
        emblem: 'sword',
      },
      guildPoints: 0,
      quests: generateGuildQuests('F'),
      housing: {
        owned: false,
        cityId: null,
        tier: 1,
        furniture: { bedLevel: 0, weaponRackLevel: 0, alchemyTableLevel: 0, hotSpringLevel: 0 },
        stash: [],
        materialStock: 0,
      },
      warEvents: [initialWar],
      worldLogs: [
        {
          id: nextId('log'),
          day: 1,
          text: `${cfg.appearance.name} was summoned as "${cfg.title.name}" and pledged to ${
            INITIAL_FACTIONS.find((f) => f.id === cfg.startingFactionId)?.name
          }.`,
          category: 'story',
        },
        {
          id: nextId('log'),
          day: 1,
          text: `A 3-Day Territory War erupted over ${initialWar.dungeonName}!`,
          category: 'war',
        },
      ],
      storyChapter: 1,
      dungeonsCleared: 0,
      artifactsHandled: 0,
      warsContested: 0,
    };

    setGame(newState);
    setMode('city');
    setDungeon(null);
    setScreen('play');
    showToast(`Welcome to ${INITIAL_CITIES.find((c) => c.id === cfg.startingCityId)?.name}! Walk with WASD or click buildings/NPCs.`);
  };

  // Derived Guild Rank
  const guildRank: GuildRank = useMemo(() => {
    if (!game) return 'F';
    let r: GuildRank = 'F';
    for (const entry of GUILD_RANKS) {
      if (game.guildPoints >= entry.minPoints) r = entry.rank;
    }
    return r;
  }, [game?.guildPoints]);

  const currentCity = useMemo(
    () => game?.cities.find((c) => c.id === game.currentCityId) || INITIAL_CITIES[0],
    [game?.cities, game?.currentCityId]
  );

  const playerFaction = useMemo(
    () => game?.factions.find((f) => f.id === game.playerFactionId) || INITIAL_FACTIONS[0],
    [game?.factions, game?.playerFactionId]
  );

  const innateTrait = useMemo(
    () => INNATE_TRAITS.find((t) => t.id === game?.traitId) || INNATE_TRAITS[0],
    [game?.traitId]
  );

  const summonedTitle = useMemo(
    () => SUMMONED_TITLES.find((t) => t.id === game?.titleId) || SUMMONED_TITLES[0],
    [game?.titleId]
  );

  // Derived Combat Stats (incorporating equipment, skill passives, housing rack, food buffs, hunger, illnesses)
  const derivedStats: DerivedCombatStats = useMemo(() => {
    if (!game) {
      return { maxHp: 150, maxMp: 90, atk: 18, matk: 16, def: 8, critChance: 0.1, moveSpeed: 4.5, lifesteal: 0 };
    }
    let eqAtk = 0;
    let eqMatk = 0;
    let eqDef = 0;
    let eqHp = 0;
    let eqMp = 0;
    let eqCrit = 0;
    let eqSpeed = 0;
    let eqLifesteal = 0;

    Object.values(game.equipped).forEach((item) => {
      if (!item) return;
      eqAtk += item.stats.atk || 0;
      eqMatk += item.stats.matk || 0;
      eqDef += item.stats.def || 0;
      eqHp += item.stats.hp || 0;
      eqMp += item.stats.mp || 0;
      eqCrit += item.stats.critChance || 0;
      eqSpeed += item.stats.moveSpeed || 0;
      eqLifesteal += item.stats.lifesteal || 0;
    });

    const ironRank = game.skillRanks['iron_fortitude'] || 0;
    const leyRank = game.skillRanks['leyline_mastery'] || 0;
    const keenRank = game.skillRanks['keen_instincts'] || 0;

    let buffAtk = 0;
    let buffDef = 0;
    let buffCrit = 0;
    game.buffs.forEach((b) => {
      buffAtk += b.atkBonus;
      buffDef += b.defBonus;
      buffCrit += b.critBonus;
    });

    const rackBonus = game.housing.owned ? game.housing.furniture.weaponRackLevel * 5 : 0;
    const starvPenalty = game.hunger < 20 ? 0.85 : 1;

    let maxHp =
      95 +
      game.level * 16 +
      game.stats.vit * 6 +
      eqHp +
      ironRank * 18 +
      (innateTrait.effectType === 'iron_body' ? 45 : 0);
    let maxMp =
      50 +
      game.level * 8 +
      game.stats.int * 4 +
      eqMp +
      leyRank * 15 +
      (innateTrait.effectType === 'mana_sovereign' ? 30 : 0);

    let atk = Math.round((10 + game.stats.str * 1.6 + eqAtk + rackBonus + buffAtk) * starvPenalty);
    let matk = Math.round((10 + game.stats.int * 1.7 + eqMatk + buffAtk) * starvPenalty);
    let def = Math.round(4 + game.stats.vit * 0.7 + eqDef + ironRank * 3 + rackBonus + buffDef);
    let critChance = Math.min(
      0.65,
      0.06 + game.stats.agi * 0.005 + game.stats.luk * 0.004 + eqCrit + keenRank * 0.04 + buffCrit + (innateTrait.effectType === 'bloodlust' ? 0.1 : 0)
    );
    let moveSpeed = 4.4 + game.stats.agi * 0.04 + eqSpeed + keenRank * 0.22;
    const lifesteal = eqLifesteal + (innateTrait.effectType === 'bloodlust' ? 0.06 : 0);

    // Apply active illness penalties
    for (const ill of game.illnesses) {
      if (ill.id === 'slime_rot') def = Math.round(def * 0.85);
      if (ill.id === 'abyssal_chill') {
        atk = Math.round(atk * 0.85);
        moveSpeed *= 0.85;
      }
      if (ill.id === 'blood_fever') maxHp = Math.round(maxHp * 0.82);
      if (ill.id === 'mana_exhaustion') {
        matk = Math.round(matk * 0.75);
        maxMp = Math.round(maxMp * 0.75);
      }
    }

    return { maxHp, maxMp, atk, matk, def, critChance, moveSpeed, lifesteal };
  }, [game, innateTrait]);

  // City Layout & Scheduled NPCs
  const cityLayout = useMemo(() => {
    const ownsHere = Boolean(game?.housing.owned && game?.housing.cityId === currentCity.id);
    return generateCityLayout(currentCity, ownsHere);
  }, [currentCity, game?.housing.owned, game?.housing.cityId]);

  const timeOfDay: TimeOfDay = game ? TIMES_ORDER[game.timeIdx % 4] : 'Morning';

  const cityNpcs = useMemo(() => {
    if (!game) return [];
    const slotKey = timeOfDay.toLowerCase() as keyof GameNpc['schedule'];
    const districtAnchors: Record<DistrictId, { x: number; y: number }> = {
      palace: { x: 16, y: 7 },
      plaza: { x: 15, y: 14 },
      artisan: { x: 11, y: 23 },
      slums: { x: 25, y: 23 },
    };

    const storyInCity = game.npcs.filter(
      (n) => n.cityId === currentCity.id || (currentCity.id === playerFaction.capitalCityId && n.isRomanceable && n.id !== 'vespera')
    );
    const combined = [...storyInCity, ...cityLayout.localNpcs];

    return combined.map((npc, idx) => {
      const dist = npc.schedule[slotKey];
      const anchor = districtAnchors[dist];
      const offsetAngle = (idx * 1.7) % (Math.PI * 2);
      const radius = 1.6 + (idx % 3) * 0.9;
      return {
        npc,
        x: Math.max(3, Math.min(30, anchor.x + Math.cos(offsetAngle) * radius)),
        y: Math.max(3, Math.min(30, anchor.y + Math.sin(offsetAngle) * radius)),
      };
    });
  }, [game?.npcs, currentCity.id, playerFaction.capitalCityId, timeOfDay, cityLayout]);

  // Blacksmith dynamic shop stock
  const shopGear = useMemo(() => {
    const tier = currentCity.tier;
    return [
      generateEquipment(Math.max(1, (game?.level || 1) + tier - 1), tier * 6, tier >= 3 ? 'Rare' : 'Magic', 'mainhand'),
      generateEquipment(Math.max(1, (game?.level || 1) + tier - 1), tier * 5, tier >= 2 ? 'Magic' : 'Common', 'chest'),
      generateEquipment(Math.max(1, (game?.level || 1) + tier - 1), tier * 5, 'Magic', 'offhand'),
      generateEquipment(Math.max(1, (game?.level || 1) + tier - 1), tier * 5, 'Magic', 'head'),
      generateEquipment(Math.max(1, (game?.level || 1) + tier - 1), tier * 5, 'Magic', 'boots'),
    ];
  }, [currentCity.id, currentCity.tier, game?.day]);

  // Advance World Time, Hunger, Territory War Resolution & Dynamic Kingdom Rise/Fall
  const advanceWorldTime = useCallback(
    (steps = 1) => {
      setGame((prev) => {
        if (!prev) return prev;
        let timeIdx = prev.timeIdx + steps;
        let day = prev.day;
        let dayPassed = false;
        while (timeIdx >= 4) {
          timeIdx -= 4;
          day += 1;
          dayPassed = true;
        }

        const hungerDecay = innateTrait.effectType === 'iron_body' ? 7 * steps : 11 * steps;
        const hunger = Math.max(0, prev.hunger - hungerDecay);
        const logs = [...prev.worldLogs];
        let cities = prev.cities.map((c) => ({ ...c }));
        let factions = prev.factions.map((f) => ({ ...f }));
        let warEvents = prev.warEvents.map((w) => ({ ...w }));
        let housing = { ...prev.housing };

        if (dayPassed) {
          // Tick active 3-Day Territory Wars!
          for (const war of warEvents) {
            if (!war.active) continue;
            war.dayRemaining = Math.max(0, Number((war.dayRemaining - 1).toFixed(1)));
            // Rival AI pressure
            war.controlMeter = Math.max(-100, Math.min(100, war.controlMeter + (Math.random() < 0.5 ? -8 : 5)));

            if (war.dayRemaining <= 0) {
              war.active = false;
              const winnerId = war.controlMeter >= 0 ? war.attackerFactionId : war.defenderFactionId;
              war.winnerFactionId = winnerId;
              const winFac = factions.find((f) => f.id === winnerId);
              const targetCity = cities.find((c) => c.id === war.nearCityId);

              if (winFac && targetCity) {
                winFac.warScore += 80;
                winFac.treasury += 500;
                winFac.status = 'Dominant';
                if (targetCity.factionId !== winnerId) {
                  targetCity.factionId = winnerId;
                  targetCity.prosperity = Math.max(25, targetCity.prosperity - 20);
                  if (targetCity.prosperity < 35) targetCity.ruined = true;
                } else {
                  targetCity.prosperity = Math.min(300, targetCity.prosperity + 25);
                  targetCity.ruined = false;
                }
                targetCity.tier = targetCity.prosperity >= 200 ? 3 : targetCity.prosperity >= 100 ? 2 : 1;

                if (winnerId === prev.playerFactionId && housing.owned) {
                  housing.materialStock += 25;
                }

                logs.unshift({
                  id: nextId('log'),
                  day,
                  text: `${winFac.name} won the 3-Day War for ${war.dungeonName}, securing delving rights over ${targetCity.name}!`,
                  category: 'war',
                });
              }
            }
          }

          // Spawn a new 3-day Territory War if none active
          if (!warEvents.some((w) => w.active)) {
            const biomes: BiomeId[] = ['slime_caverns', 'sunken_ruins', 'crimson_sanctum', 'frostbound_spire'];
            const pickBiome = biomes[day % biomes.length];
            const nearCity = cities[day % cities.length];
            const rivalFac = factions.find((f) => f.id !== prev.playerFactionId) || factions[0];
            const newWar: TerritoryWarEvent = {
              id: nextId('war'),
              dungeonName: `${nearCity.regionName} Rift`,
              biome: pickBiome,
              nearCityId: nearCity.id,
              dayRemaining: 3.0,
              attackerFactionId: prev.playerFactionId,
              defenderFactionId: rivalFac.id,
              controlMeter: 0,
              bannerPlantedByFactionId: null,
              active: true,
              winnerFactionId: null,
            };
            warEvents = [newWar, ...warEvents.slice(0, 4)];
            logs.unshift({
              id: nextId('log'),
              day,
              text: `War Horns Sound! A new 3-Day Territory War erupted over ${newWar.dungeonName}.`,
              category: 'war',
            });
          }

          // Dynamic Kingdom Rise / Fall check
          factions.forEach((f) => {
            const ownedCount = cities.filter((c) => c.factionId === f.id && !c.ruined).length;
            f.status = ownedCount === 0 ? 'Fallen' : f.warScore >= 180 ? 'Dominant' : f.warScore >= 110 ? 'Rising' : 'Struggling';
          });
        }

        return {
          ...prev,
          day,
          timeIdx,
          hunger,
          cities,
          factions,
          warEvents,
          housing,
          worldLogs: logs.slice(0, 30),
        };
      });
    },
    [innateTrait.effectType]
  );

  // Enter Procedural Dungeon
  const handleEnterDungeon = (biome: BiomeId, floor: number, warEvent?: TerritoryWarEvent) => {
    if (!game) return;
    const dng = generateProceduralDungeon(biome, floor, game.level, warEvent, game.playerFactionId);
    setDungeon(dng);
    setMode('dungeon');
    setActiveModal(null);
    showToast(`Entered ${dng.name}. Left-click or [F] to attack, [1-4] for Skills, [E] to loot/extract.`);
  };

  // Progression & Rewards
  const handleGainRewards = useCallback((rawXp: number, goldGain: number) => {
    setGame((prev) => {
      if (!prev) return prev;
      let xpBonus = 1;
      prev.buffs.forEach((b) => {
        if (b.xpMultiplier > 1) xpBonus *= b.xpMultiplier;
      });
      let xp = prev.xp + Math.round(rawXp * xpBonus);
      let level = prev.level;
      let statPoints = prev.statPoints;
      let skillPoints = prev.skillPoints;
      let leveled = false;

      while (xp >= level * 100) {
        xp -= level * 100;
        level += 1;
        statPoints += 3;
        skillPoints += 1;
        leveled = true;
      }

      if (leveled) {
        soundFX.playLevelUp();
      }

      return {
        ...prev,
        xp,
        level,
        statPoints,
        skillPoints,
        gold: prev.gold + goldGain,
      };
    });
  }, []);

  const handleQuestProgress = useCallback((type: 'kill' | 'boss' | 'artifact' | 'war', _biome: string) => {
    setGame((prev) => {
      if (!prev) return prev;
      const quests = prev.quests.map((q) => {
        if (q.completed || q.targetType !== type) return q;
        const progress = q.progress + 1;
        return { ...q, progress, completed: progress >= q.targetCount };
      });
      return { ...prev, quests };
    });
  }, []);

  // Artifact Decision: Keep vs Donate
  const handleKeepArtifact = () => {
    if (!pendingArtifact || !game) return;
    setGame((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        inventoryEquip: [pendingArtifact.relicEquipment, ...prev.inventoryEquip],
        artifactsHandled: prev.artifactsHandled + 1,
        dungeonsCleared: prev.dungeonsCleared + 1,
      };
    });
    showToast(`Claimed ${pendingArtifact.name} into your pack!`);
    setPendingArtifact(null);
  };

  const handleDonateArtifact = (artifactOverride?: DungeonArtifact) => {
    const art = artifactOverride || pendingArtifact;
    if (!art || !game) return;
    setGame((prev) => {
      if (!prev) return prev;
      const cities = prev.cities.map((c) => {
        if (c.id !== prev.currentCityId) return c;
        const prosperity = Math.min(300, c.prosperity + art.prosperityValue);
        const tier: 1 | 2 | 3 = prosperity >= 200 ? 3 : prosperity >= 100 ? 2 : 1;
        return { ...c, prosperity, tier, ruined: false, population: c.population + 650 };
      });
      const factions = prev.factions.map((f) =>
        f.id === prev.playerFactionId ? { ...f, warScore: f.warScore + art.warScoreValue, reputation: f.reputation + 20 } : f
      );
      const npcs = prev.npcs.map((n) => (n.cityId === prev.currentCityId ? { ...n, affinity: Math.min(100, n.affinity + 6) } : n));
      const updatedCity = cities.find((c) => c.id === prev.currentCityId);

      return {
        ...prev,
        gold: prev.gold + 450,
        guildPoints: prev.guildPoints + 85,
        cities,
        factions,
        npcs,
        artifacts: artifactOverride ? prev.artifacts.filter((a) => a.id !== art.id) : prev.artifacts,
        artifactsHandled: prev.artifactsHandled + 1,
        dungeonsCleared: artifactOverride ? prev.dungeonsCleared : prev.dungeonsCleared + 1,
        worldLogs: [
          {
            id: nextId('log'),
            day: prev.day,
            text: `Donated ${art.name} to ${updatedCity?.name}, raising it to Tier ${updatedCity?.tier}!`,
            category: 'kingdom' as const,
          },
          ...prev.worldLogs,
        ].slice(0, 30),
      };
    });
    showToast(`Donated ${art.name}! City Prosperity & Faction War Score surged!`);
    setPendingArtifact(null);
  };

  // Romance CG Scene Trigger
  const handleTriggerRomanceEvent = (npc: GameNpc, stage: 1 | 2 | 3) => {
    if (!game) return;
    let scene: CGSceneData;
    if (stage === 2) {
      scene = {
        id: `${npc.id}_heart_2`,
        title: `Lanterns Over Cedar Steam`,
        npcId: npc.id,
        npcName: npc.name,
        imageUrl: ASSETS.hotSpringCg,
        fallbackMood: 'hotspring',
        lines: [
          `Warm mineral steam rises beneath drifting cherry blossoms as ${npc.name} leans against the cedar rim.`,
          `"When you first arrived in this world, I wondered if you would vanish like a passing storm. Instead, you rebuilt our home."`,
          `${npc.name} moves closer in the lantern glow, smiling softly. "Promise you will return safely from every sanctum—I will always wait for you here."`,
        ],
        rewardText: `${npc.name} Affinity +12 & Combat Support Synergy Unlocked!`,
      };
    } else if (stage === 1) {
      scene = {
        id: `${npc.id}_heart_1`,
        title: `Quiet Confessions After Dusk`,
        npcId: npc.id,
        npcName: npc.name,
        imageUrl: npc.portraitUrl,
        fallbackMood: 'tavern',
        lines: [
          `Away from the bustling plaza, ${npc.name} shares a rare moment of candor.`,
          `"Watching you carry our banner into the depths inspires everyone in ${currentCity.name}. Take this charm for luck on your next delve."`,
        ],
        rewardText: `${npc.name} Affinity +10 & Received Honey Tart Gift!`,
      };
    } else {
      scene = {
        id: `${npc.id}_heart_3`,
        title: `Hearthlight at Your Residence`,
        npcId: npc.id,
        npcName: npc.name,
        imageUrl: ASSETS.hotSpringCg,
        fallbackMood: 'cottage',
        lines: [
          `Firelight dances across your upgraded residence as ${npc.name} pours warm spiced cider beside the hearth.`,
          `"No palace hall compares to a quiet night right here with you. Wherever your destiny leads across Aethelgard, my heart marches beside yours."`,
        ],
        rewardText: `Bonded Rank Achieved with ${npc.name}! (+15 Affinity & Full Recovery)`,
      };
    }

    setGame((prev) => {
      if (!prev) return prev;
      const npcs = prev.npcs.map((n) =>
        n.id === npc.id
          ? {
              ...n,
              affinity: Math.min(100, n.affinity + (stage === 3 ? 15 : 10)),
              romanceStage: Math.max(n.romanceStage, stage) as 0 | 1 | 2 | 3,
              unlockedEvents: [...n.unlockedEvents, `heart_${stage}`],
            }
          : n
      );
      return { ...prev, npcs };
    });
    setTalkingNpcId(null);
    setActiveCg(scene);
  };

  // Quick Potion Q
  const handleUseQuickPotion = useCallback(() => {
    setGame((prev) => {
      if (!prev) return prev;
      const pot = prev.consumables.find((c) => c.type === 'potion' && c.quantity > 0);
      if (!pot) {
        showToast('No healing potions left!');
        return prev;
      }
      soundFX.playSpell();
      const newHp = Math.min(derivedStats.maxHp, prev.hp + (pot.healHp || 85));
      const newMp = Math.min(derivedStats.maxMp, prev.mp + (pot.healMp || 0));
      const consumables = prev.consumables
        .map((c) => (c.id === pot.id ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0);
      return { ...prev, hp: newHp, mp: newMp, consumables };
    });
  }, [derivedStats.maxHp, derivedStats.maxMp, showToast]);

  // Active Skills on Hotbar
  const activeSkills = useMemo(() => {
    if (!game) return [];
    return game.hotbarSkillIds
      .map((id) => SKILL_TREE.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [game?.hotbarSkillIds]);

  // Render Screens
  if (screen === 'title') {
    return (
      <TitleScreen
        hasSave={hasSave}
        muted={muted}
        onToggleMute={() => {
          const nextMuted = !muted;
          soundFX.muted = nextMuted;
          if (nextMuted) soundFX.stopTitleMusic(true);
          setMuted(nextMuted);
        }}
        onClearSave={() => {
          try {
            localStorage.removeItem(SAVE_KEY);
          } catch {
            // Ignore storage errors
          }
          setHasSave(false);
          setGame(null);
        }}
        onNewGame={() => setScreen('creator')}
        onContinue={handleLoadGame}
      />
    );
  }

  if (screen === 'creator' || !game) {
    return (
      <CharacterCreator
        onConfirm={handleCreateHero}
        onCancel={() => setScreen('title')}
      />
    );
  }

  const talkingNpc = game.npcs.find((n) => n.id === talkingNpcId) || cityNpcs.find((c) => c.npc.id === talkingNpcId)?.npc || null;
  const activeCompanions = game.npcs.filter((n) => game.companions.includes(n.id));
  const activeWar = game.warEvents.find((w) => w.active);
  const currentStory = STORY_CHAPTERS.find((s) => s.chapter === game.storyChapter) || STORY_CHAPTERS[STORY_CHAPTERS.length - 1];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090B10] text-[#EAE6DF] flex flex-col">
      {/* Top 3-Zone Bar */}
      <header className="h-14 px-4 bg-[#10141F] border-b border-[#242B3D] flex items-center justify-between gap-4 shrink-0 z-20">
        {/* Zone 1: Brand / Party Seal */}
        <div className="flex items-center gap-3 min-w-0">
          <PartyBannerSvg banner={game.banner} size={28} />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-[#F5EFE6] truncate">
              {game.appearance.name} · Lv {game.level}
            </div>
            <div className="text-[11px] text-[#D4A34B] truncate">
              Rank {guildRank} · {summonedTitle.name}
            </div>
          </div>
        </div>

        {/* Zone 2: World Context */}
        <div className="hidden md:flex items-center gap-4 text-xs text-[#C6C2BA] whitespace-nowrap">
          <span>
            {mode === 'dungeon' && dungeon ? dungeon.name : `${currentCity.name} (Tier ${currentCity.tier})`}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            Day {game.day} ({timeOfDay})
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num text-[#D4A34B] font-semibold">{game.gold}g</span>
          {activeWar && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#F87171] font-mono-num">
                War: {activeWar.dayRemaining.toFixed(1)}d
              </span>
            </>
          )}
        </div>

        {/* Zone 3: Navigation & Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setActiveModal('menu')}
            className="px-3 py-1.5 text-xs font-semibold bg-[#1E273B] hover:bg-[#2A3754] border border-[#D4A34B]/60 text-[#F5EFE6] rounded-md cursor-pointer whitespace-nowrap"
          >
            Menu [Esc]
          </button>
          <button
            onClick={() => setActiveModal('inventory')}
            className="px-3 py-1.5 text-xs font-medium bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-md cursor-pointer whitespace-nowrap"
          >
            Pack
          </button>
          <button
            onClick={() => setActiveModal('skills')}
            className="px-3 py-1.5 text-xs font-medium bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-md cursor-pointer whitespace-nowrap"
          >
            Skills {game.statPoints + game.skillPoints > 0 ? `(${game.statPoints + game.skillPoints})` : ''}
          </button>
          <button
            onClick={() => setActiveModal('guild')}
            className="px-3 py-1.5 text-xs font-medium bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-md cursor-pointer whitespace-nowrap"
          >
            Guild
          </button>
          <button
            onClick={() => setActiveModal('story')}
            className="hidden sm:inline-block px-3 py-1.5 text-xs font-medium bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-md cursor-pointer whitespace-nowrap"
          >
            Story
          </button>
          <button
            onClick={() => {
              soundFX.muted = !muted;
              setMuted(!muted);
            }}
            className="px-2.5 py-1.5 text-xs bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-md cursor-pointer"
          >
            {muted ? 'Unmute' : 'Sound'}
          </button>
          <button
            onClick={() => setActiveModal('world_map')}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] rounded-md cursor-pointer whitespace-nowrap"
          >
            World Map
          </button>
        </div>
      </header>

      {/* Main Isometric Viewport */}
      <main className="relative flex-1 min-h-0">
        <IsometricCanvas
          mode={mode}
          city={currentCity}
          cityLayout={cityLayout}
          cityNpcs={cityNpcs}
          dungeon={dungeon}
          appearance={game.appearance}
          equipped={game.equipped}
          derivedStats={derivedStats}
          heroStats={game.stats}
          innateTrait={innateTrait}
          skillRanks={game.skillRanks}
          activeSkills={activeSkills}
          hp={game.hp}
          mp={game.mp}
          timeOfDay={timeOfDay}
          companions={activeCompanions}
          playerFactionColor={playerFaction.color}
          playerFactionId={game.playerFactionId}
          onUpdateVitals={(hp, mp) => setGame((prev) => (prev ? { ...prev, hp, mp } : prev))}
          onGainRewards={handleGainRewards}
          onPickupEquipment={(eq) => {
            setGame((prev) => (prev ? { ...prev, inventoryEquip: [eq, ...prev.inventoryEquip] } : prev));
          }}
          onPickupConsumable={(cons) => {
            setGame((prev) => {
              if (!prev) return prev;
              const existing = prev.consumables.find((c) => c.templateId === cons.templateId);
              const consumables = existing
                ? prev.consumables.map((c) => (c.templateId === cons.templateId ? { ...c, quantity: c.quantity + cons.quantity } : c))
                : [...prev.consumables, cons];
              return { ...prev, consumables };
            });
          }}
          onExtractArtifact={(art) => setPendingArtifact(art)}
          onPlantWarBanner={() => {
            setGame((prev) => {
              if (!prev) return prev;
              const warEvents = prev.warEvents.map((w) =>
                w.active ? { ...w, controlMeter: Math.min(100, w.controlMeter + 45), bannerPlantedByFactionId: prev.playerFactionId } : w
              );
              return { ...prev, warEvents, warsContested: prev.warsContested + 1 };
            });
            showToast('Faction War Banner planted at the Sanctum Core! (+45% War Control)');
          }}
          onWarControlTick={(delta) => {
            setGame((prev) => {
              if (!prev) return prev;
              const warEvents = prev.warEvents.map((w) =>
                w.active ? { ...w, controlMeter: Math.min(100, w.controlMeter + delta) } : w
              );
              return { ...prev, warEvents };
            });
          }}
          onInflictIllness={(ill) => {
            setGame((prev) => {
              if (!prev || prev.illnesses.some((i) => i.id === ill.id)) return prev;
              showToast(`Contracted ${ill.name}! (${ill.statPenalty}) — Cure with ${ill.cureName}.`);
              return { ...prev, illnesses: [...prev.illnesses, ill] };
            });
          }}
          onQuestProgress={handleQuestProgress}
          onInteractBuilding={(b: CityBuilding) => {
            if (b.actionType === 'guild') setActiveModal('guild');
            else if (b.actionType === 'gossip') showToast(b.interactLabel);
            else setActiveModal(b.actionType);
          }}
          onTalkNpc={(npc) => {
            setGame((prev) => {
              if (!prev || prev.npcs.some((n) => n.id === npc.id)) return prev;
              return { ...prev, npcs: [...prev.npcs, npc] };
            });
            setTalkingNpcId(npc.id);
          }}
          onExitDungeon={() => {
            setMode('city');
            setDungeon(null);
            advanceWorldTime(1);
            showToast(`Returned safely to ${currentCity.name}. Time advanced to next phase.`);
          }}
          onPlayerDefeated={() => {
            setMode('city');
            setDungeon(null);
            setGame((prev) => (prev ? { ...prev, hp: Math.round(derivedStats.maxHp * 0.6), mp: derivedStats.maxMp } : prev));
            advanceWorldTime(1);
            showToast('You collapsed in the depths and were rescued back to the city Apothecary!');
          }}
          onUseQuickPotion={handleUseQuickPotion}
          onBannerToast={showToast}
          skillTriggerRef={skillTriggerRef}
        />

        {/* Top-Left District / Controls Strip */}
        <div className="absolute top-3 left-3 pointer-events-none space-y-1.5">
          <div className="bg-[#0B0D13]/85 border border-[#252C3D] rounded-lg px-3 py-2 text-xs text-[#C6C2BA] max-w-xs">
            {mode === 'city' ? (
              <div>
                <div className="font-semibold text-[#EAE6DF]">{currentCity.name} · {currentCity.tier === 3 ? 'Grand Capital' : currentCity.tier === 2 ? 'Thriving Town' : 'Struggling Outpost'}</div>
                <div className="text-[11px] text-[#9CA3AF]">WASD / Click to walk · Click or [E] on any NPC or Building</div>
              </div>
            ) : (
              <div>
                <div className="font-semibold text-[#F59E0B]">{dungeon?.name}</div>
                <div className="text-[11px] text-[#9CA3AF]">Left-Click/F Attack · [1-4] Skills · [Space] Dash · [E] Loot/Core</div>
              </div>
            )}
          </div>
          {game.illnesses.length > 0 && (
            <div className="bg-[#3B0D16]/90 border border-[#C93B4A] rounded-lg px-3 py-1.5 text-xs text-[#FECDD3]">
              Illness: {game.illnesses.map((i) => i.name).join(', ')}
            </div>
          )}
        </div>

        {/* Toast Banner */}
        {toast && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 bg-[#141824]/95 border border-[#D4A34B] text-[#F5EFE6] px-5 py-2.5 rounded-lg text-xs font-medium shadow-xl max-w-lg text-center">
            {toast}
          </div>
        )}
      </main>

      {/* Bottom Action & Vitals HUD */}
      <footer className="h-16 px-4 bg-[#10141F] border-t border-[#242B3D] flex items-center justify-between gap-4 shrink-0 z-20">
        {/* Vitals */}
        <div className="flex items-center gap-4">
          <div className="w-36">
            <div className="flex justify-between text-[11px] font-mono-num mb-1">
              <span className="text-[#F87171]">HP</span>
              <span>{Math.round(game.hp)} / {derivedStats.maxHp}</span>
            </div>
            <div className="h-2 bg-[#0B0D13] rounded-full overflow-hidden border border-[#262E40]">
              <div className="h-full bg-[#C93B4A] transition-all" style={{ width: `${Math.min(100, (game.hp / derivedStats.maxHp) * 100)}%` }} />
            </div>
          </div>

          <div className="w-32 hidden sm:block">
            <div className="flex justify-between text-[11px] font-mono-num mb-1">
              <span className="text-[#60A5FA]">MP</span>
              <span>{Math.round(game.mp)} / {derivedStats.maxMp}</span>
            </div>
            <div className="h-2 bg-[#0B0D13] rounded-full overflow-hidden border border-[#262E40]">
              <div className="h-full bg-[#3B82F6] transition-all" style={{ width: `${Math.min(100, (game.mp / derivedStats.maxMp) * 100)}%` }} />
            </div>
          </div>

          <div className="hidden lg:block text-xs text-[#9CA3AF] font-mono-num">
            Hunger <span className={game.hunger < 25 ? 'text-[#EF4444]' : 'text-[#2FA877]'}>{Math.round(game.hunger)}%</span>
          </div>
        </div>

        {/* Center Skill Hotbar */}
        <div className="flex items-center gap-2">
          {activeSkills.slice(0, 4).map((sk, idx) => (
            <button
              key={sk.id}
              onClick={() => skillTriggerRef.current?.(sk.id)}
              title={`${sk.name} (${sk.manaCost} MP)`}
              className="px-3 py-1.5 bg-[#181D2B] hover:bg-[#232A3E] border border-[#2F3952] rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span className="font-mono-num text-[#D4A34B] font-bold">{idx + 1}</span>
              <span className="hidden sm:inline truncate max-w-24">{sk.name}</span>
            </button>
          ))}
          <button
            onClick={handleUseQuickPotion}
            className="px-3 py-1.5 bg-[#2A151B] hover:bg-[#3D1D26] border border-[#C93B4A]/50 rounded-lg text-xs cursor-pointer"
          >
            <span className="font-mono-num text-[#FDA4AF] font-bold">Q</span> <span className="hidden sm:inline">Potion</span>
          </button>
        </div>

        {/* Right Primary Mode Action */}
        <div className="flex items-center gap-2 shrink-0">
          {mode === 'city' ? (
            <>
              <button
                onClick={() => advanceWorldTime(1)}
                className="hidden sm:inline-block px-3 py-2 text-xs bg-[#181D2B] hover:bg-[#232A3E] border border-[#2B3345] rounded-lg cursor-pointer"
              >
                Pass Time
              </button>
              <button
                onClick={() => handleEnterDungeon(currentCity.biomeNearby, Math.max(1, Math.floor((game.level + 1) / 2)))}
                className="px-4 py-2 bg-[#C93B4A] hover:bg-[#DC4B5A] text-white font-semibold text-xs rounded-lg cursor-pointer whitespace-nowrap"
              >
                Delve {BIOME_CONFIG[currentCity.biomeNearby].name.split(' ')[0]}
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                setMode('city');
                setDungeon(null);
                advanceWorldTime(1);
              }}
              className="px-4 py-2 bg-[#222938] hover:bg-[#D4A34B] hover:text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer whitespace-nowrap"
            >
              Recall to City
            </button>
          )}
        </div>
      </footer>

      {/* Modals */}
      {activeModal === 'menu' && (
        <InGameMenuModal
          appearance={game.appearance}
          equipped={game.equipped}
          inventoryEquip={game.inventoryEquip}
          consumables={game.consumables}
          derived={derivedStats}
          stats={game.stats}
          statPoints={game.statPoints}
          skillPoints={game.skillPoints}
          level={game.level}
          xp={game.xp}
          hp={game.hp}
          mp={game.mp}
          hunger={game.hunger}
          gold={game.gold}
          day={game.day}
          timeOfDay={timeOfDay}
          cityName={currentCity.name}
          guildRank={guildRank}
          banner={game.banner}
          faction={playerFaction}
          title={summonedTitle}
          trait={innateTrait}
          npcs={game.npcs}
          companions={game.companions}
          illnesses={game.illnesses}
          buffs={game.buffs}
          quests={game.quests}
          storyChapter={game.storyChapter}
          dungeonsCleared={game.dungeonsCleared}
          artifactsHandled={game.artifactsHandled}
          warsContested={game.warsContested}
          worldLogs={game.worldLogs}
          muted={muted}
          onSpendStat={(stat) => {
            setGame((prev) =>
              prev && prev.statPoints > 0
                ? { ...prev, statPoints: prev.statPoints - 1, stats: { ...prev.stats, [stat]: prev.stats[stat] + 1 } }
                : prev
            );
          }}
          onEquip={(item) => {
            setGame((prev) => {
              if (!prev) return prev;
              const prevEquipped = prev.equipped[item.slot];
              const inv = prev.inventoryEquip.filter((i) => i.id !== item.id);
              if (prevEquipped) inv.unshift(prevEquipped);
              return { ...prev, equipped: { ...prev.equipped, [item.slot]: item }, inventoryEquip: inv };
            });
          }}
          onUnequip={(slot) => {
            setGame((prev) => {
              if (!prev) return prev;
              const cur = prev.equipped[slot];
              if (!cur) return prev;
              const nextEq = { ...prev.equipped };
              delete nextEq[slot];
              return { ...prev, equipped: nextEq, inventoryEquip: [cur, ...prev.inventoryEquip] };
            });
          }}
          onUseConsumable={(cid) => {
            setGame((prev) => {
              if (!prev) return prev;
              const item = prev.consumables.find((c) => c.id === cid);
              if (!item) return prev;
              const hp = Math.min(derivedStats.maxHp, prev.hp + (item.healHp || 0));
              const mp = Math.min(derivedStats.maxMp, prev.mp + (item.healMp || 0));
              const hunger = Math.min(100, prev.hunger + (item.restoreHunger || 0));
              let illnesses = prev.illnesses;
              if (item.curesIllness === 'all') illnesses = [];
              else if (item.curesIllness) illnesses = illnesses.filter((i) => i.id !== item.curesIllness);

              let buffs = prev.buffs;
              if (item.buffEffect) {
                const eff = item.buffEffect;
                buffs = [
                  ...buffs.filter((b) => b.id !== eff.id),
                  {
                    id: eff.id,
                    name: eff.name,
                    atkBonus: eff.atkBonus || 0,
                    defBonus: eff.defBonus || 0,
                    critBonus: eff.critBonus || 0,
                    hpRegen: eff.hpRegen || 0,
                    xpMultiplier: eff.xpMultiplier || 1,
                    remainingTicks: eff.durationTicks,
                  },
                ];
              }
              const consumables = prev.consumables
                .map((c) => (c.id === cid ? { ...c, quantity: c.quantity - 1 } : c))
                .filter((c) => c.quantity > 0);
              showToast(`Used ${item.name}.`);
              return { ...prev, hp, mp, hunger, illnesses, buffs, consumables };
            });
          }}
          onToggleCompanion={(npcId) => {
            setGame((prev) => {
              if (!prev) return prev;
              const exists = prev.companions.includes(npcId);
              if (exists) return { ...prev, companions: prev.companions.filter((id) => id !== npcId) };
              if (prev.companions.length >= 2) {
                showToast('Party limit is 2 active companions. Dismiss one first.');
                return prev;
              }
              return { ...prev, companions: [...prev.companions, npcId] };
            });
          }}
          onClaimQuest={(qid) => {
            setGame((prev) => {
              if (!prev) return prev;
              const q = prev.quests.find((item) => item.id === qid);
              if (!q || !q.completed || q.claimed) return prev;
              const nextGp = prev.guildPoints + q.rewardGuildPoints;
              const quests = prev.quests.map((item) => (item.id === qid ? { ...item, claimed: true } : item));
              const allDone = quests.every((item) => item.claimed);
              return {
                ...prev,
                gold: prev.gold + q.rewardGold,
                xp: prev.xp + q.rewardXp,
                guildPoints: nextGp,
                quests: allDone ? generateGuildQuests(guildRank) : quests,
              };
            });
          }}
          onOpenSubModal={(modal) => setActiveModal(modal)}
          onToggleMute={() => {
            const nextMuted = !muted;
            soundFX.muted = nextMuted;
            setMuted(nextMuted);
          }}
          onReturnTitle={() => {
            setActiveModal(null);
            setScreen('title');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'world_map' && (
        <WorldMapModal
          cities={game.cities}
          factions={game.factions}
          currentCityId={game.currentCityId}
          playerFactionId={game.playerFactionId}
          playerLevel={game.level}
          warEvents={game.warEvents}
          worldLogs={game.worldLogs}
          onTravelCity={(cid) => {
            setMode('city');
            setDungeon(null);
            setGame((prev) => (prev ? { ...prev, currentCityId: cid } : prev));
            advanceWorldTime(1);
            setActiveModal(null);
            showToast(`Arrived at ${game.cities.find((c) => c.id === cid)?.name}.`);
          }}
          onEnterDungeon={handleEnterDungeon}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'inventory' && (
        <InventoryModal
          appearance={game.appearance}
          equipped={game.equipped}
          inventoryEquip={game.inventoryEquip}
          consumables={game.consumables}
          derived={derivedStats}
          illnesses={game.illnesses}
          buffs={game.buffs}
          hunger={game.hunger}
          onEquip={(item) => {
            setGame((prev) => {
              if (!prev) return prev;
              const prevEquipped = prev.equipped[item.slot];
              const inv = prev.inventoryEquip.filter((i) => i.id !== item.id);
              if (prevEquipped) inv.unshift(prevEquipped);
              return { ...prev, equipped: { ...prev.equipped, [item.slot]: item }, inventoryEquip: inv };
            });
          }}
          onUnequip={(slot) => {
            setGame((prev) => {
              if (!prev) return prev;
              const cur = prev.equipped[slot];
              if (!cur) return prev;
              const nextEq = { ...prev.equipped };
              delete nextEq[slot];
              return { ...prev, equipped: nextEq, inventoryEquip: [cur, ...prev.inventoryEquip] };
            });
          }}
          onUseConsumable={(cid) => {
            setGame((prev) => {
              if (!prev) return prev;
              const item = prev.consumables.find((c) => c.id === cid);
              if (!item) return prev;
              const hp = Math.min(derivedStats.maxHp, prev.hp + (item.healHp || 0));
              const mp = Math.min(derivedStats.maxMp, prev.mp + (item.healMp || 0));
              const hunger = Math.min(100, prev.hunger + (item.restoreHunger || 0));
              let illnesses = prev.illnesses;
              if (item.curesIllness === 'all') illnesses = [];
              else if (item.curesIllness) illnesses = illnesses.filter((i) => i.id !== item.curesIllness);

              let buffs = prev.buffs;
              if (item.buffEffect) {
                const eff = item.buffEffect;
                buffs = [
                  ...buffs.filter((b) => b.id !== eff.id),
                  {
                    id: eff.id,
                    name: eff.name,
                    atkBonus: eff.atkBonus || 0,
                    defBonus: eff.defBonus || 0,
                    critBonus: eff.critBonus || 0,
                    hpRegen: eff.hpRegen || 0,
                    xpMultiplier: eff.xpMultiplier || 1,
                    remainingTicks: eff.durationTicks,
                  },
                ];
              }
              const consumables = prev.consumables
                .map((c) => (c.id === cid ? { ...c, quantity: c.quantity - 1 } : c))
                .filter((c) => c.quantity > 0);
              showToast(`Used ${item.name}.`);
              return { ...prev, hp, mp, hunger, illnesses, buffs, consumables };
            });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'skills' && (
        <SkillTreeModal
          stats={game.stats}
          statPoints={game.statPoints}
          skillPoints={game.skillPoints}
          skillRanks={game.skillRanks}
          hotbarSkillIds={game.hotbarSkillIds}
          onSpendStat={(stat) => {
            setGame((prev) =>
              prev && prev.statPoints > 0
                ? { ...prev, statPoints: prev.statPoints - 1, stats: { ...prev.stats, [stat]: prev.stats[stat] + 1 } }
                : prev
            );
          }}
          onUpgradeSkill={(skillId) => {
            setGame((prev) => {
              if (!prev || prev.skillPoints <= 0) return prev;
              const cur = prev.skillRanks[skillId] || 0;
              const sk = SKILL_TREE.find((s) => s.id === skillId);
              if (!sk || cur >= sk.maxRank) return prev;
              const hotbar =
                sk.isActive && !prev.hotbarSkillIds.includes(skillId) && prev.hotbarSkillIds.length < 4
                  ? [...prev.hotbarSkillIds, skillId]
                  : prev.hotbarSkillIds;
              return {
                ...prev,
                skillPoints: prev.skillPoints - 1,
                skillRanks: { ...prev.skillRanks, [skillId]: cur + 1 },
                hotbarSkillIds: hotbar,
              };
            });
          }}
          onAssignHotbar={(skillId) => {
            setGame((prev) => {
              if (!prev) return prev;
              if (prev.hotbarSkillIds.includes(skillId)) return prev;
              const next = [...prev.hotbarSkillIds.slice(-3), skillId];
              return { ...prev, hotbarSkillIds: next };
            });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'guild' && (
        <GuildModal
          banner={game.banner}
          guildPoints={game.guildPoints}
          guildRank={guildRank}
          quests={game.quests}
          npcs={game.npcs}
          companions={game.companions}
          onSaveBanner={(b) => {
            setGame((prev) => (prev ? { ...prev, banner: b } : prev));
            showToast(`Party "${b.partyName}" registered at the Adventurers Guild!`);
          }}
          onClaimQuest={(qid) => {
            setGame((prev) => {
              if (!prev) return prev;
              const q = prev.quests.find((item) => item.id === qid);
              if (!q || !q.completed || q.claimed) return prev;
              const nextGp = prev.guildPoints + q.rewardGuildPoints;
              const quests = prev.quests.map((item) => (item.id === qid ? { ...item, claimed: true } : item));
              const allDone = quests.every((item) => item.claimed);
              return {
                ...prev,
                gold: prev.gold + q.rewardGold,
                xp: prev.xp + q.rewardXp,
                guildPoints: nextGp,
                quests: allDone ? generateGuildQuests(guildRank) : quests,
              };
            });
          }}
          onToggleCompanion={(npcId) => {
            setGame((prev) => {
              if (!prev) return prev;
              const exists = prev.companions.includes(npcId);
              if (exists) return { ...prev, companions: prev.companions.filter((id) => id !== npcId) };
              if (prev.companions.length >= 2) {
                showToast('Party limit is 2 active companions. Dismiss one first.');
                return prev;
              }
              return { ...prev, companions: [...prev.companions, npcId] };
            });
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {(activeModal === 'blacksmith' ||
        activeModal === 'market' ||
        activeModal === 'apothecary' ||
        activeModal === 'tavern' ||
        activeModal === 'palace' ||
        activeModal === 'bathhouse' ||
        activeModal === 'house' ||
        activeModal === 'shrine') && (
        <CityServiceModal
          serviceType={activeModal}
          city={currentCity}
          faction={playerFaction}
          gold={game.gold}
          housing={game.housing}
          inventoryEquip={game.inventoryEquip}
          equippedMainhand={game.equipped.mainhand}
          artifacts={game.artifacts}
          blacksmithAffinity={game.npcs.find((n) => n.id === 'brighid')?.affinity || 0}
          shopGear={shopGear}
          onBuyGear={(item) => {
            if (game.gold < item.value) return;
            soundFX.playCoin();
            setGame((prev) =>
              prev ? { ...prev, gold: prev.gold - item.value, inventoryEquip: [item, ...prev.inventoryEquip] } : prev
            );
            showToast(`Purchased ${item.name}.`);
          }}
          onSellGear={(id) => {
            setGame((prev) => {
              if (!prev) return prev;
              const item = prev.inventoryEquip.find((i) => i.id === id);
              if (!item) return prev;
              const sell = Math.max(8, Math.round(item.value * 0.55));
              soundFX.playCoin();
              return {
                ...prev,
                gold: prev.gold + sell,
                inventoryEquip: prev.inventoryEquip.filter((i) => i.id !== id),
              };
            });
          }}
          onReforgeMainhand={() => {
            const brighidAff = game.npcs.find((n) => n.id === 'brighid')?.affinity || 0;
            const cost = brighidAff >= 50 ? 0 : 120;
            if (game.gold < cost || !game.equipped.mainhand) return;
            soundFX.playLevelUp();
            setGame((prev) => {
              if (!prev || !prev.equipped.mainhand) return prev;
              const mh = prev.equipped.mainhand;
              const reforged: EquipmentItem = {
                ...mh,
                name: mh.name.includes('+') ? mh.name : `${mh.name} +1`,
                stats: {
                  ...mh.stats,
                  atk: (mh.stats.atk || 0) + 4,
                  matk: (mh.stats.matk || 0) + 4,
                },
              };
              return { ...prev, gold: prev.gold - cost, equipped: { ...prev.equipped, mainhand: reforged } };
            });
            showToast('Weapon reforged at the anvil!');
          }}
          onBuyConsumable={(tplId) => {
            const item = generateConsumable(tplId, 1);
            if (game.gold < item.value) return;
            setGame((prev) => {
              if (!prev) return prev;
              const existing = prev.consumables.find((c) => c.templateId === tplId);
              const consumables = existing
                ? prev.consumables.map((c) => (c.templateId === tplId ? { ...c, quantity: c.quantity + 1 } : c))
                : [...prev.consumables, item];
              return { ...prev, gold: prev.gold - item.value, consumables };
            });
          }}
          onDonateGoldToCity={(amt) => {
            if (game.gold < amt) return;
            soundFX.playCoin();
            setGame((prev) => {
              if (!prev) return prev;
              const cities = prev.cities.map((c) => {
                if (c.id !== prev.currentCityId) return c;
                const prosperity = Math.min(300, c.prosperity + 18);
                return { ...c, prosperity, tier: (prosperity >= 200 ? 3 : prosperity >= 100 ? 2 : 1) as 1 | 2 | 3, ruined: false };
              });
              return { ...prev, gold: prev.gold - amt, cities };
            });
            showToast(`Contributed ${amt}g toward ${currentCity.name}'s infrastructure!`);
          }}
          onDonateArtifact={(artId) => {
            const art = game.artifacts.find((a) => a.id === artId);
            if (art) handleDonateArtifact(art);
          }}
          onBuyOrUpgradeHouse={() => {
            const cost = game.housing.owned ? game.housing.tier * 300 : 350;
            if (game.gold < cost) return;
            soundFX.playLevelUp();
            setGame((prev) => {
              if (!prev) return prev;
              if (!prev.housing.owned) {
                return {
                  ...prev,
                  gold: prev.gold - cost,
                  housing: { ...prev.housing, owned: true, cityId: prev.currentCityId, tier: 1 },
                };
              }
              return {
                ...prev,
                gold: prev.gold - cost,
                housing: { ...prev.housing, tier: Math.min(4, prev.housing.tier + 1) as 1 | 2 | 3 | 4 },
              };
            });
            showToast(game.housing.owned ? 'Residence expanded!' : `Purchased your home in ${currentCity.name}!`);
          }}
          onUpgradeFurniture={(key) => {
            const cur = game.housing.furniture[key];
            const cost = 160 + cur * 140;
            if (game.gold < cost) return;
            soundFX.playLevelUp();
            setGame((prev) =>
              prev
                ? {
                    ...prev,
                    gold: prev.gold - cost,
                    housing: { ...prev.housing, furniture: { ...prev.housing.furniture, [key]: cur + 1 } },
                  }
                : prev
            );
            showToast('Furniture upgraded!');
          }}
          onRestAtHome={() => {
            soundFX.playSpell();
            setGame((prev) => {
              if (!prev) return prev;
              const bedLv = prev.housing.furniture.bedLevel;
              const bathLv = prev.housing.furniture.hotSpringLevel;
              const restedBuff: ActiveBuff = {
                id: 'well_rested',
                name: `Well Rested (+${15 + bedLv * 8}% XP)`,
                atkBonus: 4 + bedLv * 2,
                defBonus: 4 + bedLv * 2,
                critBonus: 0.03,
                hpRegen: 2,
                xpMultiplier: 1.15 + bedLv * 0.08,
                remainingTicks: 300,
              };
              return {
                ...prev,
                hp: derivedStats.maxHp,
                mp: derivedStats.maxMp,
                illnesses: bathLv > 0 ? [] : prev.illnesses,
                buffs: [...prev.buffs.filter((b) => b.id !== 'well_rested'), restedBuff],
              };
            });
            advanceWorldTime(2);
            showToast('Rested soundly at home! Well Rested buff applied.');
          }}
          onBrewPotion={() => {
            const pot = generateConsumable('hp_potion', 1);
            soundFX.playSpell();
            setGame((prev) => {
              if (!prev) return prev;
              const existing = prev.consumables.find((c) => c.templateId === 'hp_potion');
              const consumables = existing
                ? prev.consumables.map((c) => (c.templateId === 'hp_potion' ? { ...c, quantity: c.quantity + 1 } : c))
                : [...prev.consumables, pot];
              return { ...prev, consumables };
            });
            showToast('Brewed a Crimson Vitality Vial at your Alchemy Table!');
          }}
          onUseBathhouse={() => {
            const isBath = activeModal === 'bathhouse';
            if (isBath && game.gold < 45) {
              showToast('Need 45g for the Cedar Hot Springs.');
              return;
            }
            setGame((prev) =>
              prev
                ? {
                    ...prev,
                    gold: isBath ? prev.gold - 45 : prev.gold,
                    hp: derivedStats.maxHp,
                    mp: derivedStats.maxMp,
                    illnesses: isBath ? [] : prev.illnesses,
                  }
                : prev
            );
            showToast(isBath ? 'Refreshed in the Cedar Hot Springs! Illnesses & fatigue cleared.' : 'Shrine blessing restored HP & MP.');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'story' && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#252C3D] pb-3">
              <div>
                <h2 className="font-display text-xl font-bold">Otherworlder Storyline</h2>
                <p className="text-xs text-[#D4A34B]">Title: {summonedTitle.name} · Trait: {innateTrait.name}</p>
              </div>
              <button onClick={() => setActiveModal(null)} className="px-3 py-1.5 text-xs bg-[#1C2232] rounded-lg cursor-pointer">
                Close
              </button>
            </div>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {STORY_CHAPTERS.map((ch) => {
                const done =
                  (ch.chapter === 1 && game.banner.registered && game.dungeonsCleared >= 1) ||
                  (ch.chapter === 2 && game.artifactsHandled >= 1 && guildRank !== 'F') ||
                  (ch.chapter === 3 && game.housing.owned && game.npcs.some((n) => n.affinity >= 50)) ||
                  (ch.chapter === 4 && game.warsContested >= 1) ||
                  (ch.chapter === 5 && game.cities.some((c) => c.tier === 3));
                return (
                  <div key={ch.chapter} className={`p-4 rounded-lg border ${done ? 'bg-[#13221D] border-[#2FA877]/50' : 'bg-[#0E121B] border-[#222938]'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-display text-sm font-bold">Chapter {ch.chapter}: {ch.title}</span>
                      <span className={`text-xs font-semibold ${done ? 'text-[#2FA877]' : 'text-[#D4A34B]'}`}>
                        {done ? 'Completed' : 'Active'}
                      </span>
                    </div>
                    <p className="text-xs text-[#C6C2BA] mb-1">{ch.summary}</p>
                    <div className="text-[11px] text-[#9CA3AF]">Goal: {ch.objective}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {talkingNpc && (
        <NpcDialogueModal
          npc={talkingNpc}
          timeOfDay={timeOfDay}
          consumables={game.consumables}
          companions={game.companions}
          hasHouse={game.housing.owned}
          cityTier={currentCity.tier}
          onGiveGift={(npcId, itemId) => {
            setGame((prev) => {
              if (!prev) return prev;
              const gift = prev.consumables.find((c) => c.id === itemId);
              if (!gift) return prev;
              const target = prev.npcs.find((n) => n.id === npcId);
              const matched = target?.likedTags.some((t) => gift.giftTags?.includes(t));
              const charm = innateTrait.effectType === 'silver_tongue' ? 1.35 : 1;
              const gain = Math.round((matched ? 16 : 9) * charm);
              const npcs = prev.npcs.map((n) => (n.id === npcId ? { ...n, affinity: Math.min(100, n.affinity + gain) } : n));
              const consumables = prev.consumables
                .map((c) => (c.id === itemId ? { ...c, quantity: c.quantity - 1 } : c))
                .filter((c) => c.quantity > 0);
              showToast(`${target?.name || 'NPC'} loved the gift! (+${gain} Affinity)`);
              return { ...prev, npcs, consumables };
            });
          }}
          onToggleCompanion={(npcId) => {
            setGame((prev) => {
              if (!prev) return prev;
              if (prev.companions.includes(npcId)) {
                return { ...prev, companions: prev.companions.filter((id) => id !== npcId) };
              }
              if (prev.companions.length >= 2) {
                showToast('Active party supports up to 2 companions.');
                return prev;
              }
              return { ...prev, companions: [...prev.companions, npcId] };
            });
          }}
          onTriggerRomanceEvent={handleTriggerRomanceEvent}
          onClose={() => setTalkingNpcId(null)}
        />
      )}

      {pendingArtifact && (
        <ArtifactDecisionModal
          artifact={pendingArtifact}
          cityName={currentCity.name}
          factionName={playerFaction.name}
          onKeep={handleKeepArtifact}
          onDonate={() => handleDonateArtifact()}
        />
      )}

      {activeCg && <CGViewerModal scene={activeCg} onClose={() => setActiveCg(null)} />}
    </div>
  );
}
