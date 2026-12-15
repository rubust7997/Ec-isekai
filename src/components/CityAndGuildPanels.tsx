import React, { useState } from 'react';
import { ASSETS, GUILD_RANKS, SHOP_CONSUMABLES } from '../data/worldData';
import {
  CGSceneData,
  City,
  ConsumableItem,
  DungeonArtifact,
  EquipmentItem,
  Faction,
  GameNpc,
  GuildQuest,
  GuildRank,
  HousingState,
  PartyBanner,
  TimeOfDay,
} from '../types/game';
import { RARITY_COLORS } from '../utils/isoRenderer';
import { soundFX } from '../utils/sound';

/* -----------------------------------------------------------
   Party Banner SVG Renderer
----------------------------------------------------------- */
export const PartyBannerSvg: React.FC<{ banner: PartyBanner; size?: number }> = ({ banner, size = 56 }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 64 74" className="shrink-0">
    {banner.shieldShape === 'heater' && (
      <path d="M8,6 H56 V36 C56,54 32,68 32,68 C32,68 8,54 8,36 Z" fill={banner.primaryColor} stroke={banner.secondaryColor} strokeWidth="4" />
    )}
    {banner.shieldShape === 'kite' && (
      <path d="M12,6 H52 L56,28 L32,70 L8,28 Z" fill={banner.primaryColor} stroke={banner.secondaryColor} strokeWidth="4" />
    )}
    {banner.shieldShape === 'crest' && (
      <path d="M10,10 L32,4 L54,10 L50,48 L32,68 L14,48 Z" fill={banner.primaryColor} stroke={banner.secondaryColor} strokeWidth="4" />
    )}
    {banner.emblem === 'sword' && (
      <path d="M32,16 L36,42 H28 Z M24,42 H40 V46 H34 V54 H30 V46 H24 Z" fill={banner.secondaryColor} />
    )}
    {banner.emblem === 'crown' && (
      <path d="M18,44 L20,24 L28,34 L32,20 L36,34 L44,24 L46,44 Z" fill={banner.secondaryColor} />
    )}
    {banner.emblem === 'flame' && (
      <path d="M32,16 C40,26 44,34 40,46 C36,52 28,52 24,46 C20,36 26,26 32,16 Z" fill={banner.secondaryColor} />
    )}
    {banner.emblem === 'crescent' && (
      <path d="M37,18 A16,16 0 1,0 37,50 A12,14 0 1,1 37,18 Z" fill={banner.secondaryColor} />
    )}
    {banner.emblem === 'wolf' && (
      <polygon points="20,44 22,22 29,30 35,30 42,22 44,44 32,52" fill={banner.secondaryColor} />
    )}
  </svg>
);

/* -----------------------------------------------------------
   NPC Dialogue & Romance Modal
----------------------------------------------------------- */
interface NpcDialogueModalProps {
  npc: GameNpc;
  timeOfDay: TimeOfDay;
  consumables: ConsumableItem[];
  companions: string[];
  hasHouse: boolean;
  cityTier: 1 | 2 | 3;
  onGiveGift: (npcId: string, itemId: string) => void;
  onToggleCompanion: (npcId: string) => void;
  onTriggerRomanceEvent: (npc: GameNpc, stage: 1 | 2 | 3) => void;
  onClose: () => void;
}

export const NpcDialogueModal: React.FC<NpcDialogueModalProps> = ({
  npc,
  timeOfDay,
  consumables,
  companions,
  hasHouse,
  cityTier,
  onGiveGift,
  onToggleCompanion,
  onTriggerRomanceEvent,
  onClose,
}) => {
  const [rumorIdx, setRumorIdx] = useState(0);
  const [imgErr, setImgErr] = useState(false);
  const gifts = consumables.filter((c) => c.type === 'gift' || (c.giftTags && c.giftTags.length > 0));
  const isCompanion = companions.includes(npc.id);

  const canHeart1 = npc.isRomanceable && npc.affinity >= 35 && !npc.unlockedEvents.includes('heart_1');
  const canHotSpring = npc.isRomanceable && npc.affinity >= 60 && cityTier >= 2 && !npc.unlockedEvents.includes('heart_2');
  const canCottageNight = npc.isRomanceable && npc.affinity >= 85 && hasHouse && !npc.unlockedEvents.includes('heart_3');

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-3xl w-full overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Portrait */}
        <div className="md:col-span-5 bg-[#0D1018] border-b md:border-b-0 md:border-r border-[#252C3D] flex flex-col">
          {npc.portraitUrl && !imgErr ? (
            <img
              src={npc.portraitUrl}
              alt={npc.name}
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-full h-72 md:h-full object-cover object-top"
            />
          ) : (
            <div className="flex-1 min-h-56 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#1A2133] to-[#0D1018]">
              <div
                className="w-24 h-24 rounded-full border-2 flex items-center justify-center text-3xl font-display font-bold mb-3"
                style={{ backgroundColor: npc.appearance.outfitColor, borderColor: npc.appearance.accentColor }}
              >
                {npc.name[0]}
              </div>
              <div className="text-xs text-[#9CA3AF]">{npc.title}</div>
            </div>
          )}
        </div>

        {/* Right Conversation & Actions */}
        <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F5EFE6]">{npc.name}</h2>
                <div className="text-xs text-[#D4A34B]">
                  {npc.title} · District: {npc.schedule[timeOfDay.toLowerCase() as keyof typeof npc.schedule]}
                </div>
              </div>
              <button
                onClick={onClose}
                className="px-3 py-1.5 text-xs bg-[#1C2232] hover:bg-[#273045] rounded-md cursor-pointer"
              >
                Leave
              </button>
            </div>

            {/* Affinity Meter */}
            <div className="my-3 bg-[#0B0D13] p-3 rounded-lg border border-[#222938]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#9CA3AF]">
                  {npc.isRomanceable ? 'Romance Affinity' : 'Trust & Camaraderie'}
                </span>
                <span className="font-mono-num text-[#F472B6] font-semibold">{npc.affinity} / 100</span>
              </div>
              <div className="h-2 bg-[#1A202E] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#D4A34B] to-[#EC4899] transition-all"
                  style={{ width: `${Math.min(100, npc.affinity)}%` }}
                />
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-1.5">
                Support Perk: <span className="text-[#EAE6DF]">{npc.supportPerk}</span>
              </div>
            </div>

            {/* Greeting / Rumor */}
            <div className="bg-[#181D2B] border border-[#262E40] rounded-lg p-4 text-sm text-[#EAE6DF] leading-relaxed">
              "{rumorIdx === 0 ? npc.greetings[timeOfDay] : npc.rumors[(rumorIdx - 1) % npc.rumors.length]}"
            </div>
            <button
              onClick={() => setRumorIdx((i) => i + 1)}
              className="mt-2 text-xs text-[#4DA6E8] hover:underline cursor-pointer"
            >
              Ask about local news &amp; rumors
            </button>
          </div>

          {/* Romance Events */}
          {(canHeart1 || canHotSpring || canCottageNight) && (
            <div className="space-y-2 border-t border-[#252C3D] pt-3">
              <div className="text-xs font-semibold text-[#F472B6]">Unlocked Special Event</div>
              {canHeart1 && (
                <button
                  onClick={() => onTriggerRomanceEvent(npc, 1)}
                  className="w-full py-2 px-3 bg-[#EC4899]/20 hover:bg-[#EC4899]/30 border border-[#EC4899]/50 text-[#FBCFE8] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Heart-to-Heart Conversation (Affinity 35+)
                </button>
              )}
              {canHotSpring && (
                <button
                  onClick={() => onTriggerRomanceEvent(npc, 2)}
                  className="w-full py-2 px-3 bg-[#D4A34B]/20 hover:bg-[#D4A34B]/30 border border-[#D4A34B]/50 text-[#FEF08A] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Invite to Cedar Hot Springs Event (CG Scene)
                </button>
              )}
              {canCottageNight && (
                <button
                  onClick={() => onTriggerRomanceEvent(npc, 3)}
                  className="w-full py-2 px-3 bg-[#C93B4A]/25 hover:bg-[#C93B4A]/35 border border-[#C93B4A]/60 text-[#FECDD3] text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cozy Night at Your Residence (Bonded Event)
                </button>
              )}
            </div>
          )}

          {/* Gifts & Party Recruitment */}
          <div className="border-t border-[#252C3D] pt-3 space-y-3">
            {gifts.length > 0 && (
              <div>
                <div className="text-xs text-[#9CA3AF] mb-1.5">Give Gift ({npc.likedTags.join(', ')} preferred)</div>
                <div className="flex flex-wrap gap-2">
                  {gifts.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => {
                        soundFX.playLoot(true);
                        onGiveGift(npc.id, g.id);
                      }}
                      className="px-2.5 py-1.5 bg-[#1B2233] hover:bg-[#27314A] border border-[#2F3952] rounded text-xs cursor-pointer"
                    >
                      {g.name} ({g.quantity})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {npc.isRecruitable && (
              <button
                onClick={() => {
                  soundFX.playClick();
                  onToggleCompanion(npc.id);
                }}
                className={`w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                  isCompanion
                    ? 'bg-[#262E40] text-[#EAE6DF] hover:bg-[#343E54]'
                    : 'bg-[#2FA877] text-[#0B0D13] hover:bg-[#3AC28B]'
                }`}
              >
                {isCompanion ? 'Dismiss from Active Party' : 'Recruit to Active Party'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* -----------------------------------------------------------
   CG Event Scene Viewer
----------------------------------------------------------- */
export const CGViewerModal: React.FC<{ scene: CGSceneData; onClose: () => void }> = ({ scene, onClose }) => {
  const [lineIdx, setLineIdx] = useState(0);
  const [imgErr, setImgErr] = useState(false);
  const isLast = lineIdx >= scene.lines.length - 1;

  return (
    <div className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full bg-[#121621] border border-[#D4A34B]/40 rounded-xl overflow-hidden shadow-2xl">
        <div className="relative h-72 sm:h-96 bg-[#0B0D13]">
          {scene.imageUrl && !imgErr ? (
            <img
              src={scene.imageUrl}
              alt={scene.title}
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#2B1B2E] via-[#171E33] to-[#2E1E16] flex flex-col items-center justify-center p-8 text-center">
              <div className="font-display text-2xl text-[#D4A34B] mb-2">{scene.title}</div>
              <div className="text-xs text-[#C6C2BA]">Illustrated Memory with {scene.npcName}</div>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#121621] to-transparent" />
          <div className="absolute top-4 left-4 px-3 py-1 bg-[#0B0D13]/80 border border-[#D4A34B]/40 rounded text-xs font-display text-[#F5E6C4]">
            {scene.title}
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-xs font-semibold text-[#F472B6]">{scene.npcName}</div>
          <p className="text-sm sm:text-base text-[#EAE6DF] leading-relaxed min-h-14">{scene.lines[lineIdx]}</p>

          <div className="flex items-center justify-between pt-2 border-t border-[#252C3D]">
            <span className="text-xs text-[#2FA877]">{isLast ? scene.rewardText : `Scene ${lineIdx + 1} / ${scene.lines.length}`}</span>
            <button
              onClick={() => {
                soundFX.playClick();
                if (isLast) onClose();
                else setLineIdx((i) => i + 1);
              }}
              className="px-5 py-2 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
            >
              {isLast ? 'Finish Memory' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -----------------------------------------------------------
   Adventurers Guild Panel (Party Registration, Banner, Rank F-SSS, Quests)
----------------------------------------------------------- */
interface GuildModalProps {
  banner: PartyBanner;
  guildPoints: number;
  guildRank: GuildRank;
  quests: GuildQuest[];
  npcs: GameNpc[];
  companions: string[];
  onSaveBanner: (b: PartyBanner) => void;
  onClaimQuest: (questId: string) => void;
  onToggleCompanion: (npcId: string) => void;
  onClose: () => void;
}

export const GuildModal: React.FC<GuildModalProps> = ({
  banner,
  guildPoints,
  guildRank,
  quests,
  npcs,
  companions,
  onSaveBanner,
  onClaimQuest,
  onToggleCompanion,
  onClose,
}) => {
  const [draft, setDraft] = useState<PartyBanner>(banner);
  const rankIdx = GUILD_RANKS.findIndex((r) => r.rank === guildRank);
  const nextRank = GUILD_RANKS[rankIdx + 1];
  const currentRankObj = GUILD_RANKS[rankIdx];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252C3D]">
          <div>
            <h2 className="font-display text-xl font-bold">Adventurers Guild Hall</h2>
            <p className="text-xs text-[#9CA3AF]">
              Rank {guildRank} ({currentRankObj.title}) · Guild Points: {guildPoints}
              {nextRank ? ` / ${nextRank.minPoints} for Rank ${nextRank.rank}` : ' · Maximum Rank'}
            </p>
          </div>
          <button onClick={onClose} className="px-4 py-2 text-xs bg-[#1C2232] hover:bg-[#273045] rounded-lg cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Party Registration & Banner Designer */}
          <div className="lg:col-span-5 bg-[#161B28] border border-[#252C3D] rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-semibold">Party Registration &amp; Banner</h3>
            <div className="flex items-center gap-4 bg-[#0E121B] p-4 rounded-lg border border-[#222938]">
              <PartyBannerSvg banner={draft} size={60} />
              <div>
                <div className="font-display text-base font-bold text-[#F5EFE6]">
                  {draft.partyName || 'Unnamed Party'}
                </div>
                <div className="text-xs text-[#D4A34B]">
                  {draft.registered ? `Registered · Rank ${guildRank}` : 'Unregistered Freelancers'}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Party Name</label>
              <input
                type="text"
                maxLength={28}
                value={draft.partyName}
                onChange={(e) => setDraft({ ...draft, partyName: e.target.value })}
                className="w-full px-3 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Shield Shape</label>
                <select
                  value={draft.shieldShape}
                  onChange={(e) => setDraft({ ...draft, shieldShape: e.target.value as PartyBanner['shieldShape'] })}
                  className="w-full px-3 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-xs"
                >
                  <option value="heater">Heater Shield</option>
                  <option value="kite">Kite Shield</option>
                  <option value="crest">Royal Crest</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Emblem</label>
                <select
                  value={draft.emblem}
                  onChange={(e) => setDraft({ ...draft, emblem: e.target.value as PartyBanner['emblem'] })}
                  className="w-full px-3 py-2 bg-[#0B0D13] border border-[#2B3345] rounded-lg text-xs"
                >
                  <option value="sword">Blade</option>
                  <option value="crown">Crown</option>
                  <option value="flame">Flame</option>
                  <option value="crescent">Crescent</option>
                  <option value="wolf">Wolf</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span>Banner Colors</span>
              <div className="flex items-center gap-3">
                <input type="color" value={draft.primaryColor} onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })} />
                <input type="color" value={draft.secondaryColor} onChange={(e) => setDraft({ ...draft, secondaryColor: e.target.value })} />
              </div>
            </div>

            <button
              onClick={() => {
                soundFX.playLevelUp();
                onSaveBanner({ ...draft, partyName: draft.partyName.trim() || 'Dawnbreakers', registered: true });
              }}
              className="w-full py-2.5 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
            >
              {banner.registered ? 'Update Party Charter' : 'Register Party at Guild'}
            </button>
          </div>

          {/* Guild Contracts & Party Roster */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-semibold">Active Guild Contracts</h3>
              {quests.map((q) => (
                <div key={q.id} className="p-3.5 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#F5EFE6]">
                      {q.title} <span className="text-xs text-[#D4A34B] ml-1">Rank {q.minRank}+</span>
                    </div>
                    <p className="text-xs text-[#9CA3AF] mt-0.5">{q.description}</p>
                    <div className="text-xs font-mono-num text-[#B8B4AC] mt-1">
                      Progress: {Math.min(q.progress, q.targetCount)} / {q.targetCount} · Reward: {q.rewardGold}g, {q.rewardGuildPoints} GP
                    </div>
                  </div>
                  {q.completed && !q.claimed ? (
                    <button
                      onClick={() => {
                        soundFX.playCoin();
                        onClaimQuest(q.id);
                      }}
                      className="px-4 py-2 bg-[#2FA877] text-[#0B0D13] font-semibold text-xs rounded-lg shrink-0 cursor-pointer"
                    >
                      Claim
                    </button>
                  ) : (
                    <span className="text-xs text-[#64748B] shrink-0">{q.claimed ? 'Completed' : 'In Progress'}</span>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-5">
              <h3 className="font-display text-base font-semibold mb-3">Recruitable Companions ({companions.length}/2 Active)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {npcs
                  .filter((n) => n.isRecruitable)
                  .map((n) => {
                    const active = companions.includes(n.id);
                    return (
                      <div key={n.id} className="p-3 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{n.name}</div>
                          <div className="text-[11px] text-[#9CA3AF] truncate">{n.combatArchetype} · Aff {n.affinity}</div>
                        </div>
                        <button
                          onClick={() => {
                            soundFX.playClick();
                            onToggleCompanion(n.id);
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer shrink-0 ${
                            active ? 'bg-[#C93B4A]/20 text-[#FCA5A5] border border-[#C93B4A]/40' : 'bg-[#222938] hover:bg-[#2FA877] hover:text-[#0B0D13]'
                          }`}
                        >
                          {active ? 'Dismiss' : 'Recruit'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -----------------------------------------------------------
   City Service & Housing Modal
----------------------------------------------------------- */
interface CityServiceModalProps {
  serviceType: 'blacksmith' | 'market' | 'apothecary' | 'tavern' | 'palace' | 'bathhouse' | 'house' | 'shrine';
  city: City;
  faction: Faction;
  gold: number;
  housing: HousingState;
  inventoryEquip: EquipmentItem[];
  equippedMainhand?: EquipmentItem;
  artifacts: DungeonArtifact[];
  blacksmithAffinity: number;
  shopGear: EquipmentItem[];
  onBuyGear: (item: EquipmentItem) => void;
  onSellGear: (itemId: string) => void;
  onReforgeMainhand: () => void;
  onBuyConsumable: (templateId: string) => void;
  onDonateGoldToCity: (amount: number) => void;
  onDonateArtifact: (artifactId: string) => void;
  onBuyOrUpgradeHouse: () => void;
  onUpgradeFurniture: (key: keyof HousingState['furniture']) => void;
  onRestAtHome: () => void;
  onBrewPotion: () => void;
  onUseBathhouse: () => void;
  onClose: () => void;
}

export const CityServiceModal: React.FC<CityServiceModalProps> = ({
  serviceType,
  city,
  faction,
  gold,
  housing,
  inventoryEquip,
  equippedMainhand,
  artifacts,
  blacksmithAffinity,
  shopGear,
  onBuyGear,
  onSellGear,
  onReforgeMainhand,
  onBuyConsumable,
  onDonateGoldToCity,
  onDonateArtifact,
  onBuyOrUpgradeHouse,
  onUpgradeFurniture,
  onRestAtHome,
  onBrewPotion,
  onUseBathhouse,
  onClose,
}) => {
  const freeReforge = blacksmithAffinity >= 50;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252C3D]">
          <div>
            <h2 className="font-display text-xl font-bold capitalize">{serviceType} — {city.name}</h2>
            <p className="text-xs text-[#9CA3AF]">
              Purse: <span className="font-mono-num text-[#D4A34B]">{gold}g</span> · City Tier {city.tier} ({city.prosperity}/300 Prosperity)
            </p>
          </div>
          <button onClick={onClose} className="px-4 py-2 text-xs bg-[#1C2232] hover:bg-[#273045] rounded-lg cursor-pointer">
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {serviceType === 'blacksmith' && (
            <div className="space-y-5">
              {equippedMainhand && (
                <div className="p-4 bg-[#181D2B] border border-[#D4A34B]/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#D4A34B]">Brighid's Runic Anvil</div>
                    <div className="text-sm font-semibold">Reforge {equippedMainhand.name} (+4 ATK/MATK)</div>
                    <div className="text-xs text-[#9CA3AF]">
                      {freeReforge ? 'Free courtesy of Brighid (Affinity 50+)!' : 'Cost: 120g'}
                    </div>
                  </div>
                  <button
                    onClick={onReforgeMainhand}
                    disabled={!freeReforge && gold < 120}
                    className="px-4 py-2 bg-[#D4A34B] disabled:opacity-40 text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                  >
                    Reforge Weapon
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold mb-2">Forge Stock (Tier {city.tier})</h3>
                  <div className="space-y-2">
                    {shopGear.map((item) => (
                      <div key={item.id} className="p-3 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate" style={{ color: RARITY_COLORS[item.rarity] }}>
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF]">
                            {item.slot} · {Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(', ')}
                          </div>
                        </div>
                        <button
                          onClick={() => onBuyGear(item)}
                          disabled={gold < item.value}
                          className="px-3 py-1.5 bg-[#222938] hover:bg-[#D4A34B] hover:text-[#0B0D13] disabled:opacity-40 text-xs font-mono-num rounded cursor-pointer shrink-0"
                        >
                          {item.value}g
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-sm font-semibold mb-2">Sell Backpack Gear</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {inventoryEquip.length === 0 && <p className="text-xs text-[#64748B]">No unequipped gear in pack.</p>}
                    {inventoryEquip.map((item) => {
                      const sellPrice = Math.max(8, Math.round(item.value * 0.55));
                      return (
                        <div key={item.id} className="p-3 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate" style={{ color: RARITY_COLORS[item.rarity] }}>
                              {item.name}
                            </div>
                          </div>
                          <button
                            onClick={() => onSellGear(item.id)}
                            className="px-3 py-1.5 bg-[#1E293B] hover:bg-[#2FA877] hover:text-[#0B0D13] text-xs font-mono-num rounded cursor-pointer shrink-0"
                          >
                            +{sellPrice}g
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {(serviceType === 'market' || serviceType === 'apothecary' || serviceType === 'tavern') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SHOP_CONSUMABLES.filter((c) =>
                serviceType === 'market'
                  ? c.type === 'food' || c.type === 'gift'
                  : serviceType === 'apothecary'
                  ? c.type === 'potion' || c.type === 'cure'
                  : c.type === 'food' || c.type === 'gift' || c.type === 'potion'
              ).map((item) => (
                <div key={item.templateId} className="p-3.5 bg-[#0E121B] border border-[#222938] rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F5EFE6]">{item.name}</div>
                    <div className="text-xs text-[#9CA3AF] mt-0.5">{item.description}</div>
                  </div>
                  <button
                    onClick={() => {
                      soundFX.playCoin();
                      onBuyConsumable(item.templateId);
                    }}
                    disabled={gold < item.value}
                    className="px-3.5 py-2 bg-[#D4A34B] disabled:opacity-40 text-[#0B0D13] font-semibold font-mono-num text-xs rounded-lg shrink-0 cursor-pointer"
                  >
                    {item.value}g
                  </button>
                </div>
              ))}
            </div>
          )}

          {serviceType === 'palace' && (
            <div className="space-y-5">
              <div className="p-5 bg-[#181D2B] border border-[#D4A34B]/40 rounded-xl">
                <div className="text-xs text-[#D4A34B] uppercase tracking-wider mb-1">{faction.name}</div>
                <h3 className="font-display text-lg font-bold mb-2">Kingdom Prosperity &amp; Infrastructure</h3>
                <p className="text-xs text-[#C6C2BA] leading-relaxed mb-4">
                  Tier 1 (0-99): Muddy Outpost · Tier 2 (100-199): Cobblestone Town &amp; Hot Springs · Tier 3 (200+): Grand Capital with Marble Statues &amp; Elite Patrons.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => onDonateGoldToCity(150)}
                    disabled={gold < 150}
                    className="px-4 py-2.5 bg-[#D4A34B] disabled:opacity-40 text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                  >
                    Fund City Works (150g → +18 Prosperity)
                  </button>
                </div>
              </div>

              <div>
                <h3 className="font-display text-base font-semibold mb-2">Donate Stored Dungeon Artifacts</h3>
                {artifacts.length === 0 ? (
                  <p className="text-xs text-[#9CA3AF]">No un-donated Dungeon Artifacts in your vault. Clear a Dungeon Boss and extract its Core!</p>
                ) : (
                  <div className="space-y-2.5">
                    {artifacts.map((art) => (
                      <div key={art.id} className="p-4 bg-[#0E121B] border border-[#D4A34B]/30 rounded-lg flex items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-[#F59E0B]">{art.name}</div>
                          <div className="text-xs text-[#9CA3AF]">
                            +{art.prosperityValue} City Prosperity · +{art.warScoreValue} Faction War Score
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            soundFX.playLevelUp();
                            onDonateArtifact(art.id);
                          }}
                          className="px-4 py-2 bg-[#2FA877] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                        >
                          Donate to Crown
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {(serviceType === 'bathhouse' || serviceType === 'shrine') && (
            <div className="p-6 bg-[#181D2B] border border-[#262E40] rounded-xl text-center space-y-4">
              <h3 className="font-display text-lg font-bold">
                {serviceType === 'bathhouse' ? 'Cedar Mineral Hot Springs' : 'World-Tree Sanctuary'}
              </h3>
              <p className="text-sm text-[#C6C2BA] max-w-lg mx-auto">
                {serviceType === 'bathhouse'
                  ? 'Soak away dungeon fatigue, cleanse illnesses, and restore full vitality (45g).'
                  : 'Offer a silent prayer at the shrine to fully restore HP, MP, and gain a brief blessing.'}
              </p>
              <button
                onClick={() => {
                  soundFX.playSpell();
                  onUseBathhouse();
                }}
                className="px-6 py-2.5 bg-[#4DA6E8] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
              >
                {serviceType === 'bathhouse' ? 'Soak in Hot Spring (45g)' : 'Receive Blessing (Free)'}
              </button>
            </div>
          )}

          {serviceType === 'house' && (
            <div className="space-y-5">
              {!housing.owned ? (
                <div className="p-6 bg-[#181D2B] border border-[#262E40] rounded-xl text-center space-y-3">
                  <h3 className="font-display text-lg font-bold">Dilapidated Adventurer Cottage</h3>
                  <p className="text-xs text-[#C6C2BA] max-w-md mx-auto">
                    Purchase your own residence in {city.name} for 350g. Unlocks Rest Buffs, Alchemy Brewing, Gear Stash, and Cozy Romance Nights!
                  </p>
                  <button
                    onClick={onBuyOrUpgradeHouse}
                    disabled={gold < 350}
                    className="px-6 py-2.5 bg-[#D4A34B] disabled:opacity-40 text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                  >
                    Buy Deed (350g)
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-[#181D2B] border border-[#D4A34B]/40 rounded-xl flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="font-display text-lg font-bold">Estate Tier {housing.tier} / 4</div>
                      <div className="text-xs text-[#9CA3AF]">
                        Materials Stock: {housing.materialStock} (War victories ship bonus materials here)
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={onRestAtHome}
                        className="px-4 py-2 bg-[#2FA877] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                      >
                        Sleep &amp; Advance Day (Well Rested Buff)
                      </button>
                      {housing.tier < 4 && (
                        <button
                          onClick={onBuyOrUpgradeHouse}
                          disabled={gold < housing.tier * 300}
                          className="px-4 py-2 bg-[#D4A34B] disabled:opacity-40 text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                        >
                          Expand House ({housing.tier * 300}g)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FurnitureCard
                      title="Canopy Feather Bed"
                      level={housing.furniture.bedLevel}
                      max={3}
                      effect="Resting grants +15% to +35% XP & Full HP/MP"
                      cost={160 + housing.furniture.bedLevel * 120}
                      gold={gold}
                      onUpgrade={() => onUpgradeFurniture('bedLevel')}
                    />
                    <FurnitureCard
                      title="Runic Weapon Rack"
                      level={housing.furniture.weaponRackLevel}
                      max={3}
                      effect="Passive +5 ATK/DEF per level from displayed arms"
                      cost={180 + housing.furniture.weaponRackLevel * 140}
                      gold={gold}
                      onUpgrade={() => onUpgradeFurniture('weaponRackLevel')}
                    />
                    <FurnitureCard
                      title="Alchemist Workbench"
                      level={housing.furniture.alchemyTableLevel}
                      max={3}
                      effect="Brew free Crimson Vitality Vials & Panaceas"
                      cost={190 + housing.furniture.alchemyTableLevel * 130}
                      gold={gold}
                      onUpgrade={() => onUpgradeFurniture('alchemyTableLevel')}
                      extraButton={
                        housing.furniture.alchemyTableLevel > 0 ? (
                          <button
                            onClick={onBrewPotion}
                            className="px-3 py-1 bg-[#4DA6E8] text-[#0B0D13] font-semibold text-xs rounded cursor-pointer"
                          >
                            Brew Vial
                          </button>
                        ) : undefined
                      }
                    />
                    <FurnitureCard
                      title="Private Cedar Bath"
                      level={housing.furniture.hotSpringLevel}
                      max={2}
                      effect="Cures all dungeon illnesses on rest & unlocks house scenes"
                      cost={260 + housing.furniture.hotSpringLevel * 220}
                      gold={gold}
                      onUpgrade={() => onUpgradeFurniture('hotSpringLevel')}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const FurnitureCard: React.FC<{
  title: string;
  level: number;
  max: number;
  effect: string;
  cost: number;
  gold: number;
  onUpgrade: () => void;
  extraButton?: React.ReactNode;
}> = ({ title, level, max, effect, cost, gold, onUpgrade, extraButton }) => (
  <div className="p-4 bg-[#0E121B] border border-[#222938] rounded-lg flex flex-col justify-between gap-3">
    <div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-[#F5EFE6]">{title}</span>
        <span className="font-mono-num text-xs text-[#D4A34B]">Lv {level}/{max}</span>
      </div>
      <p className="text-xs text-[#9CA3AF] mt-1">{effect}</p>
    </div>
    <div className="flex items-center justify-between gap-2">
      {extraButton || <span />}
      {level < max ? (
        <button
          onClick={onUpgrade}
          disabled={gold < cost}
          className="px-3 py-1.5 bg-[#222938] hover:bg-[#D4A34B] hover:text-[#0B0D13] disabled:opacity-40 text-xs font-mono-num rounded cursor-pointer"
        >
          Upgrade ({cost}g)
        </button>
      ) : (
        <span className="text-xs text-[#2FA877]">Maxed</span>
      )}
    </div>
  </div>
);
