import React, { useEffect, useRef, useState } from 'react';
import { SKILL_TREE } from '../data/worldData';
import {
  ActiveBuff,
  ActiveIllness,
  ConsumableItem,
  DungeonArtifact,
  EquipmentItem,
  EquipSlot,
  HeroAppearance,
  HeroStats,
} from '../types/game';
import { drawIsometricCharacter, RARITY_COLORS } from '../utils/isoRenderer';
import { soundFX } from '../utils/sound';
import { DerivedCombatStats } from './IsometricCanvas';

/* -----------------------------------------------------------
   Inventory, Equipment Paperdoll, Food & Illness Modal
----------------------------------------------------------- */
interface InventoryModalProps {
  appearance: HeroAppearance;
  equipped: Partial<Record<EquipSlot, EquipmentItem>>;
  inventoryEquip: EquipmentItem[];
  consumables: ConsumableItem[];
  derived: DerivedCombatStats;
  illnesses: ActiveIllness[];
  buffs: ActiveBuff[];
  hunger: number;
  onEquip: (item: EquipmentItem) => void;
  onUnequip: (slot: EquipSlot) => void;
  onUseConsumable: (id: string) => void;
  onClose: () => void;
}

const SLOTS: EquipSlot[] = ['mainhand', 'offhand', 'head', 'chest', 'boots', 'ring', 'amulet'];

export const InventoryModal: React.FC<InventoryModalProps> = ({
  appearance,
  equipped,
  inventoryEquip,
  consumables,
  derived,
  illnesses,
  buffs,
  hunger,
  onEquip,
  onUnequip,
  onUseConsumable,
  onClose,
}) => {
  const [tab, setTab] = useState<'gear' | 'provisions'>('gear');
  const [previewDirIdx, setPreviewDirIdx] = useState(0);
  const paperdollRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const DIRS = [
      { fx: 0, fy: 1 },
      { fx: 0.7, fy: 0.7 },
      { fx: 1, fy: 0 },
      { fx: 0.7, fy: -0.7 },
      { fx: 0, fy: -1 },
      { fx: -0.7, fy: -0.7 },
      { fx: -1, fy: 0 },
      { fx: -0.7, fy: 0.7 },
    ];
    const canvas = paperdollRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0B0F18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const d = DIRS[previewDirIdx % 8];
    drawIsometricCharacter(ctx, canvas.width / 2, canvas.height * 0.95, {
      gender: appearance.gender || 'male',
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
      attackSwing: 0,
      scale: 4.0,
    });
  }, [appearance, equipped, previewDirIdx]);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252C3D]">
          <div className="flex items-center gap-4">
            <h2 className="font-display text-xl font-bold">Adventurer Pack &amp; Loadout</h2>
            <div className="flex bg-[#0B0D13] p-1 rounded-lg border border-[#252C3D]">
              <button
                onClick={() => setTab('gear')}
                className={`px-3 py-1 text-xs rounded-md cursor-pointer ${tab === 'gear' ? 'bg-[#D4A34B] text-[#0B0D13] font-semibold' : 'text-[#9CA3AF]'}`}
              >
                Equipment ({inventoryEquip.length})
              </button>
              <button
                onClick={() => setTab('provisions')}
                className={`px-3 py-1 text-xs rounded-md cursor-pointer ${tab === 'provisions' ? 'bg-[#D4A34B] text-[#0B0D13] font-semibold' : 'text-[#9CA3AF]'}`}
              >
                Food, Potions &amp; Cures
              </button>
            </div>
          </div>
          <button onClick={onClose} className="px-4 py-2 text-xs bg-[#1C2232] hover:bg-[#273045] rounded-lg cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Paperdoll Preview + Equipped Slots + Vitals */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-semibold">Equipped Gear (Live Sprite)</h3>
                <button
                  type="button"
                  onClick={() => setPreviewDirIdx((d) => (d + 1) % 8)}
                  className="px-2.5 py-1 text-[11px] bg-[#0E121B] hover:bg-[#222938] border border-[#2B3345] rounded text-[#D4A34B] cursor-pointer"
                >
                  Rotate ↻
                </button>
              </div>
              <div className="flex justify-center mb-3 bg-[#0B0F18] border border-[#222938] rounded-lg py-2">
                <canvas
                  ref={paperdollRef}
                  width={320}
                  height={344}
                  className="max-w-full h-auto"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
              <div className="space-y-2">
                {SLOTS.map((slot) => {
                  const eq = equipped[slot];
                  return (
                    <div key={slot} className="p-2.5 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-2">
                      <span className="text-[11px] uppercase tracking-wider text-[#64748B] w-16 shrink-0">{slot}</span>
                      {eq ? (
                        <div className="min-w-0 flex-1 flex items-center justify-end gap-2">
                          <div className="min-w-0 text-right">
                            <div className="text-xs font-semibold truncate" style={{ color: RARITY_COLORS[eq.rarity] }}>
                              {eq.name}
                            </div>
                            <div className="text-[11px] text-[#9CA3AF] truncate">
                              {Object.entries(eq.stats).map(([k, v]) => `+${v} ${k}`).join(' · ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              soundFX.playClick();
                              onUnequip(slot);
                            }}
                            className="px-2 py-1 text-[10px] bg-[#1C2232] hover:bg-[#EF4444]/20 hover:text-[#FCA5A5] border border-[#2B3345] rounded shrink-0 cursor-pointer"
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
            </div>

            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-4 space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono-num">
                <div>ATK <span className="text-[#EAE6DF] font-semibold">{derived.atk}</span></div>
                <div>MATK <span className="text-[#4DA6E8] font-semibold">{derived.matk}</span></div>
                <div>DEF <span className="text-[#D4A34B] font-semibold">{derived.def}</span></div>
                <div>CRIT <span className="text-[#F59E0B] font-semibold">{Math.round(derived.critChance * 100)}%</span></div>
                <div>SPD <span className="text-[#34D399] font-semibold">{derived.moveSpeed.toFixed(1)}</span></div>
                <div>HUNGER <span className="text-[#EAE6DF] font-semibold">{Math.round(hunger)}%</span></div>
              </div>
              {buffs.length > 0 && (
                <div className="pt-2 border-t border-[#222938] text-[#2FA877]">
                  Buffs: {buffs.map((b) => b.name).join(', ')}
                </div>
              )}
              {illnesses.length > 0 && (
                <div className="pt-2 border-t border-[#222938] text-[#F87171]">
                  Illnesses: {illnesses.map((i) => `${i.name} (${i.statPenalty} — Cure: ${i.cureName})`).join('; ')}
                </div>
              )}
            </div>
          </div>

          {/* Right: Backpack */}
          <div className="lg:col-span-7">
            {tab === 'gear' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {inventoryEquip.length === 0 && (
                  <p className="text-xs text-[#64748B] col-span-2">No spare equipment in your backpack. Defeat monsters or open chests!</p>
                )}
                {inventoryEquip.map((item) => (
                  <div key={item.id} className="p-3.5 bg-[#161B28] border border-[#252C3D] rounded-lg flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold" style={{ color: RARITY_COLORS[item.rarity] }}>
                        {item.name}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5 capitalize">
                        {item.rarity} {item.slot} · Lv {item.levelReq}
                      </div>
                      <div className="text-xs text-[#C6C2BA] mt-1.5">
                        {Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(' · ')}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        soundFX.playClick();
                        onEquip(item);
                      }}
                      className="w-full py-1.5 bg-[#222938] hover:bg-[#D4A34B] hover:text-[#0B0D13] text-xs font-semibold rounded cursor-pointer"
                    >
                      Equip
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {consumables.map((c) => (
                  <div key={c.id} className="p-3.5 bg-[#161B28] border border-[#252C3D] rounded-lg flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F5EFE6]">{c.name}</span>
                        <span className="font-mono-num text-xs text-[#D4A34B]">x{c.quantity}</span>
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] mt-1">{c.description}</p>
                    </div>
                    {c.type !== 'gift' && c.type !== 'material' && (
                      <button
                        onClick={() => {
                          soundFX.playSpell();
                          onUseConsumable(c.id);
                        }}
                        className="w-full py-1.5 bg-[#2FA877] hover:bg-[#38C48B] text-[#0B0D13] text-xs font-semibold rounded cursor-pointer"
                      >
                        Use / Eat
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -----------------------------------------------------------
   Skill Tree & Stat Growth Modal
----------------------------------------------------------- */
interface SkillTreeModalProps {
  stats: HeroStats;
  statPoints: number;
  skillPoints: number;
  skillRanks: Record<string, number>;
  hotbarSkillIds: string[];
  onSpendStat: (stat: keyof HeroStats) => void;
  onUpgradeSkill: (skillId: string) => void;
  onAssignHotbar: (skillId: string) => void;
  onClose: () => void;
}

export const SkillTreeModal: React.FC<SkillTreeModalProps> = ({
  stats,
  statPoints,
  skillPoints,
  skillRanks,
  hotbarSkillIds,
  onSpendStat,
  onUpgradeSkill,
  onAssignHotbar,
  onClose,
}) => {
  const branches: ('Vanguard' | 'Arcana' | 'Shadow')[] = ['Vanguard', 'Arcana', 'Shadow'];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252C3D]">
          <div>
            <h2 className="font-display text-xl font-bold">Stat Growth &amp; Skill Mastery</h2>
            <p className="text-xs text-[#9CA3AF]">
              Stat Points: <span className="font-mono-num text-[#D4A34B] font-semibold">{statPoints}</span> · Skill Points:{' '}
              <span className="font-mono-num text-[#4DA6E8] font-semibold">{skillPoints}</span>
            </p>
          </div>
          <button onClick={onClose} className="px-4 py-2 text-xs bg-[#1C2232] hover:bg-[#273045] rounded-lg cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Stat Allocation Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(['str', 'agi', 'int', 'vit', 'luk'] as (keyof HeroStats)[]).map((k) => (
              <div key={k} className="p-3 bg-[#161B28] border border-[#252C3D] rounded-lg flex items-center justify-between">
                <div>
                  <div className="text-[11px] uppercase text-[#9CA3AF]">{k}</div>
                  <div className="font-mono-num text-lg font-bold text-[#F5EFE6]">{stats[k]}</div>
                </div>
                <button
                  onClick={() => {
                    soundFX.playClick();
                    onSpendStat(k);
                  }}
                  disabled={statPoints <= 0}
                  className="w-8 h-8 rounded bg-[#D4A34B] disabled:opacity-30 text-[#0B0D13] font-bold text-sm cursor-pointer"
                >
                  +
                </button>
              </div>
            ))}
          </div>

          {/* 3-Branch Skill Tree */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {branches.map((branch) => (
              <div key={branch} className="bg-[#161B28] border border-[#252C3D] rounded-xl p-4 space-y-3">
                <h3 className="font-display text-base font-bold text-[#D4A34B]">{branch} Discipline</h3>
                {SKILL_TREE.filter((s) => s.branch === branch).map((sk) => {
                  const rank = skillRanks[sk.id] || 0;
                  const onBar = hotbarSkillIds.includes(sk.id);
                  return (
                    <div key={sk.id} className="p-3 bg-[#0E121B] border border-[#222938] rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F5EFE6]">{sk.name}</span>
                        <span className="font-mono-num text-xs text-[#9CA3AF]">
                          {rank}/{sk.maxRank}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] leading-relaxed">{sk.description}</p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          onClick={() => {
                            soundFX.playLevelUp();
                            onUpgradeSkill(sk.id);
                          }}
                          disabled={skillPoints <= 0 || rank >= sk.maxRank}
                          className="px-2.5 py-1 bg-[#222938] hover:bg-[#4DA6E8] hover:text-[#0B0D13] disabled:opacity-35 text-[11px] font-semibold rounded cursor-pointer"
                        >
                          {rank === 0 ? 'Learn' : 'Rank Up'}
                        </button>
                        {sk.isActive && rank > 0 && (
                          <button
                            onClick={() => onAssignHotbar(sk.id)}
                            className={`px-2.5 py-1 text-[11px] rounded cursor-pointer ${
                              onBar ? 'bg-[#2FA877]/20 text-[#2FA877]' : 'bg-[#1D2434] text-[#9CA3AF] hover:text-white'
                            }`}
                          >
                            {onBar ? 'On Hotbar' : 'Equip Slot'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -----------------------------------------------------------
   Dungeon Artifact Extraction Tug-of-War Modal
----------------------------------------------------------- */
interface ArtifactDecisionModalProps {
  artifact: DungeonArtifact;
  cityName: string;
  factionName: string;
  onKeep: () => void;
  onDonate: () => void;
}

export const ArtifactDecisionModal: React.FC<ArtifactDecisionModalProps> = ({
  artifact,
  cityName,
  factionName,
  onKeep,
  onDonate,
}) => (
  <div className="fixed inset-0 z-[55] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="bg-[#121621] border border-[#F59E0B]/60 rounded-xl max-w-xl w-full p-6 space-y-5 shadow-2xl">
      <div className="text-center">
        <div className="text-xs uppercase tracking-[0.2em] text-[#F59E0B] mb-1">Dungeon Core Extracted</div>
        <h2 className="font-display text-2xl font-bold text-[#F5EFE6]">{artifact.name}</h2>
        <p className="text-xs text-[#C6C2BA] mt-2 leading-relaxed">{artifact.description}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 bg-[#181420] border border-[#E11D48]/40 rounded-xl flex flex-col justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#FDA4AF] mb-1">Keep for Personal Power</div>
            <div className="text-xs text-[#C6C2BA] space-y-1">
              <div>+ Gain Relic Weapon ({artifact.relicEquipment.name})</div>
              <div>+ Huge ATK/MATK &amp; Lifesteal boost</div>
            </div>
          </div>
          <button
            onClick={() => {
              soundFX.playLoot(true);
              onKeep();
            }}
            className="w-full py-2.5 bg-[#C93B4A] hover:bg-[#DC4B5A] text-white font-semibold text-xs rounded-lg cursor-pointer"
          >
            Claim Artifact
          </button>
        </div>

        <div className="p-4 bg-[#141E22] border border-[#D4A34B]/50 rounded-xl flex flex-col justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-[#FDE68A] mb-1">Donate to {factionName}</div>
            <div className="text-xs text-[#C6C2BA] space-y-1">
              <div>+ {artifact.prosperityValue} Prosperity to {cityName}</div>
              <div>+ {artifact.warScoreValue} War Score &amp; +450g Bounty</div>
              <div>+ Upgrades city visuals &amp; NPC Affinity</div>
            </div>
          </div>
          <button
            onClick={() => {
              soundFX.playLevelUp();
              onDonate();
            }}
            className="w-full py-2.5 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
          >
            Donate to Kingdom
          </button>
        </div>
      </div>
    </div>
  </div>
);
