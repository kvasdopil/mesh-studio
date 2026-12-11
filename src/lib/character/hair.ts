// Her hair, fringe and bow, and the apron's tie ends, as damped pendulums: each leans back
// towards the ground when what it hangs from tips, lags behind its motion and sways a little.
import { skeleton, turnedX } from "../mesh/engine.ts";
import type { MeshPose, Rig } from "../mesh/rig.ts";
import { HAIR_LIMITS } from "./parts.ts";

/**
 * `weight`: how far the part leans back towards the ground when the head tilts (0 = rigid with
 * the head, 1 = always straight down). `hz` and `damping` shape the swing, `sway` is the idle
 * wiggle in degrees, and `length` (bind pixels, pivot to middle) sets how much the head's
 * sideways motion throws it.
 */
const SPRINGS: Record<
  string,
  { weight: number; hz: number; damping: number; sway: number; length: number }
> = {
  hairBack: { weight: 0.55, hz: 1.9, damping: 0.22, sway: 1.1, length: 95 },
  lockL: { weight: 0.75, hz: 2.6, damping: 0.16, sway: 2.4, length: 30 },
  lockR: { weight: 0.75, hz: 2.3, damping: 0.16, sway: 2.4, length: 45 },
  bangs: { weight: 0.45, hz: 3.1, damping: 0.24, sway: 1, length: 25 },
  // The headband's bow is stiff cloth: it barely moves.
  bowKnot: { weight: 0.03, hz: 7, damping: 0.7, sway: 0.1, length: 120 },
  bowL: { weight: 0.08, hz: 5.5, damping: 0.6, sway: 0.35, length: 90 },
  bowR: { weight: 0.08, hz: 5.8, damping: 0.6, sway: 0.35, length: 90 },
  // The apron's tie ends hang from the hips: loose cloth that keeps hanging down and swings.
  tieL: { weight: 0.9, hz: 1.7, damping: 0.12, sway: 1.5, length: 22 },
  tieR: { weight: 0.9, hz: 1.6, damping: 0.12, sway: 1.5, length: 28 },
};
/** How strongly the head's sideways acceleration throws the hair. */
const THROW = 0.55;
const RAD = Math.PI / 180;

type Spring = { w: number; v: number; x?: number; vx?: number; phase: number };

/**
 * A hair simulation for the rig. `step(state, dt, t)` advances it by `dt` seconds at time `t`
 * (seconds) and returns angle offsets in degrees to add to the state's own angles.
 */
export function createHair(rig: Rig) {
  const springs = new Map<string, Spring>(
    rig.bones.filter((b) => SPRINGS[b[0]]).map((b, i) => [b[0], { w: 0, v: 0, phase: i * 1.7 }]),
  );
  const neckZ = rig.bones.find((b) => b[0] === "neck")?.[4] ?? 0;
  // Only what hangs from the head turns with it.
  const parentOf = new Map(rig.bones.map((b) => [b[0], b[1]]));
  const onHead = (id: string): boolean => {
    const parent = parentOf.get(id);
    return parent === "head" || (!!parent && onHead(parent));
  };
  return (state: MeshPose, dt: number, t: number) => {
    const bones = skeleton(rig, state.angles, state.controls, state.skins);
    const head = state.head * RAD;
    const body = state.body * RAD;
    const offsets: Record<string, number> = {};
    for (const [index, [id, parent, , , z]] of rig.bones.entries()) {
      const spec = SPRINGS[id];
      const s = springs.get(id);
      const b = bones[index];
      if (!spec || !s || !b || !parent) continue;
      // The parent's angle on screen, with its own swing if it has one.
      const p = (bones.find((o) => o.id === parent)?.a ?? 0) + (offsets[parent] ?? 0) * RAD;
      const own = (state.angles[id] ?? 0) * RAD;
      // The joint's sideways position on screen, after the body and head turns.
      const depth = z ?? 0;
      const turned = turnedX(b.X, depth, body);
      const x = onHead(id)
        ? turned + (b.X - 192) * (Math.cos(head) - 1) + (depth - neckZ) * Math.sin(head)
        : turned;
      const vx = s.x === undefined || dt <= 0 ? 0 : (x - s.x) / dt;
      const ax = s.vx === undefined || dt <= 0 ? 0 : (vx - s.vx) / dt;
      s.x = x;
      s.vx = s.vx === undefined ? vx : s.vx + (vx - s.vx) * 0.5;
      // The spring works on the world angle, less the user's own: it pulls towards hanging down.
      const omega = 2 * Math.PI * spec.hz;
      const sway =
        spec.sway *
        RAD *
        (0.7 * Math.sin(0.9 * t + s.phase) + 0.3 * Math.sin(2.3 * t + 2 * s.phase));
      const target = (1 - spec.weight) * p + sway;
      const thrown = (THROW * Math.max(-4000, Math.min(4000, ax))) / spec.length;
      s.v += (-omega * omega * (s.w - target) - 2 * spec.damping * omega * s.v + thrown) * dt;
      s.w += s.v * dt;
      // With the user's own angle, the swing stays within the part's limit.
      const limit = (HAIR_LIMITS[id] ?? 15) * RAD;
      const offset = s.w - p;
      const kept = Math.max(Math.min(0, -limit - own), Math.min(Math.max(0, limit - own), offset));
      if (kept !== offset) {
        s.w = p + kept;
        s.v *= 0.5;
      }
      offsets[id] = Math.round((kept / RAD) * 20) / 20;
    }
    return offsets;
  };
}
