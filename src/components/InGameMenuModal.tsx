import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STORY_CHAPTERS } from '../data/worldData';
import {
  ActiveBuff,
  ActiveIllness,
  ConsumableItem,
  EquipmentItem,
  EquipSlot,
  Faction,
  GameNpc,
  GuildQuest,
  GuildRank,
  HeroAppearance,
  HeroStats,
  InnateTrait,
  PartyBanner,
  SummonedTitle,
  TimeOfDay,
  WorldEventLog,
} from '../types/game';
import { drawIsometricCharacter, RARITY_COLORS } from '../utils/isoRenderer';
import { soundFX } from '../utils/sound';
import { DerivedCombatStats } from './IsometricCanvas';

interface InGameMenuModalProps {
  appearance: HeroAppearance;
  equipped: Partial<Record<EquipSlot, EquipmentItem>>;
  inventoryEquip: EquipmentItem[];
  consumables: ConsumableItem[];
  derived: DerivedCombatStats;
  stats: HeroStats;
  statPoints: number;
  skillPoints: number;
  level: number;
  xp: number;
  hp: number;
  mp: number;
  hunger: number;
  gold: number;
  day: number;
  timeOfDay: TimeOfDay;
  cityName: string;
  guildRank: GuildRank;
  banner: PartyBanner;
  faction: Faction;
  title: SummonedTitle;
  trait: InnateTrait;
  npcs: GameNpc[];
  companions: string[];
  illnesses: ActiveIllness[];
  buffs: ActiveBuff[];
  quests: GuildQuest[];
  storyChapter: number;
  dungeonsCleared: number;
  artifactsHandled: number;
  warsContested: number;
  worldLogs: WorldEventLog[];
  muted: boolean;
  onSpendStat: (stat: keyof HeroStats) => void;
  onEquip: (item: EquipmentItem) => void;
  onUnequip: (slot: EquipSlot) => void;
  onUseConsumable: (id: string) => void;
  onToggleCompanion: (npcId: string) => void;
  onClaimQuest: (questId: string) => void;
  onOpenSubModal: (modal: 'skills' | 'guild' | 'world_map' | 'story') => void;
  onToggleMute: () => void;
  onReturnTitle: () => void;
  onClose: () => void;
}

const SLOTS: EquipSlot[] = ['mainhand', 'offhand', 'head', 'chest', 'boots', 'ring', 'amulet'];

const DIRS = [
  { label: 'S', fx: 0, fy: 1 },
  { label: 'SE', fx: 0.7, fy: 0.7 },
  { label: 'E', fx: 1, fy: 0 },
  { label: 'NE', fx: 0.7, fy: -0.7 },
  { label: 'N', fx: 0, fy: -1 },
  { label: 'NW', fx: -0.7, fy: -0.7 },
  { label: 'W', fx: -1, fy: 0 },
  { label: 'SW', fx: -0.7, fy: 0.7 },
];

/** Crisp miniature pixel-art avatar portrait rendered from exact NPC or Hero sprite config */
const MiniPixelAvatar: React.FC<{
  skinTone: string;
  hairColor: string;
  hairStyle: HeroAppearance['hairStyle'];
  eyeColor: string;
  cloakColor: string;
  armorVisual: HeroAppearance['startingOutfit'];
  armorTint?: string;
  gender: 'male' | 'female';
  heritage?: 'human' | 'elf' | 'foxkin';
}> = ({ skinTone, hairColor, hairStyle, eyeColor, cloakColor, armorVisual, armorTint, gender, heritage }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0D1322';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw 112px native bust-up zoom centered cleanly inside 44x44 avatar tile
    drawIsometricCharacter(ctx, canvas.width / 2, 109, {
      gender,
      bodyType: 'athletic',
      heritage: heritage || 'human',
      skinTone,
      hairStyle: hairStyle || 'long',
      hairColor,
      eyeColor: eyeColor || '#4FA8D8',
      cloakColor,
      armorVisual,
      armorTint,
      facingX: 0,
      facingY: 1,
      walkPhase: 0,
      attackSwing: 0,
      scale: 2.0,
    });
  }, [skinTone, hairColor, hairStyle, eyeColor, cloakColor, armorVisual, armorTint, gender, heritage]);

  return (
    <canvas
      ref={ref}
      width={44}
      height={44}
      className="w-11 h-11 rounded border border-[#2C374F] shrink-0"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

/** Pixel-art SVG gripping hand + armored wrist bracer holding the Adventurer Slate (image_47667993.png motif) */
const SlateGripHand: React.FC<{ side: 'left' | 'right'; skinTone: string }> = ({ side, skinTone }) => {
  const isLeft = side === 'left';
  return (
    <svg
      width="56"
      height="156"
      viewBox="0 0 14 39"
      className={`hidden md:block shrink-0 select-none pointer-events-none drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)] ${
        isLeft ? '-mr-2 z-20' : '-ml-2 z-20 -scale-x-100'
      }`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Wrist & forearm */}
      <rect x="1" y="25" width="7" height="14" fill="#181224" />
      <rect x="2" y="26" width="5" height="13" fill={skinTone} />
      <rect x="2" y="26" width="2" height="13" fill="rgba(255,255,255,0.16)" />
      {/* Dark steel wrist bracer */}
      <rect x="1" y="21" width="8" height="7" fill="#130E1D" />
      <rect x="2" y="22" width="6" height="5" fill="#3B455E" />
      <rect x="2" y="22" width="6" height="1" fill="#D4A34B" />
      <rect x="2" y="26" width="6" height="1" fill="#D4A34B" />
      {/* Palm & fingers gripping back bezel */}
      <rect x="2" y="10" width="8" height="12" fill="#130E1D" />
      <rect x="3" y="11" width="6" height="10" fill={skinTone} />
      {/* Thumb wrapping over front edge of handheld slate */}
      <rect x="8" y="8" width="5" height="9" fill="#130E1D" />
      <rect x="8" y="9" width="4" height="7" fill={skinTone} />
      <rect x="10" y="10" width="2" height="2" fill="rgba(255,255,255,0.38)" />
      <rect x="8" y="15" width="4" height="1" fill="rgba(90,35,45,0.35)" />
      {/* Curled fingertips below */}
      <rect x="9" y="18" width="3" height="3" fill={skinTone} />
      <rect x="9" y="21" width="3" height="2" fill="rgba(90,35,45,0.3)" />
    </svg>
  );
};

export const InGameMenuModal: React.FC<InGameMenuModalProps> = ({
  appearance,
  equipped,
  inventoryEquip,
  consumables,
  derived,
  stats,
  statPoints,
  skillPoints,
  level,
  xp,
  hp,
  mp,
  hunger,
  gold,
  day,
  timeOfDay,
  cityName,
  guildRank,
  banner,
  faction,
  title,
  trait,
  npcs,
  companions,
  illnesses,
  buffs,
  quests,
  storyChapter,
  dungeonsCleared,
  artifactsHandled,
  warsContested,
  worldLogs,
  muted,
  onSpendStat,
  onEquip,
  onUnequip,
  onUseConsumable,
  onToggleCompanion,
  onClaimQuest,
  onOpenSubModal,
  onToggleMute,
  onReturnTitle,
  onClose,
}) => {
  const [tab, setTab] = useState<'status' | 'pack' | 'provisions' | 'quests'>('status');
  const [selectedUnitId, setSelectedUnitId] = useState<'hero' | string>('hero');
  const [previewDirIdx, setPreviewDirIdx] = useState(0);
  const [poseMode, setPoseMode] = useState<'idle' | 'attack' | 'shy'>('idle');
  const paperdollRef = useRef<HTMLCanvasElement | null>(null);

  const xpNeeded = level * 100;
  const xpPct = Math.min(100, Math.round((xp / Math.max(1, xpNeeded)) * 100));

  const recruitableRoster = useMemo(
    () => npcs.filter((n) => n.isRecruitable || companions.includes(n.id) || n.affinity >= 20),
    [npcs, companions]
  );

  const inspectedNpc = useMemo(
    () => (selectedUnitId === 'hero' ? null : npcs.find((n) => n.id === selectedUnitId) || null),
    [selectedUnitId, npcs]
  );

  // Live 256x256 1:1 pixel paperdoll render for Hero or inspected Party Companion
  useEffect(() => {
    let raf = 0;
    const start = performance.now();

    const drawFrame = (now: number) => {
      const canvas = paperdollRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const t = (now - start) / 1000;
      const d = DIRS[previewDirIdx % 8];
      const attackSwing = poseMode === 'attack' ? Math.max(0.05, 1 - ((t * 1.1) % 1)) : 0;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle slate studio radial glow
      const bg = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height * 0.45,
        14,
        canvas.width / 2,
        canvas.height * 0.48,
        150
      );
      bg.addColorStop(0, '#162038');
      bg.addColorStop(1, '#090D17');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (inspectedNpc) {
        drawIsometricCharacter(ctx, canvas.width / 2, canvas.height * 0.95, {
          gender: inspectedNpc.appearance.gender || 'female',
          bodyType: 'athletic',
          heritage: inspectedNpc.appearance.heritage || 'human',
          skinTone: inspectedNpc.appearance.skinTone,
          hairStyle: inspectedNpc.appearance.hairStyle || 'long',
          hairColor: inspectedNpc.appearance.hairColor,
          eyeColor: inspectedNpc.appearance.eyeColor || '#4FA8D8',
          cloakColor: inspectedNpc.appearance.accentColor,
          armorVisual: inspectedNpc.appearance.armorVisual,
          armorTint: inspectedNpc.appearance.outfitColor,
          bootsVisual: inspectedNpc.appearance.armorVisual,
          headVisual: inspectedNpc.appearance.armorVisual === 'cloth' ? 'cloth' : 'bare',
          weaponStyle: inspectedNpc.appearance.weaponStyle,
          facingX: d.fx,
          facingY: d.fy,
          walkPhase: 0,
          attackSwing,
          idlePhase: t,
          emote: poseMode === 'shy' ? 'shy' : 'none',
          scale: 4.0,
        });
      } else {
        drawIsometricCharacter(ctx, canvas.width / 2, canvas.height * 0.95, {
          gender: appearance.gender || 'female',
          bodyType: appearance.bodyType,
          heritage: appearance.heritage || 'human',
          skinTone: appearance.skinTone,
          hairStyle: appearance.hairStyle,
          hairColor: appearance.hairColor,
          eyeColor: appearance.eyeColor,
          cloakColor: appearance.cloakColor,
          armorVisual: equipped.chest ? equipped.chest.armorVisual || appearance.startingOutfit : 'bare',
          armorTint: equipped.chest?.visualTint,
          bootsVisual: equipped.boots ? equipped.boots.armorVisual || 'leather' : 'bare',
          bootsTint: equipped.boots?.visualTint,
          headVisual: equipped.head?.armorVisual,
          headTint: equipped.head?.visualTint,
          weaponStyle: equipped.mainhand?.weaponStyle,
          weaponTint: equipped.mainhand?.visualTint,
          weaponGlow: equipped.mainhand?.glowColor,
          offhandVisual: equipped.offhand?.offhandVisual || 'none',
          offhandTint: equipped.offhand?.visualTint,
          hasAmulet: Boolean(equipped.amulet),
          hasRing: Boolean(equipped.ring),
          facingX: d.fx,
          facingY: d.fy,
          walkPhase: 0,
          attackSwing,
          idlePhase: t,
          emote: poseMode === 'shy' ? 'shy' : 'none',
          scale: 4.0,
        });
      }

      raf = requestAnimationFrame(drawFrame);
    };

    raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [appearance, equipped, inspectedNpc, previewDirIdx, poseMode]);

  const statBars = [
    { label: 'HP', valueText: `${Math.round(hp)}/${derived.maxHp}`, pct: Math.min(100, (hp / Math.max(1, derived.maxHp)) * 100), color: '#E05260' },
    { label: 'MP', valueText: `${Math.round(mp)}/${derived.maxMp}`, pct: Math.min(100, (mp / Math.max(1, derived.maxMp)) * 100), color: '#3B9AE8' },
    { label: 'ATK', valueText: `${derived.atk}`, pct: Math.min(100, (derived.atk / 140) * 100), color: '#F08C4B' },
    { label: 'MATK', valueText: `${derived.matk}`, pct: Math.min(100, (derived.matk / 140) * 100), color: '#45B8E6' },
    { label: 'DEF', valueText: `${derived.def}`, pct: Math.min(100, (derived.def / 90) * 100), color: '#E5B45B' },
    { label: 'CRIT', valueText: `${Math.round(derived.critChance * 100)}%`, pct: Math.min(100, derived.critChance * 150), color: '#E86CA0' },
    { label: 'SPD', valueText: `${derived.moveSpeed.toFixed(1)}`, pct: Math.min(100, (derived.moveSpeed / 8.5) * 100), color: '#34D399' },
  ];

  const coreAttrs: Array<{ key: keyof HeroStats; label: string; color: string }> = [
    { key: 'str', label: 'STR', color: '#E05260' },
    { key: 'agi', label: 'AGI', color: '#34D399' },
    { key: 'int', label: 'INT', color: '#4DA6E8' },
    { key: 'vit', label: 'VIT', color: '#E5B45B' },
    { key: 'luk', label: 'LUK', color: '#C084FC' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#05070C]/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="flex items-center justify-center w-full max-w-[1160px] max-h-[94vh]">
        <SlateGripHand side="left" skinTone={appearance.skinTone} />

        {/* Beveled Metallic Handheld Adventurer Slate Chassis */}
        <div className="relative flex-1 min-w-0 bg-[#182030] border-2 border-[#36435C] rounded-2xl p-2 sm:p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.88)] flex flex-col max-h-[92vh]">
          {/* Metallic Corner Screws */}
          <span className="hidden sm:block absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-[#4B5B7A] border border-[#0B0E16]" aria-hidden="true" />
          <span className="hidden sm:block absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#4B5B7A] border border-[#0B0E16]" aria-hidden="true" />
          <span className="hidden sm:block absolute bottom-1.5 left-1.5 w-2 h-2 rounded-full bg-[#4B5B7A] border border-[#0B0E16]" aria-hidden="true" />
          <span className="hidden sm:block absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full bg-[#4B5B7A] border border-[#0B0E16]" aria-hidden="true" />

          {/* Inner Obsidian Slate Screen */}
          <div className="bg-[#0B101B] border border-[#263147] rounded-xl flex flex-col overflow-hidden min-h-0 flex-1">
            {/* Tablet Header Bar (matching image_e92a0b3d.png top title bar) */}
            <div className="h-11 px-3 sm:px-4 bg-[#121928] border-b border-[#263147] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    onClose();
                  }}
                  title="Close Slate"
                  className="w-7 h-7 flex items-center justify-center rounded bg-[#1B2437] hover:bg-[#283550] border border-[#344360] text-[#D4A34B] font-bold text-sm cursor-pointer shrink-0"
                >
                  ‹
                </button>
                <div className="min-w-0">
                  <div className="font-display text-xs sm:text-sm font-bold text-[#F5EFE6] truncate">
                    {banner.partyName} · Adventurer Slate
                  </div>
                </div>
              </div>

              <div className="hidden md:flex items-center gap-3 text-[11px] text-[#B8B4AC] font-mono-num whitespace-nowrap">
                <span>{cityName}</span>
                <span>·</span>
                <span>Day {day} ({timeOfDay})</span>
                <span>·</span>
                <span className="text-[#D4A34B] font-semibold">{gold}g</span>
                <span>·</span>
                <span>Rank {guildRank}</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="px-2.5 py-1 text-[11px] bg-[#1B2437] hover:bg-[#26324B] border border-[#31405C] rounded text-[#CBD5E1] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {muted ? 'Audio Off' : 'Audio On'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    onClose();
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#C93B4A] hover:bg-[#DC4B5A] text-white rounded cursor-pointer whitespace-nowrap shrink-0"
                >
                  Close [Esc]
                </button>
              </div>
            </div>

            {/* Slate Navigation Tabs */}
            <div className="px-3 sm:px-4 py-2 bg-[#0E1523] border-b border-[#202A3E] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'status', label: 'Status & Party' },
                    { id: 'pack', label: `Gear (${inventoryEquip.length})` },
                    { id: 'provisions', label: `Provisions (${consumables.reduce((s, c) => s + c.quantity, 0)})` },
                    { id: 'quests', label: `Quests & Journal` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFX.playClick();
                      setTab(item.id);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      tab === item.id
                        ? 'bg-[#D4A34B] text-[#0B0D13] font-semibold'
                        : 'bg-[#151D2E] hover:bg-[#1E2940] text-[#B8B4AC] border border-[#27334A]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenSubModal('skills')}
                  className="px-2.5 py-1 text-[11px] bg-[#161F31] hover:bg-[#22304A] border border-[#2C3B57] rounded text-[#EAE6DF] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Skill Tree {statPoints + skillPoints > 0 ? `(${statPoints + skillPoints})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSubModal('guild')}
                  className="px-2.5 py-1 text-[11px] bg-[#161F31] hover:bg-[#22304A] border border-[#2C3B57] rounded text-[#EAE6DF] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Guild
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSubModal('world_map')}
                  className="px-2.5 py-1 text-[11px] bg-[#161F31] hover:bg-[#22304A] border border-[#2C3B57] rounded text-[#EAE6DF] cursor-pointer whitespace-nowrap shrink-0"
                >
                  World Map
                </button>
              </div>
            </div>

            {/* Slate Screen Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
              {tab === 'status' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                  {/* LEFT COLUMN: Level/XP Vitals & Clickable Party Roster (matching image_47667993.png left panel) */}
                  <div className="lg:col-span-4 space-y-3">
                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-md bg-[#C93B4A]/20 border border-[#C93B4A] flex items-center justify-center font-mono-num text-xs font-bold text-[#FCA5A5]">
                            {level}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-[#F5EFE6]">{appearance.name}</div>
                            <div className="text-[11px] text-[#D4A34B]">{title.name}</div>
                          </div>
                        </div>
                        <span className="font-mono-num text-[11px] text-[#94A3B8]">
                          XP {xp}/{xpNeeded}
                        </span>
                      </div>
                      <div className="h-2 bg-[#070A11] rounded overflow-hidden border border-[#243047]">
                        <div className="h-full bg-[#E5B45B]" style={{ width: `${xpPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-[#B8B4AC]">
                        <span>Hunger: {Math.round(hunger)}%</span>
                        <span>{faction.name}</span>
                      </div>
                    </div>

                    {/* Party & Recruitable Roster */}
                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-2.5 space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Party &amp; Allies ({1 + companions.length}/3)
                        </span>
                        <span className="text-[10px] text-[#64748B]">Click to inspect</span>
                      </div>

                      <div className="space-y-1.5 max-h-[268px] overflow-y-auto pr-0.5">
                        {/* Player Leader Card */}
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setSelectedUnitId('hero');
                          }}
                          className={`w-full p-2 rounded-md border flex items-center gap-2.5 text-left cursor-pointer transition-colors ${
                            selectedUnitId === 'hero'
                              ? 'bg-[#1B253A] border-[#D4A34B]'
                              : 'bg-[#0C121E] hover:bg-[#141D2F] border-[#222C42]'
                          }`}
                        >
                          <MiniPixelAvatar
                            skinTone={appearance.skinTone}
                            hairColor={appearance.hairColor}
                            hairStyle={appearance.hairStyle}
                            eyeColor={appearance.eyeColor}
                            cloakColor={appearance.cloakColor}
                            armorVisual={equipped.chest ? equipped.chest.armorVisual || appearance.startingOutfit : 'bare'}
                            armorTint={equipped.chest?.visualTint}
                            gender={appearance.gender || 'female'}
                            heritage={appearance.heritage}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#F5EFE6] truncate">{appearance.name}</span>
                              <span className="text-[10px] font-mono-num text-[#D4A34B] shrink-0">LEADER</span>
                            </div>
                            <div className="mt-1 h-1.5 bg-[#070A11] rounded overflow-hidden">
                              <div
                                className="h-full bg-[#2FA877]"
                                style={{ width: `${Math.min(100, (hp / Math.max(1, derived.maxHp)) * 100)}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-[#94A3B8] mt-0.5 truncate">{trait.name}</div>
                          </div>
                        </button>

                        {/* Companions & Allied NPCs */}
                        {recruitableRoster.map((npc) => {
                          const inParty = companions.includes(npc.id);
                          const selected = selectedUnitId === npc.id;
                          return (
                            <div
                              key={npc.id}
                              onClick={() => {
                                soundFX.playClick();
                                setSelectedUnitId(npc.id);
                              }}
                              className={`p-2 rounded-md border flex items-center gap-2.5 cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#1B253A] border-[#D4A34B]'
                                  : 'bg-[#0C121E] hover:bg-[#141D2F] border-[#222C42]'
                              }`}
                            >
                              <MiniPixelAvatar
                                skinTone={npc.appearance.skinTone}
                                hairColor={npc.appearance.hairColor}
                                hairStyle={npc.appearance.hairStyle || 'long'}
                                eyeColor={npc.appearance.eyeColor || '#4FA8D8'}
                                cloakColor={npc.appearance.accentColor}
                                armorVisual={npc.appearance.armorVisual}
                                armorTint={npc.appearance.outfitColor}
                                gender={npc.appearance.gender || 'female'}
                                heritage={npc.appearance.heritage}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-semibold text-[#EAE6DF] truncate">{npc.name}</span>
                                  <span className="text-[10px] font-mono-num text-[#F472B6] shrink-0">
                                    Aff {npc.affinity}
                                  </span>
                                </div>
                                <div className="mt-1 h-1.5 bg-[#070A11] rounded overflow-hidden">
                                  <div
                                    className="h-full bg-[#38BDF8]"
                                    style={{ width: `${Math.max(15, npc.affinity)}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-1 mt-1">
                                  <span className="text-[10px] text-[#94A3B8] truncate">{npc.title}</span>
                                  {npc.isRecruitable && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        soundFX.playClick();
                                        onToggleCompanion(npc.id);
                                      }}
                                      className={`px-1.5 py-0.5 text-[10px] rounded cursor-pointer shrink-0 whitespace-nowrap ${
                                        inParty
                                          ? 'bg-[#2FA877]/20 text-[#6EE7B7] border border-[#2FA877]/60'
                                          : 'bg-[#182236] hover:bg-[#233250] text-[#CBD5E1] border border-[#2F3F5E]'
                                      }`}
                                    >
                                      {inParty ? 'In Party' : 'Recruit'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* CENTER COLUMN: Live 256x256 1:1 Pixel-Art Paperdoll Viewport (matching image_47667993.png center) */}
                  <div className="lg:col-span-4 bg-[#111827] border border-[#253047] rounded-lg p-3 flex flex-col items-center">
                    <div className="w-full flex items-center justify-between mb-2">
                      <div>
                        <div className="text-xs font-bold text-[#F5EFE6]">
                          {inspectedNpc ? inspectedNpc.name : appearance.name}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {inspectedNpc ? inspectedNpc.supportPerk : `${DIRS[previewDirIdx].label} View · Pixel Anime`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewDirIdx((d) => (d + 7) % 8)}
                          className="px-2 py-1 text-[11px] bg-[#0B101B] hover:bg-[#1D273B] border border-[#2B3750] rounded text-[#D4A34B] cursor-pointer"
                          title="Rotate Left"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewDirIdx((d) => (d + 1) % 8)}
                          className="px-2 py-1 text-[11px] bg-[#0B101B] hover:bg-[#1D273B] border border-[#2B3750] rounded text-[#D4A34B] cursor-pointer"
                          title="Rotate Right"
                        >
                          ›
                        </button>
                      </div>
                    </div>

                    <div className="w-full flex justify-center bg-[#090D17] border border-[#202B40] rounded-lg py-1">
                      <canvas
                        ref={paperdollRef}
                        width={320}
                        height={344}
                        className="max-w-full h-auto"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>

                    <div className="w-full flex items-center justify-between gap-2 mt-2.5">
                      <div className="flex bg-[#0B101B] border border-[#243047] rounded p-0.5 gap-0.5">
                        {(['idle', 'attack', 'shy'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPoseMode(p)}
                            className={`px-2 py-1 text-[10px] rounded capitalize cursor-pointer ${
                              poseMode === p ? 'bg-[#D4A34B] text-[#0B0D13] font-semibold' : 'text-[#94A3B8]'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                      {inspectedNpc ? (
                        <button
                          type="button"
                          onClick={() => setSelectedUnitId('hero')}
                          className="px-2.5 py-1 text-[11px] bg-[#182236] hover:bg-[#233250] border border-[#2F3F5E] rounded text-[#D4A34B] cursor-pointer whitespace-nowrap"
                        >
                          Inspect Hero
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setTab('pack')}
                          className="px-2.5 py-1 text-[11px] bg-[#182236] hover:bg-[#233250] border border-[#2F3F5E] rounded text-[#EAE6DF] cursor-pointer whitespace-nowrap"
                        >
                          Change Gear
                        </button>
                      )}
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Color-Coded Telemetry Bars + Stat Allocation (matching image_47667993.png right panel) */}
                  <div className="lg:col-span-4 space-y-3">
                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between pb-1.5 border-b border-[#202B40]">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Combat Telemetry
                        </span>
                        <span className="text-[11px] text-[#D4A34B] truncate max-w-36">{trait.name}</span>
                      </div>

                      <div className="space-y-1.5">
                        {statBars.map((bar) => (
                          <div key={bar.label} className="space-y-0.5">
                            <div className="flex justify-between text-[11px] font-mono-num">
                              <span className="text-[#CBD5E1] font-semibold">{bar.label}</span>
                              <span className="text-[#F5EFE6]">{bar.valueText}</span>
                            </div>
                            <div className="h-2 bg-[#070A11] rounded-sm overflow-hidden border border-[#202A40]">
                              <div
                                className="h-full transition-all"
                                style={{ width: `${Math.max(6, bar.pct)}%`, backgroundColor: bar.color }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Core Attributes + Spend Points */}
                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                          Attributes
                        </span>
                        <span className="text-[11px] font-mono-num text-[#D4A34B]">
                          {statPoints > 0 ? `${statPoints} pts free` : 'Maxed'}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {coreAttrs.map((attr) => {
                          const val = stats[attr.key];
                          return (
                            <div key={attr.key} className="flex items-center gap-2">
                              <span className="w-8 font-mono-num text-[11px] font-semibold text-[#B8B4AC]">
                                {attr.label}
                              </span>
                              <div className="flex-1 h-2 bg-[#070A11] rounded-sm overflow-hidden border border-[#202A40]">
                                <div
                                  className="h-full"
                                  style={{ width: `${Math.min(100, (val / 45) * 100)}%`, backgroundColor: attr.color }}
                                />
                              </div>
                              <span className="w-7 text-right font-mono-num text-xs font-semibold text-[#F5EFE6]">
                                {val}
                              </span>
                              {statPoints > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundFX.playClick();
                                    onSpendStat(attr.key);
                                  }}
                                  className="w-5 h-5 flex items-center justify-center rounded bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-bold text-xs cursor-pointer shrink-0"
                                >
                                  +
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Status Effects & Title Exit Dock */}
                    {(buffs.length > 0 || illnesses.length > 0) && (
                      <div className="bg-[#111827] border border-[#253047] rounded-lg p-2.5 text-[11px] space-y-1">
                        {buffs.map((b) => (
                          <div key={b.id} className="text-[#34D399]">Buff: {b.name}</div>
                        ))}
                        {illnesses.map((i) => (
                          <div key={i.id} className="text-[#F87171]">Illness: {i.name} (Cure: {i.cureName})</div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenSubModal('story')}
                        className="flex-1 py-1.5 text-xs bg-[#161F31] hover:bg-[#22304A] border border-[#2C3B57] rounded text-[#EAE6DF] cursor-pointer whitespace-nowrap"
                      >
                        Story Progress
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onReturnTitle();
                        }}
                        className="px-3 py-1.5 text-xs bg-[#2A151B] hover:bg-[#3F1F28] border border-[#C93B4A]/60 rounded text-[#FCA5A5] cursor-pointer whitespace-nowrap"
                      >
                        Save &amp; Title
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'pack' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-5 bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-2">
                    <div className="text-xs font-bold text-[#F5EFE6] mb-1">Equipped Loadout</div>
                    {SLOTS.map((slot) => {
                      const eq = equipped[slot];
                      return (
                        <div key={slot} className="p-2 bg-[#0B101B] border border-[#222C42] rounded flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#64748B] w-16 shrink-0">{slot}</span>
                          {eq ? (
                            <div className="min-w-0 flex-1 flex items-center justify-end gap-2">
                              <span className="text-xs font-semibold truncate" style={{ color: RARITY_COLORS[eq.rarity] }}>
                                {eq.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  soundFX.playClick();
                                  onUnequip(slot);
                                }}
                                className="px-2 py-0.5 text-[10px] bg-[#182236] hover:bg-[#C93B4A]/30 border border-[#2F3F5E] rounded cursor-pointer shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#475569]">Empty</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-7 bg-[#111827] border border-[#253047] rounded-lg p-3">
                    <div className="text-xs font-bold text-[#F5EFE6] mb-2">
                      Backpack Gear ({inventoryEquip.length})
                    </div>
                    {inventoryEquip.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[#64748B]">
                        No spare equipment in your pack. Delve sanctums or visit the Blacksmith.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto">
                        {inventoryEquip.map((item) => (
                          <div key={item.id} className="p-2.5 bg-[#0B101B] border border-[#222C42] rounded flex flex-col justify-between gap-2">
                            <div>
                              <div className="text-xs font-semibold" style={{ color: RARITY_COLORS[item.rarity] }}>
                                {item.name}
                              </div>
                              <div className="text-[10px] text-[#64748B] uppercase">
                                {item.slot} · {item.rarity}
                              </div>
                              <div className="text-[11px] text-[#B8B4AC] mt-1 font-mono-num">
                                {Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(' · ')}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playClick();
                                onEquip(item);
                              }}
                              className="w-full py-1 text-xs font-semibold bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] rounded cursor-pointer"
                            >
                              Equip
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'provisions' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {consumables.map((item) => (
                    <div key={item.id} className="p-3 bg-[#111827] border border-[#253047] rounded-lg flex flex-col justify-between gap-2.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F5EFE6]">{item.name}</span>
                          <span className="font-mono-num text-xs text-[#D4A34B]">x{item.quantity}</span>
                        </div>
                        <div className="text-[11px] text-[#94A3B8] mt-1">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playClick();
                          onUseConsumable(item.id);
                        }}
                        className="w-full py-1.5 text-xs font-semibold bg-[#1B263B] hover:bg-[#D4A34B] hover:text-[#0B0D13] border border-[#2E3E5C] rounded cursor-pointer transition-colors"
                      >
                        Use Item
                      </button>
                    </div>
                  ))}
                  {consumables.length === 0 && (
                    <div className="col-span-full py-12 text-center text-xs text-[#64748B]">
                      Your provisions pouch is empty.
                    </div>
                  )}
                </div>
              )}

              {tab === 'quests' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-2">
                    <div className="text-xs font-bold text-[#F5EFE6]">Active Guild Quests</div>
                    <div className="space-y-2 max-h-[340px] overflow-y-auto">
                      {quests.map((q) => (
                        <div key={q.id} className="p-2.5 bg-[#0B101B] border border-[#222C42] rounded flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#EAE6DF] truncate">{q.title}</div>
                            <div className="text-[11px] text-[#94A3B8]">{q.description}</div>
                            <div className="text-[11px] font-mono-num text-[#D4A34B] mt-1">
                              Progress: {q.progress}/{q.targetCount} · +{q.rewardGold}g / +{q.rewardXp} XP
                            </div>
                          </div>
                          {q.completed && !q.claimed ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playLevelUp();
                                onClaimQuest(q.id);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold bg-[#2FA877] text-[#07110C] rounded cursor-pointer shrink-0"
                            >
                              Claim
                            </button>
                          ) : (
                            <span className="text-[11px] font-mono-num text-[#64748B] shrink-0">
                              {q.claimed ? 'Claimed' : 'Active'}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-3">
                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-1.5">
                      <div className="text-xs font-bold text-[#F5EFE6]">Otherworlder Chapter {storyChapter}</div>
                      <div className="text-xs text-[#D4A34B]">
                        {STORY_CHAPTERS.find((c) => c.chapter === storyChapter)?.title || 'Chronicle'}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {STORY_CHAPTERS.find((c) => c.chapter === storyChapter)?.objective}
                      </div>
                      <div className="pt-1.5 flex gap-3 text-[11px] font-mono-num text-[#CBD5E1]">
                        <span>Clears: {dungeonsCleared}</span>
                        <span>Relics: {artifactsHandled}</span>
                        <span>Wars: {warsContested}</span>
                      </div>
                    </div>

                    <div className="bg-[#111827] border border-[#253047] rounded-lg p-3 space-y-1.5">
                      <div className="text-xs font-bold text-[#F5EFE6]">Recent World Ledger</div>
                      <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
                        {worldLogs.slice(0, 8).map((log) => (
                          <div key={log.id} className="text-[11px] text-[#B8B4AC] border-b border-[#1D273B] pb-1">
                            <span className="font-mono-num text-[#D4A34B]">Day {log.day}: </span>
                            {log.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <SlateGripHand side="right" skinTone={appearance.skinTone} />
      </div>
    </div>
  );
};
