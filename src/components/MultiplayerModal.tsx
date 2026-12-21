import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Users, X } from 'lucide-react';
import { TERRAIN_LABELS } from '../game/worldGen';
import type { GameMode, TerrainType, WorldConfig } from '../game/types';

interface RoomSummary {
  code: string;
  worldName: string;
  mode: GameMode;
  terrain: TerrainType;
  difficulty: string;
  playerCount: number;
}

interface NetworkInfo {
  port: number;
  localUrl: string;
  lanUrls: string[];
}

interface MultiplayerModalProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  errorMessage: string | null;
  onCreateRoom: (config: WorldConfig) => void;
  onJoinRoom: (roomCode: string) => void;
  onClose: () => void;
}

export function MultiplayerModal({
  playerName,
  onChangePlayerName,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onClose,
}: MultiplayerModalProps) {
  const [tab, setTab] = useState<'join' | 'create'>('create');
  const [roomCode, setRoomCode] = useState('');
  const [worldName, setWorldName] = useState('함께하는 블록 월드');
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 899999 + 100000)));
  const [mode, setMode] = useState<GameMode>('creative');
  const [terrain, setTerrain] = useState<TerrainType>('normal');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadInfo = () => {
    fetch('/api/rooms')
      .then((r) => r.json())
      .then((d) => setRooms(Array.isArray(d.rooms) ? d.rooms : []))
      .catch(() => setRooms([]));
    fetch('/api/network-info')
      .then((r) => r.json())
      .then((d) => setNetInfo(d))
      .catch(() => setNetInfo(null));
  };

  useEffect(() => {
    loadInfo();
  }, []);

  const copyLanUrl = (url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom({
      id: `mp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: worldName.trim() || '함께하는 블록 월드',
      seed: seed.trim() || 'block-world',
      mode,
      terrain,
      difficulty: 'normal',
      multiplayer: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinRoom(cleaned);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="멀티플레이"
        className="voxel-panel w-full max-w-xl p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#68bf41]" />
            <h2 className="text-lg font-bold text-[#f7f5eb]">로컬 멀티플레이</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-[#d6d2c4] font-semibold">내 이름 (머리 위 표시)</span>
          <input
            type="text"
            value={playerName}
            maxLength={16}
            onChange={(e) => onChangePlayerName(e.target.value)}
            className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white outline-none focus:border-[#68bf41]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`voxel-btn h-10 text-sm font-bold cursor-pointer ${
              tab === 'create' ? 'voxel-btn-primary' : ''
            }`}
          >
            방 만들기
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`voxel-btn h-10 text-sm font-bold cursor-pointer ${
              tab === 'join' ? 'voxel-btn-primary' : ''
            }`}
          >
            방 코드로 입장
          </button>
        </div>

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="flex flex-col gap-1">
                <span className="text-[#d6d2c4] font-semibold">월드 이름</span>
                <input
                  type="text"
                  value={worldName}
                  maxLength={32}
                  onChange={(e) => setWorldName(e.target.value)}
                  className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white outline-none focus:border-[#68bf41]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[#d6d2c4] font-semibold">시드</span>
                <input
                  type="text"
                  value={seed}
                  maxLength={32}
                  onChange={(e) => setSeed(e.target.value)}
                  className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white font-mono outline-none focus:border-[#68bf41]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="flex flex-col gap-1">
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
              <label className="flex flex-col gap-1">
                <span className="text-[#d6d2c4] font-semibold">지형 / 바이옴</span>
                <select
                  value={terrain}
                  onChange={(e) => setTerrain(e.target.value as TerrainType)}
                  className="bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#68bf41] h-[36px]"
                >
                  {(Object.keys(TERRAIN_LABELS) as TerrainType[]).map((t) => (
                    <option key={t} value={t}>
                      {TERRAIN_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="voxel-btn voxel-btn-primary h-11 text-sm font-bold cursor-pointer"
            >
              멀티플레이 방 생성하기
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <form onSubmit={handleJoin} className="flex gap-2">
              <input
                type="text"
                value={roomCode}
                maxLength={10}
                placeholder="방 코드 6자리 입력"
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="flex-1 bg-[#121519] border-2 border-[#434a54] px-3 py-2 text-sm text-white font-mono uppercase outline-none focus:border-[#68bf41]"
              />
              <button
                type="submit"
                className="voxel-btn voxel-btn-primary px-5 h-10 text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                입장
              </button>
            </form>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-[#b5bcc6]">
                <span>현재 서버의 활성 방 목록</span>
                <button
                  type="button"
                  onClick={loadInfo}
                  className="flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> 새로고침
                </button>
              </div>
              {rooms.length === 0 ? (
                <p className="text-xs text-[#7d8590] bg-[#14171c] border border-[#2f353f] px-3 py-3 text-center">
                  열려 있는 방이 없습니다. 방을 생성하거나 코드를 입력하세요.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {rooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between bg-[#15181d] border border-[#383f49] px-3 py-2"
                    >
                      <div className="text-xs">
                        <span className="font-bold text-white">{r.worldName}</span>
                        <span className="text-[#9fa7b2] ml-2 font-mono">{r.code}</span>
                        <span className="text-[#9fa7b2] ml-2">
                          {r.mode === 'creative' ? '크리에이티브' : '서바이벌'} ·{' '}
                          {TERRAIN_LABELS[r.terrain] ?? '일반 월드'} · {r.playerCount}명
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.code)}
                        className="voxel-btn voxel-btn-primary px-3 h-7 text-xs font-bold cursor-pointer"
                      >
                        입장
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {errorMessage && (
          <p className="text-xs text-[#f27e77] bg-[#2a1514] border border-[#732f2b] px-3 py-2">
            {errorMessage}
          </p>
        )}

        {/* Local LAN connection guide */}
        <div className="border-t border-white/10 pt-3 flex flex-col gap-1.5 text-xs text-[#b8c0ca]">
          <div className="font-bold text-[#eae6d6]">같은 네트워크(Wi-Fi/LAN) 친구 연결 방법</div>
          <p>
            1. 이 컴퓨터에서 <span className="font-mono text-white">npm run dev</span>로 로컬 서버를 실행합니다.
          </p>
          <p>
            2. 같은 Wi-Fi의 친구가 브라우저에서 아래 주소로 접속한 뒤 방 코드를 입력하면 함께 플레이할 수 있습니다.
          </p>
          <div className="flex items-center gap-2 mt-1">
            <code className="flex-1 bg-[#111418] border border-[#343b45] px-2.5 py-1.5 text-[#8ae068] font-mono truncate">
              {netInfo?.lanUrls?.[0] ?? netInfo?.localUrl ?? window.location.origin}
            </code>
            <button
              type="button"
              onClick={() =>
                copyLanUrl(netInfo?.lanUrls?.[0] ?? netInfo?.localUrl ?? window.location.origin)
              }
              className="voxel-btn px-2.5 h-8 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? '복사됨' : '복사'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
