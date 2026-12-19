# Highline Audio Sources (CC0 1.0 Public Domain Only)

By default, Highline ships with a zero-404, 100% self-contained **upgraded procedural Web Audio 3D spatial engine** (`src/engine/audio.ts`) with HRTF close-range spatialization, `equalpower` far-field fallback, voice capping, air-absorption lowpass filtering, shared reverb buses, and biome ambience.

To optionally override individual synthesized sounds with studio recordings, place **strictly CC0 1.0 Public Domain** `.ogg` or `.wav` files inside `public/audio/` along with a `public/audio/manifest.json` mapping IDs to filenames (see `src/engine/audioAssets.ts`). No missing files are fetched unless explicitly listed in `manifest.json`.

## Recommended Filenames & CC0 Search Queries

| Asset ID | Filename | CC0 Search Query (Freesound.org / OpenGameArt.org, filter: Creative Commons 0) |
|---|---|---|
| `gun_22lr` | `gun_22lr.ogg` | `22lr rifle gunshot outdoor CC0` |
| `gun_9mm` | `gun_9mm.ogg` | `9mm pistol gunshot dry CC0` |
| `gun_357` | `gun_357.ogg` | `revolver 357 magnum shot CC0` |
| `gun_shotgun` | `gun_shotgun.ogg` | `12 gauge pump shotgun blast CC0` |
| `gun_3030` | `gun_3030.ogg` | `bolt action hunting rifle shot CC0` |
| `gun_762` | `gun_762.ogg` | `assault rifle 7.62 gunshot single CC0` |
| `gun_suppressed` | `gun_suppressed.ogg` | `suppressed pistol silenced shot CC0` |
| `amb_plains` | `amb_plains.ogg` | `prairie wind grass loop ambience CC0` |
| `amb_forest` | `amb_forest.ogg` | `pine forest wind birds loop CC0` |
| `amb_ashfall` | `amb_ashfall.ogg` | `barren wasteland eerie wind ash loop CC0` |
| `amb_bog` | `amb_bog.ogg` | `swamp marsh insects frogs loop CC0` |
| `amb_alpine` | `amb_alpine.ogg` | `mountain ridge high wind loop CC0` |
| `amb_rain` | `amb_rain.ogg` | `heavy rain outdoor loop CC0` |
| `amb_thunder` | `amb_thunder.ogg` | `distant rolling thunder crack CC0` |
| `zombie_groan` | `zombie_groan.ogg` | `monster zombie groan rasp CC0` |
| `wolf_howl` | `wolf_howl.ogg` | `distant wolf howl night CC0` |
| `ui_tick` | `ui_tick.ogg` | `minimal tactile ui hover click CC0` |
| `ui_confirm` | `ui_confirm.ogg` | `soft mechanical confirm button CC0` |

## Example `public/audio/manifest.json`
```json
{
  "files": {
    "gun_shotgun": "gun_shotgun.ogg",
    "amb_forest": "amb_forest.ogg"
  }
}
```
