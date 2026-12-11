// A part's twist about its own axis: the head's is the head turn, any other part's is its
// `<bone>Twist` control. Which parts twist, and how far, is the character's: see
// src/lib/character/parts.ts.
import { twistKey } from "./engine.ts";
import type { MeshPose } from "./rig.ts";

export function withTwist(state: MeshPose, part: string, degrees: number, limit: number): MeshPose {
  const v = Math.round(Math.max(-limit, Math.min(limit, degrees)));
  return part === "head"
    ? { ...state, head: v }
    : { ...state, controls: { ...state.controls, [twistKey(part)]: v } };
}
