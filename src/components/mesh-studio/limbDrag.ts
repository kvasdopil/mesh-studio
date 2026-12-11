"use client";

import { useRef, type PointerEvent, type RefObject } from "react";
import { cameraFor, cameraOn } from "@/lib/mesh/draw.ts";
import { pose, turnedX, type Point } from "@/lib/mesh/engine.ts";
import { NOSE } from "@/lib/character/emotions.ts";
import { aim, grabPoint, HANDLES, LIMBS, posed, reach } from "@/lib/mesh/ik.ts";
import type { MeshPose, Rig } from "@/lib/mesh/rig.ts";
import { toBind } from "./screen.ts";

/** How close to a wrist or ankle a press grabs it, in bind pixels of the full-body view. */
const GRAB = 18;
/** How far the pointer moves, in CSS pixels, before a press becomes a drag. */
const SLOP = 4;

type Hold = { pointer: number; from: [number, number]; moved: boolean } & (
  | { kind: "limb"; end: string }
  | { kind: "turn"; bone: string; held: Point; offset: Point }
);
type Grab =
  | { kind: "nose" }
  | { kind: "limb"; end: string }
  | { kind: "turn"; bone: string; lever?: Point };

/**
 * Pointer handlers for the scene canvas. Drag a hand or a foot: the two bones above it
 * follow by inverse kinematics. Drag the head, neck, hair, chest or pelvis: that bone turns
 * towards the pointer. A click without dragging calls `tap` with the end bone of a hand or a
 * foot, or the bone of a body area; a click on the nose calls `nose`. `grab` gets the bone the
 * panel selects. A press with Ctrl held is left to the scene turn (`useSpin`).
 */
export function useLimbDrag(
  canvas: RefObject<HTMLCanvasElement | null>,
  rig: Rig | undefined,
  closeup: boolean,
  shown: MeshPose,
  edit: (change: (m: MeshPose) => MeshPose) => void,
  on: {
    grab: (bone: string) => void;
    tap: (part: string) => void;
    nose: () => void;
  },
) {
  const hold = useRef<Hold | null>(null);
  // The framed figure (or face), whatever the canvas shape: grab radii scale with it.
  const camera = rig ? cameraFor(rig, closeup) : null;
  const point = (e: PointerEvent<HTMLCanvasElement>) =>
    rig && canvas.current
      ? toBind(canvas.current, cameraOn(rig, closeup, canvas.current), e.clientX, e.clientY)
      : null;
  const facing = (bone: string, x: number, y: number): Point => {
    if (!rig) return [x, y];
    const [X, Y] = posed(rig, shown, bone, [x, y]);
    const z = rig.bones.find((b) => b[0] === bone)?.[4] ?? 4;
    return [turnedX(X, z, (shown.body * Math.PI) / 180), Y];
  };
  /** What a press at the pointer would grab: the nose, a hand or a foot, then the body. */
  const hit = (e: PointerEvent<HTMLCanvasElement>): Grab | null => {
    const at = point(e);
    if (!rig || !camera || !at) return null;
    const zoom = camera.w / rig.width;
    const nose = facing(NOSE.bone, NOSE.x, NOSE.y);
    if (Math.hypot(nose[0] - at[0], nose[1] - at[1]) < NOSE.radius) return { kind: "nose" };
    const { bones } = pose(rig, shown.angles, shown.head, shown.body, shown.controls, shown.skins);
    let end: string | null = null;
    let nearest = GRAB * zoom;
    for (const [i, [id]] of rig.bones.entries()) {
      const [x, y] = bones[i] ?? [Infinity, Infinity];
      const d = Math.hypot(x - at[0], y - at[1]);
      if (LIMBS[id] && d < nearest) [end, nearest] = [id, d];
    }
    if (end) return { kind: "limb", end };
    let best: Grab | null = null;
    let closest = 1;
    for (const h of HANDLES) {
      const [x, y] = facing(h.bone, h.x, h.y);
      const d = Math.hypot(x - at[0], y - at[1]) / h.radius;
      if (d < closest) {
        best = {
          kind: "turn",
          bone: h.bone,
          ...("lever" in h && { lever: [...h.lever] as Point }),
        };
        closest = d;
      }
    }
    return best;
  };
  // A lever is steered by the pointer's movement; other areas follow the grabbed point.
  const turnHold = (bone: string, at: Point, lever?: Point) => {
    if (!rig || !lever)
      return { held: rig ? grabPoint(rig, shown, bone, at) : at, offset: [0, 0] as Point };
    const [x, y] = facing(bone, ...lever);
    return { held: lever, offset: [x - at[0], y - at[1]] as Point };
  };
  const drag = (e: PointerEvent<HTMLCanvasElement>, now: Hold) => {
    const at = point(e);
    if (!rig || !at) return;
    edit((m) => ({
      ...m,
      angles: {
        ...m.angles,
        ...(now.kind === "limb"
          ? reach(rig, m, now.end, at)
          : aim(rig, m, now.bone, now.held, [at[0] + now.offset[0], at[1] + now.offset[1]])),
      },
    }));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => {
      if (hold.current || e.button !== 0 || e.ctrlKey || !rig) return;
      const grab = hit(e);
      const at = point(e);
      if (!grab || !at) return;
      if (grab.kind === "nose") return on.nose();
      const press = {
        pointer: e.pointerId,
        from: [e.clientX, e.clientY] as [number, number],
        moved: false,
      };
      hold.current =
        grab.kind === "limb"
          ? { ...press, ...grab }
          : { ...press, ...grab, ...turnHold(grab.bone, at, grab.lever) };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.cursor = "grabbing";
      on.grab(grab.kind === "limb" ? (LIMBS[grab.end]?.[0] ?? grab.end) : grab.bone);
    },
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => {
      const now = hold.current;
      if (now?.pointer === e.pointerId) {
        const far = Math.hypot(e.clientX - now.from[0], e.clientY - now.from[1]) > SLOP;
        if (now.moved || far) drag(e, Object.assign(now, { moved: true }));
      } else if (!now) {
        const grab = hit(e);
        e.currentTarget.style.cursor = !grab ? "" : grab.kind === "nose" ? "pointer" : "grab";
      }
    },
    onPointerUp: (e: PointerEvent<HTMLCanvasElement>) => {
      const now = hold.current;
      if (now?.pointer === e.pointerId && !now.moved)
        on.tap(now.kind === "limb" ? now.end : now.bone);
    },
    onLostPointerCapture: (e: PointerEvent<HTMLCanvasElement>) => {
      hold.current = null;
      e.currentTarget.style.cursor = "";
    },
  };
}
