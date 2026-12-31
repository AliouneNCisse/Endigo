/**
 * Background music: one quiet loop at a time, on every page. The player picks the track and the
 * volume in Settings, and the speaker button in the header silences it with everything else.
 *
 * It plays through the Web Audio API because an <audio> tag can't change its volume on iPhones,
 * leaves a gap each time it repeats, and stops whatever the player was already listening to.
 */
import { DEFAULT_SETTINGS, getSettings, setSetting, subscribeSettings, type Settings } from "./settings";
import { audio } from "./sound";

/** Files in public/music, with their exact length in seconds (the loops join up perfectly there). */
export const TRACKS = {
  campfire: { name: "Campfire", group: "Night", about: "Crackling fire, crickets and a soft thumb piano", seconds: 64 },
  starlight: { name: "Starlight", group: "Night", about: "Slow, warm chords with small bells", seconds: 64 },
  lullaby: { name: "Moon lullaby", group: "Night", about: "A quiet piano waltz", seconds: (24 * 3 * 60) / 69 },
  forest: { name: "Old forest", group: "Folklore", about: "Harp and wooden flute over a low drone", seconds: 28 * 6 * 0.37 },
  hearth: { name: "By the hearth", group: "Folklore", about: "A gentle lute tune with flute and soft drum", seconds: (32 * 3 * 60) / 92 },
  mist: { name: "Mist", group: "Folklore", about: "Humming voices and a slow flute", seconds: 64 },
} as const;
export type TrackId = keyof typeof TRACKS;
export const DEFAULT_TRACK: TrackId = "campfire";

/** What should be playing with these settings: a track and how loud (0 to 1), or null for silence. */
export function musicFor(s: Settings): { track: TrackId; gain: number } | null {
  const percent = Number.isFinite(s.musicVolume) ? Math.min(100, Math.max(0, s.musicVolume)) : 0;
  if (!s.sound || !s.music || percent === 0) return null;
  const track = Object.hasOwn(TRACKS, s.musicTrack) ? s.musicTrack : DEFAULT_TRACK;
  // Ears hear loudness this way round: halfway along the slider sounds about half as loud.
  return { track, gain: (percent / 100) ** 2 };
}

/**
 * Where the loop is inside the decoded file. MP3s start and end with a little silence; most
 * browsers cut it off, and for the rest the loop starts after it (1,105 samples, always the same).
 */
export function loopRange(duration: number, seconds: number, sampleRate = 44_100): { start: number; end: number } {
  const padded = duration - seconds > 0.02;
  const start = padded ? 1105 / Math.min(sampleRate, 44_100) : 0;
  return { start, end: Math.min(duration, start + seconds) };
}

/** Where to pick a track up again. */
export function resumeAt(stop: { at: number; leftAt: number | null } | undefined, seconds: number, now: number): number {
  if (!stop) return 0;
  const away = stop.leftAt === null ? 0 : Math.max(0, now - stop.leftAt) / 1000;
  return (stop.at + away) % seconds;
}

/** Which track is playing and how far through it is (0 to 1), for the list in Settings. */
export function musicProgress(): { track: TrackId; at: number } | null {
  const a = playing && audio();
  if (!a || !playing) return null;
  const { seconds } = TRACKS[playing.track];
  return { track: playing.track, at: ((a.currentTime - playing.startedAt) % seconds) / seconds };
}

/** Plays a track and keeps it as the music. Asking to hear one also turns on whatever was keeping it silent. */
export function playTrack(track: TrackId): void {
  const s = getSettings();
  setSetting("musicTrack", track);
  if (!(s.musicVolume > 0)) setSetting("musicVolume", DEFAULT_SETTINGS.musicVolume);
  if (!s.sound) setSetting("sound", true);
  if (!s.music) setSetting("music", true);
}

const FADE = 0.6; // seconds
const loaded = new Map<TrackId, Promise<AudioBuffer>>();
let playing: { track: TrackId; source: AudioBufferSourceNode; gain: GainNode; startedAt: number } | null = null;
/**
 * Where each track was when it stopped (seconds), so it doesn't start over. `leftAt` is set when
 * the player left the tab: the music carries on without them, and they come back to where it
 * would be by now. Counted on the real clock, since phones freeze sound in the background.
 */
const stopped: Partial<Record<TrackId, { at: number; leftAt: number | null }>> = {};
/** Browsers keep pages silent until the first tap or key press. */
let tapped = false;

function load(a: AudioContext, track: TrackId): Promise<AudioBuffer> {
  let buffer = loaded.get(track);
  if (!buffer) {
    buffer = fetch(`/music/${track}.mp3`).then(async (res) => {
      if (!res.ok) throw new Error(`Music: ${res.status}`);
      return a.decodeAudioData(await res.arrayBuffer());
    });
    // One track is kept at a time (they're big once unpacked). A failed one is tried again later.
    loaded.clear();
    loaded.set(track, buffer);
    buffer.catch(() => loaded.get(track) === buffer && loaded.delete(track));
  }
  return buffer;
}

function stop(a: AudioContext) {
  if (!playing) return;
  const { track, source, gain, startedAt } = playing;
  playing = null;
  const left = document.hidden;
  stopped[track] = { at: (a.currentTime - startedAt) % TRACKS[track].seconds, leftAt: left ? Date.now() : null };
  // A soft fade, or almost at once when they've gone to another tab.
  gain.gain.setTargetAtTime(0, a.currentTime, left ? 0.03 : FADE / 4);
  source.stop(a.currentTime + FADE * 1.5);
}

/** Makes what's playing match the settings. */
async function sync(): Promise<void> {
  const wanted = () => (tapped && !document.hidden ? musicFor(getSettings()) : null);
  const want = wanted();
  if (!want && !playing) return;
  const a = audio();
  if (!a) return;
  if (want && playing?.track === want.track) {
    playing.gain.gain.setTargetAtTime(want.gain, a.currentTime, 0.05);
    return;
  }
  stop(a);
  if (!want) return;
  let buffer: AudioBuffer;
  try {
    buffer = await load(a, want.track);
  } catch {
    return; // No music is fine: the game goes on.
  }
  // The settings may have changed while it was loading, or another call got here first.
  const now = wanted();
  if (now?.track !== want.track || playing) return;
  const range = loopRange(buffer.duration, TRACKS[want.track].seconds, buffer.sampleRate);
  const from = resumeAt(stopped[want.track], TRACKS[want.track].seconds, Date.now());
  const source = a.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = range.start;
  source.loopEnd = range.end;
  const gain = a.createGain();
  gain.gain.setValueAtTime(0, a.currentTime);
  gain.gain.setTargetAtTime(now.gain, a.currentTime, FADE);
  source.connect(gain).connect(a.destination);
  source.start(a.currentTime, range.start + from);
  playing = { track: want.track, source, gain, startedAt: a.currentTime - from };
}

/** Starts the music at the first tap or key press and keeps it matching the settings. Returns a function to stop. */
export function runMusic(): () => void {
  const update = () => void sync();
  const events = ["touchend", "click", "keydown"] as const;
  const tap = () => {
    tapped = true;
    // Once it plays there's nothing left to do here; until then (say, it didn't load) each tap tries again.
    if (!playing) update();
  };
  events.forEach((e) => document.addEventListener(e, tap, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", update);
  const unsubscribe = subscribeSettings(update);
  return () => {
    events.forEach((e) => document.removeEventListener(e, tap, { capture: true }));
    document.removeEventListener("visibilitychange", update);
    unsubscribe();
  };
}
