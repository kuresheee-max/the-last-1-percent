export const TRACKS = [
  { title: "Loading Tomorrow", style: "DEMO TRANCE", file: "loading-tomorrow" },
  { title: "Packet Angel", style: "DREAM TRANCE", file: "packet-angel" },
  { title: "Midnight Modem", style: "LIQUID D&B", file: "midnight-modem" },
  { title: "Away Message", style: "2-STEP GARAGE", file: "away-message" },
];
export const SKINS = ["Polar Chrome", "Violet Static", "Solar Loop"];
const buffers = new Map();
async function bufferFor(ctx, track) {
  if (!buffers.has(track)) {
    buffers.set(
      track,
      fetch("music/" + TRACKS[track].file + ".mp3")
        .then((r) => {
          if (!r.ok) throw Error("Track unavailable");
          return r.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .catch((e) => {
          buffers.delete(track);
          throw e;
        }),
    );
  }
  return buffers.get(track);
}
export function skinHTML(skin) {
  return `<div class="skin" data-skin="${skin}"><img class="faceplate" src="art/player-${skin}.png" alt=""><div class="lcd"><small>DOMAIN AMP</small><strong class="song-name"></strong><div class="lcd-line"><div class="levels">${"<i></i>".repeat(12)}</div><time>0:00</time></div></div><div class="transport"><button data-transport="play" aria-label="Pause track">Ⅱ</button><button data-transport="next" aria-label="Next track">▸▏</button><button data-transport="skin" aria-label="Change player skin">◈</button><button data-transport="eject" aria-label="Eject player">⏏</button></div></div>`;
}
export class MediaDeck {
  constructor(element, { skin, track, context, muted = false, onEject }) {
    this.el = element;
    this.skin = skin;
    this.track = track;
    this.ctx = context;
    this.muted = muted;
    this.onEject = onEject;
    this.playing = true;
    this.suspended = false;
    this.offset = 0;
    this.version = 0;
    this.source = null;
    this.gone = false;
    this.freq = new Uint8Array(32);
    this.drawFace();
    this.onClick = (e) => {
      const op = e.target.closest("[data-transport]")?.dataset.transport;
      if (!op) return;
      if (op === "eject") {
        onEject();
        return;
      }
      if (op === "skin") {
        this.skin = (this.skin + 1) % SKINS.length;
        this.drawFace();
        return;
      }
      if (op === "next") {
        this.nextTrack();
        return;
      }
      if (op === "play") this.playing = !this.playing;
      void this.refresh();
    };
    this.el.addEventListener("click", this.onClick);
    this.timer = setInterval(() => this.display(), 110);
    void this.refresh();
  }
  drawFace() {
    this.el.dataset.skin = this.skin;
    this.el.querySelector(".faceplate").src =
      "art/player-" + this.skin + ".png";
    this.el.setAttribute("aria-label", SKINS[this.skin] + " media player");
    this.el.querySelector(".song-name").textContent = TRACKS[this.track].title;
    this.el.querySelector(".lcd small").textContent =
      "DOMAIN AMP / " + String(this.track + 1).padStart(2, "0");
    this.display();
  }
  nextTrack() {
    this.halt();
    this.track = (this.track + 1) % TRACKS.length;
    this.offset = 0;
    this.playing = true;
    this.drawFace();
    void this.refresh();
  }
  halt() {
    this.version++;
    if (this.source) {
      this.offset += this.ctx.currentTime - this.startedAt;
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {}
      this.source.disconnect();
      this.analyser.disconnect();
      this.gain.disconnect();
      this.source = null;
    }
  }
  async refresh() {
    this.halt();
    this.display();
    if (!this.playing || this.suspended || this.muted || this.gone || !this.ctx)
      return;
    const version = this.version;
    try {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      const buffer = await bufferFor(this.ctx, this.track);
      if (this.gone || this.version !== version) return;
      this.source = this.ctx.createBufferSource();
      this.source.buffer = buffer;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.62;
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.38;
      this.source
        .connect(this.analyser)
        .connect(this.gain)
        .connect(this.ctx.destination);
      this.startedAt = this.ctx.currentTime;
      this.offset %= buffer.duration;
      this.source.onended = () => this.nextTrack();
      this.source.start(0, this.offset);
      this.display();
    } catch {
      if (this.version === version && !this.gone) {
        this.playing = false;
        this.display();
      }
    }
  }
  display() {
    const b = this.el.querySelector("[data-transport=play]");
    b.textContent = this.playing ? "Ⅱ" : "▶";
    b.setAttribute("aria-label", this.playing ? "Pause track" : "Play track");
    const t = Math.floor(
      this.offset + (this.source ? this.ctx.currentTime - this.startedAt : 0),
    );
    this.el.querySelector("time").textContent =
      Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
    if (this.source) this.analyser.getByteFrequencyData(this.freq);
    else this.freq.fill(0);
    this.el.querySelectorAll(".levels i").forEach((v, i) => {
      v.style.height = 2 + (this.freq[i * 2] / 255) * 10 + "px";
    });
  }
  setSuspended(value) {
    if (this.suspended !== value) {
      this.suspended = value;
      void this.refresh();
    }
  }
  setMuted(value) {
    if (this.muted !== value) {
      this.muted = value;
      void this.refresh();
    }
  }
  destroy() {
    this.gone = true;
    this.halt();
    clearInterval(this.timer);
    this.el.removeEventListener("click", this.onClick);
  }
}
