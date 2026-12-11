// Blinking: the lids drop, close for a moment and lift again, at random-ish intervals.
import type { MeshPose } from "../mesh/rig.ts";

/** A blink's length in milliseconds: lids drop, stay shut, lift. */
const DROP = 45;
const SHUT = 75;
const LIFT = 70;
export const BLINK_MS = DROP + SHUT + LIFT;

/** Milliseconds until the next blink: mostly 2 to 6 s, now and then a quick double blink. */
export const nextBlinkIn = (random = Math.random) =>
  random() < 0.15 ? BLINK_MS + 120 : 2000 + 4000 * random() ** 1.5;

/** The pose with a blink `t` ms in, when both lids are open in it; otherwise unchanged. */
export function withBlink(state: MeshPose, t: number): MeshPose {
  if (t < 0 || t >= BLINK_MS) return state;
  const sides = ["L", "R"] as const;
  if (sides.some((s) => (state.skins[`lid${s}`] ?? "open") !== "open")) return state;
  if (t >= DROP && t < DROP + SHUT)
    return { ...state, skins: { ...state.skins, lidL: "closed", lidR: "closed" } };
  // The upper lids lower towards the shut position and lift back.
  const k = t < DROP ? t / DROP : 1 - (t - DROP - SHUT) / LIFT;
  const controls = { ...state.controls };
  for (const s of sides) {
    const own = controls[`lidHeight${s}`] ?? 0;
    controls[`lidHeight${s}`] = own + (100 - own) * k;
  }
  return { ...state, controls };
}
