/**
 * Shared Stepped Multi-Box Vehicle Collision, Climbable Top-Surface Support & Realistic Paint Palettes
 *
 * Allows players to jump/climb smoothly onto pickup hoods, recessed truck beds, sedan trunks,
 * ambulance hoods/roofs, and walk across every vehicle surface accurately.
 */

export interface VehicleBoxPart {
  /** Center offset in prop local space (meters, relative to prop origin at ground level). */
  cx: number;
  cz: number;
  halfX: number;
  halfZ: number;
  bottomY: number;
  topY: number;
}

export interface VehiclePaintVariant {
  id: string;
  bodyHex: number;
  grimeHex: number;
  accentHex?: number;
}

export const VEHICLE_PAINT_VARIANTS: readonly VehiclePaintVariant[] = [
  { id: 'wyoming_red', bodyHex: 0x7e2d24, grimeHex: 0x4f3526 },
  { id: 'forest_green', bodyHex: 0x2f4d36, grimeHex: 0x3b3828 },
  { id: 'dusty_blue', bodyHex: 0x3c5870, grimeHex: 0x44423b },
  { id: 'sandstone_tan', bodyHex: 0x9b8662, grimeHex: 0x5c4c38 },
  { id: 'slate_gray', bodyHex: 0x5a6066, grimeHex: 0x3e3b34 },
  { id: 'weathered_white', bodyHex: 0xc2beb3, grimeHex: 0x6a5e4d },
  { id: 'burnt_orange', bodyHex: 0x964e27, grimeHex: 0x4e3523 },
  { id: 'vintage_mustard', bodyHex: 0x9c8236, grimeHex: 0x554728 },
  { id: 'charcoal', bodyHex: 0x32363a, grimeHex: 0x39342c },
  { id: 'sage_teal', bodyHex: 0x4c6e68, grimeHex: 0x3c3d35 },
];

export function pickVehiclePaintVariant(propId: string): VehiclePaintVariant {
  let h = 2166136261;
  for (let i = 0; i < propId.length; i++) {
    h ^= propId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const idx = (h >>> 0) % VEHICLE_PAINT_VARIANTS.length;
  return VEHICLE_PAINT_VARIANTS[idx];
}

const PICKUP_PARTS: readonly VehicleBoxPart[] = [
  // Recessed truck bed floor (walkable low step!)
  { cx: -1.04, cz: 0, halfX: 0.90, halfZ: 0.86, bottomY: 0, topY: 0.64 },
  // Left & right bed side walls (steppable edges)
  { cx: -1.04, cz: -0.82, halfX: 0.92, halfZ: 0.11, bottomY: 0.60, topY: 1.09 },
  { cx: -1.04, cz: 0.82, halfX: 0.92, halfZ: 0.11, bottomY: 0.60, topY: 1.09 },
  // Tailgate
  { cx: -1.88, cz: 0, halfX: 0.11, halfZ: 0.86, bottomY: 0.56, topY: 1.05 },
  // Cab body + roof
  { cx: 0.38, cz: 0, halfX: 0.60, halfZ: 0.88, bottomY: 0, topY: 1.70 },
  // Engine hood
  { cx: 1.46, cz: 0, halfX: 0.56, halfZ: 0.86, bottomY: 0, topY: 1.07 },
  // Front & rear bumpers
  { cx: 2.02, cz: 0, halfX: 0.12, halfZ: 0.94, bottomY: 0, topY: 0.58 },
  { cx: -2.02, cz: 0, halfX: 0.12, halfZ: 0.94, bottomY: 0, topY: 0.58 },
];

const AMBULANCE_PARTS: readonly VehicleBoxPart[] = [
  // Rear patient box (tall climbable roof from hood/cab!)
  { cx: -0.78, cz: 0, halfX: 1.34, halfZ: 1.00, bottomY: 0, topY: 2.20 },
  // Rear step bumper
  { cx: -2.20, cz: 0, halfX: 0.16, halfZ: 0.99, bottomY: 0, topY: 0.56 },
  // Cab body + roof
  { cx: 0.92, cz: 0, halfX: 0.48, halfZ: 0.88, bottomY: 0, topY: 1.78 },
  // Front engine hood
  { cx: 1.66, cz: 0, halfX: 0.42, halfZ: 0.87, bottomY: 0, topY: 1.26 },
  // Front bumper
  { cx: 2.08, cz: 0, halfX: 0.13, halfZ: 0.94, bottomY: 0, topY: 0.61 },
];

const SEDAN_PARTS: readonly VehicleBoxPart[] = [
  // Lower beltline (trunk + hood level)
  { cx: 0, cz: 0, halfX: 1.92, halfZ: 0.86, bottomY: 0, topY: 0.92 },
  // Cabin greenhouse + roof
  { cx: -0.06, cz: 0, halfX: 0.88, halfZ: 0.78, bottomY: 0.88, topY: 1.44 },
];

export function getVehicleBoxParts(kind: string): readonly VehicleBoxPart[] | null {
  if (kind === 'broken_pickup') return PICKUP_PARTS;
  if (kind === 'broken_ambulance') return AMBULANCE_PARTS;
  if (kind === 'broken_sedan') return SEDAN_PARTS;
  return null;
}

/**
 * Samples the highest walkable vehicle surface directly beneath `(wx, wz)` when feet `py`
 * are at or above `topY - stepTolerance`. Returns `-Infinity` if no vehicle supports this spot.
 */
export function sampleVehicleSupportTopY(
  props: ReadonlyArray<{ kind: string; x: number; y: number; z: number; yaw: number }>,
  wx: number,
  py: number,
  wz: number,
  playerRad = 0.24,
  stepTolerance = 0.62,
): number {
  let bestY = -Infinity;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const parts = getVehicleBoxParts(p.kind);
    if (!parts) continue;
    if (Math.abs(p.x - wx) > 3.2 || Math.abs(p.z - wz) > 3.2) continue;
    if (py < p.y - 0.5 || py > p.y + 3.2) continue;

    const dx = wx - p.x;
    const dz = wz - p.z;
    const c = Math.cos(-p.yaw);
    const s = Math.sin(-p.yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;

    for (let j = 0; j < parts.length; j++) {
      const part = parts[j];
      if (Math.abs(lx - part.cx) <= part.halfX + playerRad && Math.abs(lz - part.cz) <= part.halfZ + playerRad) {
        const surfY = p.y + part.topY;
        if (py >= surfY - stepTolerance && surfY > bestY) {
          bestY = surfY;
        }
      }
    }
  }
  return bestY;
}
