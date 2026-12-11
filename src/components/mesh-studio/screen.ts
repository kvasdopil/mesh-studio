import type { Camera, Point } from "@/lib/mesh/engine.ts";

/** Bind-space point under a client position on the scene canvas (letterboxed, object-fit: contain). */
export function toBind(
  el: HTMLCanvasElement,
  camera: Camera,
  clientX: number,
  clientY: number,
): Point {
  const box = el.getBoundingClientRect();
  const fit = Math.min(box.width / el.width, box.height / el.height);
  const scale = (fit * el.width) / camera.w;
  const left = box.left + (box.width - el.width * fit) / 2;
  const top = box.top + (box.height - el.height * fit) / 2;
  return [(clientX - left) / scale + camera.x, (clientY - top) / scale + camera.y];
}
