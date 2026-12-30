import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Pause,
  RefreshCw,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { HudSnapshot, PlayMode, TimePreset } from '../game/types';

interface PlayingHudProps {
  hud: HudSnapshot;
  playMode: PlayMode;
  timePreset: TimePreset;
  dockCollapsed: boolean;
  muted: boolean;
  onToggleDock: () => void;
  onOpenGarage: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSelectTimePreset: (preset: TimePreset) => void;
  onToggleCoop: () => void;
  onNextShift: () => void;
}

export const PlayingHud: React.FC<PlayingHudProps> = ({
  hud,
  playMode,
  timePreset,
  dockCollapsed,
  muted,
  onToggleDock,
  onOpenGarage,
  onTogglePause,
  onToggleMute,
  onSelectTimePreset,
  onToggleCoop,
  onNextShift,
}) => {
  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Row (Zero Pill Discipline, Solid/RGBA Surfaces, No Backdrop Blur) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Score, Coins & Road Cleared */}
        <div className="bg-[#0e1726]/88 border border-stone-700/70 rounded-xl px-4 py-3 min-w-[215px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-xs text-stone-400">Shift {hud.shiftNumber}</span>
            <span className="font-mono-num text-xs text-amber-300 font-medium">
              {hud.coins.toLocaleString()} Coins
            </span>
          </div>

          <div className="font-mono-num text-2xl font-semibold text-[#faf5ec] mt-0.5 leading-tight">
            {hud.score.toLocaleString()}
          </div>

          <div className="mt-2 space-y-1">
            <div className="flex items-center justify-between text-xs text-stone-300">
              <span>Roads Cleared</span>
              <span className="font-mono-num font-semibold text-amber-200">
                {hud.roadClearedPct}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-stone-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-300 transition-all duration-150"
                style={{ width: `${Math.min(100, hud.roadClearedPct)}%` }}
              />
            </div>
          </div>

          {playMode === 'coop' && (
            <div className="mt-2 pt-2 border-t border-stone-800 flex items-center justify-between text-xs text-stone-300">
              <span>
                P1 <strong className="font-mono-num text-amber-200">{hud.p1Score.toLocaleString()}</strong>
              </span>
              <span className="text-stone-600">/</span>
              <span>
                P2 <strong className="font-mono-num text-teal-300">{hud.p2Score.toLocaleString()}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Center Transient Event Callout */}
        {hud.recentBanner && (
          <div className="bg-[#16233a]/94 border border-amber-300/45 rounded-xl px-5 py-2.5 text-center shadow-lg">
            <div className="text-sm font-medium text-amber-100">{hud.recentBanner}</div>
          </div>
        )}

        {/* Top-Right: Combo Multiplier + Atmosphere + Village Zones */}
        <div className="bg-[#0e1726]/88 border border-stone-700/70 rounded-xl px-4 py-3 min-w-[210px] text-right">
          <div className="flex items-center justify-end gap-2 text-xs text-stone-300">
            <span>{hud.timeLabel}</span>
            <span aria-hidden="true" className="text-stone-600">·</span>
            <span className="text-sky-200">{hud.weatherLabel}</span>
          </div>

          <div className="mt-1 flex items-baseline justify-end gap-2">
            <span className="text-xs text-stone-400">Combo</span>
            <span
              className={`font-mono-num text-2xl font-bold leading-none ${
                hud.combo >= 4 ? 'text-amber-300' : 'text-stone-100'
              }`}
            >
              {hud.combo}x
            </span>
          </div>
          <div className="mt-1.5 h-1 w-full bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-75"
              style={{ width: `${Math.round(hud.comboProgress * 100)}%` }}
            />
          </div>

          {/* Compact Zone Checklist */}
          <div className="mt-2.5 pt-2 border-t border-stone-800/90 space-y-1 text-[11px]">
            {hud.zones.map((z) => (
              <div key={z.id} className="flex items-center justify-between gap-3">
                <span className={z.isCleared ? 'text-emerald-300' : 'text-stone-400'}>
                  {z.name}
                </span>
                <span
                  className={`font-mono-num ${
                    z.isCleared ? 'text-emerald-300 font-semibold' : 'text-stone-300'
                  }`}
                >
                  {z.isCleared ? 'Clear' : `${z.clearedPct}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-stone-300 hover:text-white bg-[#0e1726]/90 border border-b-0 border-stone-700/70 rounded-t-lg cursor-pointer transition-colors"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[880px] bg-[#0e1726]/92 border border-stone-700/80 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xl">
            {/* Boost Gauges + Cozy Hearth indicator */}
            <div className="flex items-center gap-3">
              <div className="min-w-[92px]">
                <div className="flex justify-between text-[11px] text-stone-300 mb-1">
                  <span>{playMode === 'coop' ? 'P1 Boost' : 'Turbo Boost'}</span>
                  <span className="font-mono-num text-amber-200">
                    {Math.round(hud.p1Boost * 100)}%
                  </span>
                </div>
                <div className="h-1.5 bg-stone-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-300 transition-all duration-75"
                    style={{ width: `${Math.round(hud.p1Boost * 100)}%` }}
                  />
                </div>
              </div>

              {playMode === 'coop' && (
                <div className="min-w-[92px]">
                  <div className="flex justify-between text-[11px] text-stone-300 mb-1">
                    <span>P2 Boost</span>
                    <span className="font-mono-num text-teal-300">
                      {Math.round(hud.p2Boost * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-stone-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-300 transition-all duration-75"
                      style={{ width: `${Math.round(hud.p2Boost * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {hud.nearFireplace && (
                <div className="flex items-center gap-1 text-xs text-amber-300 pl-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Hearth Warmth</span>
                </div>
              )}
            </div>

            {/* Day/Night Cycle Selector */}
            <div className="flex items-center gap-1 bg-[#162238] p-1 rounded-lg border border-stone-700/50">
              {(
                [
                  { id: 'auto', label: 'Cycle' },
                  { id: 'morning', label: 'Day' },
                  { id: 'dusk', label: 'Dusk' },
                  { id: 'night', label: 'Night' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectTimePreset(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    timePreset === opt.id
                      ? 'bg-amber-300 text-[#18120c]'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-100 bg-[#1a2944] hover:bg-[#233759] border border-stone-700/70 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-300" />
                <span>Garage</span>
              </button>

              <button
                type="button"
                onClick={onToggleCoop}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  playMode === 'coop'
                    ? 'bg-teal-900/70 text-teal-200 border-teal-600/60'
                    : 'bg-[#1a2944] text-stone-200 border-stone-700/70 hover:bg-[#233759]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{playMode === 'coop' ? '2P On' : 'Add P2'}</span>
              </button>

              <button
                type="button"
                onClick={onNextShift}
                title="Reset roads with fresh snowfall for next shift"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-200 bg-[#1a2944] hover:bg-[#233759] border border-stone-700/70 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Fresh Snow</span>
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 text-stone-200 bg-[#1a2944] hover:bg-[#233759] border border-stone-700/70 rounded-lg cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4 text-amber-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
              </button>

              <button
                type="button"
                onClick={onTogglePause}
                aria-label="Pause game"
                className="p-1.5 text-stone-200 bg-[#1a2944] hover:bg-[#233759] border border-stone-700/70 rounded-lg cursor-pointer transition-colors"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
