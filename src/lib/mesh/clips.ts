// Built-in motion clips and keyframe playback. A clip is applied on top of the manual pose.
import type { MeshPose } from "./rig.ts";
import { speak } from "./speech.ts";

export const PAUSE = "Pause";
export const MY_ANIMATION = "My animation";
export const CLIPS = [PAUSE, "Breathe", "Wave", "Walk", "Bow", "Tiptoe", "Talk"];

/** Numeric face controls; keyframes interpolate these, variants switch at mid-segment. */
export const NUMERIC_CONTROLS = [
  ...["L", "R"].flatMap((s) => [`brow${s}`, `lidHeight${s}`, `lookX${s}`, `lookY${s}`]),
  "jaw",
  "headPitch",
];

function playKeys(keys: MeshPose[], boneIds: string[], phase: number): MeshPose | null {
  const i = Math.floor(phase) % keys.length;
  const from = keys[i];
  const to = keys[(i + 1) % keys.length];
  if (!from || !to) return null;
  const f = phase % 1;
  const mix = f * f * (3 - 2 * f);
  const lerp = (a: number, b: number) => a + (b - a) * mix;
  return {
    angles: Object.fromEntries(
      boneIds.map((id) => [id, lerp(from.angles[id] ?? 0, to.angles[id] ?? 0)]),
    ),
    skins: { ...(f < 0.5 ? from.skins : to.skins) },
    controls: Object.fromEntries(
      NUMERIC_CONTROLS.map((id) => [id, lerp(from.controls[id] ?? 0, to.controls[id] ?? 0)]),
    ),
    head: lerp(from.head, to.head),
    body: lerp(from.body, to.body),
  };
}

/** The pose shown `t` seconds into `clip`. Keyframe playback loops one second per segment. */
export function sample(
  clip: string,
  t: number,
  manual: MeshPose,
  keys: MeshPose[],
  boneIds: string[],
): MeshPose {
  if (clip === MY_ANIMATION && keys.length >= 2) {
    const played = playKeys(keys, boneIds, t);
    if (played) return played;
  }
  const a = { ...manual.angles };
  const s = Math.sin(3 * t);
  const skins = { ...manual.skins };
  const controls = { ...manual.controls };
  if (clip === "Breathe") {
    a.spine = 2 * Math.sin(2 * t);
    a.neck = -a.spine * 0.7;
    a.upperR = -2 * s;
  }
  if (clip === "Wave") {
    a.upperR = -60;
    a.lowerR = -77 + 12 * s;
    a.neck = 3;
  }
  if (clip === "Walk") {
    Object.assign(a, {
      thighL: 12 * s,
      thighR: -12 * s,
      shinL: 15 * Math.max(s, 0),
      shinR: 15 * Math.max(-s, 0),
      upperL: -8 * s,
      upperR: 8 * s,
    });
  }
  if (clip === "Bow") {
    a.spine = 10 * (1 - Math.cos(2 * t));
    a.neck = a.spine * 0.4;
  }
  if (clip === "Tiptoe") {
    Object.assign(a, {
      thighL: 11,
      shinL: -20,
      footL: -28 + 10 * s,
      toeL: 26 - 9 * s,
      footR: 10 + 5 * s,
      toeR: -16 - 6 * s,
      upperR: -43,
      lowerR: -55,
      wristR: 12 * s,
    });
    Object.assign(skins, { shoeR: "front", handR: "palm", handL: "fist", lidR: "closed" });
    controls.lookXL = 55 * s;
    controls.browL = 45;
  }
  const state = { angles: a, head: manual.head, body: manual.body, skins, controls };
  return clip === "Talk" ? speak(t, state) : state;
}
