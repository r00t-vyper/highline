import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Award,
  Backpack,
  BookOpen,
  Hammer,
  HeartPulse,
  RotateCw,
  Save,
  Shield,
  Watch,
  X,
} from 'lucide-react';
import { IronAshfallTab } from './IronAshfallTab';
import { MASTER_CATALOG } from '../sim/catalog';
import {
  CRAFTING_RECIPES,
  RESOURCE_LABELS,
  ResourceKey,
  WorkstationKind,
  canAffordRecipe,
} from '../sim/crafting';
import {
  EQUIPMENT_PANE_SLOT_META,
  EquipmentPaneSlot,
  getGearItem,
  serializeNetGearSignature,
} from '../sim/gearRegistry';
import { getItemIconUrl } from '../sim/itemIcons';
import { PLAYER_OUTFIT_COLORS } from '../sim/netProtocol';
import { SKILL_META, SkillId } from '../sim/progression';
import { HudSnapshot } from '../sim/uiTypes';
import { DecodedWytexArchive } from '../sim/wytex';
import { PlayerRig } from '../engine/playerRig';

interface EquipmentModalProps {
  hud: HudSnapshot;
  wytexArchive: DecodedWytexArchive | null;
  tilePreviews: string[];
  onCraft: (recipeId: string) => void;
  onUseInventorySlot: (slotIdx: number) => void;
  onDropInventorySlot: (slotIdx: number) => void;
  onEquipGear: (invIdx: number, targetSlot?: EquipmentPaneSlot) => void;
  onUnequipGear: (paneSlot: EquipmentPaneSlot, preferredInvIdx?: number) => void;
  onMoveInventorySlot: (fromIdx: number, toIdx: number) => void;
  onSelectOutfitHex: (hex: number) => void;
  onSaveCharacter: () => void;
  onSaveWorld: () => void;
  onGrantCatalogItem?: (catalogItemId: number) => void;
  onGrantExpansionItem?: (expansionId: string, quantity?: number) => void;
  onClose: () => void;
}

type ModalTab = 'equipment' | 'skills' | 'crafting' | 'medical' | 'catalog';

const SKILL_ORDER: SkillId[] = [
  'endurance',
  'zombies',
  'hunting',
  'woodcutting',
  'crafting',
  'cooking',
  'perception',
];

const PANE_SLOT_ORDER: EquipmentPaneSlot[] = [
  'head',
  'face',
  'vest',
  'jacket',
  'undersuit',
  'pants',
  'boots',
  'backpack',
  'watch',
  'trinket1',
  'trinket2',
  'trinket3',
  'trinket4',
];

export const EquipmentModal: React.FC<EquipmentModalProps> = ({
  hud,
  tilePreviews,
  onCraft,
  onUseInventorySlot,
  onDropInventorySlot,
  onEquipGear,
  onUnequipGear,
  onMoveInventorySlot,
  onSelectOutfitHex,
  onSaveCharacter,
  onSaveWorld,
  onGrantCatalogItem,
  onGrantExpansionItem,
  onClose,
}) => {
  const showItemSearch = hud.playMode === 'creative' && !hud.mpConnected;
  const [tab, setTab] = useState<ModalTab>('equipment');
  const [searchSource, setSearchSource] = useState<'base' | 'ashfall'>('base');
  const [craftFilter, setCraftFilter] = useState<'all' | WorkstationKind>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [dragOverInvIdx, setDragOverInvIdx] = useState<number | null>(null);
  const [dragOverGearSlot, setDragOverGearSlot] = useState<EquipmentPaneSlot | null>(null);

  useEffect(() => {
    if (!showItemSearch && tab === 'catalog') {
      setTab('equipment');
    }
  }, [showItemSearch, tab]);

  // 3D Player Preview refs
  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<PlayerRig | null>(null);
  const previewYawRef = useRef(0.38);
  const isDraggingPreviewRef = useRef(false);
  const lastDragXRef = useRef(0);

  const gearSig = useMemo(() => serializeNetGearSignature(hud.equippedGear), [hud.equippedGear]);
  const activeSlot = hud.hotbar[hud.activeHotbarIndex];
  const heldItemKey = useMemo(() => {
    if (!activeSlot) return 'empty_hand';
    if (activeSlot.kind === 'weapon' && activeSlot.weaponCode) return activeSlot.weaponCode;
    if (activeSlot.kind === 'block') return `block:${activeSlot.blockId ?? 1}`;
    if (activeSlot.kind === 'melee' && activeSlot.meleeId) return activeSlot.meleeId;
    return 'empty_hand';
  }, [activeSlot]);

  // Mount self-contained 3D PlayerRig preview when Equipment tab is active
  useEffect(() => {
    if (tab !== 'equipment') return;
    const mount = previewMountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    let isSoftwareGl = false;
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rStr);
    } catch {
      isSoftwareGl = false;
    }

    const width = Math.max(180, mount.clientWidth || 220);
    const height = Math.max(240, mount.clientHeight || 290);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 1.08, 3.15);
    camera.lookAt(0, 0.94, 0);

    const hemi = new THREE.HemisphereLight(0xd9e8f5, 0x3b3228, 1.15);
    const key = new THREE.DirectionalLight(0xffe7c4, 1.65);
    key.position.set(2.2, 3.5, 2.8);
    const rim = new THREE.DirectionalLight(0x88b4db, 0.65);
    rim.position.set(-2.5, 1.8, -2.2);
    scene.add(hemi, key, rim);

    const pedestalGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.08, 20);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x222930,
      roughness: 0.85,
      metalness: 0.15,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.04;
    scene.add(pedestal);

    const rig = new PlayerRig({
      seed: hud.worldSeed || 137,
      outfitHex: hud.playerOutfitHex,
      gear: gearSig,
      showShadow: false,
    });
    rig.setHeldItem(heldItemKey);
    scene.add(rig.root);
    rigRef.current = rig;

    let contextLost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const ro = new ResizeObserver((entries) => {
      if (!renderer) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(120, Math.round(entry.contentRect.width));
      const h = Math.max(160, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
    });
    ro.observe(mount);

    let rafId = 0;
    const startMs = performance.now();
    let lastSoftDrawMs = -999;

    const tick = (nowMs: number) => {
      rafId = requestAnimationFrame(tick);
      if (contextLost || !renderer) return;
      // Throttle software WebGL preview smoothly (~8 fps) to keep container CPU snappy
      if (isSoftwareGl && nowMs - lastSoftDrawMs < 120) return;
      lastSoftDrawMs = nowMs;

      const t = (nowMs - startMs) * 0.001;
      if (!isDraggingPreviewRef.current) {
        previewYawRef.current += isSoftwareGl ? 0.04 : 0.006;
      }
      rig.root.rotation.y = previewYawRef.current;
      rig.applyAnimation({
        anim: 'idle',
        stridePhase: 0,
        timeSec: t,
        alive: hud.bio.alive,
      });
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer?.domElement.removeEventListener('webglcontextlost', onLost);
      renderer?.domElement.removeEventListener('webglcontextrestored', onRestored);
      rig.dispose();
      rigRef.current = null;
      pedestalGeo.dispose();
      pedestalMat.dispose();
      renderer?.dispose();
      mount.replaceChildren();
    };
  }, [tab]);

  // Update live equipped gear / outfit color / held item without rebuilding the renderer
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.applyGear(gearSig, hud.playerOutfitHex);
    rig.setHeldItem(heldItemKey);
  }, [gearSig, hud.playerOutfitHex, heldItemKey]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return MASTER_CATALOG.slice(0, 60);
    return MASTER_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    ).slice(0, 80);
  }, [catalogSearch]);

  const selectedItem =
    selectedSlotIdx !== null ? hud.inventorySlots[selectedSlotIdx] ?? null : null;

  const packMassKg = useMemo(() => {
    let sum = hud.gearStats.totalWeightKg;
    for (let i = 0; i < hud.inventoryCapacity; i++) {
      const sl = hud.inventorySlots[i];
      if (!sl) continue;
      sum += (sl.weightKg ?? 0.25) * Math.max(1, sl.quantity);
    }
    return Math.round(sum * 10) / 10;
  }, [hud.gearStats.totalWeightKg, hud.inventorySlots, hud.inventoryCapacity]);

  const renderSlotTile = (paneSlot: EquipmentPaneSlot) => {
    const meta = EQUIPMENT_PANE_SLOT_META[paneSlot];
    const inst = hud.equippedGear[paneSlot];
    const def = inst ? getGearItem(inst.gearId) : null;
    const durPct =
      inst && inst.maxDurability > 0 ? Math.max(0, Math.min(1, inst.durability / inst.maxDurability)) : 1;
    const isDropHighlight = dragOverGearSlot === paneSlot;

    return (
      <button
        key={paneSlot}
        type="button"
        draggable={Boolean(inst)}
        onDragStart={(e) => {
          if (!inst) return;
          e.dataTransfer.setData('application/x-highline-gear', paneSlot);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverGearSlot(paneSlot);
        }}
        onDragLeave={() => setDragOverGearSlot((cur) => (cur === paneSlot ? null : cur))}
        onDrop={(e) => {
          e.preventDefault();
          setDragOverGearSlot(null);
          const invRaw = e.dataTransfer.getData('application/x-highline-inv');
          if (invRaw !== '') {
            const idx = Number(invRaw);
            if (Number.isInteger(idx)) onEquipGear(idx, paneSlot);
          }
        }}
        onClick={() => {
          if (inst) onUnequipGear(paneSlot);
        }}
        title={
          def
            ? `${def.name} (${Math.round(durPct * 100)}% dur) — Click or drag to backpack to unequip`
            : `${meta.label} slot — Drag or double-click compatible gear from backpack`
        }
        className={`relative flex flex-col justify-between border px-2 py-1.5 text-left font-mono transition-colors ${
          isDropHighlight
            ? 'border-[#f0c66e] bg-[#2f2514]'
            : def
              ? 'border-[#4a5660] bg-[#151c23] hover:border-[#d4a259] cursor-pointer'
              : 'border-[#262e36] bg-[#0e1217] text-[#6d7985]'
        }`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#8e9aa5]">
            {meta.label}
          </span>
          {def && (
            <span
              className="px-1 text-[8px] font-black uppercase text-[#111518]"
              style={{ backgroundColor: def.tintColor }}
            >
              {def.shortTag}
            </span>
          )}
        </div>
        <div className="mt-0.5 truncate text-[10px] font-bold text-[#ece7dd]">
          {def ? def.name : '— Empty —'}
        </div>
        {def ? (
          <div className="mt-1 flex items-center gap-1.5">
            <div className="h-1 flex-1 overflow-hidden bg-[#0a0d11]">
              <div
                className={`h-full origin-left ${durPct < 0.3 ? 'bg-[#d95848]' : 'bg-[#74a86e]'}`}
                style={{ transform: `scaleX(${durPct})` }}
              />
            </div>
            <span className="text-[8px] tabular-nums text-[#9eb0be]">
              {def.armor > 0
                ? `+${Math.round(def.armor * 100)}%`
                : def.storageBonus > 0
                  ? `+${def.storageBonus}s`
                  : def.radProtection > 0
                    ? `${Math.round(def.radProtection * 100)}%R`
                    : `${def.cloBonus.toFixed(1)}c`}
            </span>
          </div>
        ) : (
          <div className="mt-1 h-1" />
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-35 flex items-center justify-center bg-[#06090c]/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Survivor Equipment and Field Kit"
    >
      <div className="flex h-full max-h-[820px] w-full max-w-6xl flex-col border border-[#4a545d] bg-[#10151a] text-[#ede8de] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b333a] bg-[#0b0f13] px-5 py-3">
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-[0.2em] text-[#f2ece0]">
              Survivor Kit &amp; Loadout
            </h2>
            <p className="font-mono text-[10px] text-[#8d98a1]">
              {hud.characterName} · {hud.worldName} · {hud.inventoryUsed}/{hud.inventoryCapacity} Slots ·{' '}
              {packMassKg}/{hud.gearStats.carryCapacityKg} kg
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveCharacter}
              className="flex items-center gap-1 border border-[#4e6350] bg-[#1a291c] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#d2ebd0] hover:bg-[#243826] cursor-pointer"
              title="Save Character Profile Separately"
            >
              <Save className="h-3 w-3" />
              Save Char
            </button>
            <button
              type="button"
              onClick={onSaveWorld}
              className="flex items-center gap-1 border border-[#5c5340] bg-[#262116] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#f0dfb8] hover:bg-[#352e1e] cursor-pointer"
              title="Save World State Separately"
            >
              <Save className="h-3 w-3" />
              Save World
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 border border-[#454f58] bg-[#192026] px-2.5 py-1 font-mono text-[10px] uppercase text-[#cfd7dd] hover:border-[#d4a259] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Close [Tab]
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`grid border-b border-[#2a3239] bg-[#0e1318] font-mono text-[10px] font-bold uppercase tracking-wider ${
            showItemSearch ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {[
            { id: 'equipment' as const, label: 'Equipment', icon: Backpack },
            { id: 'skills' as const, label: 'Skills', icon: Award },
            { id: 'crafting' as const, label: 'Craft', icon: Hammer },
            { id: 'medical' as const, label: 'Vitals', icon: HeartPulse },
            ...(showItemSearch ? [{ id: 'catalog' as const, label: 'Item Search', icon: BookOpen }] : []),
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 border-r border-[#232a30] py-2.5 cursor-pointer ${
                  active
                    ? 'bg-[#1c232b] text-[#e8ba6c] border-b-2 border-b-[#d4a259]'
                    : 'text-[#8e9aa3] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="highline-scroll flex-1 overflow-y-auto p-4">
          {tab === 'equipment' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_280px_1fr]">
              {/* COLUMN 1: 12 Equipment Slots */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between border-b border-[#262f37] pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#d4a259]">
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5" />
                    Equipped Layers
                  </span>
                  <span className="text-[9px] text-[#83909b]">Click / Drag</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-2">
                  {PANE_SLOT_ORDER.map((paneSlot) => renderSlotTile(paneSlot))}
                </div>
              </div>

              {/* COLUMN 2: 3D Survivor Rig Preview + Stats + Outfit Color + Watch Widget */}
              <div className="flex flex-col gap-2.5">
                <div className="relative flex flex-col border border-[#323b44] bg-[#0b0f14] p-2">
                  <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-[#909ca7]">
                    <span>3D Loadout Preview</span>
                    <span className="flex items-center gap-1 text-[#d4a259]">
                      <RotateCw className="h-3 w-3" />
                      Drag to Spin
                    </span>
                  </div>
                  <div
                    ref={previewMountRef}
                    data-testid="equipment-3d-preview"
                    onPointerDown={(e) => {
                      isDraggingPreviewRef.current = true;
                      lastDragXRef.current = e.clientX;
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!isDraggingPreviewRef.current) return;
                      const dx = e.clientX - lastDragXRef.current;
                      lastDragXRef.current = e.clientX;
                      previewYawRef.current += dx * 0.014;
                    }}
                    onPointerUp={() => {
                      isDraggingPreviewRef.current = false;
                    }}
                    onPointerCancel={() => {
                      isDraggingPreviewRef.current = false;
                    }}
                    className="mt-1 h-[270px] w-full cursor-grab active:cursor-grabbing"
                  />

                  {/* Outfit Color Swatches */}
                  <div className="mt-1.5 border-t border-[#20272f] pt-2">
                    <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase text-[#8f9ba6]">
                      <span>Base Shirt Dye</span>
                      <span>8 Presets</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PLAYER_OUTFIT_COLORS.map((c) => {
                        const active = (hud.playerOutfitHex & 0xffffff) === (c.hex & 0xffffff);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            title={c.label}
                            aria-label={`Outfit color ${c.label}`}
                            onClick={() => onSelectOutfitHex(c.hex)}
                            className={`h-5 w-5 border cursor-pointer ${
                              active ? 'scale-110 border-[#f5e3ba] ring-1 ring-[#d4a259]' : 'border-[#2b333b]'
                            }`}
                            style={{ backgroundColor: c.css }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Live Aggregated Stats */}
                <div className="grid grid-cols-2 gap-1.5 border border-[#2a333b] bg-[#13181e] p-2.5 font-mono text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Armor</span>
                    <span className="font-bold tabular-nums text-[#8fc487]">
                      {Math.round(hud.gearStats.totalArmor * 100)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Rad Res</span>
                    <span className="font-bold tabular-nums text-[#96db7b]">
                      {Math.round(hud.gearStats.totalRadProtection * 100)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Warmth</span>
                    <span className="font-bold tabular-nums text-[#e6b868]">
                      +{hud.gearStats.totalCloBonus.toFixed(1)} Clo
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Speed</span>
                    <span className="font-bold tabular-nums text-[#d6e0e8]">
                      {Math.round(hud.gearStats.speedMult * 100)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Stealth</span>
                    <span className="font-bold tabular-nums text-[#a2c5db]">
                      {Math.round((1 / Math.max(0.5, hud.gearStats.stealthMult)) * 100 - 100) >= 0
                        ? `+${Math.round((1 - hud.gearStats.stealthMult) * 100)}%`
                        : `${Math.round((1 - hud.gearStats.stealthMult) * 100)}%`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8e9aa3]">Pack Cap</span>
                    <span className="font-bold tabular-nums text-[#f0ece3]">
                      {hud.inventoryCapacity} Slots
                    </span>
                  </div>
                </div>

                {/* Watch-Gated Clock Widget */}
                <div className="flex items-center justify-between border border-[#2a333b] bg-[#0e1318] px-2.5 py-2 font-mono text-[10px]">
                  <span className="flex items-center gap-1.5 text-[#d4a259]">
                    <Watch className="h-3.5 w-3.5" />
                    {hud.equipables.watchEquipped ? `DAY ${hud.dayCount} · ${hud.timeOfDayStr}` : 'NO WRISTWATCH'}
                  </span>
                  <span className="text-[9px] uppercase text-[#93a0ab]">
                    {hud.equipables.watchEquipped ? hud.moonPhase.name : 'Find Watch Slot'}
                  </span>
                </div>
              </div>

              {/* COLUMN 3: Backpack Grid + Action Bar + Material Pouch */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-[#262f37] pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#92bd8d]">
                  <span>Backpack Storage ({hud.inventoryUsed}/{hud.inventoryCapacity})</span>
                  <span className="tabular-nums text-[#9aa6b0]">
                    {packMassKg} / {hud.gearStats.carryCapacityKg} kg
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                  {hud.inventorySlots.slice(0, hud.inventoryCapacity).map((slot, idx) => {
                    const isSel = selectedSlotIdx === idx;
                    const isDrop = dragOverInvIdx === idx;
                    const blockTile =
                      slot?.category === 'block' && typeof slot.wytexTileId === 'number'
                        ? tilePreviews[slot.wytexTileId]
                        : undefined;
                    const gearDef = slot?.gearId ? getGearItem(slot.gearId) : null;

                    return (
                      <button
                        key={`inv-${idx}`}
                        type="button"
                        draggable={Boolean(slot)}
                        onDragStart={(e) => {
                          if (!slot) return;
                          e.dataTransfer.setData('application/x-highline-inv', String(idx));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverInvIdx(idx);
                        }}
                        onDragLeave={() => setDragOverInvIdx((cur) => (cur === idx ? null : cur))}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverInvIdx(null);
                          const fromInvRaw = e.dataTransfer.getData('application/x-highline-inv');
                          if (fromInvRaw !== '') {
                            const fromIdx = Number(fromInvRaw);
                            if (Number.isInteger(fromIdx) && fromIdx !== idx) {
                              onMoveInventorySlot(fromIdx, idx);
                              setSelectedSlotIdx(idx);
                            }
                            return;
                          }
                          const fromGear = e.dataTransfer.getData('application/x-highline-gear');
                          if (fromGear) {
                            onUnequipGear(fromGear as EquipmentPaneSlot, idx);
                          }
                        }}
                        onClick={() => setSelectedSlotIdx(idx)}
                        onDoubleClick={() => {
                          if (!slot) return;
                          if (gearDef) onEquipGear(idx);
                          else onUseInventorySlot(idx);
                        }}
                        className={`relative flex h-16 flex-col items-center justify-center border p-1 transition-colors cursor-pointer ${
                          isDrop
                            ? 'border-[#8ed188] bg-[#1e2f1e]'
                            : isSel
                              ? 'border-[#e6b868] bg-[#2a2216]'
                              : slot
                                ? 'border-[#39424b] bg-[#161c22] hover:border-[#8fa0ad]'
                                : 'border-[#232a30] bg-[#0c1014]'
                        }`}
                      >
                        {slot ? (
                          <>
                            {blockTile ? (
                              <img
                                src={blockTile}
                                alt={slot.name}
                                className="h-8 w-8 border border-[#2c343b] object-cover"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            ) : (
                              <img
                                src={getItemIconUrl(slot)}
                                alt={slot.name}
                                className="h-8 w-8 object-contain"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            )}
                            <span className="mt-1 w-full truncate text-center font-mono text-[8px] text-[#d5dce2]">
                              {slot.name}
                            </span>
                            {slot.quantity > 1 && (
                              <span className="absolute right-1 top-0.5 font-mono text-[9px] font-bold text-[#e6b868]">
                                ×{slot.quantity}
                              </span>
                            )}
                            {gearDef && (
                              <span
                                className="absolute left-1 top-0.5 px-1 font-mono text-[7px] font-black uppercase text-[#101417]"
                                style={{ backgroundColor: gearDef.tintColor }}
                              >
                                {gearDef.slot.slice(0, 3)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="font-mono text-[8px] text-[#313a42]">{idx + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Item Action Panel */}
                <div className="border border-[#2f3840] bg-[#0c1014] p-3">
                  {selectedItem && selectedSlotIdx !== null ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-xs font-bold text-[#f2ece0]">
                          {selectedItem.name}
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-[#98a4ad]">
                          {selectedItem.summary}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedItem.gearId) onEquipGear(selectedSlotIdx);
                            else onUseInventorySlot(selectedSlotIdx);
                          }}
                          className="border border-[#d4a259] bg-[#2a2216] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-[#f5dfb0] hover:bg-[#3a2f1e] cursor-pointer"
                        >
                          {selectedItem.gearId ? 'Equip Gear' : 'Use / Equip'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDropInventorySlot(selectedSlotIdx);
                            setSelectedSlotIdx(null);
                          }}
                          className="border border-[#753d38] bg-[#291615] px-2.5 py-1.5 font-mono text-[10px] uppercase text-[#ebb5af] hover:bg-[#3b201e] cursor-pointer"
                        >
                          Drop
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="font-mono text-[10px] text-[#7f8a94]">
                      Drag gear onto armor slots (or double-click) to equip, drag between backpack cells to organize.
                    </p>
                  )}
                </div>

                {/* Material & Forage Pouch */}
                <div className="border border-[#2b333a] bg-[#0e1318] p-2.5">
                  <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#c5b79c]">
                    Material &amp; Forage Pouch
                  </div>
                  <div className="grid grid-cols-3 gap-1 font-mono text-[10px] text-[#bac4cc] sm:grid-cols-5">
                    <span>Wood: {hud.pouch.wood}</span>
                    <span>Lumber: {hud.pouch.lumber}</span>
                    <span>Stone: {hud.pouch.stone}</span>
                    <span>Iron: {hud.pouch.iron}</span>
                    <span>Coal: {hud.pouch.coal}</span>
                    <span>Cloth: {hud.pouch.cloth}</span>
                    <span>Hemp: {hud.pouch.hemp}</span>
                    <span>Yarrow: {hud.pouch.yarrowHerbs}</span>
                    <span>Berries: {hud.pouch.berries}</span>
                    <span>Venison: {hud.pouch.rawVenison}</span>
                    <span>Hide: {hud.pouch.hide}</span>
                    <span>Mushr: {hud.pouch.mushrooms}</span>
                    <span>Lead: {hud.pouch.lead}</span>
                    <span>Brass: {hud.pouch.brass}</span>
                    <span>Feath: {hud.pouch.feathers}</span>
                    <span>Sticks: {hud.pouch.sticks}</span>
                    <span>Thatch: {hud.pouch.thatch}</span>
                    <span>Flint: {hud.pouch.flint}</span>
                    <span>Fat: {hud.pouch.fat}</span>
                    <span>Bone: {hud.pouch.bone}</span>
                    <span>DryWd: {hud.pouch.seasonedWood}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SKILLS TAB */}
          {tab === 'skills' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {SKILL_ORDER.map((id) => {
                const meta = SKILL_META[id];
                const st = hud.skills[id];
                const pct =
                  st.level >= 10 ? 100 : Math.min(100, Math.round((st.xp / Math.max(1, st.nextLevelXp)) * 100));
                return (
                  <div key={id} className="border border-[#2d363e] bg-[#141a20] p-3">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="font-bold text-[#f2ece0]">{meta.label}</span>
                      <span className="font-bold" style={{ color: meta.color }}>
                        LV. {st.level} / 10
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-[#94a0aa]">{meta.description}</p>
                    <div className="mt-2 h-2 w-full overflow-hidden bg-[#0b0e12]">
                      <div
                        className="h-full origin-left transition-transform"
                        style={{ transform: `scaleX(${pct / 100})`, backgroundColor: meta.color }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[9px] text-[#7c8892]">
                      <span>{st.level >= 10 ? 'MASTERED' : `${Math.round(st.xp)} / ${st.nextLevelXp} XP`}</span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* CRAFTING TAB */}
          {tab === 'crafting' && (
            <div className="space-y-2.5">
              <div className="border border-[#38424b] bg-[#141b21] px-3 py-2 font-mono text-[10px] text-[#c7d1d9]">
                Nearby Workstation:{' '}
                <strong className="uppercase text-[#e5b567]">
                  {hud.nearCraftingBench ??
                    'Field Hands Only (Stand near a Carpentry, Gunsmith, Forge, or Cooking Bench for advanced recipes)'}
                </strong>
              </div>
              <div className="flex flex-wrap gap-1">
                {(['all', 'hand', 'carpentry', 'smithing', 'reloading', 'cooking'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCraftFilter(st)}
                    className={`border px-2 py-1 font-mono text-[9px] font-bold uppercase cursor-pointer ${
                      craftFilter === st
                        ? 'border-[#d4a259] bg-[#2a2216] text-[#f5dfb0]'
                        : 'border-[#2f3840] bg-[#10151a] text-[#8d98a1] hover:text-white'
                    }`}
                  >
                    {st === 'all' ? 'All' : st}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {CRAFTING_RECIPES.filter((r) => craftFilter === 'all' || r.station === craftFilter).map((recipe) => {
                  const isCreative = hud.playMode === 'creative';
                  const stationOk =
                    isCreative ||
                    recipe.station === 'hand' ||
                    recipe.station === hud.nearCraftingBench;
                  const canAfford = isCreative || canAffordRecipe(hud.pouch, recipe);
                  const craftable = stationOk && canAfford;
                  return (
                    <div
                      key={recipe.id}
                      className={`flex items-center justify-between gap-3 border p-3 ${
                        craftable
                          ? 'border-[#4a5c46] bg-[#141d15]'
                          : 'border-[#272f36] bg-[#12171c] opacity-85'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#f2ece0]">
                          <span>{recipe.name}</span>
                          <span className="border border-[#3b454e] bg-[#1a2128] px-1.5 py-0.5 text-[9px] uppercase text-[#c7a05d]">
                            {recipe.station}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-[#98a4ad]">{recipe.description}</p>
                        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[9px]">
                          {isCreative ? (
                            <span className="text-[#9ec98d]">Creative Mode — Free Craft</span>
                          ) : (
                            Object.entries(recipe.cost).map(([k, v]) => {
                              const have = hud.pouch[k as ResourceKey] ?? 0;
                              const need = v ?? 0;
                              const ok = have >= need;
                              return (
                                <span key={k} className={ok ? 'text-[#9ec98d]' : 'text-[#d9847c]'}>
                                  {RESOURCE_LABELS[k as ResourceKey] ?? k} {have}/{need}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!craftable}
                        onClick={() => onCraft(recipe.id)}
                        className={`shrink-0 border px-3 py-1.5 font-mono text-[10px] font-bold uppercase ${
                          craftable
                            ? 'border-[#d4a259] bg-[#c78b3e] text-[#111518] hover:bg-[#dba150] cursor-pointer'
                            : 'border-[#333c44] bg-[#181e24] text-[#6d7882] cursor-not-allowed'
                        }`}
                      >
                        {isCreative ? 'Craft Free' : !stationOk ? 'Bench' : canAfford ? 'Craft' : 'Missing'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MEDICAL & BIOMETRICS TAB */}
          {tab === 'medical' && (
            <div className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">BLOOD VOLUME</div>
                  <div className="mt-1 text-base font-bold text-[#e57368]">
                    {Math.round(hud.bio.bloodMl)} mL
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">CORE TEMPERATURE</div>
                  <div className="mt-1 text-base font-bold text-[#89bddb]">
                    {hud.bio.coreTempC.toFixed(1)}°C
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">RADIATION</div>
                  <div className="mt-1 text-base font-bold text-[#86db6c]">
                    {hud.bio.radiationMsv.toFixed(1)} mSv ({Math.round(hud.gearStats.totalRadProtection * 100)}% Shield)
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">CALORIES &amp; H2O</div>
                  <div className="mt-1 text-base font-bold text-[#e6b868]">
                    {Math.round(hud.bio.calories)} kcal · {Math.round(hud.bio.hydration)}%
                  </div>
                </div>
              </div>
              <div className="border border-[#2e373f] bg-[#141a20] p-3">
                <div className="mb-2 text-[10px] font-bold uppercase text-[#c7b89c]">
                  9-Zone Anatomical Condition
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  {Object.entries(hud.bio.zones).map(([k, zn]) => (
                    <div key={k} className="border border-[#283038] bg-[#0e1318] p-2">
                      <div className="uppercase text-[#a4b0ba]">{k}</div>
                      <div className="font-bold text-[#f0ece3]">
                        {Math.round(zn.hp)}/100
                      </div>
                      {zn.bleeding > 0 && <div className="text-[#eb6358]">BLEEDING</div>}
                      {zn.fractured && <div className="text-[#e6a44e]">FRACTURED</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* CREATIVE-ONLY UNIFIED ITEM SEARCH DB (BASE 2K + IRON & ASHFALL) */}
          {tab === 'catalog' && showItemSearch && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#3a444d] bg-[#12181e] px-3 py-2 font-mono text-[10px]">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSearchSource('base')}
                    className={`border px-2.5 py-1 font-bold uppercase cursor-pointer ${
                      searchSource === 'base'
                        ? 'border-[#d4a259] bg-[#2a2316] text-[#f5d28c]'
                        : 'border-[#2f3840] bg-[#0e1318] text-[#98a3ad] hover:text-white'
                    }`}
                  >
                    Base Items ({MASTER_CATALOG.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchSource('ashfall')}
                    className={`border px-2.5 py-1 font-bold uppercase cursor-pointer ${
                      searchSource === 'ashfall'
                        ? 'border-[#d4a259] bg-[#2a2316] text-[#f5d28c]'
                        : 'border-[#2f3840] bg-[#0e1318] text-[#98a3ad] hover:text-white'
                    }`}
                  >
                    Iron &amp; Ashfall Expansion
                  </button>
                </div>
                <span className="text-[9px] text-[#9ec98d]">Creative Singleplayer Only — Click + Give to add directly to Backpack</span>
              </div>

              {searchSource === 'base' ? (
                <>
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder={`Search ${MASTER_CATALOG.length} frontier items, weapons, blocks & consumables...`}
                    className="w-full border border-[#3a444d] bg-[#0c1014] px-3 py-2 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                    {filteredCatalog.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 border border-[#262e36] bg-[#13181e] px-3 py-2 font-mono text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#ede8de]">{item.name}</div>
                          <div className="text-[9px] text-[#85919b]">{item.code} · {item.category} · {item.massKg} kg</div>
                        </div>
                        {onGrantCatalogItem && (
                          <button
                            type="button"
                            onClick={() => onGrantCatalogItem(item.id)}
                            className="shrink-0 border border-[#d4a259] bg-[#2a2316] px-2 py-1 text-[9px] font-bold uppercase text-[#f5d28c] hover:bg-[#3d311c] cursor-pointer"
                          >
                            + Give
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <IronAshfallTab onGrantExpansionItem={onGrantExpansionItem} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
