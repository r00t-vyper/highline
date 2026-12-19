import React from 'react';
import {
  Play,
  RotateCcw,
  Home,
  Save,
  Maximize2,
  Eye,
  Volume2,
  MessageSquare,
  CheckCircle2,
  X,
  Copy,
  Check,
  Wifi,
} from 'lucide-react';
import { DEFAULT_CONTROLLER_SETTINGS } from '../engine/controllerInput';
import { GameSettings, HudSnapshot, NpcDialogueState } from '../sim/uiTypes';
import { FrontierQuest } from '../sim/npcs';

interface PauseModalProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onResume: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
  onSaveCharacter: () => void;
  onSaveWorld: () => void;
  onReturnToTitle: () => void;
  onDisconnectMultiplayer?: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  settings,
  onResume,
  onUpdateSettings,
  onToggleFullscreen,
  onSaveCharacter,
  onSaveWorld,
  onReturnToTitle,
  onDisconnectMultiplayer,
}) => {
  const [copiedAddr, setCopiedAddr] = React.useState(false);
  const handleCopyJoin = () => {
    if (!hud.mpJoinAddress) return;
    navigator.clipboard?.writeText(hud.mpJoinAddress).then(() => {
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1600);
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-45 flex items-center justify-center bg-[#06080b]/82 p-4">
      <div className="w-full max-w-md border border-[#4a545d] bg-[#10151a] p-5 text-[#efeae0] shadow-2xl">
        <div className="mb-4 border-b border-[#2c343c] pb-2.5 text-center">
          <h2 className="font-mono text-base font-black uppercase tracking-[0.24em] text-[#f3ede2]">
            Expedition Paused
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#8e9aa3]">
            {hud.characterName} · {hud.worldName} · Day {hud.dayCount}
          </p>
        </div>

        {/* Live Multiplayer Info & Copyable Join Address */}
        {hud.mpConnected && (
          <div className="mb-3 flex items-center justify-between gap-2 border border-[#3e5943] bg-[#132116] px-3 py-2 font-mono text-[11px] text-[#cbeacc]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Wifi className="h-3.5 w-3.5 shrink-0 text-[#7fd184]" />
              <span className="truncate">
                {hud.mpPlayerCount ?? 1}P · {hud.mpPingMs ?? 0}ms · {hud.mpJoinAddress || 'Connected'}
              </span>
            </div>
            {hud.mpJoinAddress && (
              <button
                type="button"
                onClick={handleCopyJoin}
                className="flex shrink-0 items-center gap-1 border border-[#4e6f54] bg-[#1d3021] px-2 py-0.5 text-[10px] uppercase text-[#e4f7e6] hover:bg-[#27402c] cursor-pointer"
              >
                {copiedAddr ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedAddr ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 border border-[#e3b469] bg-[#c88c3e] py-2.5 font-mono text-xs font-black uppercase tracking-[0.2em] text-[#111518] hover:bg-[#dba150] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Resume [Esc]
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSaveCharacter}
              className="flex items-center justify-center gap-1.5 border border-[#4f6951] bg-[#1a2b1c] py-2 font-mono text-[11px] font-bold uppercase text-[#d6efd3] hover:bg-[#243b27] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save Character
            </button>
            <button
              type="button"
              onClick={onSaveWorld}
              className="flex items-center justify-center gap-1.5 border border-[#61543d] bg-[#282115] py-2 font-mono text-[11px] font-bold uppercase text-[#f2dfb7] hover:bg-[#382e1d] cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              Save World
            </button>
          </div>
        </div>

        {/* Inline Live Settings */}
        <div className="mt-4 space-y-3 border-t border-[#2a323a] pt-3.5 font-mono text-[11px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[#a8b3bc]">
              <Maximize2 className="h-3.5 w-3.5 text-[#d4a259]" />
              Fullscreen [F11]
            </span>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="border border-[#47515a] bg-[#171d23] px-3 py-1 text-[10px] font-bold uppercase text-[#e6e1d7] hover:border-[#d4a259] cursor-pointer"
            >
              {hud.isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            </button>
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[10px]">
              <span className="text-[#9aa6b0]">Mouse Sensitivity (Raw)</span>
              <span className="text-[#e3b469]">{settings.mouseSensitivity.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.35}
              max={2.4}
              step={0.05}
              value={settings.mouseSensitivity}
              onChange={(e) => onUpdateSettings({ mouseSensitivity: Number(e.target.value) })}
              className="w-full accent-[#d4a259]"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[10px]">
              <span className="text-[#9aa6b0]">Field of View</span>
              <span className="text-[#e3b469]">{settings.fov}°</span>
            </div>
            <input
              type="range"
              min={65}
              max={105}
              step={1}
              value={settings.fov}
              onChange={(e) => onUpdateSettings({ fov: Number(e.target.value) })}
              className="w-full accent-[#d4a259]"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[10px]">
              <span className="text-[#9aa6b0]">Chunk Render Distance</span>
              <span className="text-[#e3b469]">{settings.renderDistanceChunks ?? 6} chunks ({(settings.renderDistanceChunks ?? 6) * 8}m)</span>
            </div>
            <input
              type="range"
              min={4}
              max={10}
              step={1}
              value={settings.renderDistanceChunks ?? 6}
              onChange={(e) => onUpdateSettings({ renderDistanceChunks: Number(e.target.value) })}
              className="w-full accent-[#d4a259]"
            />
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[10px]">
              <span className="flex items-center gap-1 text-[#9aa6b0]">
                <Volume2 className="h-3 w-3" />
                Master Volume
              </span>
              <span className="text-[#e3b469]">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) })}
              className="w-full accent-[#d4a259]"
            />
          </div>

          <div>
            <div className="mb-1 text-[10px] text-[#9aa6b0]">Graphics Preset</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsPreset: preset })}
                  className={`border py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    (settings.graphicsPreset ?? 'high') === preset
                      ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]'
                      : 'border-[#384149] bg-[#141a20] text-[#8d98a1] hover:border-[#626d77]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <div className="mb-0.5 flex justify-between text-[10px]">
                <span className="text-[#9aa6b0]">HUD Scale</span>
                <span className="text-[#e3b469]">{Math.round((settings.hudScale ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={settings.hudScale ?? 1}
                onChange={(e) => onUpdateSettings({ hudScale: Number(e.target.value) })}
                className="w-full accent-[#d4a259]"
              />
            </div>
            <div>
              <div className="mb-0.5 flex justify-between text-[10px]">
                <span className="text-[#9aa6b0]">HUD Opacity</span>
                <span className="text-[#e3b469]">{Math.round((settings.hudOpacity ?? 0.92) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.0}
                step={0.05}
                value={settings.hudOpacity ?? 0.92}
                onChange={(e) => onUpdateSettings({ hudOpacity: Number(e.target.value) })}
                className="w-full accent-[#d4a259]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ shadowsEnabled: !settings.shadowsEnabled })}
              className={`border py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                settings.shadowsEnabled
                  ? 'border-[#6d9466] bg-[#1b2a1c] text-[#d6efd3]'
                  : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
              }`}
            >
              Shadows: {settings.shadowsEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ normalDofEnabled: !settings.normalDofEnabled })}
              className={`flex items-center justify-center gap-1 border py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                settings.normalDofEnabled
                  ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]'
                  : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
              }`}
            >
              <Eye className="h-3 w-3" />
              DOF: {settings.normalDofEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ autoHideVitals: !settings.autoHideVitals })}
              className={`border py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                settings.autoHideVitals
                  ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]'
                  : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
              }`}
            >
              Auto Vitals: {settings.autoHideVitals ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ showWorldMessages: settings.showWorldMessages === false })}
              className={`border py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                settings.showWorldMessages !== false
                  ? 'border-[#6d9466] bg-[#1b2a1c] text-[#d6efd3]'
                  : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
              }`}
            >
              World Messages: {settings.showWorldMessages !== false ? 'ON' : 'OFF'}
            </button>
            <div className="border border-[#2f3942] bg-[#12171d] px-2 py-1.5 text-center text-[10px] uppercase text-[#a6b2bc]">
              Input: <span className="font-bold text-[#e5b567]">{hud.activeInputMode === 'controller' ? 'XInput Pad' : 'KB + Mouse'}</span>
            </div>
          </div>

          {/* XInput Controller Settings */}
          {(() => {
            const cs = { ...DEFAULT_CONTROLLER_SETTINGS, ...(settings.controllerSettings ?? {}) };
            const patchCtrl = (p: Partial<typeof cs>) =>
              onUpdateSettings({ controllerSettings: { ...cs, ...p } });
            return (
              <div className="mt-2 space-y-2 border-t border-[#2c3640] pt-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#e5b567]">
                  Controller Settings (XInput)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['auto', 'controller', 'keyboard_mouse'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => patchCtrl({ inputModeOverride: mode })}
                      className={`border py-1 text-[9px] font-bold uppercase cursor-pointer ${
                        cs.inputModeOverride === mode
                          ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]'
                          : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
                      }`}
                    >
                      {mode === 'keyboard_mouse' ? 'KB/M' : mode}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[9px] text-[#9aa6b0]">
                      <span>L Deadzone</span>
                      <span className="text-[#e3b469]">{Math.round(cs.leftDeadzone * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.35}
                      step={0.01}
                      value={cs.leftDeadzone}
                      onChange={(e) => patchCtrl({ leftDeadzone: Number(e.target.value) })}
                      className="w-full accent-[#d4a259]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] text-[#9aa6b0]">
                      <span>R Deadzone</span>
                      <span className="text-[#e3b469]">{Math.round(cs.rightDeadzone * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.35}
                      step={0.01}
                      value={cs.rightDeadzone}
                      onChange={(e) => patchCtrl({ rightDeadzone: Number(e.target.value) })}
                      className="w-full accent-[#d4a259]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] text-[#9aa6b0]">
                      <span>Look Sens X</span>
                      <span className="text-[#e3b469]">{cs.lookSensX.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={3.0}
                      step={0.05}
                      value={cs.lookSensX}
                      onChange={(e) => patchCtrl({ lookSensX: Number(e.target.value) })}
                      className="w-full accent-[#d4a259]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] text-[#9aa6b0]">
                      <span>Look Sens Y</span>
                      <span className="text-[#e3b469]">{cs.lookSensY.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={3.0}
                      step={0.05}
                      value={cs.lookSensY}
                      onChange={(e) => patchCtrl({ lookSensY: Number(e.target.value) })}
                      className="w-full accent-[#d4a259]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[9px] text-[#9aa6b0]">
                    <span>ADS Sensitivity Multiplier</span>
                    <span className="text-[#e3b469]">{Math.round(cs.adsSensMult * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1.0}
                    step={0.02}
                    value={cs.adsSensMult}
                    onChange={(e) => patchCtrl({ adsSensMult: Number(e.target.value) })}
                    className="w-full accent-[#d4a259]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => patchCtrl({ invertY: !cs.invertY })}
                    className={`border py-1 text-[9px] font-bold uppercase cursor-pointer ${
                      cs.invertY ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]' : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
                    }`}
                  >
                    Inv Y: {cs.invertY ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchCtrl({ aimSlowdown: !cs.aimSlowdown })}
                    className={`border py-1 text-[9px] font-bold uppercase cursor-pointer ${
                      cs.aimSlowdown ? 'border-[#6d9466] bg-[#1b2a1c] text-[#d6efd3]' : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
                    }`}
                  >
                    Aim Assist: {cs.aimSlowdown ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchCtrl({ vibration: !cs.vibration })}
                    className={`border py-1 text-[9px] font-bold uppercase cursor-pointer ${
                      cs.vibration ? 'border-[#6d9466] bg-[#1b2a1c] text-[#d6efd3]' : 'border-[#384149] bg-[#141a20] text-[#8d98a1]'
                    }`}
                  >
                    Rumble: {cs.vibration ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchCtrl({ sprintMode: cs.sprintMode === 'toggle' ? 'hold' : 'toggle' })}
                    className="border border-[#384149] bg-[#141a20] py-1 text-[9px] font-bold uppercase text-[#cfd8e0] cursor-pointer"
                  >
                    Sprint: {cs.sprintMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchCtrl({ leanMode: cs.leanMode === 'toggle' ? 'hold' : 'toggle' })}
                    className="col-span-2 border border-[#384149] bg-[#141a20] py-1 text-[9px] font-bold uppercase text-[#cfd8e0] cursor-pointer"
                  >
                    Lean (LT+L3/R3): {cs.leanMode}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>

        <button
          type="button"
          onClick={hud.mpConnected && onDisconnectMultiplayer ? onDisconnectMultiplayer : onReturnToTitle}
          className="mt-4 flex w-full items-center justify-center gap-2 border border-[#5c3936] bg-[#221515] py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#e2aba5] hover:bg-[#311d1c] cursor-pointer"
        >
          <Home className="h-3.5 w-3.5" />
          {hud.mpConnected ? 'Disconnect & Return to Title' : 'Return to Title Menu'}
        </button>
      </div>
    </div>
  );
};

interface DeathModalProps {
  hud: HudSnapshot;
  onRespawn: () => void;
  onReturnToTitle: () => void;
}

export const DeathModal: React.FC<DeathModalProps> = ({
  hud,
  onRespawn,
  onReturnToTitle,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#140707]/88 p-4">
    <div className="w-full max-w-md border border-[#8f443d] bg-[#150d0d] p-6 text-center text-[#f4ebe8] shadow-2xl">
      <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#db6a5e]">
        VITAL SIGNS LOST
      </div>
      <h2 className="mt-1 font-display text-4xl font-black uppercase tracking-[0.18em]">
        CLAIMED BY THE VALLEY
      </h2>
      <p className="mt-3 font-mono text-xs text-[#c2b2ae]">
        Survived {hud.dayCount} day(s) in {hud.biomeLabel} · Eliminated {hud.infectedEliminated} infected.
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          data-start="true"
          onClick={onRespawn}
          className="flex items-center justify-center gap-2 border border-[#e3b469] bg-[#c88c3e] py-2.5 font-mono text-xs font-black uppercase tracking-[0.2em] text-[#111518] hover:bg-[#dba150] cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Wake At Crash Clearing
        </button>
        <button
          type="button"
          onClick={onReturnToTitle}
          className="border border-[#54403e] bg-[#211616] py-2 font-mono text-xs uppercase text-[#d8b8b4] hover:border-[#b8675f] cursor-pointer"
        >
          Title Menu
        </button>
      </div>
    </div>
  </div>
);

interface NpcDialogueModalProps {
  dialogue: NpcDialogueState;
  onAcceptQuest: (questId: string) => void;
  onCompleteQuest: (questId: string) => void;
  onClose: () => void;
}

export const NpcDialogueModal: React.FC<NpcDialogueModalProps> = ({
  dialogue,
  onAcceptQuest,
  onCompleteQuest,
  onClose,
}) => {
  const canTurnIn = (q: FrontierQuest) => q.status === 'active' && q.currentCount >= q.targetCount;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/76 p-4">
      <div className="w-full max-w-xl border border-[#5c5140] bg-[#14171b] text-[#f0ebe2] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2e343b] bg-[#0e1115] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4 text-[#e0b265]" />
            <div>
              <h3 className="font-mono text-sm font-bold uppercase tracking-wider">
                {dialogue.npcName}
              </h3>
              <p className="font-mono text-[10px] text-[#9aa4ad]">{dialogue.npcRole}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 border border-[#444e57] bg-[#1a2026] px-2.5 py-1 font-mono text-[10px] uppercase text-[#cfd7dd] hover:border-[#d4a259] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            Leave [Esc]
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="border-l-2 border-[#d4a259] bg-[#1a1f24] px-3.5 py-3 font-mono text-xs leading-relaxed text-[#e6dfd2]">
            &ldquo;{dialogue.text}&rdquo;
          </p>

          {dialogue.quests.length > 0 && (
            <div className="space-y-2.5">
              {dialogue.quests.map((q) => (
                <div
                  key={q.id}
                  className="border border-[#363e47] bg-[#101419] p-3.5 font-mono"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#f3ece0]">{q.title}</span>
                    <span className="text-[9px] uppercase text-[#d4a259]">{q.status}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#a5b0b9]">{q.objectiveText}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8cb888]">Reward: {q.rewardText}</span>
                    {q.status === 'available' && (
                      <button
                        type="button"
                        onClick={() => onAcceptQuest(q.id)}
                        className="border border-[#d4a259] bg-[#c78b3e] px-3 py-1 text-[10px] font-black uppercase text-[#111518] hover:bg-[#dba150] cursor-pointer"
                      >
                        Accept Quest
                      </button>
                    )}
                    {canTurnIn(q) && (
                      <button
                        type="button"
                        onClick={() => onCompleteQuest(q.id)}
                        className="flex items-center gap-1 border border-[#7bb872] bg-[#2a5427] px-3 py-1 text-[10px] font-black uppercase text-[#e6f7e4] hover:bg-[#366b33] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Claim Reward
                      </button>
                    )}
                    {q.status === 'active' && !canTurnIn(q) && (
                      <span className="text-[10px] text-[#95a0a9]">
                        {q.currentCount}/{q.targetCount}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
