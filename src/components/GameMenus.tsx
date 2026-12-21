import type { GameMode } from '../game/types';

interface PauseMenuProps {
  worldName: string;
  mode: GameMode;
  roomCode: string | null;
  onResume: () => void;
  onSave: () => void;
  onCreateVillageNearby: () => void;
  onSwitchMode: (mode: GameMode) => void;
  onOpenSettings: () => void;
  onQuitToTitle: () => void;
}

export function PauseMenu({
  worldName,
  mode,
  roomCode,
  onResume,
  onSave,
  onCreateVillageNearby,
  onSwitchMode,
  onOpenSettings,
  onQuitToTitle,
}: PauseMenuProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="게임 메뉴"
        className="voxel-panel w-full max-w-sm p-6 flex flex-col gap-3"
      >
        <div className="text-center border-b border-white/10 pb-3">
          <h2 className="text-xl font-bold text-[#f7f5eb]">게임 일시정지</h2>
          <p className="text-xs text-[#aeb6c2] mt-1">
            {worldName} · {mode === 'creative' ? '크리에이티브' : '서바이벌'}
            {roomCode ? ` · 방 ${roomCode}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="voxel-btn voxel-btn-primary h-11 text-sm font-bold cursor-pointer"
        >
          게임으로 돌아가기
        </button>

        <button
          type="button"
          onClick={onSave}
          className="voxel-btn h-10 text-sm font-bold cursor-pointer"
        >
          월드 저장하기
        </button>

        <button
          type="button"
          onClick={onCreateVillageNearby}
          className="voxel-btn h-10 text-sm font-bold cursor-pointer"
        >
          주변 빈 땅에 빌리지 생성
        </button>

        <button
          type="button"
          onClick={() => onSwitchMode(mode === 'creative' ? 'survival' : 'creative')}
          className="voxel-btn h-10 text-sm font-bold cursor-pointer"
        >
          {mode === 'creative' ? '서바이벌 모드로 전환' : '크리에이티브 모드로 전환'}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="voxel-btn h-10 text-sm font-bold cursor-pointer"
        >
          설정
        </button>

        <button
          type="button"
          onClick={onQuitToTitle}
          className="voxel-btn voxel-btn-danger h-10 text-sm font-bold cursor-pointer mt-1"
        >
          저장 후 메인 메뉴로
        </button>
      </div>
    </div>
  );
}

interface DeathModalProps {
  onRespawn: () => void;
  onQuitToTitle: () => void;
}

export function DeathModal({ onRespawn, onQuitToTitle }: DeathModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#3a0d0a]/75 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="사망"
        className="voxel-panel w-full max-w-sm p-6 flex flex-col gap-3 text-center"
      >
        <h2 className="text-2xl font-bold text-[#ff736a]">쓰러졌습니다!</h2>
        <p className="text-sm text-[#e6d6d5]">스폰 지점에서 다시 시작할 수 있습니다.</p>
        <button
          type="button"
          data-start="true"
          onClick={onRespawn}
          className="voxel-btn voxel-btn-primary h-11 text-sm font-bold cursor-pointer mt-2"
        >
          리스폰
        </button>
        <button
          type="button"
          onClick={onQuitToTitle}
          className="voxel-btn h-10 text-sm font-bold cursor-pointer"
        >
          메인 메뉴로 나가기
        </button>
      </div>
    </div>
  );
}
