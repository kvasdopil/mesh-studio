"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./mesh-studio.module.css";

const clamp = (n: number) => Math.max(-100, Math.min(100, Math.round(n)));
const MOVES: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Shared gaze gizmo: the big dot is the mean of both eyes, the small dots each eye. */
export function GazePad({
  left,
  right,
  disabled = false,
  onChange,
}: {
  left: [number, number];
  right: [number, number];
  disabled?: boolean;
  onChange: (x: number, y: number) => void;
}) {
  const active = useRef<number | null>(null);
  const x = (left[0] + right[0]) / 2;
  const y = (left[1] + right[1]) / 2;
  const fromPointer = (e: PointerEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onChange(
      clamp(((e.clientX - box.left) / box.width) * 200 - 100),
      clamp(((e.clientY - box.top) / box.height) * 200 - 100),
    );
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = MOVES[e.key];
    const step = e.shiftKey ? 20 : 5;
    if (e.key === "Home") {
      e.preventDefault();
      onChange(0, 0);
    } else if (move) {
      e.preventDefault();
      onChange(clamp(x + move[0] * step), clamp(y + move[1] * step));
    }
  };
  const dot = ([dx, dy]: [number, number]) => ({ left: `${50 + dx / 2}%`, top: `${50 + dy / 2}%` });
  return (
    <button
      type="button"
      className={styles.gazePad}
      disabled={disabled}
      title={
        disabled
          ? "The eyes follow the cursor. Turn off Follow cursor to set the gaze."
          : "Drag, or use the arrow keys. Home centres the gaze."
      }
      aria-label={`Gaze direction: ${Math.round(x)}% horizontal, ${Math.round(y)}% vertical`}
      data-x={Math.round(x)}
      data-y={Math.round(y)}
      onPointerDown={(e) => {
        if (active.current !== null || e.button !== 0) return;
        active.current = e.pointerId;
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === active.current) fromPointer(e);
      }}
      onLostPointerCapture={() => {
        active.current = null;
      }}
      onKeyDown={onKeyDown}
    >
      <i style={dot([x, y])} />
      <b style={dot(left)} />
      <b style={dot(right)} />
    </button>
  );
}
