import React, { useEffect, useRef, useState } from 'react';
import {
  ASSETS,
  INITIAL_CITIES,
  INITIAL_FACTIONS,
  INNATE_TRAITS,
  STARTING_SKILL_SETS,
  SUMMONED_TITLES,
} from '../data/worldData';
import {
  ArmorTierVisual,
  BodyType,
  CharacterGender,
  HairStyle,
  HeroAppearance,
  InnateTrait,
  StartingSkillSet,
  SummonedTitle,
} from '../types/game';
import { drawIsometricCharacter } from '../utils/isoRenderer';
import { soundFX } from '../utils/sound';

interface TitleScreenProps {
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ hasSave, onNewGame, onContinue }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0B0D13] flex items-center justify-center">
      {!imgError ? (
        <img
          src={ASSETS.titleKeyArt}
          alt="Adventurers overlooking the fantasy kingdom of Aethelgard"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#1A1423] via-[#0B0D13] to-[#1E293B]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D13] via-[#0B0D13]/65 to-[#0B0D13]/40" />

      <div className="relative z-10 max-w-3xl w-full mx-auto px-6 py-12 text-center">
        <p className="text-xs tracking-[0.22em] uppercase text-[#D4A34B] font-medium mb-3">
          Isometric Action RPG · Living Kingdom Chronicle
        </p>
        <h1 className="font-display text-4xl sm:text-6xl font-bold text-[#F5EFE6] tracking-wide mb-5" style={{ textWrap: 'balance' }}>
          Chronicles of Aethelgard
        </h1>
        <p className="text-base sm:text-lg text-[#C6C2BA] max-w-2xl mx-auto leading-relaxed mb-9">
          Reincarnate into an untamed realm where procedural dungeons sustain rival kingdoms. Fight alongside companions,
          claim mythic relics for yourself or your city, build a home, win hearts, and turn the tide of 3-day dungeon wars.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          {hasSave && (
            <button
              onClick={() => {
                soundFX.playClick();
                onContinue();
              }}
              className="px-7 py-3.5 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue Adventure
            </button>
          )}
          <button
            onClick={() => {
              soundFX.playClick();
              onNewGame();
            }}
            className={`px-7 py-3.5 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasSave
                ? 'bg-[#181D29]/90 hover:bg-[#222938] text-[#EAE6DF] border border-[#D4A34B]/40'
                : 'bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13]'
            }`}
          >
            Begin New Reincarnation
          </button>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#9CA3AF]">
          <span>Procedural BSP Dungeons</span>
          <span aria-hidden="true">·</span>
          <span>Visible Gear &amp; Weapons</span>
          <span aria-hidden="true">·</span>
          <span>3-Day Territory Wars</span>
          <span aria-hidden="true">·</span>
          <span>Housing &amp; Romance CGs</span>
        </div>
      </div>
    </div>
  );
};

interface CharacterCreatorProps {
  onConfirm: (config: {
    appearance: HeroAppearance;
    title: SummonedTitle;
    trait: InnateTrait;
    skillSet: StartingSkillSet;
    startingFactionId: string;
    startingCityId: string;
  }) => void;
  onCancel: () => void;
}

const SKIN_TONES = ['#FCE3D4', '#F1C6AA', '#D69E7E', '#A87354', '#6E4734'];
const HAIR_COLORS = ['#1E2430', '#E5B95C', '#A63A3A', '#D8DFEC', '#2D6A4F', '#6D4C9E'];
const EYE_COLORS = ['#38BDF8', '#D4A34B', '#E11D48', '#34D399', '#A855F7'];
const CLOAK_COLORS = ['#991B1B', '#1E40AF', '#166534', '#6B21A8', '#92400E', '#1F2937'];

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({ onConfirm, onCancel }) => {
  const [appearance, setAppearance] = useState<HeroAppearance>({
    name: 'Kaelen Vane',
    gender: 'male',
    heritage: 'human',
    bodyType: 'athletic',
    skinTone: SKIN_TONES[1],
    hairStyle: 'spiky',
    hairColor: HAIR_COLORS[0],
    eyeColor: EYE_COLORS[0],
    cloakColor: CLOAK_COLORS[0],
    startingOutfit: 'leather',
  });

  const [selectedTitle, setSelectedTitle] = useState<SummonedTitle>(SUMMONED_TITLES[0]);
  const [selectedTrait, setSelectedTrait] = useState<InnateTrait>(INNATE_TRAITS[0]);
  const [selectedSkillSet, setSelectedSkillSet] = useState<StartingSkillSet>(STARTING_SKILL_SETS[0]);
  const [selectedFactionId, setSelectedFactionId] = useState<string>(INITIAL_FACTIONS[0].id);
  const [previewPose, setPreviewPose] = useState<'auto' | 'idle' | 'walk' | 'attack'>('auto');
  const [previewDirIdx, setPreviewDirIdx] = useState<number>(-1); // -1 = spin all 8 directions

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const DIRS_8: Array<{ label: string; fx: number; fy: number }> = [
      { label: 'S', fx: 0, fy: 1 },
      { label: 'SE', fx: 0.7, fy: 0.7 },
      { label: 'E', fx: 1, fy: 0 },
      { label: 'NE', fx: 0.7, fy: -0.7 },
      { label: 'N', fx: 0, fy: -1 },
      { label: 'NW', fx: -0.7, fy: -0.7 },
      { label: 'W', fx: -1, fy: 0 },
      { label: 'SW', fx: -0.7, fy: 0.7 },
    ];
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const render = (now: number) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle dark pixel-studio checkerboard matching sprite base reference
      const cell = 12;
      for (let cy = 0; cy < canvas.height; cy += cell) {
        for (let cx = 0; cx < canvas.width; cx += cell) {
          ctx.fillStyle = ((cx / cell + cy / cell) % 2 === 0) ? '#131926' : '#0E131D';
          ctx.fillRect(cx, cy, cell, cell);
        }
      }

      const t = now / 1000;
      const dirEntry =
        previewDirIdx === -1 ? DIRS_8[Math.floor(t * 1.1) % 8] : DIRS_8[previewDirIdx];
      const walkPhase =
        previewPose === 'idle' ? 0 : previewPose === 'walk' ? t * 6.5 : previewPose === 'attack' ? 0 : t * 4.5;
      const attackSwing =
        previewPose === 'attack'
          ? (t * 1.4) % 1
          : previewPose === 'auto'
          ? Math.max(0, Math.sin(t * 1.6) - 0.72) * 3.5
          : 0;

      drawIsometricCharacter(ctx, canvas.width / 2, canvas.height * 0.92, {
        gender: appearance.gender || 'male',
        bodyType: appearance.bodyType,
        heritage: appearance.heritage || 'human',
        skinTone: appearance.skinTone,
        hairStyle: appearance.hairStyle,
        hairColor: appearance.hairColor,
        eyeColor: appearance.eyeColor,
        cloakColor: appearance.cloakColor,
        armorVisual: appearance.startingOutfit,
        bootsVisual: appearance.startingOutfit === 'bare' ? 'bare' : appearance.startingOutfit,
        weaponStyle: selectedSkillSet.startingWeapon,
        facingX: dirEntry.fx,
        facingY: dirEntry.fy,
        walkPhase,
        attackSwing,
        scale: 3.3,
      });
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [appearance, selectedSkillSet, previewPose, previewDirIdx]);

  const factionCapital = INITIAL_CITIES.find(
    (c) => c.id === INITIAL_FACTIONS.find((f) => f.id === selectedFactionId)?.capitalCityId
  ) || INITIAL_CITIES[0];

  return (
    <div className="min-h-screen bg-[#0B0D13] text-[#EAE6DF] p-6 lg:p-10">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between border-b border-[#252C3D] pb-4 mb-6">
          <div>
            <p className="text-xs text-[#D4A34B] uppercase tracking-[0.18em]">Summoning Altar</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">Forge Your Otherworlder</h1>
          </div>
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-[#9CA3AF] hover:text-white border border-[#2B3345] rounded-lg cursor-pointer"
          >
            Back to Title
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Live Isometric Hero Preview + Name & Appearance */}
          <div className="lg:col-span-4 bg-[#141824] border border-[#262E40] rounded-xl p-5 space-y-5">
            <div className="relative bg-[#0E121B] border border-[#222938] rounded-lg flex flex-col items-center justify-center py-3 px-3 overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                width={272}
                height={252}
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="flex flex-wrap items-center justify-center gap-1 mt-2">
                {(['auto', 'idle', 'walk', 'attack'] as const).map((pose) => (
                  <button
                    key={pose}
                    type="button"
                    onClick={() => setPreviewPose(pose)}
                    className={`px-2 py-0.5 text-[11px] rounded border capitalize cursor-pointer ${
                      previewPose === pose
                        ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#F5EFE6]'
                        : 'bg-[#141824] border-[#2B3345] text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {pose}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1 mt-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewDirIdx(-1)}
                  className={`px-1.5 py-0.5 text-[10px] rounded border cursor-pointer ${
                    previewDirIdx === -1
                      ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#F5EFE6]'
                      : 'bg-[#141824] border-[#2B3345] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  Spin
                </button>
                {(['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const).map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setPreviewDirIdx(idx)}
                    className={`px-1.5 py-0.5 text-[10px] rounded border cursor-pointer ${
                      previewDirIdx === idx
                        ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#F5EFE6]'
                        : 'bg-[#141824] border-[#2B3345] text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="text-xs text-[#9CA3AF] mt-1.5">
                48×64 8-Dir Pixel Sprite · {selectedSkillSet.startingWeapon.toUpperCase()}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">Sprite Gender</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'male', label: 'Male' },
                  { id: 'female', label: 'Female' },
                ] as const).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      const nextGender: CharacterGender = g.id;
                      const nextName =
                        nextGender === 'female' && appearance.name === 'Kaelen Vane'
                          ? 'Aria Vane'
                          : nextGender === 'male' && appearance.name === 'Aria Vane'
                          ? 'Kaelen Vane'
                          : appearance.name;
                      const nextHair =
                        nextGender === 'female' && appearance.hairStyle === 'spiky'
                          ? 'long'
                          : nextGender === 'male' && appearance.hairStyle === 'long'
                          ? 'spiky'
                          : appearance.hairStyle;
                      setAppearance({
                        ...appearance,
                        gender: nextGender,
                        name: nextName,
                        hairStyle: nextHair,
                      });
                    }}
                    className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      (appearance.gender || 'male') === g.id
                        ? 'bg-[#D4A34B]/15 border-[#D4A34B] text-[#F5EFE6]'
                        : 'bg-[#0B0D13] border-[#2B3345] text-[#9CA3AF]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">Race / Heritage</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'human', label: 'Human' },
                  { id: 'elf', label: 'High Elf' },
                  { id: 'foxkin', label: 'Fox Beastkin' },
                ] as const).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setAppearance({ ...appearance, heritage: h.id })}
                    className={`py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      (appearance.heritage || 'human') === h.id
                        ? 'bg-[#D4A34B]/15 border-[#D4A34B] text-[#F5EFE6]'
                        : 'bg-[#0B0D13] border-[#2B3345] text-[#9CA3AF]'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">Adventurer Name</label>
              <input
                type="text"
                maxLength={24}
                value={appearance.name}
                onChange={(e) => setAppearance({ ...appearance, name: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-sm text-[#EAE6DF] focus:outline-none focus:border-[#D4A34B]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1.5">Body Type</label>
                <select
                  value={appearance.bodyType}
                  onChange={(e) => setAppearance({ ...appearance, bodyType: e.target.value as BodyType })}
                  className="w-full px-3 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-xs"
                >
                  <option value="athletic">Athletic</option>
                  <option value="slender">Slender</option>
                  <option value="heroic">Heroic Broad</option>
                  <option value="stout">Stout Vanguard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1.5">Hair Style (12)</label>
                <select
                  value={appearance.hairStyle}
                  onChange={(e) => setAppearance({ ...appearance, hairStyle: e.target.value as HairStyle })}
                  className="w-full px-3 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-xs"
                >
                  <option value="spiky">Spiky Hero</option>
                  <option value="long">Long Flowing</option>
                  <option value="twintails">Twin-Tails</option>
                  <option value="ponytail">High Ponytail</option>
                  <option value="side_ponytail">Side Ponytail</option>
                  <option value="hime_cut">Princess Hime-Cut</option>
                  <option value="braids">Twin Braids</option>
                  <option value="wavy">Voluminous Waves</option>
                  <option value="bob">Sleek Bob</option>
                  <option value="noble">Noble Circlet Cut</option>
                  <option value="wild_mane">Wild Shaggy Mane</option>
                  <option value="mohawk">Warhawk Crest</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1.5">Starting Outfit</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'silk', label: 'Silk Dancer' },
                  { id: 'cloth', label: 'Mage Tunic' },
                  { id: 'leather', label: 'Crop Leather' },
                  { id: 'valkyrie', label: 'Valkyrie Plate' },
                  { id: 'chain', label: 'Chainmail' },
                  { id: 'bare', label: 'Unarmored' },
                ] as { id: ArmorTierVisual; label: string }[]).map((outfit) => (
                  <button
                    key={outfit.id}
                    type="button"
                    onClick={() => setAppearance({ ...appearance, startingOutfit: outfit.id })}
                    className={`py-2 px-1 text-[11px] font-medium rounded-lg border cursor-pointer ${
                      appearance.startingOutfit === outfit.id
                        ? 'bg-[#D4A34B]/15 border-[#D4A34B] text-[#F5E6C4]'
                        : 'bg-[#0B0D13] border-[#262E40] text-[#9CA3AF]'
                    }`}
                  >
                    {outfit.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <ColorRow label="Skin Tone" colors={SKIN_TONES} value={appearance.skinTone} onChange={(c) => setAppearance({ ...appearance, skinTone: c })} />
              <ColorRow label="Hair Color" colors={HAIR_COLORS} value={appearance.hairColor} onChange={(c) => setAppearance({ ...appearance, hairColor: c })} />
              <ColorRow label="Eye Color" colors={EYE_COLORS} value={appearance.eyeColor} onChange={(c) => setAppearance({ ...appearance, eyeColor: c })} />
              <ColorRow label="Cloak Color" colors={CLOAK_COLORS} value={appearance.cloakColor} onChange={(c) => setAppearance({ ...appearance, cloakColor: c })} />
            </div>
          </div>

          {/* Right: Isekai Mechanics (Title, Innate Trait, Skill Set, Faction Allegiance) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Summoned Title */}
            <section className="bg-[#141824] border border-[#262E40] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold mb-3">01. Summoned Title &amp; Origin</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUMMONED_TITLES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTitle(t)}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selectedTitle.id === t.id
                        ? 'bg-[#D4A34B]/12 border-[#D4A34B]'
                        : 'bg-[#0E121B] border-[#242B3D] hover:border-[#3A445E]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-sm text-[#F5EFE6]">{t.name}</span>
                      <span className="font-mono-num text-xs text-[#D4A34B]">+{t.goldBonus}g</span>
                    </div>
                    <p className="text-xs text-[#9CA3AF] leading-relaxed">{t.originLore}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Rare Innate Trait */}
            <section className="bg-[#141824] border border-[#262E40] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold mb-3">02. Rare Innate Reincarnation Trait</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {INNATE_TRAITS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setSelectedTrait(tr)}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selectedTrait.id === tr.id
                        ? 'bg-[#4DA6E8]/12 border-[#4DA6E8]'
                        : 'bg-[#0E121B] border-[#242B3D] hover:border-[#3A445E]'
                    }`}
                  >
                    <div className="font-semibold text-sm text-[#F5EFE6] mb-1">{tr.name}</div>
                    <p className="text-xs text-[#9CA3AF] leading-relaxed">{tr.description}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Starting Skill Set */}
            <section className="bg-[#141824] border border-[#262E40] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold mb-3">03. Starting Combat Discipline</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {STARTING_SKILL_SETS.map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => setSelectedSkillSet(sk)}
                    className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      selectedSkillSet.id === sk.id
                        ? 'bg-[#2FA877]/12 border-[#2FA877]'
                        : 'bg-[#0E121B] border-[#242B3D] hover:border-[#3A445E]'
                    }`}
                  >
                    <div className="font-semibold text-sm text-[#F5EFE6]">{sk.name}</div>
                    <div className="text-xs text-[#2FA877] mb-1.5">{sk.archetype}</div>
                    <p className="text-xs text-[#9CA3AF] leading-relaxed">{sk.description}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Day-1 Faction & Region Start */}
            <section className="bg-[#141824] border border-[#262E40] rounded-xl p-5">
              <h2 className="font-display text-lg font-semibold mb-3">04. Pledge Allegiance &amp; Starting Region</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                {INITIAL_FACTIONS.map((fac) => {
                  const cap = INITIAL_CITIES.find((c) => c.id === fac.capitalCityId);
                  return (
                    <button
                      key={fac.id}
                      type="button"
                      onClick={() => setSelectedFactionId(fac.id)}
                      className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        selectedFactionId === fac.id
                          ? 'bg-[#1D2436] border-[#D4A34B]'
                          : 'bg-[#0E121B] border-[#242B3D] hover:border-[#3A445E]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-sm" style={{ color: fac.color }}>
                          {fac.name}
                        </span>
                        <span className="text-xs text-[#9CA3AF]">{cap?.name}</span>
                      </div>
                      <p className="text-xs text-[#9CA3AF]">
                        "{fac.motto}" · Nearby: {cap?.biomeNearby.replace('_', ' ')}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#242B3D]">
                <div className="text-xs text-[#9CA3AF]">
                  Starting in <strong className="text-[#EAE6DF]">{factionCapital.name}</strong> ({factionCapital.regionName})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playLevelUp();
                    onConfirm({
                      appearance: { ...appearance, name: appearance.name.trim() || 'Adventurer' },
                      title: selectedTitle,
                      trait: selectedTrait,
                      skillSet: selectedSkillSet,
                      startingFactionId: selectedFactionId,
                      startingCityId: factionCapital.id,
                    });
                  }}
                  className="px-6 py-3 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Descend Into Aethelgard
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

const ColorRow: React.FC<{ label: string; colors: string[]; value: string; onChange: (c: string) => void }> = ({
  label,
  colors,
  value,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-xs text-[#9CA3AF]">{label}</span>
    <div className="flex items-center gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`${label} ${c}`}
          className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
            value === c ? 'border-white scale-110' : 'border-[#2B3345]'
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  </div>
);
