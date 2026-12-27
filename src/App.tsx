import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Box, Volume2, VolumeX, Home, ArrowRight } from 'lucide-react';
import { CheeseEscapeEngine } from './game/gameEngine';
import { DEFAULT_CHEESE_ATTACH_CONFIG, STAGE_CONFIGS } from './game/config';
import type { CheeseAttachConfig, HudSnapshot, ModelSlot, StageId } from './game/types';
import { GameHud } from './components/GameHud';
import { ModelManagerModal } from './components/ModelManagerModal';

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  gameState: 'title',
  phase: 'outbound',
  countdownValue: 3,
  elapsedSec: 0,
  outboundSec: 0,
  returnSec: 0,
  playerProgress: 0,
  playerRank: 1,
  cheeseClaimedCount: 0,
  totalMice: 4,
  playerHasCheese: false,
  catActive: false,
  catDistance: 24,
  catDanger: 0,
  speedKmh: 0,
  statusTag: null,
  markers: [],
  banner: null,
  muted: false,
  bestTimeSec: null,
  finalRank: 1,
  caughtDistanceLeft: 0,
  models: {
    course: {
      slot: 'course',
      expectedFilename: 'MouseKitchenCourse_v2.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
    mouse: {
      slot: 'mouse',
      expectedFilename: 'HeroMouse_v2.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
    cheese: {
      slot: 'cheese',
      expectedFilename: 'Cheese_v1.glb',
      status: 'loading',
      sourceLabel: '検索中...',
    },
  },
  usingFallbackPreview: true,
  cheeseConfig: DEFAULT_CHEESE_ATTACH_CONFIG,
  stageId: 'kitchen',
  stageNameJa: STAGE_CONFIGS.kitchen.nameJa,
  boostActive: false,
  livingCourseReady: false,
  kitchen2CourseReady: false,
  collectedGoldenCoin: false,
  collectedGoldenCheese: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CheeseEscapeEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [modelsOpen, setModelsOpen] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new CheeseEscapeEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => engineRef.current?.startGame();
  const handleTitle = () => engineRef.current?.returnToTitle();
  const handleSelectStage = (stageId: StageId) => engineRef.current?.selectStage(stageId);
  const getNextStage = (cur: StageId): StageId => {
    if (cur === 'kitchen') return hud.livingCourseReady ? 'living' : 'classic';
    if (cur === 'living') return 'classic';
    if (cur === 'classic') return hud.kitchen2CourseReady ? 'kitchen2' : 'attic';
    if (cur === 'kitchen2') return 'attic';
    if (cur === 'attic') return 'kids';
    if (cur === 'kids') return 'storage';
    if (cur === 'storage') return 'matsuri';
    if (cur === 'matsuri') return 'bathroom';
    if (cur === 'bathroom') return 'graveyard';
    if (cur === 'graveyard') return 'supermarket';
    return 'kitchen';
  };
  const handleNextStage = () => {
    const next = getNextStage(hud.stageId);
    engineRef.current?.selectStage(next);
    engineRef.current?.startGame();
  };
  const handleHoldDir = (dir: -1 | 0 | 1) => engineRef.current?.setHoldDir(dir);
  const handleJump = () => engineRef.current?.jump();
  const handleMute = () => engineRef.current?.toggleMute();
  const handleCheeseConfig = (next: Partial<CheeseAttachConfig>) =>
    engineRef.current?.updateCheeseConfig(next);
  const handleUploadGLB = async (slot: ModelSlot, file: File) => {
    if (!engineRef.current) return 'ゲームエンジン初期化中です';
    return engineRef.current.loadLocalGLB(slot, file);
  };

  const missingCount = (['course', 'mouse', 'cheese'] as ModelSlot[]).filter(
    (s) => hud.models[s].status !== 'loaded',
  ).length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1b140f]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Title Screen */}
      {hud.gameState === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          {/* Top-right compact audio & 3D model button */}
          <div className="flex items-start justify-end gap-2">
            <button
              type="button"
              onClick={() => setModelsOpen(true)}
              className="pointer-events-auto game-btn flex items-center gap-1.5 rounded-xl bg-[#1f1610]/80 border border-white/15 px-3 py-2 text-xs font-bold text-[#f7ead6] hover:bg-[#2c2017]"
            >
              <Box className="w-4 h-4 text-[#ffd043]" />
              3Dモデル設定
            </button>
            <button
              type="button"
              onClick={handleMute}
              aria-label={hud.muted ? 'サウンドをオン' : 'サウンドをオフ'}
              className="pointer-events-auto game-btn flex items-center justify-center rounded-xl bg-[#1f1610]/80 border border-white/15 p-2 text-[#f7ead6] hover:bg-[#2c2017]"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Center-bottom playful title & Start button leaving the 3D scene open */}
          <div className="mx-auto w-full max-w-md text-center pb-2 sm:pb-6">
            <h1
              className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#ffd54a]"
              style={{
                textShadow: '0 4px 0 #6e3d06, 0 12px 28px rgba(24,14,6,0.75)',
              }}
            >
              CHEESE ESCAPE
            </h1>
            <p className="mt-2 text-sm sm:text-base font-bold text-[#fff8ee] drop-shadow-[0_2px_8px_rgba(20,12,6,0.9)]">
              {STAGE_CONFIGS[hud.stageId].subtitleJa}
            </p>

            {/* Stage Selector */}
            <div className="pointer-events-auto mt-3 grid grid-cols-2 gap-1.5 max-w-md mx-auto max-h-[34vh] overflow-y-auto pr-0.5">
              {(
                [
                  'kitchen',
                  'living',
                  'classic',
                  'kitchen2',
                  'attic',
                  'kids',
                  'storage',
                  'matsuri',
                  'bathroom',
                  'graveyard',
                  'supermarket',
                ] as StageId[]
              ).map((sid) => {
                const active = hud.stageId === sid;
                const ready =
                  sid === 'living'
                    ? hud.livingCourseReady
                    : sid === 'kitchen2'
                      ? hud.kitchen2CourseReady
                      : true;
                const label =
                  sid === 'kitchen'
                    ? 'STAGE 1 · キッチン'
                    : sid === 'living'
                      ? 'STAGE 2 · リビング'
                      : sid === 'classic'
                        ? 'STAGE 3 · ホールウェイ'
                        : sid === 'kitchen2'
                          ? 'STAGE 4 · キッチン2'
                          : sid === 'attic'
                            ? 'STAGE 5 · 屋根裏'
                            : sid === 'kids'
                              ? 'STAGE 6 · 子ども部屋'
                              : sid === 'storage'
                                ? 'STAGE 7 · 物置'
                                : sid === 'matsuri'
                                  ? 'STAGE 8 · 夏祭り'
                                  : sid === 'bathroom'
                                    ? 'STAGE 9 · バスルーム'
                                    : sid === 'graveyard'
                                      ? 'STAGE 10 · ネズミの墓場'
                                      : 'STAGE 11 · スーパーマーケット';
                return (
                  <button
                    key={sid}
                    type="button"
                    disabled={!ready}
                    onClick={() => handleSelectStage(sid)}
                    className={`game-btn rounded-xl px-2 py-1.5 text-[11px] sm:text-xs font-black transition-all border whitespace-nowrap ${
                      sid === 'supermarket' ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'bg-[#ffd043] text-[#23160a] border-[#fff3c2] shadow-[0_3px_0_#a36800]'
                        : 'bg-[#1f1610]/78 text-[#f7ead6] border-white/18 hover:bg-[#2c2017]'
                    } ${!ready ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={handleStart}
                className="pointer-events-auto game-btn flex items-center justify-center gap-2.5 rounded-2xl bg-[#f5b301] px-10 py-4 text-lg font-black text-[#23160a] shadow-[0_6px_0_#a36800,0_14px_26px_rgba(0,0,0,0.45)] hover:bg-[#ffc42b]"
              >
                <Play className="w-6 h-6 fill-current" />
                スタート
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center gap-1 text-xs font-medium text-[#f5e6cf] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              <div>左右ドラッグで微調整移動 · 上スワイプでジャンプ</div>
              {hud.bestTimeSec !== null && (
                <div className="text-[#ffd54a]">
                  ベストタイム <span className="font-num">{formatClock(hud.bestTimeSec)}</span>
                </div>
              )}
              {missingCount > 0 && hud.models.course.status !== 'loading' && (
                <button
                  type="button"
                  onClick={() => setModelsOpen(true)}
                  className="pointer-events-auto mt-1 underline decoration-[#ffd54a]/60 underline-offset-2 text-[11px] text-[#ffe0a3] hover:text-white"
                >
                  GLB未添付（{missingCount}件）・プレビュー表示中 → モデルを読み込む
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Play HUD */}
      {hud.gameState !== 'title' &&
        hud.gameState !== 'gameover' &&
        hud.gameState !== 'clear' && (
          <GameHud
            hud={hud}
            onHoldDir={handleHoldDir}
            onJump={handleJump}
            onToggleMute={handleMute}
            onOpenModels={() => setModelsOpen(true)}
          />
        )}

      {/* Game Over Overlay */}
      {hud.gameState === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-5">
          <div className="w-full max-w-sm rounded-3xl bg-[#241814] border border-[#ff6b4a]/45 p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-bold text-[#ff7b5f]">
              食べられた…
            </h2>
            <p className="mt-2 text-sm text-[#e8d4be]">
              巨大な黒猫に食べられてしまった！
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-sm border-y border-white/10 py-4">
              <div>
                <div className="text-xs text-[#cbb69b]">走行タイム</div>
                <div className="font-num text-xl font-bold text-[#fff8ee] mt-0.5">
                  {formatClock(hud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#cbb69b]">ゴールまで残り</div>
                <div className="font-num text-xl font-bold text-[#ffd043] mt-0.5">
                  {hud.caughtDistanceLeft}m
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f5b301] py-3.5 text-base font-black text-[#23160a] hover:bg-[#ffc42b]"
              >
                <RotateCcw className="w-5 h-5" />
                もう一度挑戦
              </button>
              <button
                type="button"
                onClick={handleTitle}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 text-sm font-bold text-[#fff8ee] hover:bg-white/18"
              >
                <Home className="w-4 h-4" />
                タイトルへ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Overlay */}
      {hud.gameState === 'clear' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center bg-gradient-to-t from-black/55 via-black/12 to-transparent p-4 pb-5 sm:pb-7">
          <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-[#1f1a14]/88 border border-[#ffd043]/55 p-5 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-[#ffd54a]">
              脱出成功！
            </h2>
            <p className="mt-2 text-sm text-[#f5e7d2]">
              チーズを抱えて無事にスタート地点へ帰還！
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 text-sm border-y border-white/12 py-4">
              <div>
                <div className="text-[11px] text-[#cbb69b]">順位</div>
                <div className="font-num text-xl font-bold text-[#ffd54a] mt-0.5">
                  {hud.finalRank}位
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb69b]">クリアタイム</div>
                <div className="font-num text-xl font-bold text-[#fff8ee] mt-0.5">
                  {formatClock(hud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#cbb69b]">ベスト</div>
                <div className="font-num text-xl font-bold text-[#7ee8b7] mt-0.5">
                  {hud.bestTimeSec !== null ? formatClock(hud.bestTimeSec) : '--:--'}
                </div>
              </div>
            </div>

            <div className="mt-3 text-xs text-[#d6c3aa]">
              往路 <span className="font-num">{formatClock(hud.outboundSec)}</span> · 復路{' '}
              <span className="font-num">{formatClock(hud.returnSec)}</span>
            </div>

            <div className="mt-2.5 flex items-center justify-center gap-4 text-[11px] font-bold">
              <span className={hud.collectedGoldenCoin ? 'text-[#ffd54a]' : 'text-[#8c7a64]'}>
                ゴールデンコイン {hud.collectedGoldenCoin ? '獲得!' : '未獲得'}
              </span>
              <span className={hud.collectedGoldenCheese ? 'text-[#ffd54a]' : 'text-[#8c7a64]'}>
                ゴールデンチーズ {hud.collectedGoldenCheese ? '獲得!' : '未獲得'}
              </span>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleNextStage}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f5b301] py-3.5 text-base font-black text-[#23160a] hover:bg-[#ffc42b]"
              >
                <ArrowRight className="w-5 h-5" />
                {getNextStage(hud.stageId) === 'living'
                  ? 'STAGE 2 リビングへ！'
                  : getNextStage(hud.stageId) === 'classic'
                    ? 'STAGE 3 ホールウェイへ！'
                    : getNextStage(hud.stageId) === 'kitchen2'
                      ? 'STAGE 4 キッチン2へ！'
                      : getNextStage(hud.stageId) === 'attic'
                        ? 'STAGE 5 屋根裏へ！'
                        : getNextStage(hud.stageId) === 'kids'
                          ? 'STAGE 6 子ども部屋へ！'
                          : getNextStage(hud.stageId) === 'storage'
                            ? 'STAGE 7 物置へ！'
                            : getNextStage(hud.stageId) === 'matsuri'
                              ? 'STAGE 8 夏祭りへ！'
                              : getNextStage(hud.stageId) === 'bathroom'
                                ? 'STAGE 9 巨大バスルームへ！'
                                : getNextStage(hud.stageId) === 'graveyard'
                                  ? 'STAGE 10 ネズミの墓場へ！'
                                  : getNextStage(hud.stageId) === 'supermarket'
                                    ? 'STAGE 11 スーパーマーケットへ！'
                                    : 'STAGE 1 キッチンへ！'}
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-white/15 py-3 text-sm font-black text-[#fff8ee] hover:bg-white/22"
              >
                <RotateCcw className="w-4 h-4" />
                もう一度遊ぶ
              </button>
              <button
                type="button"
                onClick={handleTitle}
                className="game-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 text-sm font-bold text-[#fff8ee] hover:bg-white/18"
              >
                <Home className="w-4 h-4" />
                タイトルへ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3D Model Inspector / Uploader & Cheese Tuner Modal */}
      <ModelManagerModal
        open={modelsOpen}
        onClose={() => setModelsOpen(false)}
        models={hud.models}
        cheeseConfig={hud.cheeseConfig}
        onUpdateCheeseConfig={handleCheeseConfig}
        onUploadGLB={handleUploadGLB}
      />
    </div>
  );
}
