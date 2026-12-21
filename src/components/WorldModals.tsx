import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Cloud, CloudUpload, Download, LogIn, Music, Trash2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import imgAntarctic from '../assets/images/biome_antarctic_preview_1797846976050.jpg';
import imgArctic from '../assets/images/biome_arctic_preview_1797846975461.jpg';
import imgDesert from '../assets/images/biome_desert_preview_1797846976095.jpg';
import imgMixed from '../assets/images/biome_mixed_preview_1797846974607.jpg';
import imgMountain from '../assets/images/biome_mountain_preview_1797846976292.jpg';
import imgNormal from '../assets/images/biome_normal_preview_1797846974568.jpg';
import { exportWorldJson, parseImportedWorld } from '../game/storage';
import { TERRAIN_LABELS } from '../game/worldGen';
import type {
  Difficulty,
  GameMode,
  GameSettings,
  PlaceDistanceSetting,
  SavedWorld,
  TerrainType,
  WorldConfig,
} from '../game/types';

interface TerrainCardMeta {
  id: TerrainType;
  label: string;
  desc: string;
  image?: string;
}

const TERRAIN_CARDS: TerrainCardMeta[] = [
  { id: 'normal', label: '일반 월드', desc: '초원·숲·강과 기본 마을', image: imgNormal },
  { id: 'desert', label: '사막 월드', desc: '모래 사구·사원·사막 마을', image: imgDesert },
  { id: 'arctic', label: '북극 월드', desc: '눈 평원·빙산·이글루 마을', image: imgArctic },
  { id: 'antarctic', label: '남극 월드', desc: '빙하·극지 기지·펭귄 서식지', image: imgAntarctic },
  { id: 'mountain', label: '산악 월드', desc: '고산 봉우리·폭포·광산 마을', image: imgMountain },
  { id: 'mixed', label: '다양한 바이옴', desc: '모든 바이옴·마을이 공존', image: imgMixed },
  { id: 'flat', label: '평지', desc: '건축에 최적화된 평평한 땅' },
];

interface CreateWorldModalProps {
  onClose: () => void;
  onCreate: (config: WorldConfig) => void;
}

export function CreateWorldModal({ onClose, onCreate }: CreateWorldModalProps) {
  const [name, setName] = useState('나의 블록 월드');
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 899999 + 100000)));
  const [mode, setMode] = useState<GameMode>('creative');
  const [terrain, setTerrain] = useState<TerrainType>('normal');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [multiplayer, setMultiplayer] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || '나의 블록 월드';
    const cleanSeed = seed.trim() || String(Date.now());
    onCreate({
      id: `world_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      seed: cleanSeed,
      mode,
      terrain,
      difficulty,
      multiplayer,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="월드 생성"
        className="voxel-panel w-full max-w-2xl p-6 flex flex-col gap-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-lg font-bold text-[#f7f5eb]">새 월드 생성</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-[#d6d2c4] font-semibold">월드 이름</span>
            <input
              type="text"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white outline-none focus:border-[#68bf41]"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-[#d6d2c4] font-semibold">월드 시드</span>
            <div className="flex gap-2">
              <input
                type="text"
                value={seed}
                maxLength={32}
                onChange={(e) => setSeed(e.target.value)}
                className="flex-1 min-w-0 bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white font-mono outline-none focus:border-[#68bf41]"
              />
              <button
                type="button"
                onClick={() => setSeed(String(Math.floor(Math.random() * 899999 + 100000)))}
                className="voxel-btn px-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                랜덤
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-[#d6d2c4] font-semibold">지형 / 바이옴 선택</span>
            <span className="text-xs text-[#8be068] font-bold">
              {TERRAIN_LABELS[terrain]}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TERRAIN_CARDS.map((card) => {
              const selected = terrain === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setTerrain(card.id)}
                  className={`group relative overflow-hidden border-2 text-left transition-colors cursor-pointer bg-[#12161b] ${
                    selected
                      ? 'border-[#68bf41] ring-1 ring-[#68bf41]/50'
                      : 'border-[#3a414c] hover:border-[#6d7888]'
                  }`}
                >
                  <div className="relative h-20 w-full bg-[#1a222c] overflow-hidden">
                    {card.image ? (
                      <img
                        src={card.image}
                        alt={card.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <svg
                        viewBox="0 0 120 72"
                        className="w-full h-full"
                        aria-hidden="true"
                      >
                        <rect width="120" height="44" fill="#6fb4f0" />
                        <rect y="42" width="120" height="8" fill="#599c38" />
                        <rect y="50" width="120" height="22" fill="#704a2e" />
                        <path
                          d="M0 42 H120 M15 42 V50 M40 42 V50 M65 42 V50 M90 42 V50"
                          stroke="#3f7825"
                          strokeWidth="1.5"
                          opacity="0.65"
                        />
                      </svg>
                    )}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(10,14,18,0.05) 25%, rgba(10,14,18,0.85) 100%)',
                      }}
                    />
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-xs font-bold text-[#f7f5eb] truncate">{card.label}</div>
                    <div className="text-[10px] text-[#aeb6c2] truncate">{card.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="flex flex-col gap-1.5">
            <span className="text-[#d6d2c4] font-semibold">게임 모드</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setMode('creative')}
                className={`voxel-btn py-2 text-xs font-bold cursor-pointer ${
                  mode === 'creative' ? 'voxel-btn-primary' : ''
                }`}
              >
                크리에이티브
              </button>
              <button
                type="button"
                onClick={() => setMode('survival')}
                className={`voxel-btn py-2 text-xs font-bold cursor-pointer ${
                  mode === 'survival' ? 'voxel-btn-primary' : ''
                }`}
              >
                서바이벌
              </button>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[#d6d2c4] font-semibold">난이도</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white outline-none focus:border-[#68bf41]"
            >
              <option value="peaceful">평화로움 (몬스터 없음)</option>
              <option value="easy">쉬움</option>
              <option value="normal">보통</option>
              <option value="hard">어려움</option>
            </select>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-[#d6d2c4] font-semibold">멀티플레이 방 열기</span>
            <button
              type="button"
              onClick={() => setMultiplayer((v) => !v)}
              className={`voxel-btn h-[38px] text-xs font-bold cursor-pointer ${
                multiplayer ? 'voxel-btn-primary' : ''
              }`}
            >
              {multiplayer ? '멀티플레이 켜짐' : '싱글플레이 전용'}
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="voxel-btn px-5 h-10 text-sm font-bold cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            className="voxel-btn voxel-btn-primary px-6 h-10 text-sm font-bold cursor-pointer"
          >
            월드 생성 및 시작
          </button>
        </div>
      </form>
    </div>
  );
}

interface LoadWorldModalProps {
  worlds: SavedWorld[];
  cloudWorlds: SavedWorld[];
  cloudLoading: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  onClose: () => void;
  onLoad: (world: SavedWorld) => void;
  onDelete: (worldId: string) => void;
  onUploadToCloud: (world: SavedWorld) => void;
  onDeleteCloudWorld: (worldId: string) => void;
  onImport: (world: SavedWorld) => void;
}

export function LoadWorldModal({
  worlds,
  cloudWorlds,
  cloudLoading,
  isSignedIn,
  onSignIn,
  onClose,
  onLoad,
  onDelete,
  onUploadToCloud,
  onDeleteCloudWorld,
  onImport,
}: LoadWorldModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = (w: SavedWorld) => {
    const blob = new Blob([exportWorldJson(w)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${w.config.name.replace(/[^a-zA-Z0-9가-힣_-]/g, '_') || 'block-world'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedWorld(String(reader.result || ''));
      if (!parsed) {
        setError('올바른 Block World JSON 파일이 아닙니다.');
        return;
      }
      setError(null);
      onImport(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="월드 불러오기"
        className="voxel-panel w-full max-w-xl p-6 flex flex-col gap-4 max-h-[85vh]"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-lg font-bold text-[#f7f5eb]">저장된 월드 불러오기</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 bg-[#12161b] border border-[#323944] px-3 py-2 text-xs">
          {isSignedIn ? (
            <span className="flex items-center gap-1.5 text-[#8be068] font-semibold">
              <Cloud className="w-3.5 h-3.5" />
              <span>클라우드 월드 동기화 연결됨</span>
            </span>
          ) : (
            <>
              <span className="text-[#aeb6c2]">
                Google 로그인 시 클라우드 월드를 저장하고 불러올 수 있습니다.
              </span>
              <button
                type="button"
                onClick={onSignIn}
                className="voxel-btn px-3 h-7 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogIn className="w-3 h-3 text-[#8be068]" />
                <span>로그인</span>
              </button>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col gap-3 min-h-[160px]">
          {isSignedIn && (
            <div className="flex flex-col gap-2">
              <div className="text-xs font-bold text-[#95eb75] flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5" />
                <span>클라우드 저장 월드 ({cloudWorlds.length})</span>
              </div>
              {cloudLoading ? (
                <div className="text-xs text-[#9ca4af] py-3 px-2">클라우드 월드를 불러오는 중...</div>
              ) : cloudWorlds.length === 0 ? (
                <div className="text-xs text-[#8a929e] py-2 px-2">
                  클라우드에 저장된 월드가 없습니다. 로컬 월드를 업로드하거나 플레이 중 저장하세요.
                </div>
              ) : (
                cloudWorlds.map((w) => (
                  <div
                    key={`cloud_${w.config.id}`}
                    className="flex items-center justify-between gap-3 bg-[#141c18] border border-[#35543c] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <Cloud className="w-3.5 h-3.5 text-[#8be068] shrink-0" />
                        <span className="truncate">{w.config.name}</span>
                      </div>
                      <div className="text-xs text-[#a5adb8] flex items-center gap-1.5 mt-0.5 tabular-nums">
                        <span>{w.config.mode === 'creative' ? '크리에이티브' : '서바이벌'}</span>
                        <span>·</span>
                        <span>{TERRAIN_LABELS[w.config.terrain] ?? '일반 월드'}</span>
                        <span>·</span>
                        <span>변경 블록 {w.blockDeltas.length}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoad(w)}
                        className="voxel-btn voxel-btn-primary px-3 h-8 text-xs font-bold cursor-pointer"
                      >
                        열기
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport(w)}
                        aria-label={`${w.config.name} 내보내기`}
                        className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCloudWorld(w.config.id)}
                        aria-label={`${w.config.name} 클라우드 삭제`}
                        className="voxel-btn voxel-btn-danger h-8 w-8 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <div className="text-xs font-bold text-[#d6d2c4]">
              로컬 저장 월드 ({worlds.length})
            </div>
            {worlds.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-sm text-[#a6acb5] gap-2">
                <p>로컬에 저장된 월드가 없습니다.</p>
                <p className="text-xs text-[#7d8590]">새 월드를 생성하거나 JSON 파일을 가져오세요.</p>
              </div>
            ) : (
              worlds.map((w) => (
                <div
                  key={w.config.id}
                  className="flex items-center justify-between gap-3 bg-[#15181d] border border-[#383f49] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{w.config.name}</div>
                    <div className="text-xs text-[#a5adb8] flex items-center gap-1.5 mt-0.5 tabular-nums">
                      <span>{w.config.mode === 'creative' ? '크리에이티브' : '서바이벌'}</span>
                      <span>·</span>
                      <span>{TERRAIN_LABELS[w.config.terrain] ?? '일반 월드'}</span>
                      <span>·</span>
                      <span>변경 블록 {w.blockDeltas.length}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoad(w)}
                      className="voxel-btn voxel-btn-primary px-3 h-8 text-xs font-bold cursor-pointer"
                    >
                      열기
                    </button>
                    {isSignedIn && (
                      <button
                        type="button"
                        onClick={() => onUploadToCloud(w)}
                        aria-label={`${w.config.name} 클라우드 업로드`}
                        title="클라우드에 저장"
                        className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
                      >
                        <CloudUpload className="w-3.5 h-3.5 text-[#8be068]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleExport(w)}
                      aria-label={`${w.config.name} 내보내기`}
                      className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(w.config.id)}
                      aria-label={`${w.config.name} 삭제`}
                      className="voxel-btn voxel-btn-danger h-8 w-8 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {error && <p className="text-xs text-[#f27e77]">{error}</p>}

        <div className="flex items-center justify-between border-t border-white/10 pt-3">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="voxel-btn px-4 h-9 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            JSON 가져오기
          </button>
          <button
            type="button"
            onClick={onClose}
            className="voxel-btn px-5 h-9 text-sm font-bold cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  settings: GameSettings;
  onSave: (next: GameSettings) => void;
  onPreviewMusicSettings?: (music: Pick<GameSettings, 'musicEnabled' | 'musicVolume' | 'musicMuted'>) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onSave,
  onPreviewMusicSettings,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<GameSettings>({ ...settings });

  useEffect(() => {
    onPreviewMusicSettings?.({
      musicEnabled: draft.musicEnabled,
      musicVolume: draft.musicVolume,
      musicMuted: draft.musicMuted,
    });
  }, [draft.musicEnabled, draft.musicVolume, draft.musicMuted, onPreviewMusicSettings]);

  const handleCancel = () => {
    onPreviewMusicSettings?.({
      musicEnabled: settings.musicEnabled,
      musicVolume: settings.musicVolume,
      musicMuted: settings.musicMuted,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="설정"
        className="voxel-panel w-full max-w-lg p-6 flex flex-col gap-4 max-h-[88vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="text-lg font-bold text-[#f7f5eb]">게임 설정</h2>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-[#d6d2c4] font-semibold">플레이어 이름</span>
          <input
            type="text"
            value={draft.playerName}
            maxLength={16}
            onChange={(e) => setDraft({ ...draft, playerName: e.target.value })}
            className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white outline-none focus:border-[#68bf41]"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <span className="text-[#d6d2c4] font-semibold">마우스 감도</span>
            <span className="tabular-nums text-white">{draft.mouseSensitivity.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min="0.3"
            max="2.5"
            step="0.1"
            value={draft.mouseSensitivity}
            onChange={(e) => setDraft({ ...draft, mouseSensitivity: Number(e.target.value) })}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <span className="text-[#d6d2c4] font-semibold">시야각 (FOV)</span>
            <span className="tabular-nums text-white">{draft.fov}°</span>
          </div>
          <input
            type="range"
            min="60"
            max="100"
            step="1"
            value={draft.fov}
            onChange={(e) => setDraft({ ...draft, fov: Number(e.target.value) })}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <span className="text-[#d6d2c4] font-semibold">청크 렌더링 거리</span>
            <span className="tabular-nums text-white">{draft.renderDistance} 청크</span>
          </div>
          <input
            type="range"
            min="2"
            max="5"
            step="1"
            value={draft.renderDistance}
            onChange={(e) => setDraft({ ...draft, renderDistance: Number(e.target.value) })}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between">
            <span className="text-[#d6d2c4] font-semibold">효과음 볼륨</span>
            <span className="tabular-nums text-white">{Math.round(draft.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={draft.volume}
            onChange={(e) => setDraft({ ...draft, volume: Number(e.target.value) })}
          />
        </label>

        <div className="border-t border-white/10 pt-3 flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              aria-pressed={draft.musicEnabled}
              onClick={() => setDraft({ ...draft, musicEnabled: !draft.musicEnabled })}
              className={`voxel-btn h-9 font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                draft.musicEnabled ? 'voxel-btn-primary' : ''
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>배경 음악: {draft.musicEnabled ? '켜짐' : '꺼짐'}</span>
            </button>
            <button
              type="button"
              aria-pressed={draft.musicMuted}
              onClick={() => setDraft({ ...draft, musicMuted: !draft.musicMuted })}
              className={`voxel-btn h-9 font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                draft.musicMuted ? 'voxel-btn-danger' : ''
              }`}
            >
              {draft.musicMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>음소거: {draft.musicMuted ? '켜짐' : '꺼짐'}</span>
            </button>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between">
              <span className="text-[#d6d2c4] font-semibold">배경 음악 볼륨</span>
              <span className="tabular-nums text-white">{Math.round(draft.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              aria-label="배경 음악 볼륨"
              min="0"
              max="1"
              step="0.05"
              value={draft.musicVolume}
              disabled={!draft.musicEnabled}
              onChange={(e) => setDraft({ ...draft, musicVolume: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="border-t border-white/10 pt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#d6d2c4] font-semibold">블록 설치 거리</span>
            <span className="text-xs text-[#aeb6c2]">
              {draft.placeDistance === 0
                ? '모드 기본 (크리에이티브 20 / 서바이벌 10)'
                : `${draft.placeDistance}블록`}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 text-xs">
            {(
              [
                { value: 0, label: '모드 기본' },
                { value: 5, label: '5블록' },
                { value: 10, label: '10블록' },
                { value: 15, label: '15블록' },
                { value: 20, label: '20블록' },
              ] as { value: PlaceDistanceSetting; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={draft.placeDistance === opt.value}
                onClick={() => setDraft({ ...draft, placeDistance: opt.value })}
                className={`voxel-btn h-8 font-bold cursor-pointer ${
                  draft.placeDistance === opt.value ? 'voxel-btn-primary' : ''
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <button
            type="button"
            onClick={() => setDraft({ ...draft, shadows: !draft.shadows })}
            className={`voxel-btn h-9 font-bold cursor-pointer ${
              draft.shadows ? 'voxel-btn-primary' : ''
            }`}
          >
            그림자: {draft.shadows ? '켜짐' : '꺼짐'}
          </button>
          <button
            type="button"
            onClick={() => setDraft({ ...draft, showCoords: !draft.showCoords })}
            className={`voxel-btn h-9 font-bold cursor-pointer ${
              draft.showCoords ? 'voxel-btn-primary' : ''
            }`}
          >
            좌표 표시: {draft.showCoords ? '켜짐' : '꺼짐'}
          </button>
        </div>

        <div className="border-t border-white/10 pt-3 text-xs text-[#b5bcc6] grid grid-cols-2 gap-y-1">
          <span>WASD / 방향키: 이동</span>
          <span>마우스: 시점 회전</span>
          <span>스페이스: 점프 / 더블 비행</span>
          <span>Shift: 달리기 / 비행 하강</span>
          <span>좌클릭: 파괴 / 공격</span>
          <span>우클릭: 설치 / 상호작용</span>
          <span>1~9 / 휠: 핫바 선택</span>
          <span>E: 인벤토리 / 제작</span>
          <span>Q: 아이템 버리기(공유)</span>
          <span>T: 채팅 / ESC: 메뉴</span>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handleCancel}
            className="voxel-btn px-5 h-10 text-sm font-bold cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                ...draft,
                playerName: draft.playerName.trim().slice(0, 16) || 'Player',
              });
              onClose();
            }}
            className="voxel-btn voxel-btn-primary px-6 h-10 text-sm font-bold cursor-pointer"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
