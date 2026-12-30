import React from 'react';
import { Play, RotateCcw, Home, Wrench } from 'lucide-react';
import { HudSnapshot, PlayMode } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  playMode: PlayMode;
  onResume: () => void;
  onRestartShift: () => void;
  onOpenGarage: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  playMode,
  onResume,
  onRestartShift,
  onOpenGarage,
  onReturnTitle,
}) => {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09101d]/78 p-4">
      <div className="w-full max-w-md bg-[#111b2e] border border-stone-700/80 rounded-2xl p-6 shadow-2xl">
        <h2 className="font-display text-3xl font-bold text-[#faf5ec]">Shift Paused</h2>
        <p className="text-xs text-stone-400 mt-1">
          Shift {hud.shiftNumber} · {hud.timeLabel} · {hud.weatherLabel}
        </p>

        <div className="mt-5 p-4 bg-[#17233a] border border-stone-700/50 rounded-xl grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs text-stone-400">Shift Score</div>
            <div className="font-mono-num text-xl font-semibold text-amber-200 mt-0.5">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-stone-400">Roads Cleared</div>
            <div className="font-mono-num text-xl font-semibold text-stone-100 mt-0.5">
              {hud.roadClearedPct}%
            </div>
          </div>
          {playMode === 'coop' && (
            <>
              <div>
                <div className="text-xs text-stone-400">Player 1</div>
                <div className="font-mono-num text-sm font-semibold text-amber-200">
                  {hud.p1Score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-400">Player 2</div>
                <div className="font-mono-num text-sm font-semibold text-teal-300">
                  {hud.p2Score.toLocaleString()}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold bg-amber-300 hover:bg-amber-200 text-[#18120c] rounded-xl cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Shift</span>
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium bg-[#1a2944] hover:bg-[#233759] text-stone-100 border border-stone-700/70 rounded-xl cursor-pointer transition-colors"
          >
            <Wrench className="w-4 h-4 text-amber-300" />
            <span>Upgrades & Skins</span>
          </button>

          <button
            type="button"
            onClick={onRestartShift}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium bg-[#1a2944] hover:bg-[#233759] text-stone-100 border border-stone-700/70 rounded-xl cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Fresh Shift</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-stone-300 hover:text-white bg-transparent hover:bg-[#1a2944] rounded-xl cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Return to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};
