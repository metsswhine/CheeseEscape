import { ChevronLeft, ChevronRight, ArrowUp, Volume2, VolumeX, Box } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onHoldDir: (dir: -1 | 0 | 1) => void;
  onJump: () => void;
  onToggleMute: () => void;
  onOpenModels: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  onHoldDir,
  onJump,
  onToggleMute,
  onOpenModels,
}: GameHudProps) {
  const isReturn = hud.phase === 'return';
  const showControls = hud.gameState === 'outbound' || hud.gameState === 'return';

  return (
    <>
      {/* Red edge danger vignette when the giant cat closes in */}
      {hud.catDanger > 0.08 && (hud.gameState === 'return' || hud.gameState === 'catReveal') && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
          style={{
            opacity: Math.min(0.85, hud.catDanger * 0.9),
            background:
              'radial-gradient(circle at center, rgba(220,38,38,0) 48%, rgba(200,24,24,0.68) 100%)',
          }}
        />
      )}

      {/* Compact Top HUD Strip (strictly <= 15% mobile height) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 px-3 pt-3 sm:px-5 sm:pt-4">
        <div className="mx-auto max-w-xl rounded-2xl bg-[#1f1610]/82 border border-white/12 px-3.5 py-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            {/* Phase + Rank + Time as clean unboxed typography */}
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#fff8ee] whitespace-nowrap">
              <span className="text-[#cbb69b]">{hud.stageNameJa}</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className={isReturn ? 'text-[#ff8364]' : 'text-[#ffd043]'}>
                {isReturn ? '復路・逃走' : '往路・チーズ'}
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>
                <span className="font-num text-base text-[#ffd043]">{hud.playerRank}</span>
                <span className="text-[#cbb69b]">/{hud.totalMice}位</span>
              </span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span className="font-num text-[#f7ead6]">{formatClock(hud.elapsedSec)}</span>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenModels}
                aria-label="3Dモデル設定"
                className="p-1.5 rounded-lg text-[#dfd0ba] hover:bg-white/12 hover:text-white transition-colors"
              >
                <Box className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'サウンドをオン' : 'サウンドをオフ'}
                className="p-1.5 rounded-lg text-[#dfd0ba] hover:bg-white/12 hover:text-white transition-colors"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Course Progress Bar with all 4 mice markers */}
          <div className="mt-2 flex items-center gap-2 text-[10px] font-bold text-[#d8c4a9]">
            <span className="shrink-0">スタート</span>
            <div className="relative flex-1 h-2.5 rounded-full bg-white/15">
              {/* Filled track */}
              <div
                className="absolute top-0 bottom-0 rounded-full transition-all duration-100"
                style={{
                  left: isReturn ? `${(1 - hud.playerProgress) * 100}%` : '0%',
                  right: isReturn ? '0%' : `${(1 - hud.playerProgress) * 100}%`,
                  background: isReturn ? '#ff6b4a' : '#f5b301',
                }}
              />
              {/* 4 mouse positions */}
              {hud.markers.map((m) => (
                <div
                  key={m.id}
                  title={m.nameJa}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-100"
                  style={{
                    left: `${Math.max(2, Math.min(98, m.progress * 100))}%`,
                    width: m.isPlayer ? 13 : 9,
                    height: m.isPlayer ? 13 : 9,
                    backgroundColor: m.eaten ? '#3a1616' : m.color,
                    border: m.eaten
                      ? '1.5px solid #ff4d4d'
                      : m.isPlayer
                        ? '2px solid #1f1610'
                        : '1px solid rgba(31,22,16,0.7)',
                    opacity: m.eaten ? 0.55 : 1,
                    zIndex: m.isPlayer ? 5 : 2,
                  }}
                />
              ))}
            </div>
            <span className="shrink-0 text-[#ffd043]">チーズ</span>
          </div>

          {/* Cat Distance & Gimmick feedback row (only when relevant) */}
          {(hud.catActive || hud.statusTag || (hud.gameState === 'return' && !hud.catActive)) && (
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
              {hud.catActive ? (
                <span className={hud.catDanger > 0.55 ? 'text-[#ff7b61]' : 'text-[#f3d4a8]'}>
                  ネコとの距離 <span className="font-num">{hud.catDistance.toFixed(1)}m</span>
                </span>
              ) : hud.gameState === 'return' && !hud.catActive ? (
                <span className="text-[#ffd043]">
                  チーズ獲得 <span className="font-num">{hud.cheeseClaimedCount}/{hud.totalMice}</span>匹（全員獲得でネコ出現！）
                </span>
              ) : (
                <span />
              )}
              {hud.statusTag && (
                <span
                  className={
                    hud.statusTag === '減速トラップ！' ||
                    hud.statusTag === 'ぶつかった！' ||
                    hud.statusTag === '逆走コンベア' ||
                    hud.statusTag === 'クモの巣！' ||
                    hud.statusTag === 'ペタペタスライム！' ||
                    hud.statusTag === 'オイルだまり！' ||
                    hud.statusTag === '金魚すくい！' ||
                    hud.statusTag === '泡のおふろ！' ||
                    hud.statusTag === '呪いのぬかるみ！' ||
                    hud.statusTag === 'こぼれたジュース！'
                      ? 'text-[#ff7b61]'
                      : hud.boostActive
                        ? 'text-[#ffd54a]'
                        : 'text-[#7ee8b7]'
                  }
                >
                  {hud.statusTag}
                </span>
              )}
              {!hud.statusTag && (hud.collectedGoldenCoin || hud.collectedGoldenCheese) && (
                <span className="text-[#ffd54a]">
                  {[
                    hud.collectedGoldenCoin ? 'Gコイン' : '',
                    hud.collectedGoldenCheese ? 'Gチーズ' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {' 獲得'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Countdown Overlay */}
      {hud.gameState === 'countdown' && hud.countdownValue > 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="font-display text-8xl sm:text-9xl font-bold text-[#ffd043] drop-shadow-[0_6px_18px_rgba(30,18,8,0.85)]">
            {hud.countdownValue}
          </div>
        </div>
      )}

      {/* Celebratory / Drama Event Banner */}
      {hud.banner && (
        <div className="pointer-events-none fixed top-28 left-0 right-0 z-20 flex justify-center px-4">
          <div
            className="rounded-2xl px-6 py-3 text-center shadow-2xl border"
            style={{
              backgroundColor:
                hud.banner.tone === 'cat'
                  ? 'rgba(130, 26, 22, 0.92)'
                  : hud.banner.tone === 'cheese'
                    ? 'rgba(180, 118, 8, 0.92)'
                    : hud.banner.tone === 'clear'
                      ? 'rgba(26, 108, 72, 0.92)'
                      : 'rgba(36, 26, 18, 0.9)',
              borderColor: 'rgba(255, 240, 200, 0.35)',
            }}
          >
            <div className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#fff9ef]">
              {hud.banner.title}
            </div>
            {hud.banner.subtitle && (
              <div className="text-xs sm:text-sm font-medium text-[#ffeed2] mt-0.5">
                {hud.banner.subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Ergonomic Mobile Touch Controls at Bottom Corners */}
      {showControls && (
        <div className="pointer-events-none fixed bottom-4 left-0 right-0 z-20 px-4 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-xl items-end justify-between">
            <div className="pointer-events-auto flex items-center gap-2.5">
              <button
                type="button"
                aria-label="左へ移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHoldDir(-1);
                }}
                onPointerUp={() => onHoldDir(0)}
                onPointerLeave={() => onHoldDir(0)}
                onPointerCancel={() => onHoldDir(0)}
                className="game-btn flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1f1610]/72 border border-white/18 text-[#fff8ee] active:bg-[#f5b301] active:text-[#1f1610] select-none touch-none"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label="右へ移動"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHoldDir(1);
                }}
                onPointerUp={() => onHoldDir(0)}
                onPointerLeave={() => onHoldDir(0)}
                onPointerCancel={() => onHoldDir(0)}
                className="game-btn flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1f1610]/72 border border-white/18 text-[#fff8ee] active:bg-[#f5b301] active:text-[#1f1610] select-none touch-none"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </div>

            <button
              type="button"
              aria-label="ジャンプ"
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              className="pointer-events-auto game-btn flex h-14 px-5 items-center justify-center gap-1 rounded-2xl bg-[#f5b301]/90 border border-[#fff2c2]/50 text-[#1f1610] font-bold text-sm shadow-lg"
            >
              <ArrowUp className="w-5 h-5" />
              ジャンプ
            </button>
          </div>
        </div>
      )}
    </>
  );
}
