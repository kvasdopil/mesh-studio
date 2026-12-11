// The character's behaviour on screen: what she does on top of the pose being shown. Each
// frame turns the shown pose into the drawn one; the pose and the keys are never changed.
//   - The head carries only part of the neck's bend, so it stays fairly upright.
//   - Following the pointer, the eyes aim at it and the head turns, nods and tilts after them,
//     the shoulders following a little; with the pointer below her waist she bends and turns
//     towards it, the arm on its side reaching out; within an arm's length, at any height,
//     that arm reaches to touch it (not around her head or over her body); under a leg, it lifts a little while the other stays down; and a relaxed hand opens with the pointer beside it;
//     with her mouth shut, she smiles the closer the pointer comes to her face, and when she leans
//     far out after it.
//   - An emotion shows for two seconds over everything.
//   - She blinks every few seconds, unless an emotion is showing or her lids are posed shut.
//   - The hair, fringe and bow hang with weight and wiggle.
import { HEAD_PITCH, HIP_X, HIP_Y, own, skeleton, twistKey, type Point } from "../mesh/engine.ts";
import { nearestReach, reach } from "../mesh/ik.ts";
import type { MeshPose, Rig } from "../mesh/rig.ts";
import { emotionWeight, EMOTIONS, withEmotion } from "./emotions.ts";
import { eyesOf, lookAt, LOW_RANGE, NO_LOOK, WAIST, type Look } from "./follow.ts";
import type { Mark } from "../mesh/draw.ts";
import { BLINK_MS, nextBlinkIn, withBlink } from "./blink.ts";
import { createHair } from "./hair.ts";
import { TWIST_LIMITS } from "./parts.ts";
import { bake, sample, type PoseTables, type Table } from "./poseTables.ts";

/** How long a shown emotion stays on the face, fades included, in milliseconds. */
export const EMOTION_MS = 2000;
/** The share of the neck's bend the head takes on; the rest it straightens out. */
const NECK_CARRY = 0.4;
/** How quickly the head catches up with the eyes: time constant in milliseconds. */
const HEAD_LAG = 140;
/** The body follows more slowly. */
const BODY_LAG = 320;
/** An arm the pointer has left lowers more slowly than it rose. */
const RELEASE_LAG = 700;
/**
 * Looking down for the pointer, the arm on its side lifts away from her body (shoulder), its
 * forearm a little further up (elbow), and the wrist turns back so the hand hangs down.
 */
const REACH_SHOULDER = 10;
const REACH_ELBOW = 18;
const REACH_WRIST = 0.45;
/**
 * With the pointer on an arm's side, at any height, and within that arm's length of the
 * shoulder (upper arm and forearm, from the rig, and `HAND`, the open palm's reach past the
 * wrist in bind px), she reaches to touch it: the wrist goes short of the pointer by the hand, in
 * line with the forearm, so the fingertips land on it with the wrist nearly straight. Beyond `TOUCH_FADE`
 * more she only reaches out (below the waist).
 */
const HAND = 45;
const TOUCH_FADE = 40;
/**
 * She doesn't reach for the pointer around her head (within `HEAD_CLEAR` bind px of the middle of
 * her eyes) or over her body (between her shoulders, widened by `BODY_CLEAR` px each side, down to
 * the apron's hem at `HEM`).
 */
const HEAD_CLEAR = 75;
/** A hand reaches fully for a pointer it gets within `MISS_OK` px of, and not at all for one it
 * would miss by `MISS_FADE` (its elbow would have to point out or up). */
const MISS_OK = 6;
const MISS_FADE = 20;
const BODY_CLEAR = 14;
const HEM = 385;
/** How far a touching hand may turn at the wrist, either way, in degrees, and how many times the
 * arm is solved again to bring the hand in line with the forearm. */
const WRIST_LIMIT = 25;
const ALIGN = 3;
/**
 * The arm, leg and weight tables are solved once over these grids: fingertip goals `ARM_STEP`
 * bind px apart, lifts `LIFT_STEP` px apart and leg stretches and weight shifts `SHARE_STEP`
 * apart. Between grid points a pose is interpolated, so no IK runs while she moves.
 */
const ARM_STEP = 5;
const LIFT_STEP = 1;
const SHARE_STEP = 0.05;
/**
 * Her feet keep out of the pointer's way. With the pointer under a leg (below `THIGH_TOP` of the
 * way down the thigh, down to `FLOOR` px under the sole, and within `LEG_NEAR` px across of the
 * foot's middle), that foot hops up until its sole is `CLEAR` px above the pointer, from
 * `LIFT_MIN` to `LIFT_MAX` px off the ground, the knee bending outwards. Where it can't hop that
 * high (the pointer up by the ankle or above), the leg straightens and swings outwards at the hip
 * instead. The sole is `SOLE` px under the lower of ankle and toe. Only one leg lifts at a
 * time, the one nearer across: moving under the other leg lowers the first and, once it is down,
 * lifts the second. A leg rises over `LEG_RISE` ms and lowers over `LEG_DROP` ms (time constants).
 */
const LEG_NEAR = 34;
const FLOOR = 16;
const CLEAR = 18;
const SOLE = 6;
const LIFT_MIN = 12;
const LIFT_MAX = 32;
/** With a leg up, the hips move `WEIGHT_SHIFT` of the way to over the standing ankle; the
 * standing leg stays straight, tipping about its ankle. */
const WEIGHT_SHIFT = 0.85;
/** With a leg up, the arm over the standing leg lifts away from her side for balance: by
 * `BALANCE_RAISED` of the way for a knee lift, fully as the leg stretches out, when the upper arm
 * turns by `BALANCE_UPPER` degrees and the forearm and hand a little further. */
const BALANCE_RAISED = 0.35;
/** The arm over the lifted leg moves out too, by `BALANCE_NEAR` of what the other does. */
const BALANCE_NEAR = 0.35;
const BALANCE_UPPER = 55;
const BALANCE_LOWER = 15;
const BALANCE_WRIST = 10;
/** Within `STRAIGHT_FROM` bind px of the edge of her reach and beyond, the reaching arm goes straight. */
const STRAIGHT_FROM = 14;
/** Passes that settle the straight arm's aim (each one leaves about a quarter of the error). */
const AIM_PASSES = 4;
/**
 * Past her reach, out to the side beyond her foot, she leans out after the pointer: fully once it
 * is `LUNGE_RANGE` bind px beyond (see assets/references/lean-out-nano-banana.png). Her weight goes
 * onto the front leg, straight and planted; her pelvis tips `LUNGE_TILT` degrees, the front hip
 * down, and her back curves on towards the pointer, `LUNGE_WAIST` at the waist and `LUNGE_CHEST`
 * below the ribs. The shoulders don't simply follow the chest: the reaching one drops out towards
 * the pointer (`LUNGE_REACH`) and the other hikes up with its raised arm (`LUNGE_HIKE`). The back leg
 * swings out `LUNGE_SWING` degrees, its knee bent `LUNGE_KNEE` (down: a knee never bends the other
 * way), and the back arm reaches back out along her line for balance, straight (`LUNGE_BALANCE` of
 * the balance pose, turned `LUNGE_ARM` degrees on). The head turns `LUNGE_LOOK` degrees into the reach. The front
 * arm stretches out towards the pointer. She leans out over `LUNGE_RISE` ms and back over
 * `LUNGE_DROP`.
 */
const LUNGE_RANGE = 110;
const LUNGE_TILT = 14;
const LUNGE_WAIST = 10;
const LUNGE_CHEST = 18;
const LUNGE_REACH = 26;
const LUNGE_HIKE = 22;
const LUNGE_SWING = 48;
const LUNGE_KNEE = 10;
const LUNGE_BALANCE = 1.2;
const LUNGE_ARM = -20;
const LUNGE_LOOK = 10;
/** Leaning far out is fun: she starts to smile at `GRIN_FROM` of the full lean, fully by `GRIN_FULL`. */
const GRIN_FROM = 0.4;
const GRIN_FULL = 0.8;
const LUNGE_RISE = 450;
const LUNGE_DROP = 320;
/**
 * A hop only bends the knee (up to `KNEE_FULL` degrees), the foot under the hip. Once the pointer
 * is too high to hop over, and fully `STRETCH_OVER` px higher, the leg straightens: the knee bends
 * at most `KNEE_BEND` degrees and the leg swings outwards at the hip, up to `HIP_SWING`.
 */
const STRETCH_OVER = 14;
const KNEE_FULL = 130;
const KNEE_BEND = 30;
const HIP_SWING = 90;
/** How far up the thigh, from the hip joint to the knee, a leg's area starts (share). */
const THIGH_TOP = 0.35;
/** How far a lifted foot tips its toes down, in degrees. */
const TOE_DROP = 18;
const LEG_RISE = 160;
const LEG_DROP = 90;
/**
 * A leg counts as back on the ground below this share of its lift. Only one leg is lifted at a
 * time, and the other starts only once this one is down, so she never jumps between poses.
 */
const GROUNDED = 0.005;
/** A relaxed hand opens while the pointer is this near its middle (bind px), and closes again
 * past `HAND_OPEN + HAND_CLOSE`. The middle lies `HAND_MIDDLE` beyond the wrist along the hand. */
const HAND_OPEN = 30;
const HAND_CLOSE = 12;
const HAND_MIDDLE = 14;
const PITCH_LIMIT = 20;
/** Shares of the head's turn and lean that the body below takes on; the head keeps the rest. */
const SHOULDER_TURN = 0.35;
const SPINE_LEAN = 0.3;
const NECK_LEAN = 0.25;
/** The smile eases in and out more slowly than the head moves. */
const SMILE_LAG = 260;
/** The mouth opening of the painted smile (see src/lib/mesh/mouth.ts). */
const FULL_SMILE = 65;

/** `mouth`: whether her mouth is free to smile (not while she talks). */
export type Settings = { follow: boolean; hair: boolean; mouth: boolean };

type Side = "L" | "R";
/** Positive angles turn clockwise on screen: away from the body is + on her left arm (screen
 * left) and − on her right. */
const AWAY: Record<Side, number> = { L: 1, R: -1 };

/**
 * Arm angles for reaching out towards a low pointer by `amount` (0..1) on one side; the wrist
 * partly undoes the arm and the body lean so the hand hangs down.
 */
function reachOut(
  angles: Partial<Record<string, number>>,
  side: Side,
  amount: number,
  lean: number,
) {
  const shoulder = AWAY[side] * REACH_SHOULDER * amount;
  const elbow = AWAY[side] * REACH_ELBOW * amount;
  const turn = (bone: string, by: number) => ({ [bone + side]: (angles[bone + side] ?? 0) + by });
  return {
    ...turn("upper", shoulder),
    ...turn("lower", elbow),
    ...turn("wrist", -REACH_WRIST * (shoulder + elbow + lean * amount)),
  };
}

type Frame = { id: string; X: number; Y: number }[];

/** Where she doesn't reach for the pointer: a circle about her eyes and a box over her body. */
function keepClear(frame: Frame) {
  const at = (id: string) => frame.find((f) => f.id === id);
  const [lidL, lidR, left, right] = [at("lidL"), at("lidR"), at("upperL"), at("upperR")];
  const head: Point | null = lidL && lidR ? [(lidL.X + lidR.X) / 2, (lidL.Y + lidR.Y) / 2] : null;
  const body: [number, number, number, number] | null =
    left && right
      ? [left.X - BODY_CLEAR, Math.min(left.Y, right.Y), right.X + BODY_CLEAR, HEM]
      : null;
  return { head, body };
}

/** Whether a point lies around her head or over her body, where she doesn't reach for it. */
function onHerself(frame: Frame, [x, y]: Point) {
  const { head, body } = keepClear(frame);
  if (head && Math.hypot(x - head[0], y - head[1]) < HEAD_CLEAR) return true;
  return !!body && x > body[0] && x < body[2] && y > body[1] && y < body[3];
}

/** Upper arm plus forearm, shoulder to wrist, in bind px. */
/** Whether `p` lies out to her side, above and beyond the foot on `side` (clear of its dodging). */
function outAside(frame: Frame, side: Side, [x, y]: Point) {
  const ankle = frame.find((f) => f.id === "foot" + side);
  return !!ankle && y < ankle.Y && (ankle.X - x) * AWAY[side] > LEG_NEAR;
}

function armLength(rig: Rig, side: Side) {
  const [upper, lower] = armSegments(rig, side);
  return upper + lower;
}

/** Thigh plus shin, hip joint to ankle, in bind px: the leg straight. */
function legLength(rig: Rig, side: Side) {
  const at = (id: string) => rig.bones.find((b) => b[0] === id + side);
  const [h, k, a] = [at("thigh"), at("shin"), at("foot")];
  if (!h || !k || !a) return 0;
  return Math.hypot(k[2] - h[2], k[3] - h[3]) + Math.hypot(a[2] - k[2], a[3] - k[3]);
}

/** Upper arm and forearm lengths, in bind px. */
function armSegments(rig: Rig, side: Side): [number, number] {
  const at = (id: string) => rig.bones.find((b) => b[0] === id + side);
  const [s, e, w] = [at("upper"), at("lower"), at("wrist")];
  if (!s || !e || !w) return [0, 0];
  return [Math.hypot(e[2] - s[2], e[3] - s[3]), Math.hypot(w[2] - e[2], w[3] - e[3])];
}

type Joint = { X: number; Y: number };

/**
 * The heights (bind y) of a leg's area: its `top` up the thigh, the `sole`, the `bottom` under it;
 * `eased` where the pointer gets too high to hop over and the leg starts to extend, `full` where
 * it extends fully.
 */
function legBands(hip: Joint, knee: Joint, ankle: Joint, toe: Joint) {
  const sole = Math.max(ankle.Y, toe.Y) + SOLE;
  const eased = sole + CLEAR - LIFT_MAX;
  const top = hip.Y + (knee.Y - hip.Y) * THIGH_TOP;
  return { top, sole, bottom: sole + FLOOR, eased, full: Math.max(top, eased - STRETCH_OVER) };
}

/**
 * Where the pointer lifts each leg, for her feet as they stand (without the lift): the area
 * under the leg, split between the legs halfway across: low, by the foot, where it hops over the
 * pointer; above, where the pointer is too high to hop over and the leg extends instead, eased in
 * over the dashed band.
 */
function legZones(rig: Rig, state: MeshPose): Mark[] {
  const angles = { ...state.angles };
  for (const bone of ["thigh", "shin", "foot"])
    for (const side of ["L", "R"]) delete angles[bone + side];
  const controls = { ...state.controls, [HIP_X]: 0, [HIP_Y]: 0 };
  const frame = skeleton(rig, angles, controls, state.skins);
  const at = (id: string) => frame.find((f) => f.id === id);
  const middles: Partial<Record<Side, number>> = {};
  for (const side of ["L", "R"] as const) {
    const [ankle, toe] = [at("foot" + side), at("toe" + side)];
    if (ankle && toe) middles[side] = (ankle.X + toe.X) / 2;
  }
  const split =
    middles.L !== undefined && middles.R !== undefined
      ? (middles.L + middles.R) / 2
      : rig.width / 2;
  const marks: Mark[] = [];
  for (const side of ["L", "R"] as const) {
    const [hip, knee, ankle, toe] = ["thigh", "shin", "foot", "toe"].map((b) => at(b + side));
    const middle = middles[side];
    if (!hip || !knee || !ankle || !toe || middle === undefined) continue;
    const { top, bottom, eased, full } = legBands(hip, knee, ankle, toe);
    const outer = middle - AWAY[side] * LEG_NEAR;
    const [x0, x1] = [Math.min(split, outer), Math.max(split, outer)];
    const box = (y0: number, y1: number): Point[] => [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    marks.push(
      {
        shape: { polygon: box(eased, bottom) },
        colour: "#3f8f5a",
        fill: "rgba(63,143,90,.16)",
        label: { text: "lift", at: [x0 + 3, bottom - 4] },
      },
      {
        shape: { polygon: box(top, full) },
        colour: "#2f6fb0",
        fill: "rgba(47,111,176,.2)",
        label: { text: "extend", at: [x0 + 3, top + 10] },
      },
      {
        shape: { polygon: box(full, eased) },
        colour: "#2f6fb0",
        fill: "rgba(47,111,176,.08)",
        dashed: true,
      },
    );
  }
  return marks;
}

/**
 * Guides for where she reaches, for the pose `state` as drawn: the waist line below which she
 * looks down and starts reaching, the line where that is full, and for each arm the area where
 * she touches the pointer and, dashed, where that touch fades out. Each arm takes its own half.
 * Under the legs, where the pointer lifts a leg and where that leg extends (see `legZones`).
 * Shaded grey, where she doesn't reach: around her head, over her body, and too near a shoulder
 * to reach with the elbow pointing down.
 */
export function reachZones(rig: Rig, state: MeshPose): Mark[] {
  const frame = skeleton(rig, state.angles, state.controls, state.skins);
  const reachOf = (side: Side) => armLength(rig, side) + HAND;
  const middle = rig.width / 2;
  const across = (y: number): [Point, Point] => [
    [0, y],
    [rig.width, y],
  ];
  const marks: Mark[] = [
    {
      shape: { line: across(WAIST) },
      colour: "#5b6b7a",
      dashed: true,
      label: { text: "looks down", at: [4, WAIST - 3] },
    },
    {
      shape: { line: across(WAIST + LOW_RANGE) },
      colour: "#5b6b7a",
      dashed: true,
      label: { text: "full lean", at: [4, WAIST + LOW_RANGE - 3] },
    },
  ];
  marks.push(...legZones(rig, state));
  const { head, body } = keepClear(frame);
  const noReach = { colour: "#6b6b80", fill: "rgba(80,80,100,.22)" };
  if (head) marks.push({ shape: { circle: head, r: HEAD_CLEAR }, ...noReach });
  if (body) {
    const [x0, y0, x1, y1] = body;
    const box: Point[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    marks.push({
      shape: { polygon: box },
      ...noReach,
      label: { text: "no reach", at: [x0 + 3, y1 - 4] },
    });
  }
  for (const side of ["L", "R"] as const) {
    const shoulder = frame.find((f) => f.id === "upper" + side);
    if (!shoulder) continue;
    const clip: [number, number, number, number] =
      side === "L" ? [0, 0, middle, rig.height] : [middle, 0, rig.width, rig.height];
    const at: Point = [shoulder.X, shoulder.Y];
    // Too near the shoulder to reach without the elbow pointing out or up.
    const [upper, lower] = armSegments(rig, side);
    const near: Point[] = [];
    for (let deg = 0; deg < 360; deg += 4) {
      const t = (deg * Math.PI) / 180;
      const r = nearestReach(upper, lower, t) + HAND;
      near.push([at[0] + r * Math.cos(t), at[1] + r * Math.sin(t)]);
    }
    marks.push({ shape: { polygon: near }, ...noReach, clip });
    marks.push(
      {
        shape: { circle: at, r: reachOf(side) },
        colour: "#d9622b",
        fill: "rgba(217,98,43,.14)",
        clip,
        label: { text: "touch", at: [side === "L" ? 8 : middle + 8, shoulder.Y] },
      },
      {
        shape: { circle: at, r: reachOf(side) + TOUCH_FADE },
        colour: "#d9622b",
        dashed: true,
        clip,
      },
    );
  }
  return marks;
}

/** The controls with the hips moved by `dx`, `dy` bind px. */
function moveHips(controls: MeshPose["controls"], dx: number, dy: number) {
  return {
    ...controls,
    [HIP_X]: (controls[HIP_X] ?? 0) + dx,
    [HIP_Y]: (controls[HIP_Y] ?? 0) + dy,
  };
}

/**
 * The poses she takes, solved once in her neutral pose over grids of goals (see `ARM_STEP`):
 * each arm's for fingertip goals, each leg's lift and the weight shift. `yarn poses` writes them
 * to public/mesh/poses.json, so the page doesn't solve them; the behaviour interpolates.
 */
export function bakePoses(rig: Rig): PoseTables {
  const NEUTRAL: MeshPose = { angles: {}, head: 0, body: 0, skins: {}, controls: {} };
  const neutral = skeleton(rig, {}, {}, {});
  /**
   * Arm angles that put one hand's fingertips on `tip`, the hand in line with the forearm: the
   * wrist goes short of the fingertips by the hand, along the line from the elbow, found again
   * from each new elbow. `miss` is how far the wrist ends from where it should be, in bind px.
   */
  function aim(state: MeshPose, side: Side, tip: Point, shoulder: { X: number; Y: number }) {
    const short = (from: { X: number; Y: number }): Point => {
      const d = Math.hypot(tip[0] - from.X, tip[1] - from.Y) || 1;
      return [tip[0] - (HAND * (tip[0] - from.X)) / d, tip[1] - (HAND * (tip[1] - from.Y)) / d];
    };
    let goal = short(shoulder);
    let ik = reach(rig, state, "wrist" + side, goal);
    let posed = skeleton(rig, { ...state.angles, ...ik }, state.controls, state.skins);
    for (let i = 0; i < ALIGN; i++) {
      const elbow = posed.find((f) => f.id === "lower" + side);
      if (!elbow) break;
      goal = short(elbow);
      ik = reach(rig, state, "wrist" + side, goal);
      posed = skeleton(rig, { ...state.angles, ...ik }, state.controls, state.skins);
    }
    const wrist = posed.find((f) => f.id === "wrist" + side);
    const miss = wrist ? Math.hypot(wrist.X - goal[0], wrist.Y - goal[1]) : Infinity;
    return { ik, posed, miss };
  }

  /**
   * The arm pose for fingertips on `tip` in the neutral pose, as [upper, lower, wrist, miss]:
   * the wrist takes what is left of the hand's aim, within a natural bend.
   */
  function armAt(side: Side, tip: Point): number[] {
    const shoulder = neutral.find((f) => f.id === "upper" + side);
    if (!shoulder) return [0, 0, 0, Infinity];
    const { ik, posed, miss } = aim(NEUTRAL, side, tip, shoulder);
    const lower = posed.find((f) => f.id === "lower" + side);
    const wrist = posed.find((f) => f.id === "wrist" + side);
    let turn = 0;
    if (lower && wrist) {
      const along = Math.atan2(wrist.y - lower.y, wrist.x - lower.x);
      const toward = Math.atan2(tip[1] - wrist.Y, tip[0] - wrist.X);
      const deg = ((toward - along - lower.a) * 180) / Math.PI;
      const wrapped = deg - 360 * Math.round(deg / 360);
      turn = Math.max(-WRIST_LIMIT, Math.min(WRIST_LIMIT, wrapped));
    }
    return [ik["upper" + side] ?? 0, ik["lower" + side] ?? 0, turn, Math.min(miss, 1000)];
  }

  /**
   * Each arm's poses over the fingertip goals on its own side, as far as it can reach and a
   * little more, around its shoulder in the neutral pose.
   */
  function armTable(side: Side): Table {
    const shoulder = neutral.find((f) => f.id === "upper" + side);
    const radius = armLength(rig, side) + HAND + TOUCH_FADE + ARM_STEP;
    const [x, y] = [shoulder?.X ?? rig.width / 2, shoulder?.Y ?? 0];
    const middle = rig.width / 2 + (side === "L" ? ARM_STEP : -ARM_STEP);
    const [from, to] = side === "L" ? [x - radius, middle] : [middle, x + radius];
    const size = [Math.ceil((to - from) / ARM_STEP) + 1, Math.ceil((2 * radius) / ARM_STEP) + 1];
    return bake([from, y - radius], [ARM_STEP, ARM_STEP], size, 4, ([px = 0, py = 0]) =>
      armAt(side, [px, py]),
    );
  }

  /** How far (hip swing, knee bend) one leg turns to lift its foot `height` px, solved by halving. */
  function liftAt(side: Side, height: number, stretch: number): number[] {
    const [thigh, shin, foot] = [`thigh${side}`, `shin${side}`, `foot${side}`];
    const out = AWAY[side];
    const state = NEUTRAL;
    const angles = state.angles;
    const t = Math.max(0, Math.min(1, stretch));
    const kneeMax = KNEE_FULL - (KNEE_FULL - KNEE_BEND) * t * t * (3 - 2 * t);
    const legAt = (bend: number, hip: number) => ({
      ...angles,
      [thigh]: (angles[thigh] ?? 0) + out * (hip + bend / 2),
      [shin]: (angles[shin] ?? 0) - out * bend,
    });
    const ankleY = (a: MeshPose["angles"]) =>
      skeleton(rig, a, state.controls, state.skins).find((f) => f.id === foot)?.Y ?? 0;
    const goal = ankleY(angles) - height;
    /** The value in lo..hi that brings the ankle up to the goal, found by halving. */
    const halve = (lo: number, hi: number, at: (v: number) => MeshPose["angles"]) => {
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (ankleY(at(mid)) > goal) lo = mid;
        else hi = mid;
      }
      return hi;
    };
    return ankleY(legAt(kneeMax, 0)) <= goal
      ? [0, halve(0, kneeMax, (bend) => legAt(bend, 0))]
      : [halve(0, HIP_SWING, (hip) => legAt(kneeMax, hip)), kneeMax];
  }

  /** The weight shift by `amount` in the neutral pose, as [hipX, hipY, thigh, shin]. */
  function weightAt(standing: Side, amount: number): number[] {
    const state = NEUTRAL;
    const at = (id: string) => neutral.find((f) => f.id === id);
    const [root, joint, ankle] = [at("hip"), at("thigh" + standing), at("foot" + standing)];
    if (!root || !joint || !ankle) return [0, 0, 0, 0];
    const dx = (ankle.X - root.X) * WEIGHT_SHIFT * amount;
    const length = legLength(rig, standing);
    const across = joint.X + dx - ankle.X;
    const dy = Math.max(
      0,
      ankle.Y - Math.sqrt(Math.max(0, length * length - across * across)) - joint.Y,
    );
    const controls = moveHips(state.controls, dx, dy);
    const planted = reach(rig, { ...state, controls }, "foot" + standing, [ankle.X, ankle.Y]);
    return [dx, dy, planted["thigh" + standing] ?? 0, planted["shin" + standing] ?? 0];
  }

  const both = (make: (side: Side) => Table) => ({ L: make("L"), R: make("R") });
  const lifts = Math.round(LIFT_MAX / LIFT_STEP) + 1;
  const shares = Math.round(1 / SHARE_STEP) + 1;
  return {
    arm: both(armTable),
    lift: both((side) =>
      bake([0, 0], [LIFT_STEP, SHARE_STEP], [lifts, shares], 2, ([h = 0, s = 0]) =>
        liftAt(side, h, s),
      ),
    ),
    weight: both((side) =>
      bake([0], [SHARE_STEP], [shares], 4, ([amount = 0]) => weightAt(side, amount)),
    ),
  };
}

/** `poses`: the rig's tables from `bakePoses`, solved here if not given. */
export function createBehaviour(rig: Rig, poses: PoseTables = bakePoses(rig)) {
  const tables = poses;
  // Where the arm tables were solved: her neutral pose.
  const neutral = skeleton(rig, {}, {}, {});
  const eyes = eyesOf(rig);
  const hair = createHair(rig);
  const headLimit = TWIST_LIMITS.head ?? 24;
  const spineLimit = TWIST_LIMITS.spine ?? 35;
  let pointer: Point | null = null;
  let emotion: { name: string; start: number } | null = null;
  let head = { yaw: 0, pitch: 0, tilt: 0 };
  let body = { lean: 0, twist: 0 };
  // Each arm on its own: how far it reaches out and to touch (0..1), and where its hand goes.
  const arms: Record<Side, { reach: number; touch: number; hand: Point | null }> = {
    L: { reach: 0, touch: 0, hand: null },
    R: { reach: 0, touch: 0, hand: null },
  };
  // How far each leg is lifted for the pointer under it (0..1).
  // `toward` leads `lift` (two easings in a row), so a leg starts and stops moving gently.
  const legs: Record<Side, { lift: number; toward: number; height: number; stretch: number }> = {
    L: { lift: 0, toward: 0, height: LIFT_MIN, stretch: 0 },
    R: { lift: 0, toward: 0, height: LIFT_MIN, stretch: 0 },
  };
  // The lean out after a far pointer: towards which side, and how far (0..1); `toward` leads
  // `amount`, as with the legs.
  const lunge: { side: Side | null; amount: number; toward: number } = {
    side: null,
    amount: 0,
    toward: 0,
  };
  // How far each collarbone turns against the chest while she leans (degrees, this frame).
  const shrugs: Record<Side, number> = { L: 0, R: 0 };
  /**
   * The collarbones' lean shrugs. While she leans the collarbone driver (which shrugs a raised arm's
   * shoulder) fades out, so the shoulders move as the lean says: the arm above the chest is raised
   * mostly by the lean, not by her.
   */
  function shoulders(state: MeshPose): MeshPose {
    const a = lunge.amount;
    if (a < GROUNDED) return state;
    const angles = { ...state.angles };
    for (const side of ["L", "R"] as const) {
      const id = "clavicle" + side;
      const set = angles[id] ?? 0;
      angles[id] = set + shrugs[side] - a * (own(rig, angles, id) - set);
    }
    return { ...state, angles };
  }
  // Which relaxed hands are open for the pointer near them.
  const open: Record<Side, boolean> = { L: false, R: false };
  let smile = 0;
  let blink: number | null = null;
  let last: number | null = null;
  /** Eases `now` towards `to` over `dt` ms: quickly while rising, slowly while letting go. */
  const settle = (now: number, to: number, dt: number) =>
    now + (to - now) * (1 - Math.exp(-dt / (to > now ? BODY_LAG : RELEASE_LAG)));

  /**
   * `p` on screen as the same place relative to the arm's collarbone in the neutral pose: the
   * chest may have leant, turned or moved, and the arm tables are solved without that.
   */
  function toNeutral(
    frame: ReturnType<typeof skeleton>,
    side: Side,
    [x, y]: Point,
    shrug = 0,
  ): Point {
    const pivot = frame.find((f) => f.id === "clavicle" + side);
    const chest = frame.find((f) => f.id === "chest");
    const home = neutral.find((f) => f.id === "clavicle" + side);
    const upright = neutral.find((f) => f.id === "chest");
    if (!pivot || !chest || !home || !upright) return [x, y];
    // `shrug`: the collarbone's own posed turn in degrees, beyond what its driver adds.
    const turn = upright.a - chest.a - (shrug * Math.PI) / 180;
    const [dx, dy] = [x - pivot.X, y - pivot.Y];
    return [
      home.X + dx * Math.cos(turn) - dy * Math.sin(turn),
      home.Y + dx * Math.sin(turn) + dy * Math.cos(turn),
    ];
  }

  /**
   * Angles that move one arm's hand towards the pointer, blended in by how far that arm is
   * reaching to touch, or null when it isn't.
   */
  function touchAt(state: MeshPose, side: Side, dt: number) {
    const arm = arms[side];
    const frame = skeleton(rig, state.angles, state.controls, state.skins);
    const shoulder = frame.find((f) => f.id === "upper" + side);
    const mine = !!pointer && (side === "L") === pointer[0] < rig.width / 2;
    const reachable = armLength(rig, side) + HAND;
    // Past the reach the fingertips stretch towards the pointer as far as they go.
    const within = (p: Point): Point => {
      if (!shoulder) return p;
      const d = Math.hypot(p[0] - shoulder.X, p[1] - shoulder.Y);
      const k = d > reachable - 1 ? (reachable - 1) / d : 1;
      return [shoulder.X + (p[0] - shoulder.X) * k, shoulder.Y + (p[1] - shoulder.Y) * k];
    };
    let want = 0;
    if (pointer && shoulder && mine && !onHerself(frame, pointer)) {
      const d = Math.hypot(pointer[0] - shoulder.X, pointer[1] - shoulder.Y);
      // Out to her side she reaches however far it is, leaning out after it (`leanOut`).
      want = outAside(frame, side, pointer)
        ? 1
        : Math.min(1, Math.max(0, (reachable + TOUCH_FADE - d) / TOUCH_FADE));
      // Nor where the elbow would have to point out or up: the arm can't get there. A straight
      // arm, at the edge of her reach and beyond, points anywhere.
      if (want > 0) {
        const [, , , miss = 0] = sample(
          tables.arm[side],
          toNeutral(frame, side, within(pointer), state.angles["clavicle" + side]),
        );
        const fits = Math.min(1, Math.max(0, (MISS_FADE - miss) / (MISS_FADE - MISS_OK)));
        const straight = Math.min(1, Math.max(0, (d - reachable + STRAIGHT_FROM) / STRAIGHT_FROM));
        want *= fits + (1 - fits) * straight;
      }
    }
    arm.touch = settle(arm.touch, want, dt);
    if (!shoulder || arm.touch < 0.01) {
      arm.hand = null;
      return null;
    }
    // The fingertips follow the pointer only on its own side; once it has gone over, they stay put.
    if (pointer && mine) {
      const k = 1 - Math.exp(-dt / BODY_LAG);
      arm.hand = arm.hand
        ? [
            arm.hand[0] + (pointer[0] - arm.hand[0]) * k,
            arm.hand[1] + (pointer[1] - arm.hand[1]) * k,
          ]
        : [...pointer];
    }
    const tip = arm.hand;
    if (!tip) return null;
    const [solved = 0, bent = 0, turn = 0] = sample(
      tables.arm[side],
      toNeutral(frame, side, within(tip), state.angles["clavicle" + side]),
    );
    // Past her reach the arm goes straight, pointing at the pointer from the shoulder.
    let [upper, lower] = [solved, bent];
    if (shoulder) {
      const d = Math.hypot(tip[0] - shoulder.X, tip[1] - shoulder.Y);
      const straight = Math.min(1, Math.max(0, (d - reachable + STRAIGHT_FROM) / STRAIGHT_FROM));
      if (straight > 0) {
        // Aim the straight arm, shoulder to wrist, at the pointer; the collarbone moves with the
        // arm (its driver), so a few passes settle it.
        let pointing = state.angles["upper" + side] ?? 0;
        for (let pass = 0; pass < AIM_PASSES; pass++) {
          const trial = shoulders({
            ...state,
            angles: { ...state.angles, ["upper" + side]: pointing, ["lower" + side]: 0 },
          });
          const posed = skeleton(rig, trial.angles, trial.controls, trial.skins);
          const from = posed.find((f) => f.id === "upper" + side);
          const to = posed.find((f) => f.id === "wrist" + side);
          if (!from || !to) break;
          const now = Math.atan2(to.Y - from.Y, to.X - from.X);
          const aim = Math.atan2(tip[1] - from.Y, tip[0] - from.X);
          let delta = ((aim - now) * 180) / Math.PI;
          delta -= 360 * Math.round(delta / 360);
          pointing += delta;
        }
        upper += (pointing - upper) * straight;
        lower *= 1 - straight;
      }
    }
    const mix = (bone: string, to: number) => {
      const from = state.angles[bone] ?? 0;
      return { [bone]: from + (to - from) * arm.touch };
    };
    return {
      ...mix("upper" + side, upper),
      ...mix("lower" + side, lower),
      ...mix("wrist" + side, turn),
    };
  }

  /**
   * Leg angles that lift one foot `height` px. The knee bends outwards, the foot staying under
   * the hip; as `stretch` goes to 1 the knee may bend less and less, down to `KNEE_BEND` degrees,
   * and the leg swings outwards at the hip for the rest. The foot stays level, but for its toes
   * tipping down by `TOE_DROP` scaled by `amount`.
   */
  function liftLeg(state: MeshPose, side: Side, height: number, amount: number, stretch: number) {
    const [thigh, shin, foot] = [`thigh${side}`, `shin${side}`, `foot${side}`];
    const out = AWAY[side];
    const angles = state.angles;
    const [hip = 0, bend = 0] = sample(tables.lift[side], [height, stretch]);
    // Toes point away from the body, so tipping them down turns the foot towards it.
    return {
      [thigh]: (angles[thigh] ?? 0) + out * (hip + bend / 2),
      [shin]: (angles[shin] ?? 0) - out * bend,
      [foot]: (angles[foot] ?? 0) - out * (hip - bend / 2) - out * TOE_DROP * amount,
    };
  }

  /**
   * Her weight moves over the `standing` foot as the other leg lifts (by `amount`): the hips slide
   * `WEIGHT_SHIFT` of the way across to over that ankle, the standing leg staying straight and
   * tipping about its ankle (so the hips drop a little as they go), its foot where it was.
   */
  function shiftWeight(state: MeshPose, standing: Side, amount: number): MeshPose {
    const [dx = 0, dy = 0, thigh = 0, shin = 0] = sample(tables.weight[standing], [amount]);
    const controls = moveHips(state.controls, dx, dy);
    return {
      ...state,
      controls,
      angles: { ...state.angles, ["thigh" + standing]: thigh, ["shin" + standing]: shin },
    };
  }

  /** The arm on `side` lifts out for balance, by `amount` of the way. */
  function balance(angles: MeshPose["angles"], side: Side, amount: number) {
    if (amount < 0.005) return {};
    const turn = (bone: string, deg: number) => ({
      [bone + side]: (angles[bone + side] ?? 0) + AWAY[side] * deg * amount,
    });
    return {
      ...turn("upper", BALANCE_UPPER),
      ...turn("lower", BALANCE_LOWER),
      ...turn("wrist", BALANCE_WRIST),
    };
  }

  /**
   * She leans out after a pointer past her reach, beside and beyond her foot on one side (see
   * `LUNGE_RANGE`): one side at a time, changing only once she is upright, and never while a foot
   * is up dodging the pointer.
   */
  function leanOut(state: MeshPose, dt: number): MeshPose {
    const frame = skeleton(rig, state.angles, state.controls, state.skins);
    let target = 0;
    let toward: Side | null = null;
    if (pointer && !onHerself(frame, pointer)) {
      const side: Side = pointer[0] < rig.width / 2 ? "L" : "R";
      const shoulder = frame.find((f) => f.id === "upper" + side);
      if (shoulder && outAside(frame, side, pointer)) {
        const [dx, dy] = [pointer[0] - shoulder.X, pointer[1] - shoulder.Y];
        const d = Math.hypot(dx, dy) || 1;
        const beyond = (d - armLength(rig, side) - HAND) / LUNGE_RANGE;
        target = Math.max(0, Math.min(1, beyond)) * (Math.abs(dx) / d);
        toward = side;
      }
    }
    const grounded = legs.L.lift < GROUNDED && legs.R.lift < GROUNDED;
    if (lunge.amount < GROUNDED && lunge.toward < GROUNDED)
      lunge.side = target > 0 && grounded ? toward : null;
    const want = toward !== null && toward === lunge.side ? target : 0;
    const k = 1 - Math.exp(-dt / ((want > lunge.toward ? LUNGE_RISE : LUNGE_DROP) / 2));
    lunge.toward += (want - lunge.toward) * k;
    lunge.amount += (lunge.toward - lunge.amount) * k;
    const front = lunge.side;
    shrugs.L = 0;
    shrugs.R = 0;
    if (!front || lunge.amount < GROUNDED) return state;
    const back: Side = front === "L" ? "R" : "L";
    const a = lunge.amount;
    // Turning by `s * deg` tips the top of a bone towards the front side.
    const s = -AWAY[front];
    const add = (bone: string, deg: number) => ({
      [bone]: (state.angles[bone] ?? 0) + s * deg * a,
    });
    const plant = frame.find((f) => f.id === "foot" + front);
    shrugs[front] = s * LUNGE_REACH * a;
    shrugs[back] = s * LUNGE_HIKE * a;
    const lifted = balance(state.angles, back, a * LUNGE_BALANCE);
    const reachBack = {
      ...lifted,
      ["upper" + back]: (lifted["upper" + back] ?? 0) + s * LUNGE_ARM * a,
      ["lower" + back]: (state.angles["lower" + back] ?? 0) * (1 - a),
    };
    const tilt = LUNGE_TILT * a;
    let out: MeshPose = {
      ...state,
      angles: {
        ...state.angles,
        ...add("hip", LUNGE_TILT),
        ...add("spine", LUNGE_WAIST),
        ...add("chest", LUNGE_CHEST),
        // The front leg stays upright under the tipped pelvis; the back one swings out from it.
        ["thigh" + front]: (state.angles["thigh" + front] ?? 0) - s * tilt,
        ["shin" + front]: state.angles["shin" + front] ?? 0,
        ...add("thigh" + back, LUNGE_SWING - LUNGE_TILT + LUNGE_KNEE / 2),
        ...add("shin" + back, -LUNGE_KNEE),
        ...add("foot" + back, -LUNGE_SWING / 2),
        // The back arm reaches back along her line: the balance pose, lower, its elbow straight.
        ...reachBack,
      },
      head: state.head - s * LUNGE_LOOK * a,
    };
    // The front foot stays where it stood.
    const moved = skeleton(rig, out.angles, out.controls, out.skins).find(
      (f) => f.id === "foot" + front,
    );
    if (plant && moved)
      out = { ...out, controls: moveHips(out.controls, plant.X - moved.X, plant.Y - moved.Y) };
    return out;
  }

  /** A leg lifts its foot a little while the pointer is under it; the other stays down. */
  function liftLegs(state: MeshPose, dt: number): MeshPose {
    const frame = skeleton(rig, state.angles, state.controls, state.skins);
    const at = (id: string) => frame.find((f) => f.id === id);
    const across: Record<Side, number> = { L: Infinity, R: Infinity };
    for (const side of ["L", "R"] as const) {
      const hip = at("thigh" + side);
      const knee = at("shin" + side);
      const ankle = at("foot" + side);
      const toe = at("toe" + side);
      if (!pointer || !hip || !knee || !ankle || !toe) continue;
      const { top, bottom } = legBands(hip, knee, ankle, toe);
      const low = pointer[1] > top && pointer[1] < bottom;
      if (low) across[side] = Math.abs(pointer[0] - (ankle.X + toe.X) / 2);
    }
    // Only the leg nearer across, if the pointer is under it; it lifts once the other is down.
    const nearer: Side = across.L <= across.R ? "L" : "R";
    const under = across[nearer] < LEG_NEAR ? nearer : null;
    for (const side of ["L", "R"] as const) {
      const leg = legs[side];
      const other = legs[side === "L" ? "R" : "L"];
      const upright = lunge.amount < GROUNDED && lunge.toward < GROUNDED;
      const want = side === under && other.lift < GROUNDED && upright;
      const k = 1 - Math.exp(-dt / ((want ? LEG_RISE : LEG_DROP) / 2));
      leg.toward += ((want ? 1 : 0) - leg.toward) * k;
      leg.lift += (leg.toward - leg.lift) * k;
      const [hip, knee, ankle, toe] = ["thigh", "shin", "foot", "toe"].map((b) => at(b + side));
      if (want && pointer && hip && knee && ankle && toe) {
        // The sole clears the pointer, within the lift's limits, easing as the leg does.
        const { sole, eased } = legBands(hip, knee, ankle, toe);
        const k = 1 - Math.exp(-dt / LEG_RISE);
        const to = Math.max(LIFT_MIN, Math.min(LIFT_MAX, sole + CLEAR - pointer[1]));
        leg.height += (to - leg.height) * k;
        // Too high to hop over: the leg reaches out straight instead.
        const up = (eased - pointer[1]) / STRETCH_OVER;
        leg.stretch += (Math.max(0, Math.min(1, up)) - leg.stretch) * k;
      }
    }
    const lifted = (["L", "R"] as const).find((side) => legs[side].lift >= GROUNDED);
    if (!lifted) return state;
    const standing: Side = lifted === "L" ? "R" : "L";
    let out = shiftWeight(state, standing, legs[lifted].lift);
    const leg = legs[lifted];
    const poise = leg.lift * (BALANCE_RAISED + (1 - BALANCE_RAISED) * leg.stretch);
    out = {
      ...out,
      angles: {
        ...out.angles,
        ...liftLeg(out, lifted, leg.height * leg.lift, leg.lift, leg.stretch),
        ...balance(out.angles, standing, poise),
        // The near arm a little too, unless it is reaching for the pointer.
        ...balance(out.angles, lifted, poise * BALANCE_NEAR * (1 - arms[lifted].touch)),
      },
    };
    return out;
  }

  /** A relaxed hand (no shape posed) opens while the pointer is next to it. */
  function openHands(state: MeshPose): MeshPose {
    const frame = skeleton(rig, state.angles, state.controls, state.skins);
    const skins = { ...state.skins };
    for (const side of ["L", "R"] as const) {
      const hand = "hand" + side;
      const wrist = frame.find((f) => f.id === "wrist" + side);
      const elbow = frame.find((f) => f.id === "lower" + side);
      if (!pointer || !wrist || !elbow || (skins[hand] ?? "original") !== "original") {
        open[side] = false;
        continue;
      }
      // Along the hand: the bind direction from elbow to wrist, turned as the wrist is turned.
      const along = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) + wrist.a;
      const middle: Point = [
        wrist.X + HAND_MIDDLE * Math.cos(along),
        wrist.Y + HAND_MIDDLE * Math.sin(along),
      ];
      const d = Math.hypot(pointer[0] - middle[0], pointer[1] - middle[1]);
      open[side] = d < HAND_OPEN + (open[side] ? HAND_CLOSE : 0);
      if (open[side]) skins[hand] = "palm";
    }
    return { ...state, skins };
  }

  return {
    /** The pointer in bind coordinates, or null when it has left the page. */
    point(at: Point | null) {
      pointer = at;
    },
    /** Shows an emotion from `time` (ms) for two seconds. */
    show(name: string, time: number) {
      emotion = { name, start: time };
    },
    /** The emotion on screen at `time`, if any. */
    emotionAt(time: number) {
      return emotion && time - emotion.start < EMOTION_MS ? emotion.name : null;
    },
    /** The pose to draw at `time` (ms) for the shown pose `state`. */
    frame(state: MeshPose, time: number, settings: Settings): MeshPose {
      const dt = last === null ? 0 : Math.min(Math.max(time - last, 0), 100);
      last = time;
      const look: Look = settings.follow && pointer ? lookAt(eyes, pointer) : NO_LOOK;
      const k = 1 - Math.exp(-dt / HEAD_LAG);
      head = {
        yaw: head.yaw + (look.yaw - head.yaw) * k,
        pitch: head.pitch + (look.pitch - head.pitch) * k,
        tilt: head.tilt + (look.tilt - head.tilt) * k,
      };
      const grin = Math.min(1, Math.max(0, (lunge.amount - GRIN_FROM) / (GRIN_FULL - GRIN_FROM)));
      smile += (Math.max(look.smile, grin) - smile) * (1 - Math.exp(-dt / SMILE_LAG));
      const b = 1 - Math.exp(-dt / BODY_LAG);
      body = {
        lean: body.lean + (look.lean - body.lean) * b,
        twist: body.twist + (look.twist - body.twist) * b,
      };
      arms.L.reach = settle(arms.L.reach, Math.max(0, look.reach), dt);
      arms.R.reach = settle(arms.R.reach, Math.max(0, -look.reach), dt);
      // The smile form at opening 0 is the shut mouth, so it opens smoothly into the smile.
      const smiling =
        settings.mouth && smile > 0.005 && (state.skins.mouth ?? "closed") === "closed";
      const neck = state.angles.neck ?? 0;
      const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
      // The shoulders turn with part of the head's turn, and the lean runs down the spine and
      // neck; the head takes the rest, so the face ends up where the look puts it.
      const spineTwist = twistKey("spine");
      const lean = (bone: string, share: number) => (state.angles[bone] ?? 0) + share * head.tilt;
      let out: MeshPose = {
        ...state,
        head: clamp(state.head + (1 - SHOULDER_TURN) * head.yaw, headLimit),
        angles: {
          ...state.angles,
          spine: lean("spine", SPINE_LEAN) + body.lean,
          neck: lean("neck", NECK_LEAN),
          head:
            (state.angles.head ?? 0) -
            (1 - NECK_CARRY) * neck +
            (1 - SPINE_LEAN - NECK_LEAN) * head.tilt,
          ...reachOut(state.angles, "L", arms.L.reach, body.lean),
          ...reachOut(state.angles, "R", arms.R.reach, body.lean),
        },
        skins: smiling ? { ...state.skins, mouth: "smile" } : state.skins,
        controls: {
          ...state.controls,
          ...(smiling ? { jaw: Math.round(FULL_SMILE * smile) } : {}),
          ...look.gaze,
          [HEAD_PITCH]: clamp((state.controls[HEAD_PITCH] ?? 0) + head.pitch, PITCH_LIMIT),
          [spineTwist]: clamp(
            (state.controls[spineTwist] ?? 0) + SHOULDER_TURN * head.yaw + body.twist,
            spineLimit,
          ),
        },
      };
      out = leanOut(out, dt);
      for (const side of ["L", "R"] as const) {
        const toward = touchAt(out, side, dt);
        if (toward) out = { ...out, angles: { ...out.angles, ...toward } };
      }
      out = shoulders(out);
      out = liftLegs(out, dt);
      out = openHands(out);
      if (emotion) {
        const t = time - emotion.start;
        if (t >= EMOTION_MS) emotion = null;
        else out = withEmotion(out, EMOTIONS[emotion.name], emotionWeight(t, EMOTION_MS));
      }
      blink ??= time + nextBlinkIn();
      if (time >= blink + BLINK_MS) blink = time + nextBlinkIn();
      if (!emotion) out = withBlink(out, time - blink);
      if (settings.hair) {
        const swing = hair(out, dt / 1000, time / 1000);
        const angles = { ...out.angles };
        for (const [id, v] of Object.entries(swing)) angles[id] = (angles[id] ?? 0) + v;
        out = { ...out, angles };
      }
      return out;
    },
  };
}
