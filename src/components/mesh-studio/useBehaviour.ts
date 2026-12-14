"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createBehaviour, type Settings } from "@/lib/character/behaviour.ts";
import { parsePoses, type PoseTables } from "@/lib/character/poseTables.ts";
import { cameraOn } from "@/lib/mesh/draw.ts";
import { publicUrl } from "@/lib/publicUrl.ts";
import type { MeshPose, Rig } from "@/lib/mesh/rig.ts";
import { toBind } from "./screen.ts";

/** Her leg poses, solved ahead of time for the rig (`yarn poses`). */
const POSES_URL = publicUrl("/mesh/poses.json");

/**
 * Runs the character's behaviour (src/lib/character/behaviour.ts) every animation frame: feeds
 * it the pointer and the shown pose, and returns the pose to draw, the emotion on screen and
 * `show` to start one.
 */
export function useBehaviour(
  canvas: RefObject<HTMLCanvasElement | null>,
  rig: Rig | undefined,
  closeup: boolean,
  shown: MeshPose,
  settings: Settings,
) {
  // Without the file (or with a bad one) the poses are solved here, which takes a moment.
  const [poses, setPoses] = useState<PoseTables | "solve" | null>(null);
  useEffect(() => {
    let live = true;
    void fetch(POSES_URL)
      .then(async (r) => (r.ok ? parsePoses(await r.json()) : "solve"))
      .catch(() => "solve" as const)
      .then((p) => {
        if (live) setPoses(p);
      });
    return () => {
      live = false;
    };
  }, []);
  const behaviour = useMemo(
    () => (rig && poses ? createBehaviour(rig, poses === "solve" ? undefined : poses) : null),
    [rig, poses],
  );
  const [drawn, setDrawn] = useState(shown);
  const [emotion, setEmotion] = useState<string | null>(null);
  const latest = useRef({ shown, settings });
  useEffect(() => {
    latest.current = { shown, settings };
  });

  useEffect(() => {
    if (!behaviour || !rig) return;
    const move = (e: PointerEvent) => {
      const el = canvas.current;
      if (el) behaviour.point(toBind(el, cameraOn(rig, closeup, el), e.clientX, e.clientY));
    };
    const leave = () => behaviour.point(null);
    const page = document.documentElement;
    window.addEventListener("pointermove", move);
    page.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      page.removeEventListener("pointerleave", leave);
    };
  }, [behaviour, rig, canvas, closeup]);

  useEffect(() => {
    if (!behaviour) return;
    let frame = 0;
    let key = "";
    const tick = (time: number) => {
      const next = behaviour.frame(latest.current.shown, time, latest.current.settings);
      // Draw again only when something moved.
      const now = JSON.stringify(next);
      if (now !== key) {
        key = now;
        setDrawn(next);
      }
      setEmotion(behaviour.emotionAt(time));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [behaviour]);

  const show = (name: string) => behaviour?.show(name, performance.now());
  return { drawn: behaviour ? drawn : shown, emotion, show };
}
