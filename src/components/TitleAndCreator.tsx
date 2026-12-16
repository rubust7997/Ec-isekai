import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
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

const TITLE_ART_URL = '/assets/aistudio/image_ddb91c40.png';

interface TitleScreenProps {
  hasSave: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onClearSave: () => void;
  onNewGame: () => void;
  onContinue: () => void;
}

interface TitleMote {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  gold: boolean;
  phase: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  muted,
  onToggleMute,
  onClearSave,
  onNewGame,
  onContinue,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ nx: 0, ny: 0 });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [exited, setExited] = useState(false);
  const [particlesEnabled, setParticlesEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(() => soundFX.musicEnabled);
  const [musicActive, setMusicActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const particlesEnabledRef = useRef(particlesEnabled);
  particlesEnabledRef.current = particlesEnabled;

  useEffect(() => {
    soundFX.musicEnabled = musicEnabled;
    if (muted || !musicEnabled || exited) {
      soundFX.stopTitleMusic();
      setMusicActive(false);
      return;
    }

    const started = soundFX.startTitleMusic();
    setMusicActive(started);

    const handleUnlock = () => {
      if (muted || !soundFX.musicEnabled) return;
      const running = soundFX.startTitleMusic();
      setMusicActive(running || soundFX.isTitleMusicPlaying());
    };

    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [muted, musicEnabled, exited]);

  useEffect(() => {
    return () => {
      soundFX.stopTitleMusic();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Prepare clean cropped offscreen sprite-sheet from the attached 1024x1024 art:
    // - Keeps left 0..615px (mossy stone pillar, heroine, dungeon depth)
    // - Patches over static coin at (454..500, 140..190) from adjacent dark wall (398..444, 140..190)
    // - Excludes baked-in right mockup UI (starts at x=643)
    const CLEAN_W = 616;
    const CLEAN_H = 1024;
    let artCanvas: HTMLCanvasElement | null = null;

    const img = new Image();
    img.src = TITLE_ART_URL;
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = CLEAN_W;
      off.height = CLEAN_H;
      const octx = off.getContext('2d');
      if (!octx) return;

      octx.drawImage(img, 0, 0, CLEAN_W, CLEAN_H, 0, 0, CLEAN_W, CLEAN_H);

      // Invisibly patch over the static baked coin so we can animate a live spinning coin above her hand
      octx.drawImage(img, 396, 138, 52, 54, 452, 138, 52, 54);

      // Softly feather the right edge into the matching #0F071C dungeon brick backdrop
      const fadeGrad = octx.createLinearGradient(CLEAN_W - 72, 0, CLEAN_W, 0);
      fadeGrad.addColorStop(0, 'rgba(15, 7, 28, 0)');
      fadeGrad.addColorStop(1, 'rgba(15, 7, 28, 1)');
      octx.fillStyle = fadeGrad;
      octx.fillRect(CLEAN_W - 72, 0, 72, CLEAN_H);

      artCanvas = off;
    };

    const motes: TitleMote[] = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.018 + (i % 5) * 0.007,
      vx: (Math.random() - 0.5) * 0.008,
      size: i % 4 === 0 ? 4 : i % 2 === 0 ? 3 : 2,
      gold: i % 3 !== 0,
      phase: Math.random() * Math.PI * 2,
    }));

    let raf = 0;
    let last = performance.now();

    const drawPixelCoin = (
      c: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      radius: number,
      spinPhase: number
    ) => {
      const spinCos = Math.cos(spinPhase);
      const halfW = Math.max(2, Math.round(Math.abs(spinCos) * radius));
      const halfH = Math.round(radius);
      const px = Math.max(2, Math.round(radius / 9));

      c.save();
      c.imageSmoothingEnabled = false;

      // Warm pulsing golden aura around the coin
      const glow = c.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 3.1);
      glow.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
      glow.addColorStop(0.5, 'rgba(234, 179, 8, 0.10)');
      glow.addColorStop(1, 'rgba(234, 179, 8, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(cx, cy, radius * 3.1, 0, Math.PI * 2);
      c.fill();

      // Pixel-stepped spinning coin disc
      for (let dy = -halfH; dy <= halfH; dy += px) {
        const ny = dy / (halfH || 1);
        const spanX = Math.round(Math.sqrt(Math.max(0, 1 - ny * ny)) * halfW);
        for (let dx = -spanX; dx <= spanX; dx += px) {
          const nx = dx / (halfW || 1);
          const isEdge = Math.abs(dx) >= spanX - px || Math.abs(dy) >= halfH - px;
          const isRim = !isEdge && (Math.abs(nx) > 0.72 || Math.abs(ny) > 0.76);
          const isRune =
            !isEdge &&
            !isRim &&
            halfW > px * 2.5 &&
            (Math.abs(dx) <= px * 0.6 && Math.abs(dy) <= halfH * 0.45);

          if (isEdge) {
            c.fillStyle = '#0D0614';
          } else if (isRune) {
            c.fillStyle = '#92400E';
          } else if (isRim) {
            c.fillStyle = spinCos >= 0 ? '#CA8A04' : '#A16207';
          } else if (nx < -0.15 && ny < 0.1) {
            c.fillStyle = '#FEF08A';
          } else {
            c.fillStyle = '#FACC15';
          }
          c.fillRect(Math.round(cx + dx), Math.round(cy + dy), px, px);
        }
      }

      // Orbiting pixel star sparkle on specular peak
      if (Math.abs(spinCos) > 0.75) {
        const sx = Math.round(cx - halfW * 0.65);
        const sy = Math.round(cy - halfH * 0.65);
        c.fillStyle = '#FFFFFF';
        c.fillRect(sx - px, sy, px * 3, px);
        c.fillRect(sx, sy - px, px, px * 3);
      }

      c.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;

      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) || canvas.height !== Math.floor(rect.height)) {
        canvas.width = Math.max(320, Math.floor(rect.width));
        canvas.height = Math.max(240, Math.floor(rect.height));
      }
      const W = canvas.width;
      const H = canvas.height;

      // 1. Seamless dark violet dungeon stone brick backdrop matching #0F071C
      ctx.fillStyle = '#0F071C';
      ctx.fillRect(0, 0, W, H);

      const brickW = 84;
      const brickH = 42;
      ctx.lineWidth = 2;
      for (let row = 0; row * brickH < H + brickH; row++) {
        const y = row * brickH;
        const offX = (row % 2) * (brickW / 2);
        for (let col = -1; col * brickW < W + brickW; col++) {
          const x = col * brickW + offX;
          const seed = ((row * 17 + col * 31) & 7);
          ctx.fillStyle = seed === 0 ? '#160D26' : seed === 3 ? '#120A20' : '#10081D';
          ctx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        }
      }

      // Subtle atmospheric dungeon radial lighting on right-side menu area
      const ambGrad = ctx.createRadialGradient(W * 0.72, H * 0.45, 20, W * 0.72, H * 0.45, W * 0.45);
      ambGrad.addColorStop(0, 'rgba(67, 34, 108, 0.20)');
      ambGrad.addColorStop(1, 'rgba(11, 5, 20, 0.55)');
      ctx.fillStyle = ambGrad;
      ctx.fillRect(0, 0, W, H);

      // 2. Draw Heroine & Mossy Pillar Artwork on Left with subtle parallax + idle breath
      const parX = pointerRef.current.nx * -7;
      const parY = pointerRef.current.ny * -4;

      if (artCanvas) {
        const scale = Math.max(H / CLEAN_H, Math.min(W * 0.56 / CLEAN_W, H / CLEAN_H));
        const drawW = Math.round(CLEAN_W * scale);
        const drawH = Math.round(CLEAN_H * scale);
        const baseX = Math.round((W < 768 ? (W - drawW) * 0.2 : Math.max(0, W * 0.04)) + parX);
        const baseY = Math.round(H - drawH + parY * 0.5);

        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(artCanvas, baseX, baseY, drawW, drawH);

        // Flickering warm golden light radiating from her floating coin onto her hand & pillar
        const coinSrcX = 476;
        const coinSrcY = 162;
        const coinX = baseX + coinSrcX * scale;
        const coinY = baseY + coinSrcY * scale + Math.sin(t * 2.4) * (9 * scale);
        const handX = baseX + 462 * scale;
        const handY = baseY + 252 * scale;

        const palmGlow = ctx.createRadialGradient(handX, handY, 2, handX, handY, 110 * scale);
        const flicker = 0.14 + Math.sin(t * 5.3) * 0.03 + Math.sin(t * 9.1) * 0.015;
        palmGlow.addColorStop(0, `rgba(250, 204, 21, ${flicker})`);
        palmGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = palmGlow;
        ctx.beginPath();
        ctx.arc(handX, handY, 110 * scale, 0, Math.PI * 2);
        ctx.fill();

        // Spinning & bobbing pixel gold coin
        drawPixelCoin(ctx, coinX, coinY, Math.max(12, Math.round(19 * scale)), t * 3.8);

        // Subtle emerald shimmer on bottom-left pillar moss
        ctx.fillStyle = `rgba(132, 204, 22, ${0.07 + Math.sin(t * 2.1) * 0.04})`;
        ctx.fillRect(baseX + 10 * scale, baseY + 900 * scale, 110 * scale, 110 * scale);
      }

      // 3. Drifting Pixel Embers & Mana Dust Motes
      if (particlesEnabledRef.current) {
        for (const m of motes) {
          m.y -= m.vy * dt;
          m.x += (m.vx + Math.sin(t * 1.4 + m.phase) * 0.004) * dt;
          if (m.y < -0.04) {
            m.y = 1.04;
            m.x = Math.random();
          }
          if (m.x < 0) m.x += 1;
          if (m.x > 1) m.x -= 1;

          const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3.2 + m.phase));
          ctx.fillStyle = m.gold ? `rgba(250, 204, 21, ${alpha})` : `rgba(192, 132, 252, ${alpha * 0.85})`;
          ctx.fillRect(Math.round(m.x * W), Math.round(m.y * H), m.size, m.size);
        }
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (exited) {
    return (
      <div className="min-h-screen w-full bg-[#0B0613] text-[#EAE6DF] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-xs uppercase tracking-[0.22em] text-[#D4A34B] mb-2">Chronicle Resting</p>
        <h2 className="font-display text-3xl font-bold text-[#F5EFE6] mb-3">Until Next Reincarnation</h2>
        <p className="text-sm text-[#9CA3AF] max-w-md mb-7">
          Your adventure waits beyond the eclipse. Return to the summoning gate whenever you are ready.
        </p>
        <button
          type="button"
          onClick={() => {
            soundFX.playClick();
            setExited(false);
          }}
          className="px-7 py-3 bg-[#323644] hover:bg-[#3F4556] text-[#F5EFE6] font-display font-bold tracking-wider uppercase text-sm border-2 border-[#090610] shadow-[inset_0_2px_0_#52586D,inset_0_-3px_0_#1D2029,0_6px_0_rgba(0,0,0,0.55)] cursor-pointer transition-colors"
        >
          Return to Title
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#0F071C] flex items-center justify-end select-none"
      onMouseMove={(e) => {
        pointerRef.current.nx = (e.clientX / window.innerWidth - 0.5) * 2;
        pointerRef.current.ny = (e.clientY / window.innerHeight - 0.5) * 2;
      }}
    >
      {/* Live Animated Pixel Dungeon Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Mobile readability scrim */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#0F071C]/35 to-[#0F071C]/90 md:via-[#0F071C]/15 md:to-[#0F071C]/75 pointer-events-none" />

      {/* Right-Hand Pixel-RPG Menu Panel */}
      <div className="relative z-10 w-full md:w-[46%] lg:w-[43%] px-8 sm:px-12 py-12 flex flex-col items-center justify-center text-center">
        <p className="text-[11px] tracking-[0.26em] uppercase text-[#FACC15]/85 font-mono-num mb-2">
          Isekai Dungeon &amp; Kingdom ARPG
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#F5EFE6] tracking-wide drop-shadow-[0_4px_0_#0A0512] mb-10">
          Eclipsed Exile
        </h1>

        <div className="w-full max-w-[280px] flex flex-col items-center gap-4">
          {/* NEW GAME (Bold display header + signature gold underline bar) */}
          <button
            type="button"
            onClick={() => {
              soundFX.playCoin();
              onNewGame();
            }}
            className="group w-full py-2 flex flex-col items-center cursor-pointer transition-transform hover:scale-[1.03] active:translate-y-0.5"
          >
            <span className="font-display text-3xl sm:text-4xl font-bold tracking-[0.14em] text-white group-hover:text-[#FEF08A] drop-shadow-[0_4px_0_#090510] transition-colors">
              NEW GAME
            </span>
            <span className="mt-2 h-[3px] w-48 bg-[#FACC15] group-hover:w-56 group-hover:bg-[#FEF08A] shadow-[0_0_12px_rgba(250,204,21,0.55)] transition-all" />
          </button>

          {/* LOAD GAME */}
          <button
            type="button"
            disabled={!hasSave}
            onClick={() => {
              soundFX.playClick();
              onContinue();
            }}
            className={`w-full py-3.5 px-6 font-display text-base font-bold tracking-[0.18em] uppercase border-2 border-[#090610] transition-all ${
              hasSave
                ? 'bg-[#323542] hover:bg-[#3E4253] text-[#F5EFE6] hover:text-[#FEF08A] shadow-[inset_0_2px_0_#53586E,inset_0_-3px_0_#1D1F28,0_5px_0_rgba(0,0,0,0.55)] cursor-pointer active:translate-y-0.5'
                : 'bg-[#1D1B27]/75 text-[#64697B] border-[#13101B] shadow-[inset_0_2px_0_#292638] cursor-not-allowed'
            }`}
          >
            {hasSave ? 'Load Game' : 'Load Game'}
          </button>

          {/* OPTIONS */}
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              setConfirmClear(false);
              setOptionsOpen(true);
            }}
            className="w-full py-3.5 px-6 bg-[#323542] hover:bg-[#3E4253] text-[#EAE6DF] hover:text-[#FEF08A] font-display text-base font-bold tracking-[0.18em] uppercase border-2 border-[#090610] shadow-[inset_0_2px_0_#53586E,inset_0_-3px_0_#1D1F28,0_5px_0_rgba(0,0,0,0.55)] transition-all cursor-pointer active:translate-y-0.5"
          >
            Options
          </button>

          {/* EXIT */}
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              setExited(true);
            }}
            className="w-full py-3.5 px-6 bg-[#2A2635] hover:bg-[#3A2838] text-[#D1CDD8] hover:text-[#FCA5A5] font-display text-base font-bold tracking-[0.18em] uppercase border-2 border-[#090610] shadow-[inset_0_2px_0_#464057,inset_0_-3px_0_#181520,0_5px_0_rgba(0,0,0,0.55)] transition-all cursor-pointer active:translate-y-0.5"
          >
            Exit
          </button>
        </div>

        <p className="mt-8 text-[11px] text-[#8E879E] tracking-wide">
          {hasSave ? 'Saved chronicle detected in local storage' : 'Start a new reincarnation to begin'}
        </p>
      </div>

      {/* Bottom-Right Ambient Title Music Toggle */}
      <button
        type="button"
        onClick={() => {
          if (muted) {
            onToggleMute();
            setMusicEnabled(true);
            soundFX.musicEnabled = true;
            setMusicActive(soundFX.startTitleMusic());
          } else if (!musicEnabled) {
            setMusicEnabled(true);
            soundFX.musicEnabled = true;
            setMusicActive(soundFX.startTitleMusic());
          } else if (!musicActive) {
            setMusicActive(soundFX.startTitleMusic());
          } else {
            setMusicEnabled(false);
            soundFX.musicEnabled = false;
            soundFX.stopTitleMusic();
            setMusicActive(false);
          }
        }}
        className="absolute bottom-5 right-5 z-20 flex items-center gap-2 px-3.5 py-2 rounded border border-[#382F4E] bg-[#140D22]/85 hover:bg-[#1E1433] text-xs font-medium text-[#E5DFD5] transition-colors cursor-pointer shadow-lg"
      >
        {!muted && musicEnabled ? (
          <Volume2 className="w-3.5 h-3.5 text-[#FACC15]" />
        ) : (
          <VolumeX className="w-3.5 h-3.5 text-[#8E879E]" />
        )}
        <span>
          {muted || !musicEnabled
            ? 'Title Music: Off'
            : musicActive
            ? 'Title Music: Playing'
            : 'Play Title Music'}
        </span>
      </button>

      {/* Options Modal */}
      {optionsOpen && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#161221] border-2 border-[#3C3550] shadow-[0_14px_40px_rgba(0,0,0,0.75)] rounded-lg p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#2C253D] pb-3">
              <h2 className="font-display text-xl font-bold text-[#F5EFE6] tracking-wider uppercase">Options</h2>
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setOptionsOpen(false);
                }}
                className="px-3 py-1 text-xs bg-[#2A2438] hover:bg-[#38304B] text-[#EAE6DF] border border-[#453B5E] rounded cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 bg-[#100C18] border border-[#282138] rounded">
                <div>
                  <div className="font-semibold text-[#F5EFE6]">Sound Effects</div>
                  <div className="text-xs text-[#9CA3AF]">Combat slashes, spells, coins &amp; UI chimes</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleMute();
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                    !muted
                      ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#FACC15]'
                      : 'bg-[#1D1928] border-[#362F4A] text-[#9CA3AF]'
                  }`}
                >
                  {muted ? 'Muted' : 'Enabled'}
                </button>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#100C18] border border-[#282138] rounded">
                <div>
                  <div className="font-semibold text-[#F5EFE6]">Title Screen Music</div>
                  <div className="text-xs text-[#9CA3AF]">Medieval dark fantasy ambient score</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !musicEnabled;
                    setMusicEnabled(next);
                    soundFX.musicEnabled = next;
                    if (next && !muted) {
                      setMusicActive(soundFX.startTitleMusic());
                    } else {
                      soundFX.stopTitleMusic();
                      setMusicActive(false);
                    }
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                    musicEnabled && !muted
                      ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#FACC15]'
                      : 'bg-[#1D1928] border-[#362F4A] text-[#9CA3AF]'
                  }`}
                >
                  {musicEnabled && !muted ? 'Enabled' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#100C18] border border-[#282138] rounded">
                <div>
                  <div className="font-semibold text-[#F5EFE6]">Title Scene Particles</div>
                  <div className="text-xs text-[#9CA3AF]">Drifting dungeon embers &amp; arcane dust</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setParticlesEnabled((v) => !v);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                    particlesEnabled
                      ? 'bg-[#D4A34B]/20 border-[#D4A34B] text-[#FACC15]'
                      : 'bg-[#1D1928] border-[#362F4A] text-[#9CA3AF]'
                  }`}
                >
                  {particlesEnabled ? 'On' : 'Off'}
                </button>
              </div>

              {hasSave && (
                <div className="flex items-center justify-between p-3 bg-[#1A1016] border border-[#4A222E] rounded">
                  <div>
                    <div className="font-semibold text-[#FCA5A5]">Saved Chronicle</div>
                    <div className="text-xs text-[#9CA3AF]">Erase local save slot</div>
                  </div>
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        setConfirmClear(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#2E161E] hover:bg-[#461E2B] text-[#FCA5A5] border border-[#6E2C3E] rounded cursor-pointer"
                    >
                      Clear Save
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        onClearSave();
                        setConfirmClear(false);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#DC2626] hover:bg-[#EF4444] text-white rounded cursor-pointer"
                    >
                      Confirm Erase
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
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

const SKIN_TONES = ['#FCE3D4', '#F5C4A2', '#D69E7E', '#A87354', '#6E4734'];
const HAIR_COLORS = ['#C8523A', '#1E2430', '#E5B95C', '#A63A3A', '#D8DFEC', '#6D4C9E'];
const EYE_COLORS = ['#18BE8E', '#38BDF8', '#D4A34B', '#E11D48', '#A855F7'];
const CLOAK_COLORS = ['#9A4EC4', '#991B1B', '#1E40AF', '#166534', '#92400E', '#1F2937'];

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({ onConfirm, onCancel }) => {
  const [appearance, setAppearance] = useState<HeroAppearance>({
    name: 'Aria Vane',
    gender: 'female',
    heritage: 'human',
    bodyType: 'athletic',
    skinTone: SKIN_TONES[1],
    hairStyle: 'long',
    hairColor: HAIR_COLORS[0],
    eyeColor: EYE_COLORS[0],
    cloakColor: CLOAK_COLORS[0],
    startingOutfit: 'valkyrie',
  });

  const [selectedTitle, setSelectedTitle] = useState<SummonedTitle>(SUMMONED_TITLES[0]);
  const [selectedTrait, setSelectedTrait] = useState<InnateTrait>(INNATE_TRAITS[0]);
  const [selectedSkillSet, setSelectedSkillSet] = useState<StartingSkillSet>(STARTING_SKILL_SETS[0]);
  const [selectedFactionId, setSelectedFactionId] = useState<string>(INITIAL_FACTIONS[0].id);
  const [previewPose, setPreviewPose] = useState<'auto' | 'idle' | 'walk' | 'attack' | 'emote'>('auto');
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
      const autoSlot = t % 5.0;
      const walkPhase =
        previewPose === 'walk'
          ? t * 6.5
          : previewPose === 'auto' && autoSlot < 2.2
          ? t * 6.0
          : 0;
      const attackSwing =
        previewPose === 'attack'
          ? 1 - ((t * 1.35) % 1)
          : previewPose === 'auto' && autoSlot >= 2.2 && autoSlot < 3.2
          ? 1 - ((autoSlot - 2.2) / 1.0)
          : 0;
      const emote =
        previewPose === 'emote'
          ? 'shy'
          : previewPose === 'auto' && autoSlot >= 3.2
          ? 'shy'
          : 'none';

      drawIsometricCharacter(ctx, canvas.width / 2, canvas.height * 0.93, {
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
        headVisual:
          appearance.startingOutfit === 'bare' || appearance.startingOutfit === 'leather'
            ? undefined
            : appearance.startingOutfit,
        weaponStyle: selectedSkillSet.startingWeapon,
        facingX: dirEntry.fx,
        facingY: dirEntry.fy,
        walkPhase,
        attackSwing,
        idlePhase: t,
        emote,
        scale: 4.0,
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
                width={320}
                height={328}
                style={{ imageRendering: 'pixelated' }}
              />
              <div className="flex flex-wrap items-center justify-center gap-1 mt-2">
                {(['auto', 'idle', 'walk', 'attack', 'emote'] as const).map((pose) => (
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
                64×64 8-Dir Ecchi Pixel Sprite · {selectedSkillSet.startingWeapon.toUpperCase()}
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
                  { id: 'silk', label: (appearance.gender || 'male') === 'male' ? 'Prince Silk' : 'Silk Dancer' },
                  { id: 'cloth', label: (appearance.gender || 'male') === 'male' ? 'Arcane Coat' : 'Mage Tunic' },
                  { id: 'leather', label: (appearance.gender || 'male') === 'male' ? 'Rogue Leathers' : 'Crop Leather' },
                  { id: 'valkyrie', label: (appearance.gender || 'male') === 'male' ? 'Gladiator Plate' : 'Valkyrie Plate' },
                  { id: 'chain', label: 'Chainmail' },
                  { id: 'bare', label: (appearance.gender || 'male') === 'male' ? 'Bare-Chested' : 'Unarmored' },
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
