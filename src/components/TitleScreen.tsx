import { Cloud, LogIn, LogOut } from 'lucide-react';

interface TitleScreenProps {
  onSingleplayer: () => void;
  onMultiplayer: () => void;
  onCreateWorld: () => void;
  onLoadWorld: () => void;
  onSettings: () => void;
  hasSavedWorlds: boolean;
  authReady: boolean;
  userName: string | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TitleScreen({
  onSingleplayer,
  onMultiplayer,
  onCreateWorld,
  onLoadWorld,
  onSettings,
  hasSavedWorlds,
  authReady,
  userName,
  authBusy,
  onSignIn,
  onSignOut,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-10 pointer-events-none">
      {/* Compact top-right Google Account / Cloud Sync bar */}
      <div className="fixed top-3 right-3 pointer-events-auto flex items-center gap-2">
        {authReady && userName ? (
          <div className="flex items-center gap-2 bg-[#161a1f]/85 border border-[#434a54] px-3 h-9 text-xs text-[#f7f5eb]">
            <Cloud className="w-3.5 h-3.5 text-[#8be068]" />
            <span className="font-semibold max-w-[130px] truncate">{userName}</span>
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignOut}
              aria-label="로그아웃"
              className="text-[#aeb6c2] hover:text-white flex items-center gap-1 ml-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>로그아웃</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!authReady || authBusy}
            onClick={onSignIn}
            className="voxel-btn h-9 px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5 text-[#8be068]" />
            <span>{authBusy ? '로그인 중...' : 'Google 로그인'}</span>
          </button>
        )}
      </div>
      {/* Subtle scrim solely for crisp text readability against sunlit sky */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(12,18,24,0.12) 0%, rgba(10,14,19,0.58) 100%)',
        }}
      />

      {/* Bespoke Inline SVG Title Emblem */}
      <div className="flex flex-col items-center gap-3 mt-4 sm:mt-8">
        <svg
          width="360"
          height="104"
          viewBox="0 0 360 104"
          fill="none"
          aria-label="Block World"
          className="max-w-[90vw] drop-shadow-[0_6px_0_rgba(12,16,20,0.75)]"
        >
          {/* Isometric voxel emblem block */}
          <g transform="translate(152, 0)">
            <polygon points="28,2 54,16 28,30 2,16" fill="#68bf41" stroke="#1b2615" strokeWidth="2.5" />
            <polygon points="2,16 28,30 28,50 2,36" fill="#8b5e3c" stroke="#1b2615" strokeWidth="2.5" />
            <polygon points="28,30 54,16 54,36 28,50" fill="#6c462b" stroke="#1b2615" strokeWidth="2.5" />
            {/* Grass overhang edge */}
            <polygon points="2,16 28,30 28,35 2,21" fill="#519c32" />
            <polygon points="28,30 54,16 54,21 28,35" fill="#46892a" />
          </g>

          {/* Wordmark */}
          <text
            x="180"
            y="88"
            textAnchor="middle"
            fill="#f7f5eb"
            stroke="#1b1f24"
            strokeWidth="7"
            paintOrder="stroke fill"
            style={{
              fontFamily: '"Plus Jakarta Sans", "Noto Sans KR", sans-serif',
              fontSize: '42px',
              fontWeight: 900,
              letterSpacing: '0.06em',
            }}
          >
            BLOCK WORLD
          </text>
        </svg>
        <p className="text-sm font-medium text-[#f4f1df] tracking-wide drop-shadow-[0_2px_2px_rgba(0,0,0,0.75)]">
          크리에이티브 · 서바이벌 · 로컬 멀티플레이 복셀 샌드박스
        </p>
      </div>

      {/* Main menu buttons */}
      <nav
        aria-label="메인 메뉴"
        className="pointer-events-auto flex flex-col w-full max-w-[330px] gap-2.5 my-auto"
      >
        <button
          type="button"
          data-start="true"
          onClick={onSingleplayer}
          className="voxel-btn voxel-btn-primary h-12 w-full px-6 text-base font-bold cursor-pointer whitespace-nowrap"
        >
          싱글플레이
        </button>

        <button
          type="button"
          onClick={onMultiplayer}
          className="voxel-btn h-11 w-full px-6 text-sm font-bold cursor-pointer whitespace-nowrap"
        >
          멀티플레이
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCreateWorld}
            className="voxel-btn h-11 px-4 text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            월드 생성
          </button>
          <button
            type="button"
            onClick={onLoadWorld}
            className="voxel-btn h-11 px-4 text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            {hasSavedWorlds ? '월드 불러오기' : '월드 불러오기'}
          </button>
        </div>

        <button
          type="button"
          onClick={onSettings}
          className="voxel-btn h-11 w-full px-6 text-sm font-bold cursor-pointer whitespace-nowrap"
        >
          설정
        </button>
      </nav>

      {/* Quiet single-line control hint */}
      <p className="text-xs font-medium text-[#eae6d6] drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)] tracking-wide text-center">
        WASD 이동 · 스페이스 점프/더블 비행 · Shift 달리기/하강 · E 인벤토리 · T 채팅 · ESC 메뉴
      </p>
    </div>
  );
}
