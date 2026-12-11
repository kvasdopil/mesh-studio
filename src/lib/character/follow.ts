// Where she looks when following the pointer: the pupils aim straight at it, and the head
// turns, nods and tilts a little after them. Pure maths in bind space.
import type { Point } from "../mesh/engine.ts";
import type { Rig } from "../mesh/rig.ts";

/** Distance from an eye, in bind pixels, at which the gaze reaches about 70% of its range. */
const REACH = 60;
/** The head turns (yaw) and nods (pitch) at most this far towards the pointer, in degrees. */
const YAW = 10;
const PITCH = 8;
/**
 * Looking up, she also leans her head away from the pointer's side; looking down, towards it.
 * Up to this many degrees.
 */
const TILT = 6;
/** Distance from the face, in bind pixels, at which the head moves about 70% of its range. */
const HEAD_REACH = 120;
/**
 * With the pointer below her waist (bind y), she bends towards it at the waist and turns her
 * upper body towards it, up to these many degrees, as if looking for it.
 */
export const WAIST = 255;
/** How far below the waist the lean and reach reach their full amount (bind px). */
export const LOW_RANGE = 90;
const BODY_LEAN = 8;
const BODY_TWIST = 12;
/** She smiles fully with the pointer this close to her face, and not at all beyond `FAR`. */
const NEAR = 25;
const FAR = 150;

/** `smile` runs from 0 (mouth as posed) to 1 (the full painted smile). */
export type Look = {
  gaze: Record<string, number>;
  yaw: number;
  pitch: number;
  tilt: number;
  smile: number;
  lean: number;
  twist: number;
  /** How far the arm on the pointer's side reaches out: 1 fully to her left on screen, −1 right. */
  reach: number;
};

export const NO_LOOK: Look = {
  gaze: {},
  yaw: 0,
  pitch: 0,
  tilt: 0,
  smile: 0,
  lean: 0,
  twist: 0,
  reach: 0,
};

/** The eyes of the rig: the lid bones' joints. */
export const eyesOf = (rig: Rig) =>
  (["L", "R"] as const).flatMap((side) => {
    const bone = rig.bones.find((b) => b[0] === `lid${side}`);
    return bone ? [{ side, x: bone[2], y: bone[3] }] : [];
  });

/** The look towards a pointer at `point`, in bind coordinates. */
export function lookAt(eyes: ReturnType<typeof eyesOf>, [px, py]: Point): Look {
  const gaze: Record<string, number> = {};
  for (const { side, x, y } of eyes) {
    const d = Math.hypot(px - x, py - y, REACH);
    gaze[`lookX${side}`] = Math.round((100 * (px - x)) / d);
    gaze[`lookY${side}`] = Math.round((100 * (py - y)) / d);
  }
  const fx = eyes.reduce((sum, e) => sum + e.x, 0) / (eyes.length || 1) || 192;
  const fy = eyes.reduce((sum, e) => sum + e.y, 0) / (eyes.length || 1) || 115;
  const across = (px - fx) / Math.hypot(px - fx, HEAD_REACH);
  const down = (py - fy) / Math.hypot(py - fy, HEAD_REACH);
  // The face's middle sits a little below the eyes.
  const below = Math.min(1, Math.max(0, (py - WAIST) / LOW_RANGE));
  const low = below * below * (3 - 2 * below);
  const side = (px - 192) / Math.hypot(px - 192, 90);
  const near = Math.min(1, Math.max(0, (FAR - Math.hypot(px - fx, py - fy - 10)) / (FAR - NEAR)));
  return {
    gaze,
    yaw: YAW * across,
    pitch: PITCH * down,
    // Positive tilts the top of the head to the right on screen. Up-left: right (away);
    // down-left: left (towards).
    tilt: TILT * down * Math.tanh(3 * across),
    smile: near * near * (3 - 2 * near),
    // Positive leans the top of the body right on screen; positive twist turns it to the right.
    lean: BODY_LEAN * low * side,
    twist: BODY_TWIST * low * side,
    reach: -low * side,
  };
}
