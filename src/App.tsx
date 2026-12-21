import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DeathModal, PauseMenu } from './components/GameMenus';
import { HudOverlay } from './components/HudOverlay';
import { InventoryModal } from './components/InventoryModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleScreen } from './components/TitleScreen';
import { VillagerTradeModal } from './components/VillagerTradeModal';
import { CreateWorldModal, LoadWorldModal, SettingsModal } from './components/WorldModals';
import { BlockWorldEngine } from './engine/BlockWorldEngine';
import { AmbientMusicPlayer } from './engine/music';
import { auth, signInWithGoogle, signOutFirebase } from './firebase';
import {
  deleteCloudWorld,
  ensureUserProfile,
  loadCloudWorlds,
  saveCloudWorld,
  saveUserSettingsToCloud,
} from './game/cloudSync';
import { createEmptyArmor, createStarterInventory } from './game/inventory';
import { resolveMusicMood } from './game/musicTheory';
import {
  deleteWorldLocally,
  loadSavedWorlds,
  loadSettings,
  saveSettings,
  saveWorldLocally,
} from './game/storage';
import type {
  ChatMessage,
  EquippedArmor,
  GameMode,
  GameSettings,
  HudSnapshot,
  InventorySlot,
  SavedWorld,
  ScreenState,
  VillageStyle,
  VillagerProfession,
  VillagerTradeOffer,
  WorldConfig,
} from './game/types';
import { executeVillagerTrade } from './game/villagerTrades';

function makeDefaultWorldConfig(): WorldConfig {
  return {
    id: `world_default`,
    name: 'Block World',
    seed: 'block-world-2026',
    mode: 'creative',
    terrain: 'normal',
    difficulty: 'normal',
    multiplayer: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

const INITIAL_HUD: HudSnapshot = {
  hp: 20,
  maxHp: 20,
  hunger: 20,
  maxHunger: 20,
  armorDefense: 0,
  flying: false,
  inWater: false,
  inLava: false,
  mode: 'creative',
  timeOfDay: 0.22,
  dayCount: 1,
  x: 0,
  y: 16,
  z: 0,
  fps: 60,
  selectedSlot: 0,
  targetBlockName: null,
  targetBlockIsTable: false,
  targetBlockIsBed: false,
  targetBlockIsChest: false,
  miningProgress: 0,
  pointerLocked: false,
  damageFlash: 0,
  roomCode: null,
  mpStatus: 'offline',
  players: [],
  sleepingCount: 0,
  toast: null,
  isNight: false,
  currentBiome: 'plains',
  targetVillagerId: null,
  targetVillagerLabel: null,
  snowing: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BlockWorldEngine | null>(null);
  const musicRef = useRef<AmbientMusicPlayer | null>(null);

  const [screen, setScreen] = useState<ScreenState>('title');
  const [modal, setModal] = useState<null | 'create' | 'load' | 'multiplayer' | 'settings'>(null);
  const [usingTable, setUsingTable] = useState(false);
  const [activeTrader, setActiveTrader] = useState<{
    mobId: string;
    profession: VillagerProfession;
    style: VillageStyle;
  } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [musicPausedByUser, setMusicPausedByUser] = useState(false);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedWorlds, setSavedWorlds] = useState<SavedWorld[]>(() => loadSavedWorlds());
  const [cloudWorlds, setCloudWorlds] = useState<SavedWorld[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [worldConfig, setWorldConfig] = useState<WorldConfig>(() => makeDefaultWorldConfig());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [inventory, setInventory] = useState<(InventorySlot | null)[]>(() =>
    createStarterInventory('creative'),
  );
  const [armor, setArmor] = useState<EquippedArmor>(() => createEmptyArmor());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Keep body data-state synchronized for clean state inspection
  useEffect(() => {
    const mapped =
      screen === 'title'
        ? 'title'
        : screen === 'dead'
          ? 'gameover'
          : screen === 'playing'
            ? 'playing'
            : 'paused';
    document.body.dataset.state = mapped;
  }, [screen]);

  // Mount Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initialCfg = makeDefaultWorldConfig();
    const initialSet = loadSettings();

    const engine = new BlockWorldEngine(el, initialCfg, initialSet, {
      onHudUpdate: (snap) => setHud(snap),
      onInventoryChange: (inv, arm) => {
        setInventory(inv.map((s) => (s ? { ...s } : null)));
        setArmor({ ...arm });
      },
      onChatUpdate: (msgs) => setChatMessages(msgs),
      onOpenCraftingTable: () => {
        setUsingTable(true);
        setScreen('crafting');
        engine.setScreenState('crafting');
      },
      onOpenInventory: () => {
        setUsingTable(false);
        setScreen('inventory');
        engine.setScreenState('inventory');
      },
      onOpenVillagerTrade: (mobId, profession, style) => {
        setActiveTrader({ mobId, profession, style });
        setScreen('trading');
        engine.setScreenState('trading');
      },
      onOpenChat: () => {
        setChatOpen(true);
        engine.exitPointerLock();
      },
      onPauseRequest: () => {
        setScreen('paused');
        engine.setScreenState('paused');
      },
      onPlayerDied: () => {
        setScreen('dead');
        engine.setScreenState('dead');
      },
      onRoomJoined: (_code, cfg) => {
        setMpError(null);
        setModal(null);
        setWorldConfig(cfg);
        setScreen('playing');
        engine.setScreenState('playing');
        engine.showToast('멀티플레이 방에 연결되었습니다!');
      },
      onRoomError: (msg) => {
        setMpError(msg);
      },
      onWorldConfigChanged: (cfg) => {
        setWorldConfig(cfg);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into play mode
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setScreen('playing');
      engine.setScreenState('playing');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Mount ambient background music engine & unlock on first user interaction
  useEffect(() => {
    const initialSet = loadSettings();
    const player = new AmbientMusicPlayer({
      enabled: initialSet.musicEnabled,
      volume: initialSet.musicVolume,
      muted: initialSet.musicMuted,
    });
    musicRef.current = player;

    const handleFirstGesture = () => {
      player.unlock();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      player.dispose();
      musicRef.current = null;
    };
  }, []);

  // Sync persisted music settings & pause state with AmbientMusicPlayer
  useEffect(() => {
    const player = musicRef.current;
    if (!player) return;
    player.applySettings({
      enabled: settings.musicEnabled,
      volume: settings.musicVolume,
      muted: settings.musicMuted,
    });
  }, [settings.musicEnabled, settings.musicVolume, settings.musicMuted]);

  useEffect(() => {
    musicRef.current?.setUserPaused(musicPausedByUser);
  }, [musicPausedByUser]);

  // Adapt ambient music mood to creative/survival mode and day/night cycle
  const targetMusicMood =
    screen === 'title' ? 'creative' : resolveMusicMood(worldConfig.mode, hud.isNight);

  useEffect(() => {
    musicRef.current?.setMood(targetMusicMood);
  }, [targetMusicMood]);

  // Subscribe to Firebase Auth readiness & sync user profile + cloud worlds
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setCloudWorlds([]);
        setCloudLoading(false);
        return;
      }

      setCloudLoading(true);
      try {
        const syncedSettings = await ensureUserProfile(nextUser, settingsRef.current);
        setSettings(syncedSettings);
        saveSettings(syncedSettings);
        engineRef.current?.updateSettings(syncedSettings);

        const worlds = await loadCloudWorlds(nextUser);
        setCloudWorlds(worlds);
      } catch (err) {
        console.error('Firebase initial sync failed:', err);
      } finally {
        setCloudLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const enterPlaying = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setModal(null);
    setActiveTrader(null);
    setChatOpen(false);
    setScreen('playing');
    engineRef.current?.setScreenState('playing');
    engineRef.current?.requestPointerLock();
  }, []);

  // Allow Enter or Space on title screen to start gameplay
  useEffect(() => {
    if (screen !== 'title' || modal !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        enterPlaying();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, modal, enterPlaying]);

  const handleQuickSingleplayer = () => {
    if (savedWorlds.length > 0) {
      const latest = savedWorlds[0];
      setWorldConfig(latest.config);
      engineRef.current?.rebuildWorld(latest.config, latest);
    } else {
      const fresh = makeDefaultWorldConfig();
      fresh.id = `world_${Date.now()}`;
      setWorldConfig(fresh);
      engineRef.current?.rebuildWorld(fresh, null);
    }
    enterPlaying();
  };

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in failed:', err);
      engineRef.current?.showToast('Google 로그인에 실패했습니다.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutFirebase();
    } catch (err) {
      console.error('Sign-out failed:', err);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshCloudWorlds = useCallback(async (u: User) => {
    setCloudLoading(true);
    try {
      const worlds = await loadCloudWorlds(u);
      setCloudWorlds(worlds);
    } catch (err) {
      console.error('Failed to load cloud worlds:', err);
    } finally {
      setCloudLoading(false);
    }
  }, []);

  const handleCreateWorld = (config: WorldConfig) => {
    setWorldConfig(config);
    engineRef.current?.rebuildWorld(config, null);
    if (config.multiplayer) {
      engineRef.current?.createMultiplayerRoom(config, settings.playerName);
    }
    const snap = engineRef.current?.exportSavedWorld();
    if (snap) {
      saveWorldLocally(snap);
      setSavedWorlds(loadSavedWorlds());
      if (firebaseUser) {
        void saveCloudWorld(firebaseUser, snap, settings)
          .then(() => refreshCloudWorlds(firebaseUser))
          .catch((err) => console.error('Cloud create sync failed:', err));
      }
    }
    enterPlaying();
  };

  const handleLoadWorld = (world: SavedWorld) => {
    setWorldConfig(world.config);
    engineRef.current?.rebuildWorld(world.config, world);
    enterPlaying();
  };

  const handleDeleteWorld = (worldId: string) => {
    deleteWorldLocally(worldId);
    setSavedWorlds(loadSavedWorlds());
  };

  const handleUploadToCloud = (world: SavedWorld) => {
    if (!firebaseUser) return;
    void saveCloudWorld(firebaseUser, world, settings)
      .then(() => refreshCloudWorlds(firebaseUser))
      .catch((err) => console.error('Cloud upload failed:', err));
  };

  const handleDeleteCloudWorld = (worldId: string) => {
    if (!firebaseUser) return;
    void deleteCloudWorld(firebaseUser, worldId)
      .then(() => refreshCloudWorlds(firebaseUser))
      .catch((err) => console.error('Cloud delete failed:', err));
  };

  const handleImportWorld = (world: SavedWorld) => {
    saveWorldLocally(world);
    setSavedWorlds(loadSavedWorlds());
  };

  const handleSaveCurrentWorld = () => {
    const snap = engineRef.current?.exportSavedWorld();
    if (!snap) return;
    saveWorldLocally(snap);
    setSavedWorlds(loadSavedWorlds());
    if (firebaseUser) {
      engineRef.current?.showToast('로컬 및 클라우드에 저장 중...');
      void saveCloudWorld(firebaseUser, snap, settings)
        .then(() => {
          engineRef.current?.showToast('로컬 및 클라우드에 저장되었습니다.');
          return refreshCloudWorlds(firebaseUser);
        })
        .catch((err) => {
          console.error('Cloud save failed:', err);
          engineRef.current?.showToast('로컬 저장 완료 (클라우드 동기화 실패)');
        });
    } else {
      engineRef.current?.showToast('월드가 저장되었습니다.');
    }
  };

  const handleQuitToTitle = () => {
    handleSaveCurrentWorld();
    engineRef.current?.disconnectMultiplayer();
    setChatMessages([]);
    setModal(null);
    setChatOpen(false);
    setScreen('title');
    engineRef.current?.setScreenState('title');
  };

  const handleSaveSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
    if (firebaseUser) {
      void saveUserSettingsToCloud(firebaseUser, next).catch((err) =>
        console.error('Failed to sync settings to cloud:', err),
      );
    }
  };

  const handlePreviewMusicSettings = useCallback(
    (music: Pick<GameSettings, 'musicEnabled' | 'musicVolume' | 'musicMuted'>) => {
      musicRef.current?.unlock();
      musicRef.current?.applySettings({
        enabled: music.musicEnabled,
        volume: music.musicVolume,
        muted: music.musicMuted,
      });
    },
    [],
  );

  const handleToggleMusicPlay = useCallback(() => {
    musicRef.current?.unlock();
    if (!settings.musicEnabled) {
      const next = { ...settings, musicEnabled: true };
      setSettings(next);
      saveSettings(next);
      setMusicPausedByUser(false);
      engineRef.current?.showToast('배경 음악 재생');
      return;
    }
    setMusicPausedByUser((prev) => {
      const nextPaused = !prev;
      engineRef.current?.showToast(nextPaused ? '배경 음악 일시정지' : '배경 음악 재생');
      return nextPaused;
    });
  }, [settings]);

  const handleToggleMusicMute = useCallback(() => {
    musicRef.current?.unlock();
    const nextMuted = !settings.musicMuted;
    const next = { ...settings, musicMuted: nextMuted };
    setSettings(next);
    saveSettings(next);
    engineRef.current?.showToast(nextMuted ? '배경 음악 음소거됨' : '배경 음악 음소거 해제');
  }, [settings]);

  const handleCopyRoomCode = () => {
    if (!hud.roomCode) return;
    navigator.clipboard?.writeText(hud.roomCode).catch(() => {});
    engineRef.current?.showToast(`방 코드 ${hud.roomCode} 복사됨`);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#161a1e]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {screen === 'title' && (
        <TitleScreen
          onSingleplayer={handleQuickSingleplayer}
          onMultiplayer={() => {
            setMpError(null);
            setModal('multiplayer');
          }}
          onCreateWorld={() => setModal('create')}
          onLoadWorld={() => {
            setSavedWorlds(loadSavedWorlds());
            if (firebaseUser) void refreshCloudWorlds(firebaseUser);
            setModal('load');
          }}
          onSettings={() => setModal('settings')}
          hasSavedWorlds={savedWorlds.length > 0 || cloudWorlds.length > 0}
          authReady={authReady}
          userName={firebaseUser ? firebaseUser.displayName || settings.playerName || 'Player' : null}
          authBusy={authBusy}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />
      )}

      {screen === 'playing' && (
        <HudOverlay
          hud={hud}
          inventory={inventory}
          showCoords={settings.showCoords}
          playerName={settings.playerName}
          chatMessages={chatMessages}
          chatOpen={chatOpen}
          musicActive={settings.musicEnabled && !musicPausedByUser}
          musicMuted={settings.musicMuted}
          onToggleMusicPlay={handleToggleMusicPlay}
          onToggleMusicMute={handleToggleMusicMute}
          onOpenChat={() => {
            setChatOpen(true);
            engineRef.current?.exitPointerLock();
          }}
          onCloseChat={() => {
            setChatOpen(false);
            engineRef.current?.requestPointerLock();
          }}
          onSendChat={(text) => engineRef.current?.sendChatMessage(text)}
          onSelectSlot={(slot) => engineRef.current?.setSelectedSlot(slot)}
          onOpenInventory={() => {
            setUsingTable(false);
            setScreen('inventory');
            engineRef.current?.setScreenState('inventory');
          }}
          onPause={() => {
            setScreen('paused');
            engineRef.current?.setScreenState('paused');
          }}
          onCopyRoomCode={handleCopyRoomCode}
        />
      )}

      {(screen === 'inventory' || screen === 'crafting') && (
        <InventoryModal
          mode={worldConfig.mode}
          usingTable={usingTable}
          inventory={inventory}
          armor={armor}
          selectedSlot={hud.selectedSlot}
          onUpdate={(inv, arm) => engineRef.current?.setInventoryAndArmor(inv, arm)}
          onEatSlot={(idx) => engineRef.current?.eatItemFromSlot(idx)}
          onDropSlot={(idx) => engineRef.current?.dropSlotItem(idx)}
          onCraftSuccess={() => engineRef.current?.showToast('제작 완료!')}
          onClose={enterPlaying}
        />
      )}

      {screen === 'trading' && activeTrader && (
        <VillagerTradeModal
          profession={activeTrader.profession}
          style={activeTrader.style}
          mode={worldConfig.mode}
          inventory={inventory}
          onTrade={(offer: VillagerTradeOffer) => {
            const result = executeVillagerTrade(inventory, offer, worldConfig.mode);
            if (!result.ok) {
              engineRef.current?.showToast(result.error || '거래에 실패했습니다.');
              return;
            }
            engineRef.current?.setInventoryAndArmor(result.nextInventory, armor);
            engineRef.current?.showToast('거래가 완료되었습니다!');
          }}
          onClose={enterPlaying}
        />
      )}

      {screen === 'paused' && modal === null && (
        <PauseMenu
          worldName={worldConfig.name}
          mode={worldConfig.mode}
          roomCode={hud.roomCode}
          onResume={enterPlaying}
          onSave={handleSaveCurrentWorld}
          onCreateVillageNearby={() => {
            const res = engineRef.current?.addVillageNearPlayer();
            if (res?.ok) {
              enterPlaying();
            }
          }}
          onSwitchMode={(m: GameMode) => {
            engineRef.current?.setGameMode(m);
            setWorldConfig((prev) => ({ ...prev, mode: m }));
          }}
          onOpenSettings={() => setModal('settings')}
          onQuitToTitle={handleQuitToTitle}
        />
      )}

      {screen === 'dead' && (
        <DeathModal
          onRespawn={() => {
            engineRef.current?.respawnPlayer();
            enterPlaying();
          }}
          onQuitToTitle={handleQuitToTitle}
        />
      )}

      {modal === 'create' && (
        <CreateWorldModal
          onClose={() => setModal(null)}
          onCreate={handleCreateWorld}
        />
      )}

      {modal === 'load' && (
        <LoadWorldModal
          worlds={savedWorlds}
          cloudWorlds={cloudWorlds}
          cloudLoading={cloudLoading}
          isSignedIn={Boolean(firebaseUser)}
          onSignIn={handleSignIn}
          onClose={() => setModal(null)}
          onLoad={handleLoadWorld}
          onDelete={handleDeleteWorld}
          onUploadToCloud={handleUploadToCloud}
          onDeleteCloudWorld={handleDeleteCloudWorld}
          onImport={handleImportWorld}
        />
      )}

      {modal === 'multiplayer' && (
        <MultiplayerModal
          playerName={settings.playerName}
          onChangePlayerName={(name) => {
            const next = { ...settings, playerName: name };
            setSettings(next);
            saveSettings(next);
          }}
          errorMessage={mpError}
          onCreateRoom={(cfg) => {
            setMpError(null);
            setWorldConfig(cfg);
            engineRef.current?.rebuildWorld(cfg, null);
            engineRef.current?.createMultiplayerRoom(cfg, settings.playerName);
          }}
          onJoinRoom={(code) => {
            setMpError(null);
            engineRef.current?.joinMultiplayerRoom(code, settings.playerName);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onPreviewMusicSettings={handlePreviewMusicSettings}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
