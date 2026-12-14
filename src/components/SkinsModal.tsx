import React, { useEffect, useRef, useState } from 'react';
import { SKIN_CATALOG, getSpendablePoints } from '../game/rules';
import { drawPilotCraft } from '../game/shipRenderer';
import type { PlayerProgress, SkinDef, SkinId } from '../game/types';

interface SkinPreviewCanvasProps {
  skinId: SkinId;
  featured?: boolean;
}

const SkinPreviewCanvas: React.FC<SkinPreviewCanvasProps> = ({ skinId, featured = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = featured ? 156 : 112;
    const height = featured ? 92 : 68;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    let raf = 0;
    const animate = skinId === 'celestial_sovereign' || skinId === 'void_phantom';

    const drawFrame = (nowMs: number) => {
      const t = nowMs * 0.001;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle hangar grid backdrop
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = skinId === 'celestial_sovereign' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 16; x < width; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 16; y < height; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(width * 0.5, height * 0.5);
      const scale = featured ? 1.85 : 1.45;
      ctx.scale(scale, scale);
      ctx.rotate(-0.22);
      drawPilotCraft(ctx, {
        skin: skinId,
        time: t,
      });
      ctx.restore();

      if (animate) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(performance.now());
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [skinId, featured]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: featured ? 156 : 112,
        height: featured ? 92 : 68,
      }}
      className="rounded border border-slate-800 shrink-0 block"
    />
  );
};

interface SkinsModalProps {
  progress: PlayerProgress;
  onBuySkin: (skinId: SkinId) => { ok: true } | { ok: false; error: string };
  onEquipSkin: (skinId: SkinId) => void;
  onClose: () => void;
}

export const SkinsModal: React.FC<SkinsModalProps> = ({
  progress,
  onBuySkin,
  onEquipSkin,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const spendablePoints = getSpendablePoints(progress);
  const ownedSet = new Set<SkinId>(progress.ownedSkins || ['solar_default']);
  const equipped = progress.equippedSkin || 'solar_default';

  const standardSkins = SKIN_CATALOG.filter((s) => s.id !== 'celestial_sovereign');
  const apexSkin: SkinDef = SKIN_CATALOG.find((s) => s.id === 'celestial_sovereign') || SKIN_CATALOG[SKIN_CATALOG.length - 1];
  const apexOwned = ownedSet.has(apexSkin.id);
  const apexEquipped = equipped === apexSkin.id;
  const apexRatio = Math.min(1, spendablePoints / apexSkin.cost);

  const handleAction = (skin: SkinDef) => {
    setFeedback(null);
    if (ownedSet.has(skin.id)) {
      onEquipSkin(skin.id);
      return;
    }
    const res = onBuySkin(skin.id);
    if (!res.ok) {
      setFeedback(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/84 p-4 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aircraft Hangar and Skins Shop"
        data-testid="skins-modal"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-lg bg-[#111a2c] border border-slate-700/80 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 border-b border-slate-800">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-white leading-none">
              Aircraft Hangar
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span>
                Available Points{' '}
                <strong
                  data-testid="hangar-points-balance"
                  className="ml-1 font-mono-tabular text-base font-extrabold text-amber-400"
                >
                  {spendablePoints.toLocaleString()}
                </strong>
              </span>
              <span className="font-mono-tabular text-slate-400">
                Close Calls: <strong className="text-sky-400">{(progress.stats.closeCalls || 0).toLocaleString()}</strong>
              </span>
              <span className="font-mono-tabular text-slate-400">
                Unlocked: <strong className="text-slate-200">{ownedSet.size}/{SKIN_CATALOG.length}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Close [Esc]
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex flex-col gap-5">
          {feedback && (
            <div className="rounded bg-rose-950/60 border border-rose-500/50 px-4 py-2.5 text-xs font-medium text-rose-200">
              {feedback}
            </div>
          )}

          {/* Final 1,000,000-Point Masterwork Showcase */}
          <section
            aria-label="Final Apex Skin"
            data-testid="apex-skin-card"
            className={`rounded-md p-4 sm:p-5 border transition-colors ${
              apexEquipped
                ? 'bg-slate-900 border-amber-400'
                : 'bg-slate-900/95 border-amber-500/55'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <SkinPreviewCanvas skinId={apexSkin.id} featured={true} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      {apexSkin.tierLabel}
                    </span>
                    <span className="text-[11px] font-mono-tabular font-bold text-slate-400">
                      FINAL CHASSIS
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white mt-0.5">
                    {apexSkin.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300 mt-1 max-w-xl">
                    {apexSkin.description}
                  </p>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                    <div className="rounded bg-slate-950/75 border border-amber-500/30 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1">
                        Abilities ({apexSkin.perks.abilities.length})
                      </div>
                      <ul className="space-y-1 text-[11px] text-slate-200 leading-snug">
                        {apexSkin.perks.abilities.map((ab) => (
                          <li key={ab}>• {ab}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded bg-slate-950/75 border border-sky-500/30 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1">
                        Accessibilities ({apexSkin.perks.accessibilities.length})
                      </div>
                      <ul className="space-y-1 text-[11px] text-slate-200 leading-snug">
                        {apexSkin.perks.accessibilities.map((ac) => (
                          <li key={ac}>• {ac}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                <div className="text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Price
                  </div>
                  <div className="font-mono-tabular text-lg font-extrabold text-amber-400">
                    {apexOwned ? 'Owned' : `${apexSkin.cost.toLocaleString()} pts`}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`skin-action-${apexSkin.id}`}
                  disabled={!apexOwned && spendablePoints < apexSkin.cost}
                  onClick={() => handleAction(apexSkin)}
                  className={`px-5 py-2 rounded-md text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    apexEquipped
                      ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 cursor-default'
                      : apexOwned
                        ? 'bg-slate-100 hover:bg-white text-slate-950'
                        : spendablePoints >= apexSkin.cost
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-400 opacity-70 cursor-not-allowed'
                  }`}
                >
                  {apexEquipped ? 'Equipped' : apexOwned ? 'Equip' : 'Unlock'}
                </button>
              </div>
            </div>

            {!apexOwned && (
              <div className="mt-3.5 pt-3 border-t border-slate-800/90">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>Progress toward Celestial Sovereign</span>
                  <span className="font-mono-tabular font-semibold text-amber-300">
                    {spendablePoints.toLocaleString()} / {apexSkin.cost.toLocaleString()} pts
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-sm bg-slate-950 overflow-hidden">
                  <div
                    className="h-full origin-left bg-amber-400 transition-transform duration-150"
                    style={{ transform: `scaleX(${apexRatio})` }}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Standard & Tactical Hangar Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {standardSkins.map((skin) => {
              const owned = ownedSet.has(skin.id);
              const isEquipped = equipped === skin.id;
              const canAfford = spendablePoints >= skin.cost;

              return (
                <div
                  key={skin.id}
                  data-testid={`skin-card-${skin.id}`}
                  className={`rounded-md p-4 border flex flex-col justify-between gap-3 transition-colors ${
                    isEquipped
                      ? 'bg-slate-900 border-amber-400/75'
                      : 'bg-slate-900/65 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3.5">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <SkinPreviewCanvas skinId={skin.id} />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {skin.tierLabel}
                        </div>
                        <div className="text-sm font-bold text-white truncate">{skin.name}</div>
                        <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                          {skin.description}
                        </p>
                        <div className="mt-1.5 font-mono-tabular text-xs font-bold text-amber-400">
                          {owned ? (isEquipped ? 'Equipped' : 'Owned') : `${skin.cost.toLocaleString()} pts`}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`skin-action-${skin.id}`}
                      disabled={!owned && !canAfford}
                      onClick={() => handleAction(skin)}
                      className={`px-3.5 py-2 rounded-md text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isEquipped
                          ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 cursor-default'
                          : owned
                            ? 'bg-slate-100 hover:bg-white text-slate-950'
                            : canAfford
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-400 opacity-65 cursor-not-allowed'
                      }`}
                    >
                      {isEquipped ? 'Equipped' : owned ? 'Equip' : 'Buy'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-slate-800/80">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                        Abilities ({skin.perks.abilities.length})
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-slate-300 leading-snug">
                        {skin.perks.abilities.map((ab) => (
                          <li key={ab}>• {ab}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-0.5">
                        Accessibilities ({skin.perks.accessibilities.length})
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-slate-300 leading-snug">
                        {skin.perks.accessibilities.map((ac) => (
                          <li key={ac}>• {ac}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
