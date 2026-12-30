import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Music,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  DifficultyConfig,
  FighterProfile,
  NetFightEvent,
  NetRoomSnapshot,
  PunchType,
} from '../shared/fighters';
import {
  BoutResultPayload,
  BoxingEngine,
  HudSnapshot,
  OnlineTransportCallbacks,
} from '../game/BoxingEngine';
import { boxingAudio } from '../game/audio';
import { lockLandscapeOrientation } from '../hooks/usePWAInstall';

type ControlKey =
  | 'joystick'
  | 'duck'
  | 'slip_left'
  | 'slip_right'
  | 'guard'
  | 'special'
  | 'uppercut'
  | 'right_hook'
  | 'left_hook'
  | 'jab'
  | 'cross';

type ControlLayout = Record<ControlKey, { x: number; y: number }>;

const LAYOUT_STORAGE_KEY = 'ringside_hud_layout_v1';

const DEFAULT_LAYOUT: ControlLayout = {
  joystick: { x: 13, y: 74 },
  duck: { x: 64, y: 55 },
  slip_left: { x: 59, y: 70 },
  slip_right: { x: 69, y: 70 },
  guard: { x: 64, y: 85 },
  special: { x: 77, y: 61 },
  uppercut: { x: 85, y: 61 },
  right_hook: { x: 93, y: 61 },
  left_hook: { x: 77, y: 82 },
  jab: { x: 85, y: 82 },
  cross: { x: 93, y: 82 },
};

function clampLayoutPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(5, Math.min(95, x)),
    y: Math.max(20, Math.min(92, y)),
  };
}

function loadSavedLayout(): ControlLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<ControlLayout>;
    const merged: ControlLayout = { ...DEFAULT_LAYOUT };
    (Object.keys(DEFAULT_LAYOUT) as ControlKey[]).forEach((k) => {
      const p = parsed[k];
      if (p && typeof p.x === 'number' && typeof p.y === 'number') {
        merged[k] = clampLayoutPoint(p.x, p.y);
      }
    });
    return merged;
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function saveLayout(layout: ControlLayout): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage errors
  }
}

interface FightArenaViewProps {
  mode: 'offline' | 'online';
  playerName: string;
  playerFighter: FighterProfile;
  opponentName: string;
  opponentFighter: FighterProfile;
  difficulty?: DifficultyConfig;
  online?: OnlineTransportCallbacks;
  latestSnapshot?: NetRoomSnapshot | null;
  latestEvent?: NetFightEvent | null;
  onBoutEnded: (result: BoutResultPayload) => void;
  onExit: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function FightArenaView({
  mode,
  playerName,
  playerFighter,
  opponentName,
  opponentFighter,
  difficulty,
  online,
  latestSnapshot,
  latestEvent,
  onBoutEnded,
  onExit,
}: FightArenaViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BoxingEngine | null>(null);
  const onBoutEndedRef = useRef(onBoutEnded);
  onBoutEndedRef.current = onBoutEnded;

  // Virtual Joystick refs (mutates DOM directly — zero React re-renders during drag)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyNubRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);

  // Drag-to-customize layout refs
  const layoutRef = useRef<ControlLayout>(loadSavedLayout());
  const dragControlRef = useRef<{
    key: ControlKey;
    pointerId: number;
    el: HTMLElement;
    lastX: number;
    lastY: number;
  } | null>(null);

  const [layout, setLayout] = useState<ControlLayout>(() => layoutRef.current);
  const [editControlsMode, setEditControlsMode] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [muted, setMuted] = useState(() => boxingAudio.isMuted());
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicVol, setMusicVol] = useState(() => boxingAudio.getMusicVolume());
  const [trackName, setTrackName] = useState<string | null>(() => boxingAudio.getCustomTrackName());
  const [hasTrackLoaded, setHasTrackLoaded] = useState(() => boxingAudio.hasCustomTrack());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    lockLandscapeOrientation();
    const container = mountRef.current;
    if (!container) return;

    const engine = new BoxingEngine({
      container,
      mode,
      playerName,
      playerFighter,
      opponentName,
      opponentFighter,
      difficulty,
      online,
      onHudUpdate: (snapshot) => setHud(snapshot),
      onBoutEnded: (res) => onBoutEndedRef.current(res),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount WebGL canvas once per active bout session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode === 'online' && latestSnapshot && engineRef.current) {
      engineRef.current.applyServerSnapshot(latestSnapshot);
    }
  }, [latestSnapshot, mode]);

  useEffect(() => {
    if (mode === 'online' && latestEvent && engineRef.current) {
      engineRef.current.applyServerEvent(latestEvent);
    }
  }, [latestEvent, mode]);

  const beginDragControl = (key: ControlKey) => (e: React.PointerEvent<HTMLElement>) => {
    if (!editControlsMode) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragControlRef.current = {
      key,
      pointerId: e.pointerId,
      el: e.currentTarget,
      lastX: layoutRef.current[key].x,
      lastY: layoutRef.current[key].y,
    };
  };

  const moveDragControl = (key: ControlKey) => (e: React.PointerEvent<HTMLElement>) => {
    const active = dragControlRef.current;
    if (!editControlsMode || !active || active.key !== key || active.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const next = clampLayoutPoint((e.clientX / vw) * 100, (e.clientY / vh) * 100);
    active.lastX = next.x;
    active.lastY = next.y;
    active.el.style.left = `${next.x}%`;
    active.el.style.top = `${next.y}%`;
  };

  const endDragControl = (key: ControlKey) => (e: React.PointerEvent<HTMLElement>) => {
    const active = dragControlRef.current;
    if (!active || active.key !== key || active.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const nextLayout: ControlLayout = {
      ...layoutRef.current,
      [key]: { x: Math.round(active.lastX * 10) / 10, y: Math.round(active.lastY * 10) / 10 },
    };
    layoutRef.current = nextLayout;
    setLayout(nextLayout);
    saveLayout(nextLayout);
    dragControlRef.current = null;
  };

  const handleResetLayout = () => {
    layoutRef.current = { ...DEFAULT_LAYOUT };
    setLayout({ ...DEFAULT_LAYOUT });
    saveLayout(DEFAULT_LAYOUT);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const ang = Math.atan2(dy, dx);
    const ox = Math.cos(ang) * clampedDist;
    const oy = Math.sin(ang) * clampedDist;
    if (joyNubRef.current) {
      joyNubRef.current.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
    }
    engineRef.current?.setMoveVector(ox / maxRadius, oy / maxRadius);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editControlsMode) {
      beginDragControl('joystick')(e);
      return;
    }
    e.stopPropagation();
    boxingAudio.unlock();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editControlsMode) {
      moveDragControl('joystick')(e);
      return;
    }
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editControlsMode) {
      endDragControl('joystick')(e);
      return;
    }
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    if (joyNubRef.current) {
      joyNubRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    engineRef.current?.setMoveVector(0, 0);
  };

  const playerHpScale = hud ? Math.max(0, Math.min(1, hud.playerHp / Math.max(1, hud.playerMaxHp))) : 1;
  const oppHpScale = hud ? Math.max(0, Math.min(1, hud.opponentHp / Math.max(1, hud.opponentMaxHp))) : 1;
  const playerStamScale = Math.max(0, Math.min(1, (hud?.playerStamina ?? 100) / 100));
  const oppStamScale = Math.max(0, Math.min(1, (hud?.opponentStamina ?? 100) / 100));
  const specialReady = (hud?.playerSpecial ?? 0) >= 100;

  const firePunch = (key: ControlKey, punch: PunchType) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (editControlsMode) {
      beginDragControl(key)(e);
      return;
    }
    e.stopPropagation();
    boxingAudio.unlock();
    engineRef.current?.triggerPunch(punch);
  };

  const posStyle = (key: ControlKey): React.CSSProperties => ({
    left: `${layout[key].x}%`,
    top: `${layout[key].y}%`,
    transform: 'translate(-50%, -50%)',
  });

  const editRingClass = editControlsMode
    ? 'ring-2 ring-dashed ring-[#D8B566] cursor-grab active:cursor-grabbing'
    : '';

  const handlePickTrack = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    boxingAudio.unlock();
    const name = boxingAudio.loadCustomTrackFile(file);
    setTrackName(name);
    setHasTrackLoaded(true);
    e.target.value = '';
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#06080D] select-none touch-none">
      {/* Hidden audio file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handlePickTrack}
      />

      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Pure opacity hit vignette (no backdrop-filter over WebGL!) */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-100"
        style={{
          opacity: hud?.damageFlash ?? 0,
          background:
            'radial-gradient(circle at center, rgba(0,0,0,0) 40%, rgba(190,28,38,0.7) 100%)',
        }}
      />

      {/* Special ability surge vignette */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-150"
        style={{
          opacity: (hud?.specialFlash ?? 0) * 0.48,
          background: `radial-gradient(circle at center, rgba(0,0,0,0) 44%, ${hud?.specialFlashColor ?? '#D8B566'} 100%)`,
        }}
      />

      {/* Minimal Top-Edge Fight HUD (GPU transform: scaleX bars for zero lag) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 px-4 pt-3 md:px-7">
        {/* Player Status */}
        <div className="w-[37%] max-w-sm">
          <div className="flex items-baseline justify-between gap-2 text-xs font-medium text-[#E6E9EF]">
            <span className="truncate font-display text-base font-bold uppercase tracking-wider text-white md:text-lg">
              {playerName}
            </span>
            <span className="font-mono tabular-nums text-[#D8B566]">
              {Math.ceil(hud?.playerHp ?? 100)}
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden bg-[#141820]/90">
            <div
              className="h-full w-full origin-left bg-[#C82333]"
              style={{ transform: `scaleX(${playerHpScale})` }}
            />
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#141820]/85">
            <div
              className="h-full w-full origin-left bg-[#D8B566]"
              style={{ transform: `scaleX(${playerStamScale})` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9BA3B0]">
            <span className="truncate">
              {playerFighter.special.name} {Math.floor(hud?.playerSpecial ?? 0)}%
            </span>
            <span>KD {hud?.playerKnockdowns ?? 0}/3</span>
          </div>
        </div>

        {/* Center Round Clock */}
        <div className="flex flex-col items-center border border-white/10 bg-[#0B0E14]/90 px-3.5 py-1 text-center">
          <span className="text-[10px] font-semibold tracking-[0.14em] text-[#9BA3B0]">
            RD {hud?.round ?? 1}/3
          </span>
          <span className="font-mono text-xl font-semibold leading-tight tabular-nums text-white md:text-2xl">
            {formatClock(hud?.roundTime ?? 90)}
          </span>
          <span className="text-[9px] text-[#9BA3B0]">
            {mode === 'online' ? 'Live PvP' : difficulty?.label ?? 'AI'}
          </span>
        </div>

        {/* Opponent Status */}
        <div className="w-[37%] max-w-sm">
          <div className="flex items-baseline justify-between gap-2 text-xs font-medium text-[#E6E9EF]">
            <span className="font-mono tabular-nums text-[#D8B566]">
              {Math.ceil(hud?.opponentHp ?? 100)}
            </span>
            <span className="truncate font-display text-base font-bold uppercase tracking-wider text-white md:text-lg">
              {opponentName}
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full overflow-hidden bg-[#141820]/90">
            <div
              className="h-full w-full origin-right bg-[#2B64B8]"
              style={{ transform: `scaleX(${oppHpScale})` }}
            />
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden bg-[#141820]/85">
            <div
              className="h-full w-full origin-right bg-[#9BA3B0]"
              style={{ transform: `scaleX(${oppStamScale})` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9BA3B0]">
            <span>KD {hud?.opponentKnockdowns ?? 0}/3</span>
            <span className="truncate">
              {opponentFighter.special.name} {Math.floor(hud?.opponentSpecial ?? 0)}%
            </span>
          </div>
        </div>
      </div>

      {/* Top-Right Compact Utility Buttons */}
      <div className="pointer-events-auto absolute right-4 top-20 z-30 flex items-center gap-2 md:right-7">
        <button
          onClick={() => {
            setEditControlsMode((v) => !v);
            setControlsVisible(true);
            setMusicOpen(false);
          }}
          className={`flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold ${
            editControlsMode
              ? 'border-[#D8B566] bg-[#D8B566] text-[#0B0D11]'
              : 'border-white/15 bg-[#0C1017]/90 text-[#CBD2DC] hover:text-white'
          }`}
          title="Move and customize touch controls"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{editControlsMode ? 'Editing' : 'Controls'}</span>
        </button>
        <button
          onClick={() => {
            setMusicOpen((v) => !v);
            setEditControlsMode(false);
          }}
          className={`flex h-8 w-8 items-center justify-center rounded-full border ${
            musicOpen
              ? 'border-[#D8B566] bg-[#D8B566]/20 text-[#D8B566]'
              : 'border-white/15 bg-[#0C1017]/90 text-[#CBD2DC] hover:text-white'
          }`}
          title="Fight music"
        >
          <Music className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => setControlsVisible((v) => !v)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0C1017]/90 text-[#CBD2DC] hover:text-white"
          title={controlsVisible ? 'Hide touch controls' : 'Show touch controls'}
        >
          {controlsVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => setMuted(boxingAudio.toggleMute())}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0C1017]/90 text-[#CBD2DC] hover:text-white"
          title={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={onExit}
          className="flex h-8 items-center gap-1 rounded-full border border-white/15 bg-[#0C1017]/90 px-3 text-[11px] font-semibold text-[#CBD2DC] hover:border-[#C82333] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          Exit
        </button>
      </div>

      {/* In-Fight Music Mini Panel */}
      {musicOpen && (
        <div className="pointer-events-auto absolute right-4 top-[7.5rem] z-30 w-64 border border-white/15 bg-[#0B0E14]/96 p-3.5 text-xs text-[#E6E9EF] shadow-xl md:right-7">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white">Fight Music</span>
            <button onClick={() => setMusicOpen(false)} className="text-[#9BA3B0] hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1.5 truncate text-[11px] text-[#D8B566]">
            {hasTrackLoaded && trackName
              ? trackName
              : trackName
                ? `${trackName} (re-select file)`
                : 'Built-in Walkout Beat'}
          </div>
          <div className="mt-1 text-[10px] leading-snug text-[#9BA3B0]">
            Load your own audio file (e.g. Untouchable.mp3) to play during fights.
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 bg-[#C82333] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#A91C2A]"
            >
              <Upload className="h-3 w-3" />
              Load Song
            </button>
            {hasTrackLoaded && (
              <button
                onClick={() => {
                  boxingAudio.clearCustomTrack();
                  setTrackName(null);
                  setHasTrackLoaded(false);
                }}
                className="border border-white/15 px-2.5 py-1.5 text-[11px] text-[#CBD2DC] hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[10px] text-[#9BA3B0]">Vol</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => {
                const v = Number(e.target.value);
                setMusicVol(v);
                boxingAudio.setMusicVolume(v);
              }}
              className="h-1 flex-1 accent-[#D8B566]"
            />
            <span className="w-7 text-right font-mono text-[10px] tabular-nums text-[#CBD2DC]">
              {Math.round(musicVol * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Drag-to-Customize Edit Mode Bar */}
      {editControlsMode && (
        <div className="pointer-events-auto absolute left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-2.5 border border-[#D8B566]/70 bg-[#0B0E14]/96 px-4 py-2 text-xs shadow-xl">
          <span className="hidden font-semibold text-[#D8B566] sm:inline">
            Drag any button or joystick
          </span>
          <button
            onClick={handleResetLayout}
            className="flex items-center gap-1 border border-white/20 px-2.5 py-1 font-semibold text-[#E6E9EF] hover:border-white/45"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
          <button
            onClick={() => setEditControlsMode(false)}
            className="flex items-center gap-1 bg-[#D8B566] px-3 py-1 font-bold text-[#0B0D11]"
          >
            <Check className="h-3.5 w-3.5" />
            Done
          </button>
        </div>
      )}

      {/* Dynamic Center Event Banner */}
      {!editControlsMode && hud?.bannerText && (
        <div className="pointer-events-none absolute inset-x-0 top-[22%] z-10 flex flex-col items-center">
          <div
            className="font-display text-4xl font-bold tracking-wider md:text-6xl drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]"
            style={{ color: hud.bannerColor }}
          >
            {hud.bannerText}
          </div>
          {hud.phase === 'knockdown' && hud.knockdownTarget === 'player' && (
            <button
              onClick={() => engineRef.current?.triggerRecover()}
              className="pointer-events-auto mt-3 rounded-full bg-[#C82333] px-7 py-2.5 text-sm font-bold text-white shadow-lg"
            >
              Get Up ({hud.recoveryProgress}/{hud.recoveryNeeded})
            </button>
          )}
        </div>
      )}

      {/* Combo Counter Readout */}
      {!editControlsMode && (hud?.comboCount ?? 0) >= 2 && (
        <div className="pointer-events-none absolute left-5 top-[28%] z-10">
          <div className="font-display text-3xl font-bold text-[#D8B566] md:text-4xl">
            {hud?.comboCount} HIT
          </div>
          <div className="text-[11px] tracking-wider text-[#CBD2DC]">Combo</div>
        </div>
      )}

      {/* INDIVIDUALLY POSITIONABLE ANALOG JOYSTICK + SEPARATE BUTTONS */}
      {controlsVisible && (
        <>
          {/* Left Side Analog Joystick */}
          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            style={posStyle('joystick')}
            className={`pointer-events-auto absolute z-20 flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-[#0C1017]/60 md:h-32 md:w-32 ${editRingClass}`}
            aria-label="Movement Joystick"
          >
            <span className="pointer-events-none absolute top-1.5 text-[9px] font-mono text-white/35">W</span>
            <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-mono text-white/35">S</span>
            <span className="pointer-events-none absolute left-2 text-[9px] font-mono text-white/35">A</span>
            <span className="pointer-events-none absolute right-2 text-[9px] font-mono text-white/35">D</span>
            <div
              ref={joyNubRef}
              className="pointer-events-none h-12 w-12 rounded-full border-2 border-[#D8B566]/85 bg-[#1B2230]/94 shadow-[0_4px_12px_rgba(0,0,0,0.6)] md:h-14 md:w-14"
              style={{ transform: 'translate3d(0px, 0px, 0)' }}
            />
          </div>

          {/* Separate Duck */}
          <button
            onPointerDown={(e) => {
              if (editControlsMode) {
                beginDragControl('duck')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.triggerSlip(2);
            }}
            onPointerMove={moveDragControl('duck')}
            onPointerUp={endDragControl('duck')}
            onPointerCancel={endDragControl('duck')}
            style={posStyle('duck')}
            className={`pointer-events-auto absolute z-20 flex h-12 w-12 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#0E131B]/84 text-[10px] font-semibold text-[#E6E9EF] active:scale-95 active:bg-[#2B64B8] ${editRingClass}`}
          >
            <span>Duck</span>
          </button>

          {/* Separate Slip Left */}
          <button
            onPointerDown={(e) => {
              if (editControlsMode) {
                beginDragControl('slip_left')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.triggerSlip(-1);
            }}
            onPointerMove={moveDragControl('slip_left')}
            onPointerUp={endDragControl('slip_left')}
            onPointerCancel={endDragControl('slip_left')}
            style={posStyle('slip_left')}
            className={`pointer-events-auto absolute z-20 flex h-12 w-12 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#0E131B]/84 text-[10px] font-semibold text-[#E6E9EF] active:scale-95 active:bg-[#2B64B8] ${editRingClass}`}
          >
            <span>Slip L</span>
          </button>

          {/* Separate Slip Right */}
          <button
            onPointerDown={(e) => {
              if (editControlsMode) {
                beginDragControl('slip_right')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.triggerSlip(1);
            }}
            onPointerMove={moveDragControl('slip_right')}
            onPointerUp={endDragControl('slip_right')}
            onPointerCancel={endDragControl('slip_right')}
            style={posStyle('slip_right')}
            className={`pointer-events-auto absolute z-20 flex h-12 w-12 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#0E131B]/84 text-[10px] font-semibold text-[#E6E9EF] active:scale-95 active:bg-[#2B64B8] ${editRingClass}`}
          >
            <span>Slip R</span>
          </button>

          {/* Separate Guard */}
          <button
            onPointerDown={(e) => {
              if (editControlsMode) {
                beginDragControl('guard')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.setGuard(true);
            }}
            onPointerMove={moveDragControl('guard')}
            onPointerUp={(e) => {
              if (editControlsMode) {
                endDragControl('guard')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.setGuard(false);
            }}
            onPointerLeave={() => {
              if (!editControlsMode) engineRef.current?.setGuard(false);
            }}
            onPointerCancel={(e) => {
              if (editControlsMode) endDragControl('guard')(e);
              else engineRef.current?.setGuard(false);
            }}
            style={posStyle('guard')}
            className={`pointer-events-auto absolute z-20 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-bold active:scale-95 ${
              hud?.guarding
                ? 'border-[#D8B566] bg-[#D8B566]/30 text-white'
                : 'border-white/25 bg-[#121822]/88 text-[#E6E9EF]'
            } ${editRingClass}`}
          >
            <Shield className="h-4 w-4" />
            <span>Guard</span>
          </button>

          {/* Separate Special */}
          <button
            onPointerDown={(e) => {
              if (editControlsMode) {
                beginDragControl('special')(e);
                return;
              }
              e.stopPropagation();
              engineRef.current?.triggerSpecial();
            }}
            onPointerMove={moveDragControl('special')}
            onPointerUp={endDragControl('special')}
            onPointerCancel={endDragControl('special')}
            disabled={!specialReady && !editControlsMode}
            style={{
              ...posStyle('special'),
              borderColor: specialReady ? '#FFFFFF' : 'rgba(255,255,255,0.22)',
              backgroundColor: specialReady ? playerFighter.special.accentHex : 'rgba(18,24,34,0.88)',
            }}
            className={`pointer-events-auto absolute z-20 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold text-white active:scale-95 disabled:opacity-45 ${editRingClass}`}
            title={playerFighter.special.name}
          >
            <Zap className="h-4 w-4" />
            <span>{specialReady ? 'SPEC' : `${Math.floor(hud?.playerSpecial ?? 0)}%`}</span>
          </button>

          {/* Separate Uppercut */}
          <button
            onPointerDown={firePunch('uppercut', 'uppercut')}
            onPointerMove={moveDragControl('uppercut')}
            onPointerUp={endDragControl('uppercut')}
            onPointerCancel={endDragControl('uppercut')}
            style={posStyle('uppercut')}
            className={`pointer-events-auto absolute z-20 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#141A24]/90 text-[10px] font-bold text-white active:scale-95 active:bg-[#C82333] ${editRingClass}`}
          >
            <span>Upper</span>
            <span className="font-mono text-[8px] text-[#9BA3B0]">F</span>
          </button>

          {/* Separate Right Hook */}
          <button
            onPointerDown={firePunch('right_hook', 'right_hook')}
            onPointerMove={moveDragControl('right_hook')}
            onPointerUp={endDragControl('right_hook')}
            onPointerCancel={endDragControl('right_hook')}
            style={posStyle('right_hook')}
            className={`pointer-events-auto absolute z-20 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#141A24]/90 text-[10px] font-bold text-white active:scale-95 active:bg-[#C82333] ${editRingClass}`}
          >
            <span>R Hook</span>
            <span className="font-mono text-[8px] text-[#9BA3B0]">E</span>
          </button>

          {/* Separate Left Hook */}
          <button
            onPointerDown={firePunch('left_hook', 'left_hook')}
            onPointerMove={moveDragControl('left_hook')}
            onPointerUp={endDragControl('left_hook')}
            onPointerCancel={endDragControl('left_hook')}
            style={posStyle('left_hook')}
            className={`pointer-events-auto absolute z-20 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border border-white/25 bg-[#141A24]/90 text-[10px] font-bold text-white active:scale-95 active:bg-[#C82333] ${editRingClass}`}
          >
            <span>L Hook</span>
            <span className="font-mono text-[8px] text-[#9BA3B0]">Q</span>
          </button>

          {/* Separate Jab */}
          <button
            onPointerDown={firePunch('jab', 'jab')}
            onPointerMove={moveDragControl('jab')}
            onPointerUp={endDragControl('jab')}
            onPointerCancel={endDragControl('jab')}
            style={posStyle('jab')}
            className={`pointer-events-auto absolute z-20 flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 border-[#C82333]/85 bg-[#1A202D]/94 text-xs font-bold text-white active:scale-95 active:bg-[#C82333] ${editRingClass}`}
          >
            <span>Jab</span>
            <span className="font-mono text-[8px] text-[#D8B566]">J</span>
          </button>

          {/* Separate Cross */}
          <button
            onPointerDown={firePunch('cross', 'cross')}
            onPointerMove={moveDragControl('cross')}
            onPointerUp={endDragControl('cross')}
            onPointerCancel={endDragControl('cross')}
            style={posStyle('cross')}
            className={`pointer-events-auto absolute z-20 flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 border-[#D8B566]/85 bg-[#1A202D]/94 text-xs font-bold text-white active:scale-95 active:bg-[#C82333] ${editRingClass}`}
          >
            <span>Cross</span>
            <span className="font-mono text-[8px] text-[#D8B566]">K</span>
          </button>
        </>
      )}
    </div>
  );
}
