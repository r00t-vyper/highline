/**
 * Zero-404 Optional CC0 1.0 Audio Asset Loader
 *
 * Looks for optional local .ogg/.wav files in `public/audio/` ONLY when a manifest
 * (`public/audio/manifest.json`) is explicitly placed by the user.
 * When absent (default fresh build), it makes ZERO missing-file requests (zero 404 console errors)
 * and silently returns null so HighlineAudio seamlessly uses upgraded procedural Web Audio synthesis.
 */

export type AudioAssetId =
  | 'gun_22lr'
  | 'gun_9mm'
  | 'gun_357'
  | 'gun_shotgun'
  | 'gun_3030'
  | 'gun_762'
  | 'gun_suppressed'
  | 'amb_plains'
  | 'amb_forest'
  | 'amb_ashfall'
  | 'amb_bog'
  | 'amb_alpine'
  | 'amb_rain'
  | 'amb_thunder'
  | 'zombie_groan'
  | 'wolf_howl'
  | 'ui_tick'
  | 'ui_confirm';

interface ManifestShape {
  files?: Partial<Record<AudioAssetId, string>>;
}

export class HighlineAudioAssets {
  private readonly buffers = new Map<AudioAssetId, AudioBuffer>();
  private loadAttempted = false;

  /**
   * Optional manifest-gated preload (never fetches unmanifested URLs → ZERO 404 errors).
   * Drop CC0 files + `manifest.json` into `public/audio/` to override procedural sounds automatically.
   */
  async preloadFromManifest(ctx: AudioContext, manifest?: ManifestShape | null): Promise<number> {
    if (this.loadAttempted || !manifest?.files) return 0;
    this.loadAttempted = true;
    let loaded = 0;
    for (const [id, relPath] of Object.entries(manifest.files) as Array<[AudioAssetId, string]>) {
      if (!relPath || !/^[a-zA-Z0-9._/-]+\.(ogg|wav|mp3)$/i.test(relPath)) continue;
      try {
        const res = await fetch(`/audio/${relPath}`);
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        this.buffers.set(id, buf);
        loaded++;
      } catch {
        // Silently fall back to procedural Web Audio synthesis
      }
    }
    return loaded;
  }

  getBuffer(id: AudioAssetId): AudioBuffer | null {
    return this.buffers.get(id) ?? null;
  }

  dispose(): void {
    this.buffers.clear();
    this.loadAttempted = false;
  }
}
