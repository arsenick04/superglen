// One decoded mono sprite per context. Start loading with outdoor ambience so the
// first hand entry normally has its sample, even when Glen runs straight into water.
let owner: AudioContext | undefined;
let sprite: AudioBuffer | undefined;

export async function waterClip(ctx: AudioContext, name: 'pulls' | 'current') {
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'audio/water/' + name + '.mp3');
    if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    // Offline and unsupported decoders retain the procedural water layers.
  }
  return undefined;
}

export function strokeSprite(ctx: AudioContext) {
  if (owner !== ctx) {
    owner = ctx;
    sprite = undefined;
    void waterClip(ctx, 'pulls').then(buffer => {
      if (owner === ctx) sprite = buffer;
    });
  }
  return sprite;
}
