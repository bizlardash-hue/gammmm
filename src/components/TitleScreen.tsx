import React from 'react';
import { Play, Users, User, Wrench, Volume2, VolumeX } from 'lucide-react';
import { PlayMode } from '../game/types';

interface TitleScreenProps {
  playMode: PlayMode;
  bestScore: number;
  coins: number;
  muted: boolean;
  onSelectMode: (mode: PlayMode) => void;
  onStart: () => void;
  onOpenGarage: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  bestScore,
  coins,
  muted,
  onSelectMode,
  onStart,
  onOpenGarage,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between pointer-events-none bg-gradient-to-r from-[#0c1424]/92 via-[#0c1424]/58 to-transparent">
      {/* Subtle Top Bar */}
      <div className="flex items-center justify-between px-8 py-6 pointer-events-auto">
        <div className="flex items-center gap-3 text-xs text-stone-300 tracking-wide">
          <span>Best Shift</span>
          <span className="font-mono-num text-amber-200 font-semibold">
            {bestScore.toLocaleString()}
          </span>
          <span aria-hidden="true" className="text-stone-500">·</span>
          <span>Hearth Coins</span>
          <span className="font-mono-num text-amber-300 font-semibold">
            {coins.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-stone-200 bg-[#131e33]/90 border border-stone-700/70 rounded-lg hover:bg-[#1c2b47] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4 text-amber-300" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main Left-Aligned Editorial Title Lockup */}
      <div className="px-8 md:px-14 max-w-xl my-auto pointer-events-auto">
        {/* Bespoke inline SVG Plow & Hearth Emblem */}
        <div className="mb-5">
          <svg
            width="64"
            height="44"
            viewBox="0 0 64 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M10 34H42L50 22H38L34 14H14L10 26V34Z"
              fill="#B8332A"
              stroke="#E6C38A"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path d="M18 17H31L34 22H18V17Z" fill="#1C2B3D" />
            <path
              d="M46 36L56 26L52 21L43 32L46 36Z"
              fill="#D9A34E"
              stroke="#F4E2BE"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="34" r="5" fill="#19202B" stroke="#E6C38A" strokeWidth="1.75" />
            <circle cx="36" cy="34" r="5" fill="#19202B" stroke="#E6C38A" strokeWidth="1.75" />
            <circle cx="23" cy="11" r="2.5" fill="#FFB347" />
          </svg>
        </div>

        <h1
          className="font-display text-5xl md:text-6xl font-bold tracking-tight text-[#faf5ec] leading-[1.06]"
          style={{ textWrap: 'balance' }}
        >
          Hearthplow
        </h1>
        <p className="mt-3 text-base text-stone-300/95 leading-relaxed max-w-md">
          Clear snowy village roads by day and starlit dusk, build combo streaks, and keep the hearthside glowing warm.
        </p>

        {/* Solo vs Local Co-op Mode Selector */}
        <div className="mt-7 inline-flex items-center gap-1 p-1 bg-[#121c2e]/95 border border-stone-700/70 rounded-xl">
          <button
            type="button"
            onClick={() => onSelectMode('solo')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              playMode === 'solo'
                ? 'bg-[#b8332a] text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Solo Plow</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('coop')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              playMode === 'coop'
                ? 'bg-[#b8332a] text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>2P Local Co-op</span>
          </button>
        </div>

        {/* Primary CTA + Garage */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="flex items-center gap-2.5 px-7 py-3.5 text-base font-semibold text-[#18120c] bg-amber-300 hover:bg-amber-200 active:scale-[0.99] rounded-xl transition-all cursor-pointer shadow-lg whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Snow Shift</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex items-center gap-2 px-5 py-3.5 text-sm font-medium text-stone-100 bg-[#162238]/95 border border-stone-700/80 hover:border-amber-400/60 hover:bg-[#1d2d4a] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wrench className="w-4 h-4 text-amber-300" />
            <span>Upgrades & Skins</span>
          </button>
        </div>
      </div>

      {/* Single Flat Control-Hint Footer */}
      <div className="px-8 md:px-14 py-5 text-xs text-stone-300/85 tracking-wide">
        {playMode === 'solo'
          ? 'WASD Drive · Space Turbo Boost · H Toggle Dock · Esc Pause'
          : 'P1: WASD + Space · P2: Arrow Keys + Enter · H Toggle Dock · Esc Pause'}
      </div>
    </div>
  );
};
