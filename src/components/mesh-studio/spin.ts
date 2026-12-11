"use client";

import { useEffect, useRef } from "react";
import type { MeshPose } from "@/lib/mesh/rig.ts";

/** The Body turn's limit in degrees: past it the side curls cut across the cheek and the face doubles. */
export const BODY_LIMIT = 35;
/** Degrees of turn per CSS pixel of horizontal drag. */
const SPIN = 0.2;

/**
 * Ctrl-drag anywhere in the window turns her whole figure left or right (the Body turn).
 * The press is taken from whatever lies under it, and Ctrl-click opens no context menu
 * (on a Mac, Ctrl-click is a right click).
 */
export function useSpin(body: number, edit: (change: (m: MeshPose) => MeshPose) => void) {
  const latest = useRef({ body, edit });
  useEffect(() => {
    latest.current = { body, edit };
  });
  useEffect(() => {
    let hold: { pointer: number; x: number; body: number } | null = null;
    const down = (e: PointerEvent) => {
      if (!e.ctrlKey || e.button !== 0 || hold) return;
      e.preventDefault();
      e.stopPropagation();
      hold = { pointer: e.pointerId, x: e.clientX, body: latest.current.body };
      document.documentElement.style.cursor = "ew-resize";
    };
    const move = (e: PointerEvent) => {
      if (hold?.pointer !== e.pointerId) return;
      e.preventDefault();
      const turn = hold.body + (e.clientX - hold.x) * SPIN;
      const next = Math.round(Math.max(-BODY_LIMIT, Math.min(BODY_LIMIT, turn)));
      latest.current.edit((m) => (m.body === next ? m : { ...m, body: next }));
    };
    const up = (e: PointerEvent) => {
      if (hold?.pointer !== e.pointerId) return;
      hold = null;
      document.documentElement.style.cursor = "";
    };
    const menu = (e: MouseEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    window.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("contextmenu", menu, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("contextmenu", menu, { capture: true });
    };
  }, []);
}
