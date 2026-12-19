/**
 * Dynamic Station-Based Crafting & Field Resource Inventory
 *
 * Supports 4 specialized physical workstations placed in the world (or buildable):
 * - Carpentry Bench (doors, timber walls, glass panes, crates, workbenches)
 * - Smithing Forge (iron bunker doors, corrugated steel, brass/lead ingots, glass smelting)
 * - Reloading Bench (hand-loaded .30-06, .300 BLK subsonic, 12ga buckshot shells)
 * - Cooking & Herbal Bench (roasted venison, roast fowl, chokecherry pemmican, yarrow bandages)
 * Plus pocket Field Crafting ('hand') available anywhere.
 */

import { BLOCK_IDS, MeleeWeaponId } from './catalog';
import { ArmorTierId, BackpackTierId, HandheldLightId } from './progression';

export type WorkstationKind = 'hand' | 'carpentry' | 'smithing' | 'reloading' | 'cooking';

export interface ResourcePouch {
  wood: number;
  lumber: number;
  stone: number;
  iron: number;
  coal: number;
  lead: number;
  brass: number;
  glassPanes: number;
  berries: number;
  rawVenison: number;
  rawPoultry: number;
  cookedMeat: number;
  yarrowHerbs: number;
  hemp: number;
  mushrooms: number;
  hide: number;
  feathers: number;
  cloth: number;
  sticks: number;
  thatch: number;
  flint: number;
  fat: number;
  bone: number;
  seasonedWood: number;
}

export type ResourceKey = keyof ResourcePouch;

export interface CraftingRecipe {
  id: string;
  name: string;
  station: WorkstationKind;
  description: string;
  cost: Partial<Record<ResourceKey, number>>;
  output:
    | { kind: 'resource'; resource: ResourceKey; amount: number }
    | { kind: 'ammo'; ammoKey: 'rifle3006' | 'carbine300blk' | 'shotgun12ga' | 'pistol9mm' | 'rimfire22' | 'arrows'; amount: number }
    | { kind: 'block'; blockId: number; amount: number }
    | { kind: 'heal'; hp: number; calories: number; hydration: number; warmthC: number }
    | { kind: 'tool'; meleeId: MeleeWeaponId }
    | { kind: 'weapon'; weaponCode: string }
    | { kind: 'armor'; armorTier: ArmorTierId }
    | { kind: 'gear'; gearId: string }
    | { kind: 'backpack'; backpackTier: BackpackTierId }
    | { kind: 'light'; lightId: HandheldLightId }
    | { kind: 'medical_item'; effectKind: 'cbd_oil' | 'rolled_joint' | 'painkillers' | 'bandage' | 'splint' | 'ki_tablet' | 'water_bottle' | 'cooked_meat' | 'ration'; amount: number };
}

export const WORKSTATION_LABELS: Record<WorkstationKind, string> = {
  hand: 'Field Pocket Craft',
  carpentry: 'Carpentry Workbench',
  smithing: 'Smithing Forge',
  reloading: 'Ammo Reloading Bench',
  cooking: 'Cooking & Herbal Bench',
};

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  wood: 'Timber Logs',
  lumber: 'Milled Lumber',
  stone: 'Stone',
  iron: 'Iron Scrap',
  coal: 'Coal',
  lead: 'Lead',
  brass: 'Brass',
  glassPanes: 'Glass Pane',
  berries: 'Huckleberries',
  rawVenison: 'Raw Venison',
  rawPoultry: 'Raw Fowl',
  cookedMeat: 'Cooked Rations',
  yarrowHerbs: 'Yarrow Herb',
  hemp: 'Wild Hemp',
  mushrooms: 'Meadow Caps',
  hide: 'Animal Hide',
  feathers: 'Feathers',
  cloth: 'Woven Cloth',
  sticks: 'Green Sticks',
  thatch: 'Thatch / Fiber',
  flint: 'Sharp Flint',
  fat: 'Animal Fat',
  bone: 'Bone',
  seasonedWood: 'Seasoned Wood',
};

export function createStartingPouch(): ResourcePouch {
  return {
    wood: 10,
    lumber: 4,
    stone: 6,
    iron: 4,
    coal: 4,
    lead: 4,
    brass: 6,
    glassPanes: 2,
    berries: 3,
    rawVenison: 0,
    rawPoultry: 0,
    cookedMeat: 1,
    yarrowHerbs: 2,
    hemp: 2,
    mushrooms: 0,
    hide: 1,
    feathers: 2,
    cloth: 3,
    sticks: 6,
    thatch: 4,
    flint: 2,
    fat: 0,
    bone: 0,
    seasonedWood: 2,
  };
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Pocket field crafts
  {
    id: 'hand_yarrow_wrap',
    name: 'Yarrow Field Bandage',
    station: 'hand',
    description: 'Crush wild highland yarrow into cloth to stem bleeding and restore +24 HP.',
    cost: { yarrowHerbs: 1, cloth: 1 },
    output: { kind: 'heal', hp: 24, calories: 20, hydration: 0, warmthC: 0.2 },
  },
  {
    id: 'hand_hemp_cloth',
    name: 'Weave Hemp Cloth (×3)',
    station: 'hand',
    description: 'Ret and twist wild frontier hemp fibers into rugged cloth.',
    cost: { hemp: 2 },
    output: { kind: 'resource', resource: 'cloth', amount: 3 },
  },
  {
    id: 'hand_rolled_joint',
    name: 'Roll Frontier Hemp Joint (×2)',
    station: 'hand',
    description: 'Calms nerves, lowers heart rate, and cuts weapon sway during long hunts.',
    cost: { hemp: 2, cloth: 1 },
    output: { kind: 'medical_item', effectKind: 'rolled_joint', amount: 2 },
  },
  {
    id: 'hand_torch',
    name: 'Pitch Pine Hand Torch',
    station: 'hand',
    description: 'Equip for [L] walk-around firelight & warmth; also ignites dry crops.',
    cost: { sticks: 2, wood: 1, cloth: 1, coal: 1 },
    output: { kind: 'light', lightId: 'hand_torch' },
  },
  {
    id: 'hand_berry_snack',
    name: 'Eat Fresh Huckleberries',
    station: 'hand',
    description: 'Tart native berries harvested from highland shrubs (+14% hydration, +140 kcal).',
    cost: { berries: 2 },
    output: { kind: 'heal', hp: 6, calories: 140, hydration: 14, warmthC: 0.1 },
  },
  {
    id: 'hand_carpentry_bench',
    name: 'Build Carpentry Workbench',
    station: 'hand',
    description: 'Equip a placeable Carpentry Bench for doors, stairs, ladders, and hemp gear.',
    cost: { wood: 6, iron: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.CARPENTRY_BENCH, amount: 1 },
  },
  {
    id: 'hand_cooking_bench',
    name: 'Build Cooking & Herbal Bench',
    station: 'hand',
    description: 'Equip a placeable cook-table for venison, CBD tinctures, and herbal salves.',
    cost: { wood: 4, stone: 4 },
    output: { kind: 'block', blockId: BLOCK_IDS.COOKING_HERBAL_BENCH, amount: 1 },
  },

  // Carpentry Bench
  {
    id: 'carp_wood_ladder',
    name: 'Pine Climbing Ladder (×4)',
    station: 'carpentry',
    description: 'Vertical climbable ladder rungs for watchtowers, lofts, and mine shafts.',
    cost: { wood: 4, lumber: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.WOOD_LADDER, amount: 4 },
  },
  {
    id: 'carp_pine_stairs',
    name: 'Stepped Pine Stairs (×4)',
    station: 'carpentry',
    description: 'True 3D stepped timber stair blocks for cabins and watchtowers.',
    cost: { lumber: 4, wood: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.PINE_STAIRS, amount: 4 },
  },
  {
    id: 'carp_hemp_tunic',
    name: 'Woven Hemp Field Tunic',
    station: 'carpentry',
    description: 'Sturdy multi-ply hemp coat (+16% armor protection, +0.65 clo warmth).',
    cost: { hemp: 4, cloth: 4 },
    output: { kind: 'armor', armorTier: 'hemp_tunic' },
  },
  {
    id: 'carp_hemp_rucksack',
    name: 'Woven Hemp Rucksack (20 Slots)',
    station: 'carpentry',
    description: 'Hand-stitched hemp backpack expanding inventory capacity to 20 slots.',
    cost: { hemp: 5, hide: 2, cloth: 3 },
    output: { kind: 'backpack', backpackTier: 'hemp_rucksack' },
  },
  {
    id: 'carp_hunting_bow',
    name: 'Craft Compound Hunting Bow',
    station: 'carpentry',
    description: 'Silent backcountry bow with smooth draw tension and zero gunshot noise.',
    cost: { lumber: 4, hemp: 3, iron: 2 },
    output: { kind: 'weapon', weaponCode: 'wpn_hunting_bow' },
  },
  {
    id: 'carp_arrows',
    name: 'Fletch Broadhead Arrows (×8)',
    station: 'carpentry',
    description: 'Steel-tipped pine shafts fletched with frontier bird feathers.',
    cost: { wood: 2, feathers: 2, iron: 1 },
    output: { kind: 'ammo', ammoKey: 'arrows', amount: 8 },
  },
  {
    id: 'carp_handsaw',
    name: 'Carpenter Handsaw',
    station: 'carpentry',
    description: 'Milling saw with push-pull sawing animation that yields extra Milled Lumber.',
    cost: { wood: 2, iron: 3 },
    output: { kind: 'tool', meleeId: 'handsaw' },
  },
  {
    id: 'carp_pine_door',
    name: 'Hinged Pine Door (1×1×4)',
    station: 'carpentry',
    description: 'Complete 4-high functional hinged door ([F] to open/close). Keeps non-heavy infected out.',
    cost: { lumber: 4, wood: 2, iron: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.PINE_DOOR_PANEL, amount: 1 },
  },
  {
    id: 'carp_spike_trap',
    name: 'Timber Spike Trap (×2)',
    station: 'carpentry',
    description: 'Sharpened lodgepole stakes that impale and slow pursuing infected.',
    cost: { wood: 4, iron: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SPIKE_TRAP, amount: 2 },
  },
  {
    id: 'carp_window_clear',
    name: 'Clear Glass Pane Block',
    station: 'carpentry',
    description: 'Transparent 0.5m window pane — lets light through while keeping cold wind out.',
    cost: { wood: 1, glassPanes: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.GLASS_CLEAR, amount: 1 },
  },
  {
    id: 'carp_window_amber',
    name: 'Amber Prairie Stained Glass',
    station: 'carpentry',
    description: 'Warm amber translucent glass block for cabins and watch towers.',
    cost: { wood: 1, glassPanes: 2, berries: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.GLASS_AMBER, amount: 1 },
  },
  {
    id: 'carp_reloading_bench',
    name: 'Build Ammo Reloading Bench',
    station: 'carpentry',
    description: 'Placeable reloading press for crafting rifle, carbine, and shotgun ammo.',
    cost: { wood: 6, iron: 3, brass: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.RELOADING_BENCH, amount: 1 },
  },
  {
    id: 'carp_smithing_forge',
    name: 'Build Smithing Forge',
    station: 'carpentry',
    description: 'Placeable stone & brick smithing forge for iron doors, tools, and smelting glass.',
    cost: { stone: 8, iron: 3, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SMITHING_FORGE, amount: 1 },
  },

  // Smithing Forge
  {
    id: 'smith_pickaxe',
    name: 'Forged Miner Pickaxe',
    station: 'smithing',
    description: 'High-speed stone, ore, cinderblock, and concrete mining pickaxe.',
    cost: { wood: 2, iron: 4, coal: 1 },
    output: { kind: 'tool', meleeId: 'pickaxe' },
  },
  {
    id: 'smith_shovel',
    name: 'Forged Trench Shovel',
    station: 'smithing',
    description: 'Fast earth-moving shovel for loam, snow, clay, and river sand.',
    cost: { wood: 2, iron: 3 },
    output: { kind: 'tool', meleeId: 'shovel' },
  },
  {
    id: 'smith_barbed_wire',
    name: 'Barbed Wire Defense Coil (×2)',
    station: 'smithing',
    description: 'Placeable razor fence that shreds and slows zombies & raiders.',
    cost: { iron: 4, wood: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.BARBED_WIRE_TRAP, amount: 2 },
  },
  {
    id: 'smith_hazmat_suit',
    name: 'NBC Lead-Lined Hazmat Suit',
    station: 'smithing',
    description: 'Blocks 94% of Continuity Vault reactor & ghoul radiation.',
    cost: { cloth: 5, lead: 5, glassPanes: 2, iron: 3 },
    output: { kind: 'armor', armorTier: 'hazmat_suit' },
  },
  {
    id: 'smith_hazmat_undersuit',
    name: 'Lead-Lined Hazmat Undersuit',
    station: 'smithing',
    description: 'Sealed rad-liner worn in the Undersuit slot under jackets & armor plates (92% rad protection).',
    cost: { cloth: 4, lead: 4, glassPanes: 1, iron: 2 },
    output: { kind: 'gear', gearId: 'hazmat_undersuit' },
  },
  {
    id: 'smith_iron_door',
    name: 'Reinforced Iron Bunker Door (1×1×4)',
    station: 'smithing',
    description: 'Complete 4-high bolted iron door ([F] toggle) that stops ALL infected archetypes.',
    cost: { iron: 5, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.IRON_DOOR_CLOSED, amount: 1 },
  },
  {
    id: 'smith_smelt_glass',
    name: 'Smelt Clear Glass Panes (×4)',
    station: 'smithing',
    description: 'Fire river sand & stone grit over coal to cast 4 transparent glass panes.',
    cost: { stone: 3, coal: 1 },
    output: { kind: 'resource', resource: 'glassPanes', amount: 4 },
  },
  {
    id: 'smith_forge_block',
    name: 'Build Smithing Forge',
    station: 'smithing',
    description: 'Placeable coal-fired brick smithing forge.',
    cost: { stone: 8, iron: 4, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SMITHING_FORGE, amount: 1 },
  },

  // Ammo Reloading Bench
  {
    id: 'reload_3006',
    name: 'Hand-Load .30-06 / 7.62 (×12)',
    station: 'reloading',
    description: '180gr Spitzer rifle rounds for Model 70, .30-30 Lever, and AKM.',
    cost: { brass: 3, lead: 3, coal: 1 },
    output: { kind: 'ammo', ammoKey: 'rifle3006', amount: 12 },
  },
  {
    id: 'reload_300blk',
    name: 'Hand-Load 5.56 / .300 Carbine (×18)',
    station: 'reloading',
    description: 'Tactical carbine rounds for Guardline 5.56 and suppressed .300 BLK.',
    cost: { brass: 3, lead: 4, coal: 1 },
    output: { kind: 'ammo', ammoKey: 'carbine300blk', amount: 18 },
  },
  {
    id: 'reload_12ga',
    name: 'Load 12ga 00 Buckshot (×10)',
    station: 'reloading',
    description: '8-pellet buckshot shells for 870 Pump, 1897 Trench, and Coach 12ga.',
    cost: { brass: 2, lead: 4, cloth: 1 },
    output: { kind: 'ammo', ammoKey: 'shotgun12ga', amount: 10 },
  },
  {
    id: 'reload_9mm',
    name: 'Press 9mm / .357 Sidearm (×20)',
    station: 'reloading',
    description: 'Clean jacketed rounds for M9 Pistol, MP5 SMG, and .357 Revolver.',
    cost: { brass: 2, lead: 3, coal: 1 },
    output: { kind: 'ammo', ammoKey: 'pistol9mm', amount: 20 },
  },

  // Cooking & Herbal Bench
  {
    id: 'cook_cbd_oil',
    name: 'Distill Hemp CBD Oil (×2)',
    station: 'cooking',
    description: 'Slow-infused hemp tincture for steady healing, calm heart rate & pain relief.',
    cost: { hemp: 3, yarrowHerbs: 1, wood: 1 },
    output: { kind: 'medical_item', effectKind: 'cbd_oil', amount: 2 },
  },
  {
    id: 'cook_painkillers',
    name: 'Frontier Willow & Herb Painkillers (×2)',
    station: 'cooking',
    description: 'Alleviates limb pain and sharpens stamina recovery in tough fights.',
    cost: { yarrowHerbs: 2, berries: 2, wood: 1 },
    output: { kind: 'medical_item', effectKind: 'painkillers', amount: 2 },
  },
  {
    id: 'cook_glowstick',
    name: 'Chem-Light Glowstick (Green)',
    station: 'cooking',
    description: 'Bioluminescent cave & night light carried via [L].',
    cost: { glassPanes: 1, mushrooms: 1, coal: 1 },
    output: { kind: 'light', lightId: 'glowstick_green' },
  },
  {
    id: 'cook_venison',
    name: 'Seared Basin Venison',
    station: 'cooking',
    description: 'Hot skillet-seared elk or deer loin (+38 HP, +650 kcal, +1.2°C warmth).',
    cost: { rawVenison: 1, wood: 1 },
    output: { kind: 'heal', hp: 38, calories: 650, hydration: 4, warmthC: 1.2 },
  },
  {
    id: 'cook_fowl',
    name: 'Roasted Wild Fowl & Feathers',
    station: 'cooking',
    description: 'Spit-roasted hawk, raven, or mallard (+28 HP, +480 kcal, +0.9°C warmth).',
    cost: { rawPoultry: 1, wood: 1 },
    output: { kind: 'heal', hp: 28, calories: 480, hydration: 5, warmthC: 0.9 },
  },
  {
    id: 'cook_pemmican',
    name: 'Huckleberry & Venison Pemmican',
    station: 'cooking',
    description: 'Classic frontier high-energy trail ration (+50 HP, +920 kcal, +18% hydration).',
    cost: { rawVenison: 1, berries: 3 },
    output: { kind: 'heal', hp: 50, calories: 920, hydration: 18, warmthC: 0.8 },
  },
  {
    id: 'cook_herbal_tea',
    name: 'Hot Yarrow & Berry Tonic',
    station: 'cooking',
    description: 'Steaming medicinal alpine brew (+42 HP, +35% hydration, +1.8°C core warmth).',
    cost: { yarrowHerbs: 2, berries: 2, wood: 1 },
    output: { kind: 'heal', hp: 42, calories: 160, hydration: 35, warmthC: 1.8 },
  },

  // === TIER 0 PRIMITIVE, SCAVENGE & SURVIVAL RECIPES ===
  {
    id: 'hand_stone_knife',
    name: 'Knapped Stone Knife',
    station: 'hand',
    description: 'Essential early blade for skinning carcasses, cutting tall grass for thatch, and close defense.',
    cost: { flint: 1, sticks: 1, thatch: 1 },
    output: { kind: 'tool', meleeId: 'stone_knife' },
  },
  {
    id: 'hand_stone_hatchet',
    name: 'Lashed Stone Hatchet',
    station: 'hand',
    description: 'Primitive river-stone axe lashed with plant fiber for felling timber.',
    cost: { stone: 2, sticks: 2, thatch: 2 },
    output: { kind: 'tool', meleeId: 'stone_hatchet' },
  },
  {
    id: 'hand_stone_pickaxe',
    name: 'Lashed Stone Pickaxe',
    station: 'hand',
    description: 'Chipped flint pick lashed to a branch for breaking stone and ore nodes.',
    cost: { flint: 2, sticks: 2, thatch: 2 },
    output: { kind: 'tool', meleeId: 'stone_pickaxe' },
  },
  {
    id: 'hand_wooden_spear',
    name: 'Sharpened Wooden Spear',
    station: 'hand',
    description: 'Fire-hardened pine spear with long reach to keep infected at bay.',
    cost: { sticks: 3, flint: 1, thatch: 1 },
    output: { kind: 'tool', meleeId: 'wooden_spear' },
  },
  {
    id: 'hand_flint_knap',
    name: 'Knap Sharp Flint (×2)',
    station: 'hand',
    description: 'Strike river stone to flake off sharp flint blades and arrow tips.',
    cost: { stone: 2 },
    output: { kind: 'resource', resource: 'flint', amount: 2 },
  },
  {
    id: 'hand_dry_sticks',
    name: 'Season Green Sticks (×3)',
    station: 'hand',
    description: 'Bundle and dry green sticks near shelter or fire for longer-burning Seasoned Wood.',
    cost: { sticks: 3 },
    output: { kind: 'resource', resource: 'seasonedWood', amount: 3 },
  },
  {
    id: 'hand_throwing_rock',
    name: 'Lure Pebble / Throwing Rock (×4)',
    station: 'hand',
    description: 'Smooth stones used to distract patrols and test tripwire lanes.',
    cost: { stone: 1 },
    output: { kind: 'ammo', ammoKey: 'arrows', amount: 4 },
  },
  {
    id: 'hand_tripwire_alarm',
    name: 'Tin Can Tripwire Alarm (×2)',
    station: 'hand',
    description: 'Improvised fiber trip-line strung with cans to rattle when zombies or raiders cross.',
    cost: { sticks: 2, thatch: 2, iron: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.BARBED_WIRE_TRAP, amount: 2 },
  },
  {
    id: 'hand_trail_cairn',
    name: 'Roadside Trail Cairn (×2)',
    station: 'hand',
    description: 'Stacked stone navigation marker for fog and deep forest routes.',
    cost: { stone: 4 },
    output: { kind: 'block', blockId: BLOCK_IDS.COBBLESTONE_WALL, amount: 2 },
  },
  {
    id: 'cook_boil_water',
    name: 'Boil Clean Water Canteen',
    station: 'cooking',
    description: 'Purifies snowmelt over coals (+42% hydration) and eliminates waterborne risk.',
    cost: { wood: 1, berries: 1 },
    output: { kind: 'medical_item', effectKind: 'water_bottle', amount: 1 },
  },
  {
    id: 'cook_sterile_bandage',
    name: 'Boil & Sterilize Bandage (×2)',
    station: 'cooking',
    description: 'Boil cloth rags in clean water to craft infection-safe sterile bandages.',
    cost: { cloth: 2, wood: 1 },
    output: { kind: 'medical_item', effectKind: 'bandage', amount: 2 },
  },
  {
    id: 'cook_bone_broth',
    name: 'Simmered Bone Broth Stew',
    station: 'cooking',
    description: 'Slow-cooked bone & fat frontier broth (+44 HP, +720 kcal, +28% hydration, +1.8°C warmth).',
    cost: { bone: 2, fat: 1, wood: 1 },
    output: { kind: 'heal', hp: 44, calories: 720, hydration: 28, warmthC: 1.8 },
  },
  {
    id: 'cook_smoked_jerky',
    name: 'Smoked Trail Jerky (×3)',
    station: 'cooking',
    description: 'Dry-cured venison & fat rations that pack cleanly for long expeditions.',
    cost: { rawVenison: 1, seasonedWood: 1 },
    output: { kind: 'medical_item', effectKind: 'cooked_meat', amount: 3 },
  },
  {
    id: 'carp_window_slats',
    name: 'Window Barricade Slats (×4)',
    station: 'carpentry',
    description: 'Horizontal timber defense slats leaving firing slits over windows.',
    cost: { lumber: 2, sticks: 3 },
    output: { kind: 'block', blockId: BLOCK_IDS.BOARDED_WINDOW, amount: 4 },
  },
  {
    id: 'carp_punji_trap',
    name: 'Sharpened Punji Stake Trap (×4)',
    station: 'carpentry',
    description: 'Hardened stakes driven upright to cripple sprinters into crawlers.',
    cost: { seasonedWood: 2, sticks: 4, thatch: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SPIKE_TRAP, amount: 4 },
  },
  {
    id: 'smith_rain_runoff',
    name: 'Sloped Tin Rain Runoff (×4)',
    station: 'smithing',
    description: 'Angled sheet-metal rain guttering for passive base water collection.',
    cost: { iron: 3, lumber: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.CHAINLINK_FENCE, amount: 4 },
  },

  // === EXPANDED STICK, STONE, TOOL & ARCHITECTURAL RECIPES ===
  {
    id: 'hand_split_sticks',
    name: 'Whittle Timber into Sticks (×4)',
    station: 'hand',
    description: 'Split a timber log into 4 sturdy crafting sticks for torches, fences, arrows, and tools.',
    cost: { wood: 1 },
    output: { kind: 'resource', resource: 'sticks', amount: 4 },
  },
  {
    id: 'hand_campfire',
    name: 'Stone-Ring Campfire',
    station: 'hand',
    description: 'Placeable campfire hearth for cooking warmth and night visibility.',
    cost: { sticks: 3, stone: 4, wood: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.CAMPFIRE_HEARTH, amount: 1 },
  },
  {
    id: 'hand_shovel',
    name: 'Trench Spade Shovel',
    station: 'hand',
    description: 'Craft a sturdy terraforming shovel — RMB reshapes dirt, sand, gravel & snow.',
    cost: { sticks: 2, iron: 2 },
    output: { kind: 'tool', meleeId: 'shovel' },
  },
  {
    id: 'hand_hatchet_sticks',
    name: 'Camp Hatchet (Field Lash)',
    station: 'hand',
    description: 'Quick-lashed timber hatchet for felling pines and gathering branches.',
    cost: { sticks: 2, stone: 2, cloth: 1 },
    output: { kind: 'tool', meleeId: 'hatchet' },
  },
  {
    id: 'hand_splint',
    name: 'Field Limb Splint (×2)',
    station: 'hand',
    description: 'Brace fractures using lashed timber sticks and woven cloth.',
    cost: { sticks: 2, cloth: 2 },
    output: { kind: 'medical_item', effectKind: 'splint', amount: 2 },
  },
  {
    id: 'hand_torch_posts',
    name: 'Perimeter Torch Posts (×4)',
    station: 'hand',
    description: 'Standing pine torches to mark cave tunnels and camp boundaries.',
    cost: { sticks: 4, coal: 2, cloth: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.TORCH_POST, amount: 4 },
  },
  {
    id: 'hand_arrows_quick',
    name: 'Fletch Flint Broadheads (×8)',
    station: 'hand',
    description: 'Tie stone chips and feathers onto straight branch sticks.',
    cost: { sticks: 4, stone: 2, feathers: 2 },
    output: { kind: 'ammo', ammoKey: 'arrows', amount: 8 },
  },
  {
    id: 'hand_picket_fence',
    name: 'White Picket Fence (×6)',
    station: 'hand',
    description: 'Crisp frontier yard fencing built from split sticks and lumber.',
    cost: { sticks: 4, lumber: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.WHITE_PICKET_FENCE, amount: 6 },
  },
  {
    id: 'hand_split_rail',
    name: 'Split-Rail Ranch Fence (×6)',
    station: 'hand',
    description: 'Low vaultable boundary rails for camps and pasture pens.',
    cost: { sticks: 4, wood: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SPLIT_RAIL_FENCE, amount: 6 },
  },
  {
    id: 'carp_cedar_roof_stairs',
    name: 'Slanted Cedar Roof Stairs (×6)',
    station: 'carpentry',
    description: 'Directional cedar shingle slope blocks for pitched cabin roofs.',
    cost: { lumber: 4, wood: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.CEDAR_ROOF_STAIRS, amount: 6 },
  },
  {
    id: 'carp_slate_roof_stairs',
    name: 'Slanted Slate Roof Stairs (×6)',
    station: 'carpentry',
    description: 'Snow-shedding dark slate roof stairs for masonry homes.',
    cost: { stone: 4, lumber: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SLATE_ROOF_STAIRS, amount: 6 },
  },
  {
    id: 'carp_shiplap_wall',
    name: 'Weathered Shiplap Siding (×8)',
    station: 'carpentry',
    description: 'Horizontal frontier clapboard wall panels.',
    cost: { lumber: 4, sticks: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.WEATHERED_SHIPLAP, amount: 8 },
  },
  {
    id: 'carp_barn_siding',
    name: 'Red Barn Siding (×8)',
    station: 'carpentry',
    description: 'Iron-oxide painted timber barn planks.',
    cost: { lumber: 4, wood: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.BARN_WOOD_WALL, amount: 8 },
  },
  {
    id: 'carp_bookshelf',
    name: 'Frontier Bookshelf Cabinet (×2)',
    station: 'carpentry',
    description: 'Timber shelving cabinet for homestead interiors.',
    cost: { lumber: 4, sticks: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.BOOKSHELF_CABINET, amount: 2 },
  },
  {
    id: 'carp_store_counter',
    name: 'Trading Post Counter (×4)',
    station: 'carpentry',
    description: 'Finished oak counter slabs for frontier outposts.',
    cost: { lumber: 4, wood: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.STORE_COUNTER, amount: 4 },
  },
  {
    id: 'carp_boarded_window',
    name: 'Boarded Defense Window (×4)',
    station: 'carpentry',
    description: 'Nailed plank barricades over window apertures.',
    cost: { lumber: 3, sticks: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.BOARDED_WINDOW, amount: 4 },
  },
  {
    id: 'carp_wood_trapdoor',
    name: 'Timber Hatch Trapdoor (×4)',
    station: 'carpentry',
    description: 'Enough hatches to frame a full 2×2 cellar entrance.',
    cost: { lumber: 4, iron: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.WOOD_TRAPDOOR_CLOSED, amount: 4 },
  },
  {
    id: 'carp_pine_door_bundle',
    name: 'Double Hinged Pine Door Bundle (×2)',
    station: 'carpentry',
    description: 'Pair of complete 1×1×4 hinged pine doors that swing open with [F].',
    cost: { lumber: 6, iron: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.PINE_DOOR_PANEL, amount: 2 },
  },
  {
    id: 'carp_timber_post',
    name: 'Timber Load Post (×8)',
    station: 'carpentry',
    description: 'Heavy structural upright posts preventing roof collapse.',
    cost: { wood: 4, sticks: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.PINE_TIMBER_POST, amount: 8 },
  },
  {
    id: 'carp_supply_crate',
    name: 'Reinforced Supply Crate (×2)',
    station: 'carpentry',
    description: 'Durable wooden storage crates for base gear.',
    cost: { lumber: 4, iron: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.MILITARY_SUPPLY_CRATE, amount: 2 },
  },
  {
    id: 'carp_stake_bundle',
    name: 'Sharpened Stake Trap Bundle (×4)',
    station: 'carpentry',
    description: 'Defensive wooden punji stakes that shred charging infected.',
    cost: { sticks: 6, wood: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.SPIKE_TRAP, amount: 4 },
  },
  {
    id: 'carp_mine_cribbing',
    name: 'Mine Tunnel Cribbing (×6)',
    station: 'carpentry',
    description: 'Heavy braced timbers built for deep cave shoring.',
    cost: { wood: 4, lumber: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.MINE_CRIBBING_TIMBER, amount: 6 },
  },
  {
    id: 'smith_vault_steel',
    name: 'Vault Steel Plating (×6)',
    station: 'smithing',
    description: 'Armored subterranean bulkhead plating resistant to blasts.',
    cost: { iron: 5, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.VAULT_STEEL_WALL, amount: 6 },
  },
  {
    id: 'smith_vault_trapdoor',
    name: 'Armored 2×2 Vault Hatch (×4)',
    station: 'smithing',
    description: 'Heavy steel hatch set for a full 2×2 underground bunker shaft.',
    cost: { iron: 6, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, amount: 4 },
  },
  {
    id: 'smith_blast_door',
    name: 'Vault Blast Door Leaf (×2)',
    station: 'smithing',
    description: 'Symmetrical heavy vault door leaves for bunker corridors.',
    cost: { iron: 8, lead: 2, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED, amount: 2 },
  },
  {
    id: 'smith_metal_ladder',
    name: 'Steel Bunker Ladder (×6)',
    station: 'smithing',
    description: 'Flush wall-mounted steel rungs for vertical vault shafts.',
    cost: { iron: 4, coal: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.METAL_LADDER, amount: 6 },
  },
  {
    id: 'smith_barbed_wire_bulk',
    name: 'Barbed Perimeter Wire Roll (×6)',
    station: 'smithing',
    description: 'Tangled iron coils that bleed and slow raiders & infected.',
    cost: { iron: 4, sticks: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.BARBED_WIRE_TRAP, amount: 6 },
  },
  {
    id: 'smith_cinderblock',
    name: 'Masonry Cinderblocks (×8)',
    station: 'smithing',
    description: 'Fireproof concrete-ash masonry blocks for sturdy walls.',
    cost: { stone: 4, coal: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.CINDERBLOCK_WALL, amount: 8 },
  },
  {
    id: 'smith_cobble_wall',
    name: 'Dressed Cobblestone (×8)',
    station: 'smithing',
    description: 'Heavy fitted foundation stone for hills and retaining aprons.',
    cost: { stone: 6 },
    output: { kind: 'block', blockId: BLOCK_IDS.COBBLESTONE_WALL, amount: 8 },
  },
  {
    id: 'smith_cobble_stairs',
    name: 'Cobblestone Steps (×6)',
    station: 'smithing',
    description: 'Low-lip exterior foundation steps leading cleanly to cabin doors.',
    cost: { stone: 4 },
    output: { kind: 'block', blockId: BLOCK_IDS.COBBLESTONE_STAIRS, amount: 6 },
  },
  {
    id: 'smith_concrete_stairs',
    name: 'Concrete Entry Steps (×6)',
    station: 'smithing',
    description: 'Poured concrete porch stair transitions.',
    cost: { stone: 4, coal: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.CONCRETE_STAIRS, amount: 6 },
  },
  {
    id: 'smith_fluorescent',
    name: 'Bunker Ceiling Light (×2)',
    station: 'smithing',
    description: 'Battery-backed cool fluorescent fixture for underground rooms.',
    cost: { glassPanes: 2, iron: 2, coal: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, amount: 2 },
  },
  {
    id: 'smith_lead_shield',
    name: 'Lead Radiation Block (×4)',
    station: 'smithing',
    description: 'Dense gamma-attenuating shielding for reactor zones.',
    cost: { lead: 6, iron: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.LEAD_SHIELDING_BLOCK, amount: 4 },
  },
  {
    id: 'smith_brick_wall',
    name: 'Kiln-Fired Brick Wall (×8)',
    station: 'smithing',
    description: 'Weathered red brick masonry for town buildings.',
    cost: { stone: 5, coal: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.TOWN_BRICK_WALL, amount: 8 },
  },
  {
    id: 'smith_brick_stairs',
    name: 'Kiln Brick Steps (×6)',
    station: 'smithing',
    description: 'Matching brick porch steps.',
    cost: { stone: 4, coal: 1 },
    output: { kind: 'block', blockId: BLOCK_IDS.BRICK_STAIRS, amount: 6 },
  },
  {
    id: 'smith_reinf_concrete',
    name: 'Rebar Concrete Wall (×8)',
    station: 'smithing',
    description: 'Steel-reinforced concrete bunker footings and retaining slabs.',
    cost: { stone: 6, iron: 2 },
    output: { kind: 'block', blockId: BLOCK_IDS.REINFORCED_CONCRETE, amount: 8 },
  },
  {
    id: 'smith_chainlink',
    name: 'Chainlink Perimeter Fence (×6)',
    station: 'smithing',
    description: 'See-through steel fence allowing gunfire while blocking walkers.',
    cost: { iron: 4 },
    output: { kind: 'block', blockId: BLOCK_IDS.CHAINLINK_FENCE, amount: 6 },
  },
  {
    id: 'reload_22lr',
    name: 'Press .22 LR Rimfire (×24)',
    station: 'reloading',
    description: 'Quiet small-game rimfire rounds for Trail Carbine & Kit Revolver.',
    cost: { brass: 1, lead: 2, coal: 1 },
    output: { kind: 'ammo', ammoKey: 'rimfire22', amount: 24 },
  },
  {
    id: 'cook_mushroom_stew',
    name: 'Roasted Cap & Venison Broth',
    station: 'cooking',
    description: 'Hearty cave-forager meal restoring HP, warmth & focus.',
    cost: { mushrooms: 1, rawVenison: 1, wood: 1 },
    output: { kind: 'heal', hp: 46, calories: 580, hydration: 22, warmthC: 1.5 },
  },
  {
    id: 'cook_ki_tablet',
    name: 'Lead-Ash Rad Neutralizer (×2)',
    station: 'cooking',
    description: 'Herbal mineral tablets reducing absorbed radiation dose.',
    cost: { yarrowHerbs: 2, coal: 2, berries: 1 },
    output: { kind: 'medical_item', effectKind: 'ki_tablet', amount: 2 },
  },
];

export function canAffordRecipe(pouch: ResourcePouch, recipe: CraftingRecipe): boolean {
  for (const [k, qty] of Object.entries(recipe.cost)) {
    if ((pouch[k as ResourceKey] ?? 0) < (qty ?? 0)) return false;
  }
  return true;
}

export function deductRecipeCost(pouch: ResourcePouch, recipe: CraftingRecipe): boolean {
  if (!canAffordRecipe(pouch, recipe)) return false;
  for (const [k, qty] of Object.entries(recipe.cost)) {
    pouch[k as ResourceKey] -= qty ?? 0;
  }
  return true;
}
