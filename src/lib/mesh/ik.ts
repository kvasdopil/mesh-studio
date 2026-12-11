// Two-bone inverse kinematics for dragging a hand or a foot. Works on the local FK angles
// of the engine: the end joint is the wrist or the ankle, the two bones above it turn.
import { skeleton, turnX, type Point } from "./engine.ts";
import type { MeshPose, Rig } from "./rig.ts";

/** Draggable end joints and the two bones that move them. */
export const LIMBS: Partial<Record<string, readonly [string, string]>> = {
  wristL: ["upperL", "lowerL"],
  wristR: ["upperR", "lowerR"],
  footL: ["thighL", "shinL"],
  footR: ["thighR", "shinR"],
};

/**
 * Ranges the IK keeps each joint in, in degrees from the pose of 0 (arms hanging down): an
 * upper arm crosses in front of her body by at most 25° and rises up to 175° away from it. A
 * joint eases into its limit over the last `SOFT` degrees, stiffening as it nears it.
 */
const RANGES: Partial<Record<string, [number, number]>> = {
  upperL: [-25, 175],
  upperR: [-175, 25],
};
const SOFT = 15;
/** How strongly an elbow prefers to point outwards over pointing down, when an arm hangs. */
const ELBOW_OUT = 0.25;

/**
 * An elbow may bend `ELBOW_BEND` degrees while it points within `ELBOW_DOWN` degrees of straight
 * down; turning further, towards `ELBOW_SIDE`, it straightens smoothly to none.
 */
const ELBOW_BEND = 140;
const ELBOW_DOWN = 35;
const ELBOW_SIDE = 85;
const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** How far an elbow may bend, in degrees from straight, pointing `off` degrees from down. */
const elbowAllowed = (off: number) =>
  ELBOW_BEND * (1 - smooth((off - ELBOW_DOWN) / (ELBOW_SIDE - ELBOW_DOWN)));

/**
 * The nearest an arm of segments `a` and `b` brings its wrist to the shoulder, pointing at angle
 * `direction` (radians, screen axes), with its elbow on the side that points it most nearly down.
 */
export function nearestReach(a: number, b: number, direction: number) {
  const off = Math.acos(Math.min(1, Math.abs(Math.cos(direction)))) * DEG;
  return Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(elbowAllowed(off) / DEG));
}

/** `deg` kept within lo..hi, easing into each limit over the last `SOFT` degrees. */
export function soften(deg: number, lo: number, hi: number) {
  if (deg > hi - SOFT) return hi - SOFT + SOFT * Math.tanh((deg - hi + SOFT) / SOFT);
  if (deg < lo + SOFT) return lo + SOFT - SOFT * Math.tanh((lo + SOFT - deg) / SOFT);
  return deg;
}

/** Rounds of solving when a driven parent moves the limb's root. */
const SETTLE = 4;

/** Largest angle, in degrees either way, that dragging sets on each limb bone. */
export const LIMB_LIMITS: Partial<Record<string, number>> = {
  clavicleL: 25,
  clavicleR: 25,
  head: 45,
  neck: 30,
  hairBack: 15,
  upperL: 175,
  upperR: 175,
  lowerL: 150,
  lowerR: 150,
  thighL: 120,
  thighR: 120,
  shinL: 140,
  shinR: 140,
};

const DEG = 180 / Math.PI;
/** An angle in degrees brought into (-180, 180]. */
const wrap = (deg: number) => deg - 360 * Math.ceil((deg - 180) / 360);
/** The range IK keeps a bone's angle in, in degrees. */
const range = (id: string): [number, number] => {
  const limit = LIMB_LIMITS[id] ?? 90;
  return RANGES[id] ?? [-limit, limit];
};

/**
 * Closed-form two-bone IK on screen: the bones `a` and `b` long from `shoulder` towards `goal`.
 * The elbow points down (outwards, by `outwards`, when the arm hangs) and bends fully only while
 * it does (see `elbowAllowed`). Gives each bone's direction (radians, screen axes) and `miss`, how
 * far past the goal that elbow rule sends the end, in px. Out of reach the arm points straight at
 * the goal, which isn't a miss. With `keep`, the side the elbow was on, it stays there until the
 * other side points it down clearly further (by `ELBOW_KEEP`), so it doesn't flip over as the
 * goal passes straight above or below the shoulder, while the arm is bent (`KEEP_BENT`). `end` is where the end goes.
 */
export function twoBone(
  shoulder: Point,
  goal: Point,
  a: number,
  b: number,
  outwards: number,
  keep?: number,
) {
  const [dx, dy] = [goal[0] - shoulder[0], goal[1] - shoulder[1]];
  const far = Math.hypot(dx, dy);
  const dir = Math.atan2(dy, dx);
  // Soft reach: from `SOFT_REACH` px short of full reach to as far past it the arm straightens
  // gradually, fully straight from there on (an elbow snaps straight otherwise, its angle changing
  // ever faster as the reach runs out).
  const past = far - (a + b - SOFT_REACH);
  const soft =
    past <= 0 ? far : past >= 2 * SOFT_REACH ? a + b : far - (past * past) / (4 * SOFT_REACH);
  let d = Math.min(a + b - 1e-6, Math.max(Math.abs(a - b) + 1e-6, soft));
  let spread = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const low = (s: number) =>
    Math.sin(dir + s * spread) + ELBOW_OUT * Math.cos(dir + s * spread) * outwards;
  const best = low(1) >= low(-1) ? 1 : -1;
  // A nearly straight arm may change sides freely: it looks the same on either.
  const side = keep && spread > KEEP_BENT && low(keep) > low(-keep) - ELBOW_KEEP ? keep : best;
  const off = Math.acos(Math.sin(dir + (side * Math.PI) / 2));
  const allowed = elbowAllowed(off * DEG) / DEG;
  const deviation = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  if (deviation > allowed) {
    d = Math.min(a + b - 1e-6, Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(allowed)));
    spread = Math.acos(Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
  }
  const upper = dir + side * spread;
  const elbow = [shoulder[0] + a * Math.cos(upper), shoulder[1] + a * Math.sin(upper)];
  const end: Point = [shoulder[0] + d * Math.cos(dir), shoulder[1] + d * Math.sin(dir)];
  const lower = Math.atan2(end[1] - (elbow[1] ?? 0), end[0] - (elbow[0] ?? 0));
  return { upper, lower, end, side, miss: Math.max(0, d - Math.max(far, Math.abs(a - b))) };
}

/** The arm straightens gradually over this much either side of the end of its reach, in px. */
const SOFT_REACH = 8;
/** How much lower (as the sine of its angle below level) the other side must put an elbow. */
const ELBOW_KEEP = 0.2;
/** An elbow keeps its side only while bent more than this, in radians from straight at the shoulder. */
const KEEP_BENT = 0.08;
/** Rounds of the live arm solve: each starts from where the last left the shoulder. */
const ARM_PASSES = 5;
/** How far a touching hand may turn at the wrist, either way, in degrees. */
const WRIST_LIMIT = 25;

/**
 * Live IK for a hand touching `tip` with its fingertips, `hand` px past the wrist, the hand in
 * line with the forearm: two bones, the upper arm and the forearm with the hand. `settle` is
 * what else the pose goes through before it's drawn (her shoulders lining up with the arm); the
 * shoulder moves with it and with the collarbone driver, so the solve runs again from where the
 * shoulder lands. Gives the arm's angles (the wrist turning the hand onto `tip` if the line
 * misses it), the elbow's side (pass it back as `keep`) and `miss` from `twoBone`. A handful of skeleton passes: fast enough every frame.
 */
export function touch(
  rig: Rig,
  state: MeshPose,
  side: "L" | "R",
  tip: Point,
  hand: number,
  settle: (state: MeshPose) => MeshPose = (s) => s,
  keep?: number,
) {
  const [upperId, lowerId] = LIMBS["wrist" + side] ?? ["", ""];
  const index = (id: string) => rig.bones.findIndex((b) => b[0] === id);
  const [iu, il, iw] = [index(upperId), index(lowerId), index("wrist" + side)];
  const outwards = side === "L" ? -1 : 1;
  let upper = state.angles[upperId] ?? 0;
  let lower = state.angles[lowerId] ?? 0;
  let miss = 0;
  let wrist = 0;
  let elbowSide = keep;
  for (let pass = 0; pass < ARM_PASSES; pass++) {
    const trial = settle({
      ...state,
      angles: { ...state.angles, [upperId]: upper, [lowerId]: lower },
    });
    const frame = skeleton(rig, trial.angles, trial.controls, trial.skins);
    const [s, e, w] = [frame[iu], frame[il], frame[iw]];
    if (!s || !e || !w) break;
    const a = Math.hypot(e.X - s.X, e.Y - s.Y);
    const b = Math.hypot(w.X - e.X, w.Y - e.Y);
    const nowUpper = Math.atan2(e.Y - s.Y, e.X - s.X);
    const nowLower = Math.atan2(w.Y - e.Y, w.X - e.X);
    const solved = twoBone([s.X, s.Y], tip, a, b + hand, outwards, elbowSide);
    miss = solved.miss;
    elbowSide = solved.side;
    // The upper arm turns within its range; the forearm aims from where its elbow gets to (so
    // held back by that range, it still points at the goal).
    const next = soften(upper + wrap((solved.upper - nowUpper) * DEG), ...range(upperId));
    const turned = (next - upper) / DEG;
    const [ex, ey] = [s.X + a * Math.cos(nowUpper + turned), s.Y + a * Math.sin(nowUpper + turned)];
    const aim = Math.atan2(solved.end[1] - ey, solved.end[0] - ex);
    upper = next;
    lower = soften(lower + wrap((aim - nowLower - turned) * DEG), ...range(lowerId));
    // The wrist turns the hand onto the tip, by its sideways offset from the forearm's line.
    const along = aim;
    const [wx, wy] = [ex + b * Math.cos(along), ey + b * Math.sin(along)];
    const across = Math.cos(along) * (tip[1] - wy) - Math.sin(along) * (tip[0] - wx);
    wrist = Math.max(
      -WRIST_LIMIT,
      Math.min(WRIST_LIMIT, Math.asin(Math.max(-1, Math.min(1, across / hand))) * DEG),
    );
  }
  return {
    angles: { [upperId]: upper, [lowerId]: lower, ["wrist" + side]: wrist },
    side: elbowSide,
    miss,
  };
}

/**
 * New local angles for the two bones above `end` that bring it as near as they can to
 * `target`, a point on screen in bind coordinates. An elbow always points down (outwards when
 * the arm hangs); a knee always bends outwards, away from the body. Joints stay in their ranges. A dragged foot keeps its angle to
 * the floor. An out-of-reach target straightens the limb towards it.
 */
export function reach(rig: Rig, state: MeshPose, end: string, target: Point) {
  // A driven parent (a collarbone shrugging with its upper arm) moves the shoulder as the arm
  // turns, so solve again from the new shoulder until it settles.
  let angles: Record<string, number> = {};
  for (let i = 0; i < SETTLE; i++) {
    angles = solve(rig, { ...state, angles: { ...state.angles, ...angles } }, end, target);
    if (!Object.keys(rig.drivers).length) break;
  }
  return angles;
}

function solve(rig: Rig, state: MeshPose, end: string, target: Point) {
  const limb = LIMBS[end];
  if (!limb) return {};
  const index = (id: string) => rig.bones.findIndex((b) => b[0] === id);
  const [upper, lower] = limb.map(index);
  const tip = index(end);
  const parentId = rig.bones[upper ?? -1]?.[1];
  const frame = skeleton(rig, state.angles, state.controls, state.skins);
  const [u, l, e] = [frame[upper ?? -1], frame[lower ?? -1], frame[tip]];
  if (!u || !l || !e) return {};
  // Undo the body turn on the target, at the depth of the end joint.
  const z = rig.bones[tip]?.[4] ?? 4;
  let goal: Point = [turnX(target[0], z, (state.body * Math.PI) / 180), target[1]];
  const shoulder: Point = [u.X, u.Y];
  const bindUpper = Math.atan2(l.y - u.y, l.x - u.x);
  const bindLower = Math.atan2(e.y - l.y, e.x - l.x);
  const a = Math.hypot(l.x - u.x, l.y - u.y);
  const b = Math.hypot(e.x - l.x, e.y - l.y);
  const dx = goal[0] - shoulder[0];
  const dy = goal[1] - shoulder[1];
  let d = Math.min(a + b - 1e-6, Math.max(Math.abs(a - b) + 1e-6, Math.hypot(dx, dy)));
  let spread = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const bend = (side: number) => {
    const world = Math.atan2(dy, dx) + side * spread;
    return { world, joint: [shoulder[0] + a * Math.cos(world), shoulder[1] + a * Math.sin(world)] };
  };
  const leg = end.startsWith("foot");
  // Knees go outwards (L and R are screen sides).
  const outwards = end.endsWith("L") ? -1 : 1;
  const parentAngle = frame.find((f) => f.id === parentId)?.a ?? 0;
  // Angles are kept apart from the rig's rest angles, which the skeleton adds.
  const rest = (id: string) => rig.rest[id] ?? 0;
  const upperId = limb[0];
  const lowerId = limb[1];
  const clamp = (id: string, deg: number) => Math.round(soften(wrap(deg), ...range(id)));
  // Elbows point down: the bend whose elbow sits lower (and outwards, when the arm hangs).
  const low = (s: number) => bend(s).joint[1] + ELBOW_OUT * bend(s).joint[0] * outwards;
  const side = leg
    ? bend(1).joint[0] * outwards >= bend(-1).joint[0] * outwards
      ? 1
      : -1
    : low(1) >= low(-1)
      ? 1
      : -1;
  if (!leg) {
    // An elbow bends fully only while it points down; as it turns to the side it straightens,
    // and the hand goes past a target it could only reach with the elbow out or up.
    const off = Math.acos(Math.sin(Math.atan2(dy, dx) + (side * Math.PI) / 2));
    const allowed = elbowAllowed(off * DEG);
    const deviation = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
    if (deviation > allowed / DEG) {
      d = Math.min(a + b - 1e-6, Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(allowed / DEG)));
      spread = Math.acos(Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
      const along = Math.hypot(dx, dy) || 1;
      goal = [shoulder[0] + (dx / along) * d, shoulder[1] + (dy / along) * d];
    }
  }
  const { world: upperWorld, joint: elbow } = bend(side);
  const lowerWorld = Math.atan2(goal[1] - elbow[1], goal[0] - elbow[0]);
  const upperTotal = (upperWorld - bindUpper - parentAngle) * DEG;
  const upperAngle = clamp(upperId, upperTotal - rest(upperId));
  const lowerTotal = (lowerWorld - bindLower - parentAngle) * DEG - upperAngle - rest(upperId);
  const lowerAngle = clamp(lowerId, lowerTotal - rest(lowerId));
  const angles: Record<string, number> = { [upperId]: upperAngle, [lowerId]: lowerAngle };
  const above = upperAngle + rest(upperId) + lowerAngle + rest(lowerId);
  if (leg) angles[end] = clamp(end, (e.a - parentAngle) * DEG - above - rest(end));
  return angles;
}

/** Areas that turn one bone when dragged: the hair masses (they swing on their own), the
 * head about the top of the neck, the neck about the chest, the chest about the waist, the
 * pelvis and apron about the hips. x, y is the centre in bind space. The nearest wins. The
 * neck is grabbed next to its pivot, so it steers by its `lever`, the middle of the face. */
export const HANDLES = [
  { bone: "hairBack", x: 141, y: 165, radius: 24 },
  { bone: "hairBack", x: 243, y: 165, radius: 24 },
  { bone: "head", x: 192, y: 105, radius: 42 },
  { bone: "neck", x: 192, y: 166, radius: 13, lever: [192, 105] },
  { bone: "spine", x: 192, y: 215, radius: 35 },
  { bone: "hip", x: 192, y: 335, radius: 45 },
] as const;

/** The bone's posed frame and a screen point with the body turn undone at the bone's depth. */
function framed(rig: Rig, state: MeshPose, id: string, p: Point) {
  const frame = skeleton(rig, state.angles, state.controls, state.skins).find((f) => f.id === id);
  const z = rig.bones.find((b) => b[0] === id)?.[4] ?? 4;
  return { f: frame, at: [turnX(p[0], z, (state.body * Math.PI) / 180), p[1]] as Point };
}

/** The bind-space point that sits under screen point `p` in the frame of bone `id`. */
export function grabPoint(rig: Rig, state: MeshPose, id: string, p: Point): Point {
  const { f, at } = framed(rig, state, id, p);
  if (!f) return p;
  const dx = at[0] - f.X;
  const dy = at[1] - f.Y;
  return [f.x + f.c * dx + f.s * dy, f.y - f.s * dx + f.c * dy];
}

/** Where bind point `held` of bone `id`'s frame sits in the posed skeleton (before turning). */
export function posed(rig: Rig, state: MeshPose, id: string, held: Point): Point {
  const f = skeleton(rig, state.angles, state.controls, state.skins).find((b) => b.id === id);
  if (!f) return held;
  const [dx, dy] = [held[0] - f.x, held[1] - f.y];
  return [f.X + f.c * dx - f.s * dy, f.Y + f.s * dx + f.c * dy];
}

/** A new local angle for bone `id` that turns its point `held` towards screen point `target`. */
export function aim(rig: Rig, state: MeshPose, id: string, held: Point, target: Point) {
  const { f, at } = framed(rig, state, id, target);
  if (!f) return {};
  const [hx, hy] = posed(rig, state, id, held);
  const turn = Math.atan2(at[1] - f.Y, at[0] - f.X) - Math.atan2(hy - f.Y, hx - f.X);
  const limit = LIMB_LIMITS[id] ?? 90;
  const deg = wrap((state.angles[id] ?? 0) + turn * DEG);
  return { [id]: Math.round(Math.max(-limit, Math.min(limit, deg))) };
}
