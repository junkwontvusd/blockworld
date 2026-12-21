import { useEffect, useRef, useState } from 'react';
import { Backpack, Copy, Music, Pause, Play, Snowflake, Users, Volume2, VolumeX } from 'lucide-react';
import { getItemDef } from '../game/items';
import { formatTimeLabel } from '../game/physics';
import { BIOME_LABELS } from '../game/worldGen';
import type { ChatMessage, HudSnapshot, InventorySlot } from '../game/types';
import { ItemIcon } from './ItemIcon';

interface HudOverlayProps {
  hud: HudSnapshot;
  inventory: (InventorySlot | null)[];
  showCoords: boolean;
  playerName: string;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  musicActive: boolean;
  musicMuted: boolean;
  onToggleMusicPlay: () => void;
  onToggleMusicMute: () => void;
  onOpenChat: () => void;
  onCloseChat: () => void;
  onSendChat: (text: string) => void;
  onSelectSlot: (slot: number) => void;
  onOpenInventory: () => void;
  onPause: () => void;
  onCopyRoomCode: () => void;
}

function HeartIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 14L2 8.2C0.8 7 0.8 4.8 2.2 3.4C3.5 2.1 5.6 2.2 7 3.6L8 4.6L9 3.6C10.4 2.2 12.5 2.1 13.8 3.4C15.2 4.8 15.2 7 14 8.2L8 14Z"
        fill="#1a1212"
        stroke="#0f0b0b"
        strokeWidth="1.2"
      />
      {state === 'full' && (
        <>
          <path
            d="M8 12.6L3 7.8C2.1 6.9 2.1 5.2 3.1 4.2C4 3.3 5.4 3.4 6.4 4.4L8 6L9.6 4.4C10.6 3.4 12 3.3 12.9 4.2C13.9 5.2 13.9 6.9 13 7.8L8 12.6Z"
            fill="#e03a32"
          />
          <rect x="4" y="4.5" width="2" height="2" fill="#ff9e98" />
        </>
      )}
      {state === 'half' && (
        <>
          <path
            d="M8 12.6L3 7.8C2.1 6.9 2.1 5.2 3.1 4.2C4 3.3 5.4 3.4 6.4 4.4L8 6V12.6Z"
            fill="#e03a32"
          />
          <rect x="4" y="4.5" width="2" height="2" fill="#ff9e98" />
        </>
      )}
    </svg>
  );
}

function HungerIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="9.5" cy="6.5" r="4.5" fill="#1c1510" />
      <rect x="3" y="9" width="6" height="2.6" transform="rotate(-40 3 9)" fill="#1c1510" />
      {state !== 'empty' && (
        <>
          <circle
            cx="9.5"
            cy="6.5"
            r="3.2"
            fill={state === 'full' ? '#c97e38' : '#a86327'}
          />
          <rect x="4.1" y="9.5" width="3.5" height="1.6" transform="rotate(-40 4.1 9.5)" fill="#e8e2d3" />
          <circle cx="8.6" cy="5.4" r="1" fill="#e8b06d" />
        </>
      )}
    </svg>
  );
}

function ArmorIcon({ state }: { state: 'full' | 'empty' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3 3H13V8C13 11.2 10.7 13.4 8 14.5C5.3 13.4 3 11.2 3 8V3Z"
        fill={state === 'full' ? '#cbd5e1' : '#1b1f26'}
        stroke="#0f1216"
        strokeWidth="1.2"
      />
      {state === 'full' && <path d="M5 4.5H8V12C6.4 11.1 5 9.8 5 8V4.5Z" fill="#f1f5f9" />}
    </svg>
  );
}

export function HudOverlay({
  hud,
  inventory,
  showCoords,
  playerName,
  chatMessages,
  chatOpen,
  musicActive,
  musicMuted,
  onToggleMusicPlay,
  onToggleMusicMute,
  onOpenChat,
  onCloseChat,
  onSendChat,
  onSelectSlot,
  onOpenInventory,
  onPause,
  onCopyRoomCode,
}: HudOverlayProps) {
  const [chatInput, setChatInput] = useState('');
  const [showPlayers, setShowPlayers] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (chatOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setChatInput('');
    }
  }, [chatOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && !chatOpen) {
        e.preventDefault();
        setShowPlayers(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setShowPlayers(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [chatOpen]);

  const activeSlot = inventory[hud.selectedSlot];
  const activeDef = getItemDef(activeSlot?.itemId);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatInput.trim()) {
      onSendChat(chatInput);
    }
    onCloseChat();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Low-HP / hit damage edge flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 90px rgba(215, 42, 34, ${Math.min(0.75, hud.damageFlash * 0.7)})`,
          }}
        />
      )}

      {/* Subtle top-left corner readout */}
      <div className="fixed top-3 left-3 flex flex-col gap-1 text-xs font-semibold text-[#f7f5eb] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        <div className="flex items-center gap-2 bg-[#161a1f]/75 border border-white/15 px-2.5 py-1 tabular-nums">
          <span>{hud.mode === 'creative' ? '크리에이티브' : '서바이벌'}</span>
          <span className="text-white/40">·</span>
          <span className="text-[#bfe3ff]">{BIOME_LABELS[hud.currentBiome] ?? '평원'}</span>
          {hud.snowing && (
            <span className="inline-flex items-center gap-1 text-[#d7efff]">
              <Snowflake className="w-3 h-3" />
              <span>눈보라</span>
            </span>
          )}
          <span className="text-white/40">·</span>
          <span>{hud.dayCount}일차</span>
          <span>{formatTimeLabel(hud.timeOfDay)}</span>
          <span className="text-[#c8d0da]">{hud.isNight ? '밤' : '낮'}</span>
          {hud.flying && (
            <>
              <span className="text-white/40">·</span>
              <span className="text-[#8be068]">비행 중</span>
            </>
          )}
        </div>

        {showCoords && (
          <div className="text-[11px] font-mono text-[#e2e8f0]/90 bg-[#161a1f]/65 px-2 py-0.5 tabular-nums w-fit">
            XYZ {hud.x}, {hud.y}, {hud.z}
          </div>
        )}

        {hud.roomCode && (
          <div className="pointer-events-auto flex items-center gap-1.5 bg-[#162218]/85 border border-[#4f9b35]/60 px-2.5 py-1 text-[11px] w-fit">
            <span>방 코드:</span>
            <span className="font-mono font-bold text-[#95eb75]">{hud.roomCode}</span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCopyRoomCode();
              }}
              aria-label="방 코드 복사"
              className="hover:text-white cursor-pointer ml-1"
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Top-right compact utility icon buttons */}
      <div className="fixed top-3 right-3 flex items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMusicPlay();
          }}
          aria-label={musicActive ? '배경 음악 일시정지' : '배경 음악 재생'}
          aria-pressed={musicActive}
          title={musicActive ? '배경 음악 일시정지' : '배경 음악 재생'}
          className={`voxel-btn h-9 w-9 flex items-center justify-center cursor-pointer ${
            musicActive && !musicMuted ? 'text-[#8be068]' : 'text-[#b5bcc6]'
          }`}
        >
          {musicActive ? <Music className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMusicMute();
          }}
          aria-label={musicMuted ? '배경 음악 음소거 해제' : '배경 음악 음소거'}
          aria-pressed={musicMuted}
          title={musicMuted ? '배경 음악 음소거 해제' : '배경 음악 음소거'}
          className={`voxel-btn h-9 w-9 flex items-center justify-center cursor-pointer ${
            musicMuted ? 'text-[#f28b82]' : ''
          }`}
        >
          {musicMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setShowPlayers((v) => !v);
          }}
          aria-label="플레이어 목록"
          className="voxel-btn h-9 px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer tabular-nums"
        >
          <Users className="w-3.5 h-3.5" />
          <span>{hud.players.length + 1}</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenInventory();
          }}
          aria-label="인벤토리 열기 (E)"
          className="voxel-btn h-9 w-9 flex items-center justify-center cursor-pointer"
        >
          <Backpack className="w-4 h-4" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          aria-label="일시정지 메뉴 (ESC)"
          className="voxel-btn h-9 w-9 flex items-center justify-center cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Player List Popup (Tab or Players button) */}
      {showPlayers && (
        <div className="fixed top-14 right-3 w-52 voxel-panel p-3 flex flex-col gap-1.5 text-xs">
          <div className="font-bold text-[#eae6d6] border-b border-white/10 pb-1">
            접속 플레이어 ({hud.players.length + 1})
          </div>
          <div className="flex items-center justify-between text-white">
            <span className="font-semibold truncate">{playerName} (나)</span>
            <span className="text-[#8be068]">{hud.mode === 'creative' ? 'C' : 'S'}</span>
          </div>
          {hud.players.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-[#d4dae2]">
              <span className="truncate">{p.name}</span>
              <span className="text-[#9fa7b2]">{p.mode === 'creative' ? 'C' : 'S'}</span>
            </div>
          ))}
        </div>
      )}

      {/* Center Crosshair */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="11" y="4" width="2" height="16" fill="#ffffff" stroke="#000000" strokeWidth="0.6" />
          <rect x="4" y="11" width="16" height="2" fill="#ffffff" stroke="#000000" strokeWidth="0.6" />
        </svg>
        {hud.miningProgress > 0.02 && (
          <div className="mt-2 w-12 h-1.5 bg-black/70 border border-white/30">
            <div
              className="h-full bg-[#8be068]"
              style={{ width: `${Math.min(100, hud.miningProgress * 100)}%` }}
            />
          </div>
        )}
      </div>

      {/* Villager trade prompt */}
      {hud.targetVillagerId && hud.targetVillagerLabel && (
        <div className="fixed left-1/2 top-[56%] -translate-x-1/2 text-xs font-bold text-[#95eb75] bg-[#141c17]/90 border border-[#4f9b35]/60 px-3 py-1">
          우클릭: {hud.targetVillagerLabel}과 거래하기
        </div>
      )}

      {/* Interactive block hint */}
      {!hud.targetVillagerId && (hud.targetBlockIsTable || hud.targetBlockIsBed || hud.targetBlockIsChest) && (
        <div className="fixed left-1/2 top-[56%] -translate-x-1/2 text-xs font-bold text-[#f7f5eb] bg-[#161a1f]/80 border border-white/20 px-3 py-1">
          {hud.targetBlockIsTable
            ? '우클릭: 작업대 열기'
            : hud.targetBlockIsBed
              ? hud.isNight
                ? '우클릭: 침대에서 잠자기'
                : '침대 (밤에 사용 가능)'
              : '우클릭: 인벤토리 열기'}
        </div>
      )}

      {/* Toast message */}
      {hud.toast && (
        <div className="fixed left-1/2 bottom-28 -translate-x-1/2 text-xs font-bold text-[#f7f5eb] bg-[#181c22]/90 border border-white/20 px-3.5 py-1.5">
          {hud.toast}
        </div>
      )}

      {/* Chat feed */}
      <div className="fixed bottom-24 left-3 w-[min(360px,80vw)] flex flex-col gap-1 pointer-events-none">
        {chatMessages.slice(-6).map((msg) => (
          <div
            key={msg.id}
            className="text-xs px-2 py-0.5 bg-[#12161b]/70 text-[#f3f1ea] break-words w-fit max-w-full"
          >
            {msg.system ? (
              <span className="text-[#f2d06b]">{msg.text}</span>
            ) : (
              <>
                <span
                  className="font-bold mr-1.5"
                  style={{ color: msg.senderColor || '#8be068' }}
                >
                  {msg.sender}:
                </span>
                <span>{msg.text}</span>
              </>
            )}
          </div>
        ))}
        {chatOpen ? (
          <form onSubmit={handleChatSubmit} className="pointer-events-auto mt-1 flex gap-1">
            <input
              ref={inputRef}
              type="text"
              value={chatInput}
              maxLength={200}
              placeholder="메시지 입력 후 Enter..."
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onCloseChat();
                }
              }}
              className="flex-1 bg-[#101418]/92 border-2 border-[#68bf41] px-2.5 py-1.5 text-xs text-white outline-none"
            />
            <button
              type="submit"
              className="voxel-btn voxel-btn-primary px-3 text-xs font-bold cursor-pointer"
            >
              전송
            </button>
          </form>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenChat();
            }}
            className="pointer-events-auto text-[11px] font-medium text-[#f3f1ea] bg-[#161a1f]/70 border border-white/15 hover:bg-[#161a1f]/90 w-fit px-2 py-0.5 cursor-pointer"
          >
            T 키로 채팅
          </button>
        )}
      </div>

      {/* Bottom Hotbar + Survival Meters */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        {activeDef && (
          <div className="text-xs font-bold text-[#f7f5eb] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            {activeDef.name}
          </div>
        )}

        {hud.mode === 'survival' && (
          <div className="w-full flex items-end justify-between px-0.5 gap-4">
            <div className="flex flex-col gap-0.5">
              {hud.armorDefense > 0 && (
                <div className="flex items-center gap-0.5" aria-label={`방어력 ${hud.armorDefense}`}>
                  {Array.from({ length: 10 }).map((_, i) => (
                    <ArmorIcon key={i} state={hud.armorDefense >= (i + 1) * 2 ? 'full' : 'empty'} />
                  ))}
                </div>
              )}
              <div className="flex items-center gap-0.5" aria-label={`체력 ${hud.hp} / ${hud.maxHp}`}>
                {Array.from({ length: 10 }).map((_, i) => {
                  const val = hud.hp - i * 2;
                  return <HeartIcon key={i} state={val >= 2 ? 'full' : val === 1 ? 'half' : 'empty'} />;
                })}
              </div>
            </div>
            <div className="flex items-center gap-0.5" aria-label={`배고픔 ${hud.hunger} / ${hud.maxHunger}`}>
              {Array.from({ length: 10 }).map((_, i) => {
                const val = hud.hunger - (9 - i) * 2;
                return <HungerIcon key={i} state={val >= 2 ? 'full' : val === 1 ? 'half' : 'empty'} />;
              })}
            </div>
          </div>
        )}

        <div className="flex items-center gap-1 bg-[#14171c]/90 border-2 border-[#3e444d] p-1 pointer-events-auto">
          {Array.from({ length: 9 }).map((_, idx) => {
            const slot = inventory[idx];
            const active = idx === hud.selectedSlot;
            return (
              <button
                key={idx}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot(idx);
                }}
                aria-label={`핫바 슬롯 ${idx + 1}${slot ? ` ${getItemDef(slot.itemId)?.name ?? ''}` : ' 비어있음'}`}
                className={`relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center cursor-pointer ${
                  active ? 'voxel-slot voxel-slot-active' : 'voxel-slot hover:border-[#7d8694]'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono text-white/45">
                  {idx + 1}
                </span>
                {slot && <ItemIcon itemId={slot.itemId} size={30} />}
                {slot && hud.mode === 'survival' && slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[11px] font-bold font-mono tabular-nums text-white drop-shadow-[0_1px_1px_#000]">
                    {slot.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
