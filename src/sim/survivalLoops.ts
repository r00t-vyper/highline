/**
 * Highline Basin — "Iron & Ashfall" Phase D:
 * Tier 0–5 Crafting/Dismantling Web, Modular Tools, Sharpening, Spoilage & Medical Loops
 *
 * Pure additive simulation module referencing `EXPANSION_ITEM_REGISTRY` and
 * `EXPANSION_BLOCK_REGISTRY` with zero dead-end recipes and strict type safety.
 */

import {
  computeDismantleYield,
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  FreshnessState,
  ModularToolBuild,
} from './ironAshfallRegistry';

export type ExpansionStationTier =
  | 'pocket_t0'
  | 'hearth_t1'
  | 'carpentry_t2'
  | 'forge_t3'
  | 'reloading_t4'
  | 'chemistry_t5';

export const EXPANSION_STATION_LABELS: Record<ExpansionStationTier, string> = {
  pocket_t0: 'Tier 0 · Field Pocket',
  hearth_t1: 'Tier 1 · Hearth / Stove / Rack',
  carpentry_t2: 'Tier 2 · Woodworking Bench',
  forge_t3: 'Tier 3 · Stone Forge & Anvil',
  reloading_t4: 'Tier 4 · Gunsmith / Reloading Press',
  chemistry_t5: 'Tier 5 · Chemistry / Distillation',
};

export interface ExpansionRecipeInput {
  itemId: string;
  count: number;
}

export interface ExpansionCraftingRecipe {
  id: string;
  name: string;
  station: ExpansionStationTier;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  inputs: readonly ExpansionRecipeInput[];
  outputKind: 'item' | 'block';
  outputId: string;
  outputCount: number;
  craftTimeSec: number;
  noiseDb: number;
  description: string;
}

const r = (
  id: string,
  name: string,
  station: ExpansionStationTier,
  tier: 0 | 1 | 2 | 3 | 4 | 5,
  inputs: readonly ExpansionRecipeInput[],
  outputKind: 'item' | 'block',
  outputId: string,
  outputCount: number,
  craftTimeSec: number,
  noiseDb: number,
  description: string,
): ExpansionCraftingRecipe => ({
  id,
  name,
  station,
  tier,
  inputs,
  outputKind,
  outputId,
  outputCount,
  craftTimeSec,
  noiseDb,
  description,
});

export const EXPANSION_CRAFTING_RECIPES: readonly ExpansionCraftingRecipe[] = [
  // === TIER 0: POCKET / NO STATION ===
  r('t0_rope', 'Twist Rope / Cordage', 'pocket_t0', 0, [{ itemId: 'item_thatch_fiber', count: 3 }], 'item', 'item_rope_cordage', 1, 2.0, 12, 'Braid dried grass or cattail fibers into strong lashing cordage.'),
  r('t0_bow_drill', 'Bow Drill', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 2 }, { itemId: 'item_rope_cordage', count: 1 }], 'item', 'item_bow_drill', 1, 3.0, 18, 'Friction firestarter crafted from sticks and cordage.'),
  r('t0_bone_shiv', 'Carve Bone Shiv', 'pocket_t0', 0, [{ itemId: 'item_bone', count: 1 }, { itemId: 'item_river_stone', count: 1 }], 'item', 'item_bone_shiv', 1, 3.5, 22, 'Grind carcass bone into an emergency skinning and thrust blade.'),
  r('t0_heavy_club', 'Shape Heavy Club', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 2 }, { itemId: 'item_rope_cordage', count: 1 }], 'item', 'item_heavy_club', 1, 2.5, 20, 'Bind a knotted hardwood bludgeon for early stagger.'),
  r('t0_bottle_shank', 'Broken Bottle Shank', 'pocket_t0', 0, [{ itemId: 'item_empty_glass_bottle', count: 1 }, { itemId: 'item_duct_tape', count: 1 }], 'item', 'item_broken_bottle_shank', 1, 1.5, 28, 'Wrap jagged glass with tape for a fragile bleed shank.'),
  r('t0_splint', 'Field Splint', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 2 }, { itemId: 'item_rope_cordage', count: 1 }], 'item', 'item_splint', 1, 2.0, 14, 'Brace fractured legs to restore safe walking speed.'),
  r('t0_wattle_daub', 'Wattle-and-Daub Wall', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 2 }, { itemId: 'item_thatch_fiber', count: 3 }], 'block', 'blk_wattle_daub', 1, 3.0, 24, 'Fast mud-daubed woven wall segment.'),
  r('t0_lattice_frame', 'Wood Lattice Frame', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 3 }], 'block', 'blk_wood_lattice_frame', 2, 2.0, 22, 'Climbable scaffolding upgradable in place to solid walls.'),
  r('t0_punji_trap', 'Punji Spike Block', 'pocket_t0', 0, [{ itemId: 'item_green_stick', count: 4 }], 'block', 'blk_punji_spikes', 1, 3.0, 26, 'Sharp stakes that bleed and cripple sprinters into crawlers.'),
  r('t0_tripwire_can', 'Tin Can Tripwire Alarm', 'pocket_t0', 0, [{ itemId: 'item_empty_tin_can', count: 2 }, { itemId: 'item_rope_cordage', count: 1 }], 'block', 'blk_tin_can_tripwire', 1, 2.5, 24, 'Loud doorway warning alarm (82 dB).'),
  r('t0_trail_cairn', 'Roadside Trail Cairn', 'pocket_t0', 0, [{ itemId: 'item_river_stone', count: 4 }], 'block', 'blk_trail_cairn', 1, 2.5, 30, 'Stacked stone marker guiding returns through fog or ashfall.'),
  r('t0_glass_sill', 'Broken Glass Sill', 'pocket_t0', 0, [{ itemId: 'item_empty_glass_bottle', count: 2 }], 'block', 'blk_broken_glass_sill', 1, 2.0, 42, 'Crunchy window defense cutting climbers.'),
  r('t0_padded_rawhide', 'Padded Rawhide Vest', 'pocket_t0', 0, [{ itemId: 'item_rawhide', count: 2 }, { itemId: 'item_rope_cordage', count: 2 }], 'item', 'item_padded_rawhide_vest', 1, 4.0, 18, 'Class 1 cured-hide torso protection.'),
  r('t0_whetstone', 'Dress Limestone Whetstone', 'pocket_t0', 0, [{ itemId: 'item_limestone_shard', count: 2 }], 'item', 'item_limestone_whetstone', 1, 3.0, 32, 'Restores blade sharpness and cuts melee stamina cost.'),

  // === TIER 1: HEARTH / WOOD-FIRED STOVE / SMOKING RACK ===
  r('t1_seared_deer', 'Sear Venison Cut', 'hearth_t1', 1, [{ itemId: 'item_raw_deer_cut', count: 1 }], 'item', 'item_seared_deer_cut', 1, 4.0, 14, 'Cook raw venison over coals for safe calories and warmth.'),
  r('t1_bone_broth', 'Simmer Bone Broth', 'hearth_t1', 1, [{ itemId: 'item_bone', count: 2 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_bone_broth', 1, 6.0, 12, 'Warm marrow cup restoring hydration and vitality.'),
  r('t1_frontier_stew', 'Hearty Frontier Stew', 'hearth_t1', 1, [{ itemId: 'item_seared_deer_cut', count: 1 }, { itemId: 'item_dried_berries_roots', count: 1 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_frontier_stew', 1, 7.0, 14, 'Rich cold-weather ration boosting warmth and stamina recovery.'),
  r('t1_boiled_water', 'Boil Safe Water', 'hearth_t1', 1, [{ itemId: 'item_empty_glass_bottle', count: 1 }], 'item', 'item_boiled_water', 1, 3.5, 10, 'Purifies rain or creek water safely.'),
  r('t1_sterile_bandage', 'Sterilize Bandage', 'hearth_t1', 1, [{ itemId: 'item_dirty_rags', count: 1 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_sterile_bandage', 1, 3.5, 8, 'Boils dirty rags into a safe bleeding dressing.'),
  r('t1_smoked_jerky', 'Smoke Trail Jerky', 'hearth_t1', 1, [{ itemId: 'item_raw_deer_cut', count: 1 }, { itemId: 'item_charcoal', count: 1 }], 'item', 'item_smoked_jerky', 2, 8.0, 10, 'Long-shelf travel strips resisting spoilage.'),
  r('t1_salted_meat', 'Cure Salted Meat', 'hearth_t1', 1, [{ itemId: 'item_raw_deer_cut', count: 1 }, { itemId: 'item_rock_salt', count: 2 }], 'item', 'item_salted_meat', 2, 5.0, 10, 'Alkali-brined meat with massive storage lifespan.'),
  r('t1_cattail_bread', 'Bake Cattail Flatbread', 'hearth_t1', 1, [{ itemId: 'item_thatch_fiber', count: 2 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_cattail_flatbread', 2, 5.0, 12, 'Dense hearth-baked marsh root cake.'),
  r('t1_herbal_tea', 'Brew Herbal Pain Tea', 'hearth_t1', 1, [{ itemId: 'item_dried_berries_roots', count: 1 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_herbal_pain_tea', 1, 4.0, 8, 'Mild pain relief and core temperature boost.'),
  r('t1_charcoal', 'Pyrolyze Charcoal', 'hearth_t1', 1, [{ itemId: 'item_seasoned_pine', count: 2 }], 'item', 'item_charcoal', 3, 6.0, 10, 'Slow-burn pine into forging and filter charcoal.'),
  r('t1_pitch_resin', 'Render Pitch Resin', 'hearth_t1', 1, [{ itemId: 'item_pitchwood', count: 2 }], 'item', 'item_pitch_resin', 2, 5.0, 10, 'Extract waterproof adhesive resin from pitchwood.'),
  r('t1_oil_lantern', 'Assemble Oil Lantern', 'hearth_t1', 1, [{ itemId: 'item_empty_tin_can', count: 1 }, { itemId: 'item_empty_glass_bottle', count: 1 }, { itemId: 'item_animal_fat', count: 1 }], 'item', 'item_oil_lantern', 1, 5.0, 22, 'Fat- or fuel-burning lamp radiating slight warmth.'),
  r('t1_wound_salve', 'Simmer Wound Salve', 'hearth_t1', 1, [{ itemId: 'item_animal_fat', count: 1 }, { itemId: 'item_sphagnum_poultice', count: 1 }, { itemId: 'item_charcoal', count: 1 }], 'item', 'item_wound_salve', 1, 5.0, 10, 'Antiseptic balm treating burns, scrapes, and infections.'),
  r('t1_brick_chimney', 'Mortar Brick Chimney Flue', 'hearth_t1', 1, [{ itemId: 'item_river_stone', count: 3 }, { itemId: 'item_limestone_shard', count: 1 }], 'block', 'blk_brick_chimney_flue', 2, 5.0, 36, 'Vents wood-stove smoke cleanly above the roof.'),

  // === TIER 2: WOODWORKING BENCH ===
  r('t2_pine_plank', 'Rough Pine Plank Wall', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_nails', count: 2 }], 'block', 'blk_rough_pine_plank', 2, 4.0, 44, 'Snug milled wall siding for warm enclosures.'),
  r('t2_stud_wall', 'Reinforced Stud Wall', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 3 }, { itemId: 'item_nails', count: 4 }], 'block', 'blk_reinforced_stud_wall', 1, 5.0, 50, 'Cross-braced structural wall.'),
  r('t2_plywood_shutter', 'Plywood Shutter', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 1 }, { itemId: 'item_nails', count: 2 }], 'block', 'blk_plywood_shutter', 2, 3.0, 40, 'Quick board-up window shutter.'),
  r('t2_window_slats', 'Window Barricade Slats', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_nails', count: 2 }], 'block', 'blk_window_barricade_slats', 1, 3.5, 42, '0.5m firing gap blocking climbers.'),
  r('t2_door_brace', 'Diagonal Doorframe Brace', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_nails', count: 4 }], 'block', 'blk_doorframe_brace', 1, 4.0, 46, 'Doubles adjacent 1×1×4 door breach resistance.'),
  r('t2_drying_rack', 'Build Drying / Smoking Rack', 'carpentry_t2', 2, [{ itemId: 'item_green_stick', count: 4 }, { itemId: 'item_rope_cordage', count: 2 }], 'block', 'blk_drying_smoking_rack', 1, 4.5, 34, 'Dries green sticks & smokes raw meat into jerky.'),
  r('t2_salting_cask', 'Build Salting Cask', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 4 }, { itemId: 'item_scrap_steel', count: 1 }], 'block', 'blk_salting_cask', 1, 5.0, 40, 'Cures meat with alkali rock salt.'),
  r('t2_rain_barrel', 'Build Rain Collection Barrel', 'carpentry_t2', 2, [{ itemId: 'item_seasoned_pine', count: 4 }, { itemId: 'item_scrap_steel', count: 1 }], 'block', 'blk_rain_collection_barrel', 1, 5.0, 38, 'Collects rainwater (requires boiling before drinking).'),
  r('t2_nail_bat', 'Nail-Studded Bat', 'carpentry_t2', 2, [{ itemId: 'item_hardwood_billet', count: 1 }, { itemId: 'item_nails', count: 6 }], 'item', 'item_nail_studded_bat', 1, 4.0, 48, 'Heavy bleed/stagger melee weapon.'),
  r('t2_framing_hammer', 'Framing Hammer', 'carpentry_t2', 2, [{ itemId: 'item_iron_ingot', count: 1 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_framing_hammer', 1, 4.5, 42, 'Required tool for smooth structural wall upgrades.'),
  r('t2_leather_satchel', 'Stitch Leather Satchel', 'carpentry_t2', 2, [{ itemId: 'item_tanned_leather', count: 3 }, { itemId: 'item_rope_cordage', count: 2 }], 'item', 'item_leather_satchel', 1, 6.0, 18, 'Weather-resistant courier bag adding +8 slots.'),
  r('t2_ghillie_wrap', 'Weave Ghillie Brush Wrap', 'carpentry_t2', 2, [{ itemId: 'item_thatch_fiber', count: 8 }, { itemId: 'item_rope_cordage', count: 2 }], 'item', 'item_ghillie_brush_wrap', 1, 7.0, 16, 'Slashes AI sight radius inside forests and bogs.'),

  // === TIER 3: STONE FORGE & ANVIL ===
  r('t3_iron_ingot', 'Smelt Iron Ingot', 'forge_t3', 3, [{ itemId: 'item_bog_iron_nugget', count: 3 }, { itemId: 'item_coal_lump', count: 1 }], 'item', 'item_iron_ingot', 1, 8.0, 46, 'Smelt bog iron or deep vein ore into forge bar stock.'),
  r('t3_forged_nails', 'Forge Nails (×12)', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 1 }], 'item', 'item_nails', 12, 5.0, 68, 'Hand-forged fasteners for walls, shutters, and traps.'),
  r('t3_steel_bolts', 'Forge Steel Bolts (×8)', 'forge_t3', 3, [{ itemId: 'item_scrap_steel', count: 2 }], 'item', 'item_bolts', 8, 5.0, 66, 'Threaded fasteners for metal cladding and blast doors.'),
  r('t3_flint_steel', 'Strike Flint & Steel', 'forge_t3', 3, [{ itemId: 'item_sharp_flint', count: 1 }, { itemId: 'item_scrap_steel', count: 1 }], 'item', 'item_flint_and_steel', 1, 3.0, 38, 'Reliable wet-weather spark igniter.'),
  r('t3_hunting_knife', 'Forge Hunting Knife', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 1 }, { itemId: 'item_tanned_leather', count: 1 }], 'item', 'item_hunting_knife', 1, 6.0, 64, 'Fast drop-point blade granting bonus skinning yield.'),
  r('t3_machete', 'Forge Survival Machete', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 2 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_survival_machete', 1, 7.0, 72, 'Wide brush-clearing and crowd-cleaving blade.'),
  r('t3_splitting_axe', 'Forge Wood Splitting Axe', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 2 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_wood_splitting_axe', 1, 8.0, 74, 'Top felling and timber-breaching axe.'),
  r('t3_sledgehammer', 'Forge Sledgehammer', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 3 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_sledgehammer', 1, 10.0, 84, 'Massive maul crushing concrete, locks, and armor.'),
  r('t3_pickaxe', "Forge Miner's Pickaxe", 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 2 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_miners_pickaxe', 1, 8.0, 76, 'High-yield ore breaker with armor pierce.'),
  r('t3_boar_spear', 'Forge Winged Boar Spear', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 2 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_boar_spear', 1, 8.0, 72, 'Stops lunging infected and pokes through window slats.'),
  r('t3_boiler_rig', 'Rivet Boiler-Plate Rig', 'forge_t3', 3, [{ itemId: 'item_scrap_steel', count: 5 }, { itemId: 'item_bolts', count: 6 }], 'item', 'item_boiler_plate_rig', 1, 11.0, 82, 'Heavy Class 3 riveted scrap torso armor.'),
  r('t3_steel_plate', 'Forge Steel Breastplate', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 4 }, { itemId: 'item_bolts', count: 8 }], 'item', 'item_welded_steel_breastplate', 1, 14.0, 86, 'Class 4 ballistic cuirass blocking rifle bursts.'),
  r('t3_kettle_helm', 'Forge Steel Kettle Helm', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 2 }, { itemId: 'item_tanned_leather', count: 1 }], 'item', 'item_steel_kettle_helm', 1, 9.0, 78, 'Class 3 wide-brim helmet deflecting overhead strikes.'),
  r('t3_blast_door', 'Reinforced Blast Door (1×1×4)', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 4 }, { itemId: 'item_scrap_steel', count: 4 }, { itemId: 'item_bolts', count: 6 }], 'block', 'blk_reinforced_blast_door', 1, 14.0, 88, 'Complete 1×1×4 hinged vault door assembly.'),
  r('t3_wood_stove', 'Cast-Iron Wood Stove', 'forge_t3', 3, [{ itemId: 'item_iron_ingot', count: 4 }, { itemId: 'item_scrap_steel', count: 2 }], 'block', 'blk_wood_fired_stove', 1, 12.0, 78, 'Indoor heater/cooker emitting smoke only while lit.'),
  r('t3_composite_wall', 'Composite Insulated Wall', 'forge_t3', 3, [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_river_stone', count: 2 }, { itemId: 'item_scrap_steel', count: 2 }], 'block', 'blk_composite_insulated_wall', 1, 7.0, 56, 'High acousticLossDb (28 dB) insulated double-skin wall.'),

  // === TIER 4: GUNSMITH / RELOADING PRESS ===
  r('t4_pipe_pistol', 'Machine Pipe Pistol', 'reloading_t4', 4, [{ itemId: 'item_scrap_steel', count: 3 }, { itemId: 'item_springs', count: 1 }, { itemId: 'item_duct_tape', count: 1 }], 'item', 'item_pipe_pistol', 1, 9.0, 62, 'Improvised single-shot 9mm tube gun.'),
  r('t4_pipe_shotgun', 'Machine Pipe Shotgun', 'reloading_t4', 4, [{ itemId: 'item_scrap_steel', count: 4 }, { itemId: 'item_hardwood_billet', count: 1 }], 'item', 'item_pipe_shotgun', 1, 10.0, 64, 'Slam-fire 12ga break-action breech tube.'),
  r('t4_musket', 'Assemble Black-Powder Musket', 'reloading_t4', 4, [{ itemId: 'item_iron_ingot', count: 3 }, { itemId: 'item_hardwood_billet', count: 2 }, { itemId: 'item_springs', count: 1 }], 'item', 'item_black_powder_musket', 1, 12.0, 62, 'Long smoothbore lead-ball musket.'),
  r('t4_9mm_sub', 'Reload 9mm Subsonic (×16)', 'reloading_t4', 4, [{ itemId: 'item_brass_casings', count: 8 }, { itemId: 'item_gunpowder', count: 4 }, { itemId: 'item_lead_ingot', count: 1 }], 'item', 'item_ammo_9mm_subsonic', 16, 6.0, 38, 'Low-velocity quiet rounds ideal for suppressors.'),
  r('t4_9mm_hp', 'Reload 9mm Hollow-Point (×16)', 'reloading_t4', 4, [{ itemId: 'item_brass_casings', count: 8 }, { itemId: 'item_gunpowder', count: 6 }, { itemId: 'item_lead_ingot', count: 1 }], 'item', 'item_ammo_9mm_hp', 16, 6.0, 38, 'High-bleed expanding loads vs unarmored targets.'),
  r('t4_12ga_slug', 'Reload 12ga Solid Slug (×8)', 'reloading_t4', 4, [{ itemId: 'item_brass_casings', count: 4 }, { itemId: 'item_gunpowder', count: 5 }, { itemId: 'item_lead_ingot', count: 1 }], 'item', 'item_ammo_12ga_slug', 8, 6.5, 40, 'Door-breaching heavy slug loads.'),
  r('t4_308_ap', 'Reload .308 Steel-Core AP (×10)', 'reloading_t4', 4, [{ itemId: 'item_brass_casings', count: 6 }, { itemId: 'item_gunpowder', count: 8 }, { itemId: 'item_scrap_steel', count: 2 }], 'item', 'item_ammo_308_ap', 10, 8.0, 44, 'Hardened penetrator defeating Class 5–6 plates.'),
  r('t4_musket_ball', 'Cast Lead Musket Balls (×8)', 'reloading_t4', 4, [{ itemId: 'item_lead_ingot', count: 1 }], 'item', 'item_ammo_musket_ball', 8, 5.0, 34, 'Cast round projectiles for smoothbore muskets.'),
  r('t4_oil_suppressor', 'Oil-Can Suppressor', 'reloading_t4', 4, [{ itemId: 'item_empty_tin_can', count: 1 }, { itemId: 'item_duct_tape', count: 1 }, { itemId: 'item_scrap_steel', count: 1 }], 'item', 'item_att_oil_can_suppressor', 1, 5.0, 42, 'Improvised suppressor (~18 shots before wearing out).'),
  r('t4_gun_clean_kit', 'Gun Cleaning Kit', 'reloading_t4', 4, [{ itemId: 'item_motor_oil', count: 1 }, { itemId: 'item_dirty_rags', count: 2 }], 'item', 'item_gun_cleaning_kit', 1, 3.0, 14, 'Clears jams and restores weapon reliability.'),
  r('t4_foregrip', 'Leather Foregrip Wrap', 'reloading_t4', 4, [{ itemId: 'item_tanned_leather', count: 1 }, { itemId: 'item_rope_cordage', count: 1 }], 'item', 'item_att_foregrip_wrap', 1, 3.0, 14, 'Cuts recoil kick and wet-hand sway.'),
  r('t4_ext_mag', 'Extended Magazine', 'reloading_t4', 4, [{ itemId: 'item_scrap_steel', count: 2 }, { itemId: 'item_springs', count: 2 }], 'item', 'item_att_extended_mag', 1, 7.0, 52, 'Adds +5 rounds per reload on compatible rifles.'),

  // === TIER 5: CHEMISTRY / DISTILLATION BENCH ===
  r('t5_black_powder', 'Synthesize Black Powder (×12)', 'chemistry_t5', 5, [{ itemId: 'item_charcoal', count: 2 }, { itemId: 'item_sulfur', count: 1 }, { itemId: 'item_saltpeter', count: 1 }], 'item', 'item_gunpowder', 12, 6.0, 26, 'Classic propellant blend fueling reloads and muskets.'),
  r('t5_filter_charcoal', 'Activate Filter Charcoal', 'chemistry_t5', 5, [{ itemId: 'item_charcoal', count: 3 }, { itemId: 'item_boiled_water', count: 1 }], 'item', 'item_filter_charcoal', 3, 6.0, 20, 'High-porosity carbon filling respirator canisters.'),
  r('t5_filter_canister', 'Pack Filter Canister', 'chemistry_t5', 5, [{ itemId: 'item_empty_tin_can', count: 1 }, { itemId: 'item_filter_charcoal', count: 2 }], 'item', 'item_filter_canister', 1, 5.0, 24, 'Refills Dual-Filter Respirators for Ashfall raids.'),
  r('t5_charcoal_tabs', 'Press Activated Charcoal Tabs', 'chemistry_t5', 5, [{ itemId: 'item_filter_charcoal', count: 2 }], 'item', 'item_activated_charcoal_tabs', 4, 4.0, 16, 'Cures food poisoning and toxic runoff exposure.'),
  r('t5_antiseptic', 'Distill Antiseptic Alcohol', 'chemistry_t5', 5, [{ itemId: 'item_dried_berries_roots', count: 3 }, { itemId: 'item_empty_glass_bottle', count: 1 }], 'item', 'item_antiseptic_alcohol', 1, 9.0, 18, 'Potent wound sanitizer and infection cure.'),
  r('t5_tanned_leather', 'Tan Rawhide into Leather', 'chemistry_t5', 5, [{ itemId: 'item_rawhide', count: 2 }, { itemId: 'item_limestone_shard', count: 1 }, { itemId: 'item_rock_salt', count: 1 }], 'item', 'item_tanned_leather', 2, 8.0, 22, 'Cures animal hides with lime & salt into durable leather.'),
  r('t5_electrolyte', 'Mix Electrolyte Salt Packet', 'chemistry_t5', 5, [{ itemId: 'item_rock_salt', count: 1 }, { itemId: 'item_dried_berries_roots', count: 1 }], 'item', 'item_electrolyte_packet', 2, 3.0, 12, 'Rehydrates rapidly during heatwaves.'),
  r('t5_suture_kit', 'Assemble Suture Kit', 'chemistry_t5', 5, [{ itemId: 'item_bone', count: 1 }, { itemId: 'item_copper_wire', count: 1 }, { itemId: 'item_antiseptic_alcohol', count: 1 }], 'item', 'item_suture_kit', 1, 5.0, 18, 'Closes heavy arterial bleeding safely.'),
  r('t5_hazmat_std', 'Seal Hazmat Undersuit', 'chemistry_t5', 5, [{ itemId: 'item_rubber_sheet', count: 4 }, { itemId: 'item_duct_tape', count: 2 }, { itemId: 'item_pitch_resin', count: 1 }], 'item', 'item_hazmat_undersuit_std', 1, 12.0, 32, '85% rad-resistant undersuit fitting under outer vests.'),
  r('t5_hazmat_lead', 'Laminate Lead-Lined Hazmat', 'chemistry_t5', 5, [{ itemId: 'item_hazmat_undersuit_std', count: 1 }, { itemId: 'item_lead_ingot', count: 3 }], 'item', 'item_hazmat_undersuit_lead', 1, 16.0, 44, '96% rad-shielded inner containment suit.'),
];

export function canCraftExpansionRecipe(
  recipeId: string,
  counts: Record<string, number>,
  availableStations: readonly ExpansionStationTier[],
): { ok: boolean; reason?: string } {
  const recipe = EXPANSION_CRAFTING_RECIPES.find((x) => x.id === recipeId);
  if (!recipe) return { ok: false, reason: 'Recipe not found' };
  if (recipe.station !== 'pocket_t0' && !availableStations.includes(recipe.station)) {
    return { ok: false, reason: `Requires ${EXPANSION_STATION_LABELS[recipe.station]}` };
  }
  for (const inp of recipe.inputs) {
    if ((counts[inp.itemId] ?? 0) < inp.count) {
      return { ok: false, reason: `Need ${inp.count}× ${inp.itemId}` };
    }
  }
  return { ok: true };
}

export function craftExpansionRecipe(
  recipeId: string,
  counts: Record<string, number>,
  availableStations: readonly ExpansionStationTier[],
): { ok: boolean; reason?: string; outputKind?: 'item' | 'block'; outputId?: string; outputCount?: number; noiseDb?: number } {
  const check = canCraftExpansionRecipe(recipeId, counts, availableStations);
  if (!check.ok) return check;
  const recipe = EXPANSION_CRAFTING_RECIPES.find((x) => x.id === recipeId)!;
  for (const inp of recipe.inputs) {
    counts[inp.itemId] = Math.max(0, (counts[inp.itemId] ?? 0) - inp.count);
  }
  if (recipe.outputKind === 'item') {
    counts[recipe.outputId] = (counts[recipe.outputId] ?? 0) + recipe.outputCount;
  }
  return {
    ok: true,
    outputKind: recipe.outputKind,
    outputId: recipe.outputId,
    outputCount: recipe.outputCount,
    noiseDb: recipe.noiseDb,
  };
}

/**
 * Dismantles an item with a quality multiplier bonus from proper tools (e.g. Wrench, Wire Cutters).
 */
export function dismantleWithToolQuality(
  itemId: string,
  counts: Record<string, number>,
  hasProperTool: boolean,
  seed = 1,
): Array<{ itemId: string; count: number }> {
  const mult = hasProperTool ? 1.2 : 0.9;
  const yields = computeDismantleYield(itemId, mult, seed);
  for (const y of yields) {
    counts[y.itemId] = (counts[y.itemId] ?? 0) + y.count;
  }
  return yields;
}

// ---------------------------------------------------------------------------
// MODULAR PRIMITIVE / SCRAP TOOL QUALITY
// ---------------------------------------------------------------------------

export interface ModularToolStats {
  maxDurability: number;
  damageMult: number;
  harvestSpeedMult: number;
  weightKg: number;
  staminaCostMult: number;
}

const HEAD_STATS: Record<string, { dur: number; dmg: number; spd: number; wt: number }> = {
  item_river_stone: { dur: 45, dmg: 0.9, spd: 0.85, wt: 0.45 },
  item_sharp_flint: { dur: 55, dmg: 1.1, spd: 1.0, wt: 0.25 },
  item_scrap_steel: { dur: 115, dmg: 1.22, spd: 1.15, wt: 0.55 },
  item_iron_ingot: { dur: 185, dmg: 1.4, spd: 1.32, wt: 0.9 },
};
const HANDLE_STATS: Record<string, { durMult: number; stamMult: number; wt: number }> = {
  item_green_stick: { durMult: 0.78, stamMult: 1.08, wt: 0.2 },
  item_seasoned_pine: { durMult: 1.0, stamMult: 1.0, wt: 0.4 },
  item_hardwood_billet: { durMult: 1.25, stamMult: 0.94, wt: 0.65 },
  item_scrap_steel: { durMult: 1.45, stamMult: 1.16, wt: 1.1 },
};
const BINDING_STATS: Record<string, { durMult: number; spdMult: number; wt: number }> = {
  item_thatch_fiber: { durMult: 0.8, spdMult: 0.92, wt: 0.05 },
  item_rope_cordage: { durMult: 1.0, spdMult: 1.0, wt: 0.1 },
  item_duct_tape: { durMult: 1.22, spdMult: 1.06, wt: 0.12 },
  item_pitch_resin: { durMult: 1.18, spdMult: 1.04, wt: 0.1 },
};

export function computeModularToolStats(build: ModularToolBuild): ModularToolStats {
  const h = HEAD_STATS[build.headItemId] ?? HEAD_STATS.item_river_stone;
  const ha = HANDLE_STATS[build.handleItemId] ?? HANDLE_STATS.item_green_stick;
  const b = BINDING_STATS[build.bindingItemId] ?? BINDING_STATS.item_thatch_fiber;
  return {
    maxDurability: Math.round(h.dur * ha.durMult * b.durMult),
    damageMult: Math.round(h.dmg * 100) / 100,
    harvestSpeedMult: Math.round(h.spd * b.spdMult * 100) / 100,
    weightKg: Math.round((h.wt + ha.wt + b.wt) * 100) / 100,
    staminaCostMult: Math.round(ha.stamMult * 100) / 100,
  };
}

// ---------------------------------------------------------------------------
// BLADE EDGE WEAR & SHARPENING
// ---------------------------------------------------------------------------

export function getEdgePerformanceMults(edgeSharpness01: number): {
  damageMult: number;
  skinningSpeedMult: number;
  staminaMult: number;
} {
  const s = Math.max(0, Math.min(1, edgeSharpness01));
  return {
    damageMult: 0.65 + s * 0.35,
    skinningSpeedMult: 0.55 + s * 0.55,
    staminaMult: 1.35 - s * 0.35,
  };
}

export function sharpenBladeWithStone(currentSharpness01: number, stoneItemId: string): number {
  const boost = stoneItemId === 'item_limestone_whetstone' ? 0.45 : stoneItemId === 'item_limestone_shard' ? 0.25 : 0.1;
  return Math.min(1.0, Math.round((Math.max(0, currentSharpness01) + boost) * 100) / 100);
}

// ---------------------------------------------------------------------------
// THROTTLED FOOD SPOILAGE & PRESERVATION STATE MACHINE
// ---------------------------------------------------------------------------

export function stepFoodSpoilage(
  itemId: string,
  ageHours: number,
  dtHours: number,
  ambientTempC: number,
  saltPreserved: boolean,
  containerInsulationBonus = 0,
): { ageHours: number; freshness: FreshnessState } {
  const model = EXPANSION_ITEM_REGISTRY[itemId]?.spoilageModel;
  if (!model) return { ageHours, freshness: 'fresh' };

  const tempFactor =
    ambientTempC <= 0
      ? 0.15
      : ambientTempC <= 8
        ? 0.45
        : Math.pow(model.tempScalePer10C, Math.max(0, (ambientTempC - 10) / 10));
  const saltMult = saltPreserved ? model.saltExtendedMult : 1.0;
  const insulMult = Math.max(0.4, 1 - containerInsulationBonus * 0.4);
  const nextAge = ageHours + (dtHours * tempFactor * insulMult) / saltMult;

  let freshness: FreshnessState = 'fresh';
  if (nextAge >= model.freshHours + model.agingHours) freshness = 'spoiled';
  else if (nextAge >= model.freshHours) freshness = 'aging';
  return { ageHours: Math.round(nextAge * 100) / 100, freshness };
}

// ---------------------------------------------------------------------------
// MEDICAL & CHEM-CARE TREATMENT PROCESSOR
// ---------------------------------------------------------------------------

export interface ExpansionMedicalOutcome {
  hpDelta: number;
  caloriesDelta: number;
  hydrationDelta: number;
  warmthDeltaC: number;
  bleedReducedBy: number;
  infectionDelta: number;
  fractureStabilized: boolean;
  foodPoisoningCured: boolean;
  radBufferAddedMsv: number;
  radDeltaMsv: number;
  painReliefSec: number;
  staminaBoostSec: number;
  crashPenaltySec: number;
  returnedEmptyItemId?: string;
}

export function evaluateExpansionMedicalEffect(itemId: string, rng01 = 0.5): ExpansionMedicalOutcome | null {
  const eff = EXPANSION_ITEM_REGISTRY[itemId]?.functionalEffect;
  if (!eff) return null;
  const triggeredRisk = (eff.infectionRisk ?? 0) > rng01 ? 0.22 : 0;
  return {
    hpDelta: eff.hp ?? 0,
    caloriesDelta: eff.calories ?? 0,
    hydrationDelta: eff.hydration ?? 0,
    warmthDeltaC: eff.warmthC ?? 0,
    bleedReducedBy: eff.stopBleedSeverity ?? 0,
    infectionDelta: (eff.infectionDelta ?? 0) + triggeredRisk,
    fractureStabilized: Boolean(eff.stabilizeFracture),
    foodPoisoningCured: Boolean(eff.cureFoodPoisoning),
    radBufferAddedMsv: eff.radBufferMsv ?? 0,
    radDeltaMsv: eff.radDeltaMsv ?? 0,
    painReliefSec: eff.painReliefSec ?? 0,
    staminaBoostSec: eff.staminaBoostSec ?? 0,
    crashPenaltySec: eff.crashPenaltySec ?? 0,
    returnedEmptyItemId: eff.yieldsEmptyItemId,
  };
}

/**
 * Validates that every recipe in `EXPANSION_CRAFTING_RECIPES` references valid registry items/blocks.
 */
export function auditExpansionCraftingWeb(): { ok: boolean; recipeCount: number; issues: string[] } {
  const issues: string[] = [];
  const seenIds = new Set<string>();
  for (const rec of EXPANSION_CRAFTING_RECIPES) {
    if (seenIds.has(rec.id)) issues.push(`Duplicate recipe ID: ${rec.id}`);
    seenIds.add(rec.id);
    for (const inp of rec.inputs) {
      if (!EXPANSION_ITEM_REGISTRY[inp.itemId]) {
        issues.push(`Recipe ${rec.id} missing input item ${inp.itemId}`);
      }
    }
    if (rec.outputKind === 'item' && !EXPANSION_ITEM_REGISTRY[rec.outputId]) {
      issues.push(`Recipe ${rec.id} missing output item ${rec.outputId}`);
    }
    if (rec.outputKind === 'block' && !EXPANSION_BLOCK_REGISTRY[rec.outputId]) {
      issues.push(`Recipe ${rec.id} missing output block ${rec.outputId}`);
    }
  }
  return { ok: issues.length === 0, recipeCount: EXPANSION_CRAFTING_RECIPES.length, issues };
}
