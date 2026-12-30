import React, { useState } from 'react';
import { X, ArrowUpCircle, Check, Lock, Sparkles, Volume2 } from 'lucide-react';
import {
  AudioSettings,
  PLOW_SKINS,
  PersistedProfile,
  PlayMode,
  UPGRADE_DEFS,
  UpgradeKey,
  getUpgradeCost,
} from '../game/types';

interface GarageModalProps {
  profile: PersistedProfile;
  playMode: PlayMode;
  onClose: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onUnlockSkin: (skinId: string) => void;
  onEquipSkin: (player: 1 | 2, skinId: string) => void;
  onUpdateAudio: (audio: AudioSettings) => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  profile,
  playMode,
  onClose,
  onBuyUpgrade,
  onUnlockSkin,
  onEquipSkin,
  onUpdateAudio,
}) => {
  const [tab, setTab] = useState<'upgrades' | 'skins' | 'audio'>('upgrades');

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#09101d]/80 p-4">
      <div className="w-full max-w-3xl bg-[#111b2e] border border-stone-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-stone-800">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#faf5ec]">
              Village Garage & Workshop
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Outfitting your plow for deeper drifts and cozy night shifts
            </p>
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="text-xs text-stone-400">Hearth Coins</div>
              <div className="font-mono-num text-lg font-semibold text-amber-300">
                {profile.coins.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage"
              className="p-2 text-stone-300 hover:text-white bg-[#1a2842] rounded-lg cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-6 pt-4 border-b border-stone-800/80 pb-3">
          <button
            type="button"
            onClick={() => setTab('upgrades')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'upgrades'
                ? 'bg-amber-300 text-[#18120c]'
                : 'text-stone-300 hover:text-white bg-[#18253d]'
            }`}
          >
            Truck Upgrades
          </button>
          <button
            type="button"
            onClick={() => setTab('skins')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'skins'
                ? 'bg-amber-300 text-[#18120c]'
                : 'text-stone-300 hover:text-white bg-[#18253d]'
            }`}
          >
            Snowplow Skins
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'audio'
                ? 'bg-amber-300 text-[#18120c]'
                : 'text-stone-300 hover:text-white bg-[#18253d]'
            }`}
          >
            Sound & Fireplace
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UPGRADE_DEFS.map((def) => {
                const level = profile.upgrades[def.key];
                const isMax = level >= def.maxLevel;
                const cost = getUpgradeCost(def, level);
                const canAfford = profile.coins >= cost;

                return (
                  <div
                    key={def.key}
                    className="p-4 bg-[#17233a] border border-stone-700/60 rounded-xl flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-stone-100">{def.name}</h3>
                        <span className="font-mono-num text-xs text-amber-300">
                          Lv {level}/{def.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
                        {def.description}
                      </p>

                      {/* Level Pips */}
                      <div className="flex items-center gap-1.5 mt-3">
                        {Array.from({ length: def.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-sm ${
                              i < level ? 'bg-amber-300' : 'bg-stone-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isMax || !canAfford}
                      onClick={() => onBuyUpgrade(def.key)}
                      className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        isMax
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/40 cursor-default'
                          : canAfford
                            ? 'bg-[#b8332a] hover:bg-[#cc3b31] text-white cursor-pointer'
                            : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Fully Upgraded</span>
                        </>
                      ) : (
                        <>
                          <ArrowUpCircle className="w-4 h-4" />
                          <span className="font-mono-num">Upgrade · {cost} Coins</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'skins' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PLOW_SKINS.map((skin) => {
                const unlocked = profile.unlockedSkins.includes(skin.id);
                const isP1 = profile.p1SkinId === skin.id;
                const isP2 = profile.p2SkinId === skin.id;
                const canAfford = profile.coins >= skin.cost;

                return (
                  <div
                    key={skin.id}
                    className="p-4 bg-[#17233a] border border-stone-700/60 rounded-xl flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      {/* Paint Swatch Preview */}
                      <div className="w-14 h-14 rounded-xl overflow-hidden border border-stone-600 shrink-0 grid grid-cols-2 grid-rows-2">
                        <div style={{ backgroundColor: skin.bodyHex }} />
                        <div style={{ backgroundColor: skin.bladeHex }} />
                        <div style={{ backgroundColor: skin.trimHex }} />
                        <div style={{ backgroundColor: skin.bedHex }} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-stone-100 truncate">
                          {skin.name}
                        </h3>
                        <p className="text-xs text-stone-400 mt-1">{skin.subtitle}</p>
                      </div>
                    </div>

                    {unlocked ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEquipSkin(1, skin.id)}
                          className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            isP1
                              ? 'bg-amber-300 text-[#18120c]'
                              : 'bg-[#203152] text-stone-200 hover:bg-[#2a4069]'
                          }`}
                        >
                          {isP1 ? 'P1 Equipped' : playMode === 'coop' ? 'Equip P1' : 'Equip Skin'}
                        </button>
                        {playMode === 'coop' && (
                          <button
                            type="button"
                            onClick={() => onEquipSkin(2, skin.id)}
                            className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              isP2
                                ? 'bg-teal-300 text-[#0c1a1c]'
                                : 'bg-[#203152] text-stone-200 hover:bg-[#2a4069]'
                            }`}
                          >
                            {isP2 ? 'P2 Equipped' : 'Equip P2'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onUnlockSkin(skin.id)}
                        className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          canAfford
                            ? 'bg-amber-300 hover:bg-amber-200 text-[#18120c] cursor-pointer'
                            : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                        }`}
                      >
                        {canAfford ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        <span className="font-mono-num">Unlock · {skin.cost} Coins</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-5 bg-[#17233a] border border-stone-700/60 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Volume2 className="w-5 h-5 text-amber-300" />
                  <span className="text-sm font-semibold text-stone-100">Master Sound</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAudio({ ...profile.audio, muted: !profile.audio.muted })
                  }
                  className={`px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                    profile.audio.muted
                      ? 'bg-stone-700 text-stone-300'
                      : 'bg-amber-300 text-[#18120c]'
                  }`}
                >
                  {profile.audio.muted ? 'Muted' : 'Active'}
                </button>
              </div>

              {(
                [
                  { key: 'musicVolume', label: 'Winter Ambient Music' },
                  { key: 'fireplaceVolume', label: 'Cozy Fireplace Crackle' },
                  { key: 'sfxVolume', label: 'Plow Physics & Chimes' },
                ] as const
              ).map(({ key, label }) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex justify-between text-xs text-stone-300">
                    <span>{label}</span>
                    <span className="font-mono-num text-amber-200">
                      {Math.round(profile.audio[key] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={profile.audio[key]}
                    onChange={(e) =>
                      onUpdateAudio({
                        ...profile.audio,
                        [key]: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-amber-300 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-stone-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-semibold bg-amber-300 hover:bg-amber-200 text-[#18120c] rounded-lg cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
