import React, { useState } from 'react';
import { BIOME_CONFIG } from '../data/worldData';
import { BiomeId, City, Faction, TerritoryWarEvent, WorldEventLog } from '../types/game';
import { soundFX } from '../utils/sound';

interface WorldMapModalProps {
  cities: City[];
  factions: Faction[];
  currentCityId: string;
  playerFactionId: string;
  playerLevel: number;
  warEvents: TerritoryWarEvent[];
  worldLogs: WorldEventLog[];
  onTravelCity: (cityId: string) => void;
  onEnterDungeon: (biome: BiomeId, floor: number, warEvent?: TerritoryWarEvent) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  cities,
  factions,
  currentCityId,
  playerFactionId,
  playerLevel,
  warEvents,
  worldLogs,
  onTravelCity,
  onEnterDungeon,
  onClose,
}) => {
  const [selectedCityId, setSelectedCityId] = useState<string>(currentCityId);
  const [dungeonFloor, setDungeonFloor] = useState<number>(1);
  const selectedCity = cities.find((c) => c.id === selectedCityId) || cities[0];
  const selectedFaction = factions.find((f) => f.id === selectedCity.factionId);
  const activeWar = warEvents.find((w) => w.active);

  const biomeOrder: BiomeId[] = ['slime_caverns', 'sunken_ruins', 'crimson_sanctum', 'frostbound_spire'];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121621] border border-[#2B3345] rounded-xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252C3D]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">Overworld Atlas &amp; Dungeon Realms</h2>
            <p className="text-xs text-[#9CA3AF]">
              Travel between living cities, track shifting faction power, or enter active 3-day territory wars.
            </p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-[#1D2333] hover:bg-[#273045] border border-[#323C54] rounded-lg cursor-pointer"
          >
            Close Map
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 p-6">
          {/* Left: Interactive Fantasy SVG Map */}
          <div className="lg:col-span-8 space-y-4">
            <div className="relative bg-[#0B0E16] border border-[#252C3D] rounded-xl overflow-hidden">
              <svg viewBox="0 0 1000 540" className="w-full h-auto block">
                <defs>
                  <radialGradient id="seaGrad" cx="50%" cy="50%" r="70%">
                    <stop offset="0%" stopColor="#132238" />
                    <stop offset="100%" stopColor="#090D16" />
                  </radialGradient>
                </defs>
                <rect width="1000" height="540" fill="url(#seaGrad)" />

                {/* Fantasy Continent Landmasses */}
                <path
                  d="M 140,260 Q 220,120 430,85 Q 640,55 780,150 Q 890,260 850,410 Q 700,480 480,450 Q 260,485 150,410 Z"
                  fill="#19212D"
                  stroke="#2E3A4E"
                  strokeWidth="3"
                />
                {/* Northern Frost Shelf */}
                <path
                  d="M 330,95 Q 490,45 650,105 Q 590,175 490,180 Q 370,175 330,95 Z"
                  fill="#223042"
                  opacity="0.85"
                />
                {/* Eastern Obsidian Ridge */}
                <path
                  d="M 650,240 Q 820,220 845,380 Q 740,445 640,390 Z"
                  fill="#291B23"
                  opacity="0.85"
                />

                {/* Trade Roads between Cities */}
                <g stroke="#5A4B35" strokeWidth="2.5" strokeDasharray="6 5" opacity="0.7">
                  <line x1="460" y1="280" x2="350" y2="215" />
                  <line x1="460" y1="280" x2="210" y2="390" />
                  <line x1="460" y1="280" x2="770" y2="360" />
                  <line x1="460" y1="280" x2="490" y2="110" />
                  <line x1="350" y1="215" x2="490" y2="110" />
                </g>

                {/* Active 3-Day War Dungeon Marker */}
                {activeWar && (
                  <g transform="translate(595, 225)" className="cursor-pointer" onClick={() => onEnterDungeon(activeWar.biome, Math.max(1, Math.floor(playerLevel / 2)), activeWar)}>
                    <circle r="24" fill="rgba(220, 38, 38, 0.2)" stroke="#EF4444" strokeWidth="2" />
                    <polygon points="0,-13 11,8 -11,8" fill="#EF4444" />
                    <text y="24" textAnchor="middle" fill="#FCA5A5" fontSize="11" fontWeight="600">
                      WAR: {activeWar.dungeonName} ({activeWar.dayRemaining.toFixed(1)}d)
                    </text>
                  </g>
                )}

                {/* Cities */}
                {cities.map((c) => {
                  const fac = factions.find((f) => f.id === c.factionId);
                  const isCurrent = c.id === currentCityId;
                  const isSelected = c.id === selectedCityId;
                  const color = c.ruined ? '#64748B' : fac?.color || '#D4A34B';
                  return (
                    <g
                      key={c.id}
                      transform={`translate(${c.mapX}, ${c.mapY})`}
                      onClick={() => {
                        soundFX.playClick();
                        setSelectedCityId(c.id);
                      }}
                      className="cursor-pointer"
                    >
                      {isSelected && <circle r="22" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="3 3" />}
                      <circle r={isCurrent ? 14 : 11} fill="#0B0D13" stroke={color} strokeWidth="3" />
                      <circle r={c.tier * 2.3} fill={color} />
                      <text y="-18" textAnchor="middle" fill="#EAE6DF" fontSize="12" fontWeight="700">
                        {c.name} {isCurrent ? '(Here)' : ''}
                      </text>
                      <text y="26" textAnchor="middle" fill="#9CA3AF" fontSize="10">
                        {c.ruined ? 'Ruined' : `Tier ${c.tier}`} · {fac?.name.split(' ').slice(-1)[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active 3-Day War Banner */}
            {activeWar && (
              <div className="bg-[#1C141A] border border-[#C93B4A]/50 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#F87171] uppercase tracking-wider mb-1">
                    Active 3-Day Territory War · {activeWar.dayRemaining.toFixed(1)} Days Left
                  </div>
                  <div className="font-display text-base font-bold text-[#F5EFE6]">{activeWar.dungeonName}</div>
                  <div className="text-xs text-[#C6C2BA] mt-1">
                    Hold the Entrance Control Zone or plant your banner at the Core to win exclusive delving rights and material shipments!
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <span className="text-xs text-[#9CA3AF]">Control:</span>
                    <div className="w-48 h-2.5 bg-[#0B0D13] rounded-full overflow-hidden border border-[#2B3345]">
                      <div
                        className="h-full bg-[#D4A34B] transition-all"
                        style={{ width: `${Math.max(5, Math.min(100, (activeWar.controlMeter + 100) / 2))}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-[#D4A34B]">{activeWar.controlMeter > 0 ? `+${activeWar.controlMeter}` : activeWar.controlMeter}</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    soundFX.playWarHorn();
                    onEnterDungeon(activeWar.biome, Math.max(1, Math.floor(playerLevel / 2)), activeWar);
                  }}
                  className="px-5 py-2.5 bg-[#C93B4A] hover:bg-[#DC4B5A] text-white font-semibold text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join War Delve
                </button>
              </div>
            )}

            {/* Factions Standing & World Chronicle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-4">
                <h3 className="font-display text-sm font-semibold mb-2.5 text-[#EAE6DF]">Kingdom Power Balance</h3>
                <div className="space-y-2">
                  {factions.map((f) => (
                    <div key={f.id} className="flex items-center justify-between text-xs py-1 border-b border-[#202738] last:border-0">
                      <span className="font-medium" style={{ color: f.color }}>
                        {f.name} {f.id === playerFactionId ? '(Yours)' : ''}
                      </span>
                      <span className="font-mono-num text-[#9CA3AF]">
                        {f.status} · War {f.warScore}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-4">
                <h3 className="font-display text-sm font-semibold mb-2.5 text-[#EAE6DF]">World Chronicle</h3>
                <div className="space-y-1.5 max-h-32 overflow-y-auto text-xs text-[#B8B4AC]">
                  {worldLogs.slice(0, 6).map((log) => (
                    <div key={log.id}>
                      <span className="font-mono-num text-[#D4A34B]">Day {log.day}:</span> {log.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Selected Region Details & Dungeon Launchpad */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-5">
              <div className="text-xs text-[#D4A34B] mb-1">{selectedCity.regionName}</div>
              <h3 className="font-display text-xl font-bold text-[#F5EFE6]">{selectedCity.name}</h3>
              <div className="text-xs text-[#9CA3AF] mt-1 mb-3">
                {selectedFaction?.name} · Tier {selectedCity.tier}{' '}
                {selectedCity.tier === 3 ? 'Grand Capital' : selectedCity.tier === 2 ? 'Thriving Town' : 'Struggling Outpost'}
              </div>
              <p className="text-xs text-[#C6C2BA] leading-relaxed mb-4">{selectedCity.description}</p>

              <div className="grid grid-cols-2 gap-2 text-xs mb-4 bg-[#0E121B] p-3 rounded-lg border border-[#222938]">
                <div>
                  <span className="text-[#9CA3AF]">Prosperity</span>
                  <div className="font-mono-num text-sm font-semibold text-[#D4A34B]">{selectedCity.prosperity} / 300</div>
                </div>
                <div>
                  <span className="text-[#9CA3AF]">Population</span>
                  <div className="font-mono-num text-sm font-semibold text-[#EAE6DF]">{selectedCity.population.toLocaleString()}</div>
                </div>
              </div>

              {selectedCity.id !== currentCityId ? (
                <button
                  onClick={() => {
                    soundFX.playClick();
                    onTravelCity(selectedCity.id);
                  }}
                  className="w-full py-2.5 bg-[#D4A34B] hover:bg-[#E2B55E] text-[#0B0D13] font-semibold text-xs rounded-lg cursor-pointer"
                >
                  Travel to {selectedCity.name}
                </button>
              ) : (
                <div className="text-center py-2 text-xs text-[#2FA877] border border-[#2FA877]/30 rounded-lg bg-[#2FA877]/10">
                  Currently Stationed Here
                </div>
              )}
            </div>

            {/* Procedural Dungeon Selector */}
            <div className="bg-[#161B28] border border-[#252C3D] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold">Delve Procedural Dungeon</h3>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#9CA3AF]">Depth:</span>
                  {[1, 2, 3, 5].map((fl) => (
                    <button
                      key={fl}
                      onClick={() => setDungeonFloor(fl)}
                      className={`px-2 py-0.5 rounded font-mono-num cursor-pointer ${
                        dungeonFloor === fl ? 'bg-[#D4A34B] text-[#0B0D13] font-semibold' : 'bg-[#0E121B] text-[#9CA3AF]'
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {biomeOrder.map((bId) => {
                  const cfg = BIOME_CONFIG[bId];
                  return (
                    <div key={bId} className="p-3 bg-[#0E121B] border border-[#242B3D] rounded-lg flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#EAE6DF] truncate">{cfg.name}</div>
                        <div className="text-[11px] text-[#9CA3AF]">Rec. Lv {cfg.recommendedLevel + (dungeonFloor - 1) * 2}</div>
                      </div>
                      <button
                        onClick={() => {
                          soundFX.playSpell();
                          onEnterDungeon(bId, dungeonFloor);
                        }}
                        className="px-3.5 py-1.5 bg-[#222938] hover:bg-[#D4A34B] hover:text-[#0B0D13] text-[#EAE6DF] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Delve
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
