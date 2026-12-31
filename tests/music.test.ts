import { existsSync, statSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { loopRange, musicFor, resumeAt, TRACKS, type TrackId } from "../lib/music";
import { DEFAULT_SETTINGS } from "../lib/settings";

const S = DEFAULT_SETTINGS;

describe("background music", () => {
  it("plays Campfire at half volume unless the player changes it", () => {
    expect(musicFor(S)).toEqual({ track: "campfire", gain: 0.25 });
  });

  it("is silent when muted, switched off or at 0", () => {
    expect(musicFor({ ...S, sound: false })).toBeNull();
    expect(musicFor({ ...S, music: false })).toBeNull();
    expect(musicFor({ ...S, musicVolume: 0 })).toBeNull();
  });

  it("copes with damaged settings", () => {
    expect(musicFor({ ...S, musicTrack: "constructor" as TrackId })?.track).toBe("campfire");
    expect(musicFor({ ...S, musicVolume: 900 })?.gain).toBe(1);
    expect(musicFor({ ...S, musicVolume: "loud" as unknown as number })).toBeNull();
  });

  it("carries on without a player who leaves the tab, and waits for one who pauses it", () => {
    expect(resumeAt(undefined, 64, 0)).toBe(0);
    expect(resumeAt({ at: 10, leftAt: 5_000 }, 64, 25_000)).toBe(30);
    expect(resumeAt({ at: 10, leftAt: 0 }, 64, 600_000)).toBeCloseTo((10 + 600) % 64, 6);
    expect(resumeAt({ at: 10, leftAt: 5_000 }, 64, 1_000)).toBe(10); // the clock was set back
    expect(resumeAt({ at: 10, leftAt: null }, 64, 25_000)).toBe(10);
  });

  it("skips the silence some browsers leave at the ends of an MP3", () => {
    expect(loopRange(64, 64)).toEqual({ start: 0, end: 64 });
    const padded = loopRange(64.052, 64);
    expect(padded.start).toBeCloseTo(0.025, 3);
    expect(padded.end - padded.start).toBeCloseTo(64, 6);
  });

  it("has a file under 1 MB for every track", () => {
    for (const t of Object.keys(TRACKS)) {
      expect(existsSync(`public/music/${t}.mp3`), t).toBe(true);
      expect(statSync(`public/music/${t}.mp3`).size, t).toBeLessThan(1_000_000);
    }
  });
});
