import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BlockPickerModal } from './components/BlockPickerModal';
import { EquipmentModal } from './components/EquipmentModal';
import { LoadingOverlay } from './components/LoadingOverlay';
import { LootContainerModal } from './components/LootContainerModal';
import { PerfOverlay } from './components/PerfOverlay';
import { PlayingHud } from './components/PlayingHud';
import { QuestNotepadModal } from './components/QuestNotepadModal';
import { ScopeOverlay } from './components/ScopeOverlay';
import { DeathModal, NpcDialogueModal, PauseModal } from './components/StatusModals';
import { StartDeploymentConfig, TitleScreen, type MultiplayerConnectRequest } from './components/TitleScreen';
import { VirtualKeyboardModal } from './components/VirtualKeyboardModal';
import { WorldMapModal } from './components/WorldMapModal';
import { sharedControllerInput } from './engine/controllerInput';
import { HighlineGameEngine } from './engine/gameEngine';
import type { MpConnectionStatus } from './engine/mpClient';
import { useControllerMenuNav } from './engine/useControllerMenuNav';
import { SavedCharacterProfile, SavedWorldSlot } from './sim/saves';
import {
  GameSettings,
  HudSnapshot,
  LoadingProgress,
  PerfStats,
  DEFAULT_GAME_SETTINGS,
} from './sim/uiTypes';

type OverlayKind = 'none' | 'map' | 'notepad' | 'drawer' | 'blocks';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HighlineGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_GAME_SETTINGS);
  const [activeOverlay, setActiveOverlay] = useState<OverlayKind>('none');
  const [savedCharacters, setSavedCharacters] = useState<SavedCharacterProfile[]>([]);
  const [savedWorlds, setSavedWorlds] = useState<SavedWorldSlot[]>([]);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState<LoadingProgress>({
    stage: 'Engine & shaders',
    detail: 'Starting Highline Valley...',
    progress: 5,
    done: false,
  });
  const [perfStats, setPerfStats] = useState<PerfStats | null>(null);
  const [mpStatus, setMpStatus] = useState<MpConnectionStatus>('idle');
  const [mpStatusDetail, setMpStatusDetail] = useState('');
  const [mpJoinAddress, setMpJoinAddress] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [vkState, setVkState] = useState<{
    open: boolean;
    title: string;
    initialValue: string;
    maxLength: number;
    placeholder?: string;
    onSubmit: ((val: string) => void) | null;
  }>({ open: false, title: 'Virtual Keyboard', initialValue: '', maxLength: 120, onSubmit: null });

  const refreshSaveLists = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setSavedCharacters(engine.getSavedCharacters());
    setSavedWorlds(engine.getSavedWorlds());
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new HighlineGameEngine(
      mount,
      (snap) => {
        setHud(snap);
      },
      (action) => {
        if (action === 'close_modals') {
          setActiveOverlay('none');
          return;
        }
        const mapKind: Record<
          'toggle_map' | 'toggle_notepad' | 'toggle_drawer' | 'toggle_blocks',
          Exclude<OverlayKind, 'none'>
        > = {
          toggle_map: 'map',
          toggle_notepad: 'notepad',
          toggle_drawer: 'drawer',
          toggle_blocks: 'blocks',
        };
        const target = mapKind[action];
        setActiveOverlay((prev) => {
          const next = prev === target ? 'none' : target;
          engineRef.current?.setExternalModalOpen(next !== 'none');
          return next;
        });
      },
      autostart,
      (p) => setLoading(p),
      (s) => setPerfStats(s.fps < 0 ? null : s),
    );

    engineRef.current = engine;
    setSettings(engine.getSettings());
    setSavedCharacters(engine.getSavedCharacters());
    setSavedWorlds(engine.getSavedWorlds());
    setMuted(engine.isMuted());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine's externalModalOpen synced whenever overlay, chat, or virtual keyboard changes
  useEffect(() => {
    engineRef.current?.setExternalModalOpen(activeOverlay !== 'none' || chatOpen || vkState.open);
  }, [activeOverlay, chatOpen, vkState.open]);

  // Register controller gameplay modal toggles (Y=Inventory, DPad Left=Craft, DPad Right/Back=Map, Start=Pause)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setUiToggleCallbacks({
      toggleInventory: () => setActiveOverlay((prev) => (prev === 'drawer' ? 'none' : 'drawer')),
      toggleCraft: () => setActiveOverlay((prev) => (prev === 'drawer' ? 'none' : 'drawer')),
      toggleMap: () => setActiveOverlay((prev) => (prev === 'map' ? 'none' : 'map')),
      toggleChat: () => setChatOpen((prev) => !prev),
      togglePause: () => engineRef.current?.pauseGame(),
    });
  }, [hud?.mode]);

  // Global [T] hotkey to open left-side chat box during active gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (hud?.mode !== 'playing') return;
      if (activeOverlay !== 'none' || hud?.openLootTarget || hud?.activeNpcDialogue || chatOpen || vkState.open) return;
      e.preventDefault();
      if (sharedControllerInput.getActiveMode() === 'controller') {
        setVkState({
          open: true,
          title: hud.mpConnected ? 'Multiplayer Chat' : 'Survivor Log Chat',
          initialValue: '',
          maxLength: 180,
          placeholder: 'Type message…',
          onSubmit: (val) => {
            if (val.trim()) engineRef.current?.sendChatMessage(val);
            setChatOpen(false);
            setChatDraft('');
            engineRef.current?.resumeFromModal();
          },
        });
      } else {
        setChatOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud?.mode, hud?.mpConnected, hud?.openLootTarget, hud?.activeNpcDialogue, activeOverlay, chatOpen, vkState.open]);

  // Mirror game state onto document.body.dataset.state for shell consistency & testability
  useEffect(() => {
    const mode = hud?.mode ?? 'title';
    document.body.dataset.state = mode === 'dead' ? 'gameover' : mode;
  }, [hud?.mode]);

  const toggleOverlay = useCallback((target: Exclude<OverlayKind, 'none'>) => {
    setActiveOverlay((prev) => (prev === target ? 'none' : target));
  }, []);

  const closeOverlayAndResume = useCallback(() => {
    setActiveOverlay('none');
    setChatOpen(false);
    engineRef.current?.resumeFromModal();
  }, []);

  const handleOpenChat = useCallback(() => {
    if (sharedControllerInput.getActiveMode() === 'controller') {
      setVkState({
        open: true,
        title: hud?.mpConnected ? 'Multiplayer Chat' : 'Survivor Log Chat',
        initialValue: chatDraft,
        maxLength: 180,
        placeholder: 'Type message…',
        onSubmit: (val) => {
          if (val.trim()) engineRef.current?.sendChatMessage(val);
          setChatOpen(false);
          setChatDraft('');
          engineRef.current?.resumeFromModal();
        },
      });
    } else {
      setChatOpen(true);
    }
  }, [chatDraft, hud?.mpConnected]);

  const handleCloseChat = useCallback(() => {
    setChatOpen(false);
    setChatDraft('');
    engineRef.current?.resumeFromModal();
  }, []);

  const handleSubmitChat = useCallback(() => {
    const trimmed = chatDraft.trim();
    if (trimmed) engineRef.current?.sendChatMessage(trimmed);
    setChatDraft('');
    setChatOpen(false);
    engineRef.current?.resumeFromModal();
  }, [chatDraft]);

  const openVirtualKeyboardForElement = useCallback((el: HTMLInputElement | HTMLTextAreaElement) => {
    const labelText =
      el.getAttribute('aria-label') ||
      el.placeholder ||
      el.name ||
      'Text Entry';
    const maxLen = el.maxLength > 0 ? el.maxLength : 120;
    setVkState({
      open: true,
      title: labelText,
      initialValue: el.value,
      maxLength: maxLen,
      placeholder: el.placeholder || 'Type here…',
      onSubmit: (val) => {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, val);
        else el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.focus();
      },
    });
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.updateSettings(patch);
    setSettings(engine.getSettings());
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    engineRef.current?.toggleFullscreen();
  }, []);

  const handleDeleteCharacter = useCallback((id: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    setSavedCharacters(engine.deleteSavedCharacter(id));
  }, []);

  const handleDeleteWorld = useCallback((id: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    setSavedWorlds(engine.deleteSavedWorld(id));
  }, []);

  const handleStartGame = useCallback((config: StartDeploymentConfig) => {
    setActiveOverlay('none');
    engineRef.current?.startFromDeployment(config);
  }, []);

  const handleSaveCharacter = useCallback(() => {
    engineRef.current?.saveCurrentCharacter();
    refreshSaveLists();
  }, [refreshSaveLists]);

  const handleSaveWorld = useCallback(() => {
    engineRef.current?.saveCurrentWorld();
    refreshSaveLists();
  }, [refreshSaveLists]);

  const handleReturnToTitle = useCallback(() => {
    setActiveOverlay('none');
    setMpStatus('idle');
    setMpStatusDetail('');
    engineRef.current?.returnToTitle();
    refreshSaveLists();
  }, [refreshSaveLists]);

  const handleConnectMultiplayer = useCallback((req: MultiplayerConnectRequest) => {
    const engine = engineRef.current;
    if (!engine) return;
    setActiveOverlay('none');
    setMpJoinAddress(req.joinLabel || req.address);
    engine.connectMultiplayer({
      address: req.address,
      playerName: req.playerName,
      outfitHex: req.outfitHex,
      playMode: req.playMode,
      joinLabel: req.joinLabel,
      onStatus: (status, detail) => {
        setMpStatus(status);
        setMpStatusDetail(detail ?? '');
      },
    });
  }, []);

  const handleCancelMultiplayer = useCallback(() => {
    engineRef.current?.disconnectMultiplayer(false);
    setMpStatus('idle');
    setMpStatusDetail('');
  }, []);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.toggleMute();
    setMuted(engine.isMuted());
  }, []);

  const handleToggleMap = useCallback(() => toggleOverlay('map'), [toggleOverlay]);
  const handleToggleNotepad = useCallback(() => toggleOverlay('notepad'), [toggleOverlay]);
  const handleToggleDrawer = useCallback(() => toggleOverlay('drawer'), [toggleOverlay]);
  const handleToggleBlockPicker = useCallback(() => toggleOverlay('blocks'), [toggleOverlay]);
  const handleToggleLight = useCallback(() => {
    engineRef.current?.toggleLight();
  }, []);
  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);
  const handleSelectHotbarIndex = useCallback((idx: number) => {
    engineRef.current?.selectHotbarIndex(idx);
  }, []);

  const wytexArchive = engineRef.current?.getWytexArchive() ?? null;
  const tilePreviews = useMemo(() => engineRef.current?.getTilePreviews() ?? [], [hud?.mode]);
  const inspectedNote = hud?.mode === 'playing' ? engineRef.current?.getInspectedNote() ?? null : null;

  const hasLootModal = Boolean(hud?.openLootTarget);
  const hasDialogueModal = Boolean(hud?.activeNpcDialogue);
  const anySubModalOpen =
    activeOverlay !== 'none' || hasLootModal || hasDialogueModal || inspectedNote !== null;

  const menuNavActive =
    !hud || hud.mode === 'title' || hud.mode === 'paused' || hud.mode === 'dead' || anySubModalOpen;

  useControllerMenuNav({
    enabled: menuNavActive,
    virtualKeyboardOpen: vkState.open,
    onClose: () => {
      if (chatOpen) {
        handleCloseChat();
      } else if (anySubModalOpen) {
        closeOverlayAndResume();
      } else if (hud?.mode === 'paused') {
        engineRef.current?.resumeFromModal();
      }
    },
    onOpenVirtualKeyboardForInput: openVirtualKeyboardForElement,
  });

  const viewportFilter = hud?.psilocybinActive
    ? 'saturate(1.58) contrast(1.18) hue-rotate(-6deg)'
    : settings.normalDofEnabled && hud?.isAiming && hud?.scopeType === 'iron'
      ? 'contrast(1.04)'
      : undefined;

  return (
    <main
      data-low-fx={settings.graphicsPreset === 'low' ? 'true' : 'false'}
      className="relative h-screen w-screen overflow-hidden bg-[#0c1014] select-none"
    >
      {/* Three.js First-Person / Orbital Canvas */}
      <div
        ref={canvasMountRef}
        data-testid="highline-canvas-mount"
        style={viewportFilter ? { filter: viewportFilter } : undefined}
        className={viewportFilter ? 'fixed inset-0 h-full w-full transition-[filter] duration-300' : 'fixed inset-0 h-full w-full'}
      />

      {/* Peripheral DOF / Psilocybin edge softness ring (never uses backdrop-blur over WebGL) */}
      {hud?.mode === 'playing' && (hud.psilocybinActive || (settings.normalDofEnabled && hud.isAiming)) && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background: hud.psilocybinActive
              ? 'radial-gradient(circle at 50% 50%, rgba(168,85,247,0.02) 48%, rgba(36,12,56,0.34) 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(6,9,12,0.32) 100%)',
          }}
        />
      )}

      {/* Terraria-Style Centered Title Menu */}
      {hud && hud.mode === 'title' && (
        <TitleScreen
          settings={settings}
          savedCharacters={savedCharacters}
          savedWorlds={savedWorlds}
          mpStatus={mpStatus}
          mpStatusDetail={mpStatusDetail}
          mpJoinAddress={mpJoinAddress}
          onUpdateSettings={handleUpdateSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onDeleteCharacter={handleDeleteCharacter}
          onDeleteWorld={handleDeleteWorld}
          onStartGame={handleStartGame}
          onConnectMultiplayer={handleConnectMultiplayer}
          onCancelMultiplayer={handleCancelMultiplayer}
        />
      )}

      {/* Optical Scopes (4x Hunting / 3x Scout / Red Dot) */}
      {hud && hud.mode === 'playing' && !anySubModalOpen && (
        <ScopeOverlay
          scopeType={hud.scopeType}
          isAiming={hud.isAiming}
          swayFactor={hud.accuracyBloomPx / 10}
        />
      )}

      {/* Clean In-Game HUD */}
      {hud && hud.mode === 'playing' && !anySubModalOpen && (
        <PlayingHud
          hud={hud}
          settings={settings}
          muted={muted}
          tilePreviews={tilePreviews}
          onToggleMap={handleToggleMap}
          onToggleNotepad={handleToggleNotepad}
          onToggleDrawer={handleToggleDrawer}
          onToggleBlockPicker={handleToggleBlockPicker}
          onToggleLight={handleToggleLight}
          onToggleFullscreen={handleToggleFullscreen}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onSelectHotbarIndex={handleSelectHotbarIndex}
          chatOpen={chatOpen}
          chatDraft={chatDraft}
          onOpenChat={handleOpenChat}
          onCloseChat={handleCloseChat}
          onChatDraftChange={setChatDraft}
          onSubmitChat={handleSubmitChat}
        />
      )}

      {/* EFT Split-Grid Drag & Drop Container / Corpse Looting */}
      {hud && hud.mode === 'playing' && hud.openLootTarget && (
        <LootContainerModal
          openTarget={hud.openLootTarget}
          playerSlots={hud.inventorySlots}
          playerCapacity={hud.inventoryCapacity}
          backpackTier={hud.equipables.backpackTier}
          tilePreviews={tilePreviews}
          onDragTransfer={(fromSide, fromIdx, toSide, toIdx) =>
            engineRef.current?.dragTransferLoot(fromSide, fromIdx, toSide, toIdx)
          }
          onQuickTransfer={(fromSide, idx) =>
            engineRef.current?.quickTransferLoot(fromSide, idx)
          }
          onUsePlayerSlot={(idx) => engineRef.current?.useInventorySlot(idx)}
          onDropPlayerSlot={(idx) => engineRef.current?.dropInventorySlot(idx)}
          onTakeAll={() => engineRef.current?.takeAllLoot()}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Frontier Quest & Flora Pixel-Paper Notepad [J] */}
      {hud && hud.mode === 'playing' && activeOverlay === 'notepad' && (
        <QuestNotepadModal
          quests={hud.quests}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Interactive Fog-of-War World Map & Waypoints [M] */}
      {hud && hud.mode === 'playing' && activeOverlay === 'map' && (
        <WorldMapModal
          map={hud.worldMap}
          onSetWaypoint={(x, z, label) => engineRef.current?.setWaypoint(x, z, label)}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onFastTravel={(poiId) => {
            setActiveOverlay('none');
            engineRef.current?.fastTravelToPoi(poiId);
          }}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Equipment & Field Kit Modal: 3D Preview / 12 Gear Slots / Backpack / Skills / Craft / Vitals / 2K DB [Tab] / [I] */}
      {hud && hud.mode === 'playing' && activeOverlay === 'drawer' && (
        <EquipmentModal
          hud={hud}
          wytexArchive={wytexArchive}
          tilePreviews={tilePreviews}
          onCraft={(recipeId) => engineRef.current?.craftRecipeById(recipeId)}
          onUseInventorySlot={(idx) => engineRef.current?.useInventorySlot(idx)}
          onDropInventorySlot={(idx) => engineRef.current?.dropInventorySlot(idx)}
          onEquipGear={(idx, targetSlot) => engineRef.current?.equipInventoryGearSlot(idx, targetSlot)}
          onUnequipGear={(paneSlot, targetInvIdx) =>
            engineRef.current?.unequipGearPaneSlot(paneSlot, targetInvIdx)
          }
          onMoveInventorySlot={(fromIdx, toIdx) => engineRef.current?.moveInventorySlot(fromIdx, toIdx)}
          onSelectOutfitHex={(hex) => engineRef.current?.setPlayerOutfitHex(hex)}
          onSaveCharacter={handleSaveCharacter}
          onSaveWorld={handleSaveWorld}
          onGrantCatalogItem={(id) => engineRef.current?.grantCatalogItem(id)}
          onGrantExpansionItem={(id, qty) => engineRef.current?.grantExpansionItem(id, qty)}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Visual Pixel-Art Block Picker [B] */}
      {hud && hud.mode === 'playing' && activeOverlay === 'blocks' && (
        <BlockPickerModal
          wytexArchive={wytexArchive}
          selectedBlockId={hud.selectedBlockId}
          onSelectBlock={(bId) => {
            engineRef.current?.selectBuildBlock(bId);
            closeOverlayAndResume();
          }}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Townsfolk NPC Quest & Lore Dialogue */}
      {hud && hud.mode === 'playing' && hud.activeNpcDialogue && (
        <NpcDialogueModal
          dialogue={hud.activeNpcDialogue}
          onAcceptQuest={(qId) => engineRef.current?.acceptNpcQuest(qId)}
          onCompleteQuest={(qId) => engineRef.current?.completeNpcQuest(qId)}
          onClose={closeOverlayAndResume}
        />
      )}

      {/* Pinned Wall Note / Poster Reader */}
      {hud && hud.mode === 'playing' && inspectedNote && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080a0d]/78 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={inspectedNote.title}
            className="w-full max-w-md border-4 border-[#5a452e] bg-[#dfd3b4] p-6 text-[#231d16] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#5a452e]/30 pb-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#6b4826]">
                Pinned Wall {inspectedNote.kind}
              </span>
              <button
                type="button"
                onClick={closeOverlayAndResume}
                className="bg-[#2b231a] px-2.5 py-1 font-mono text-xs font-medium text-[#ede3cc] cursor-pointer"
              >
                Close [Esc]
              </button>
            </div>
            <h3 className="mb-2.5 font-display text-2xl font-bold tracking-wide">
              {inspectedNote.title}
            </h3>
            <p className="whitespace-pre-line font-serif text-sm leading-relaxed">
              {inspectedNote.body}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay [Esc] */}
      {hud && hud.mode === 'paused' && (
        <PauseModal
          hud={hud}
          settings={settings}
          onResume={() => engineRef.current?.resumeFromModal()}
          onUpdateSettings={handleUpdateSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onSaveCharacter={handleSaveCharacter}
          onSaveWorld={handleSaveWorld}
          onReturnToTitle={handleReturnToTitle}
          onDisconnectMultiplayer={handleReturnToTitle}
        />
      )}

      {/* Death Screen */}
      {hud && hud.mode === 'dead' && (
        <DeathModal
          hud={hud}
          onRespawn={() => engineRef.current?.respawnAtCrash()}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Toggleable F3 Performance Diagnostics */}
      <PerfOverlay stats={perfStats} />

      {/* On-Screen Virtual Keyboard for XInput Controller Text Entry */}
      <VirtualKeyboardModal
        open={vkState.open}
        title={vkState.title}
        initialValue={vkState.initialValue}
        maxLength={vkState.maxLength}
        placeholder={vkState.placeholder}
        onSubmit={(val) => {
          const cb = vkState.onSubmit;
          setVkState((prev) => ({ ...prev, open: false, onSubmit: null }));
          cb?.(val);
        }}
        onCancel={() => {
          setVkState((prev) => ({ ...prev, open: false, onSubmit: null }));
        }}
      />

      {/* Staged Progress Loading Screen */}
      <LoadingOverlay
        loading={loading}
        onCancel={() => engineRef.current?.cancelLoadingToTitle()}
      />
    </main>
  );
}
