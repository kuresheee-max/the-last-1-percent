// Local audio only. Resume the mixer on a user gesture before loading a cue.
const bank = new Map(),
  live = new Set(),
  last = new Map();
let generation = 0;
export function muteEffects() {
  generation++;
  for (const voice of live) {
    try {
      voice.stop();
    } catch {}
  }
  live.clear();
}
export async function playEffect(name, ctx) {
  if (!ctx) return;
  const stamp = performance.now();
  if (stamp - (last.get(name) ?? -1000) < 100) return;
  last.set(name, stamp);
  const version = generation;
  try {
    if (ctx.state === "suspended") await ctx.resume();
    if (!bank.has(name))
      bank.set(
        name,
        fetch("sound/" + name + ".mp3")
          .then((r) => {
            if (!r.ok) throw Error();
            return r.arrayBuffer();
          })
          .then((data) => ctx.decodeAudioData(data))
          .catch((e) => {
            bank.delete(name);
            throw e;
          }),
      );
    const buffer = await bank.get(name);
    if (version !== generation || document.hidden) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = name === "mom" ? 0.84 : name === "call" ? 0.5 : 0.4;
    source.connect(gain).connect(ctx.destination);
    source.onended = () => {
      live.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    live.add(source);
    source.start();
  } catch {}
}
