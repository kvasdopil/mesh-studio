// Warp only the mouth texture around the lip seam. Below the first syllable,
// fade in the compressed mouth from the exact same fully closed attachment.
import type { Layer } from "./rig.ts";

export type TextureBank = ReadonlyMap<string, ImageData>;

export function texture(bank: TextureBank, file: string) {
  const data = bank.get(file);
  if (!data) throw new Error(`Texture not loaded: ${file}`);
  return data;
}

// Only the output canvas is read back. The source pictures stay ordinary (GPU) canvases:
// a willReadFrequently source resamples differently when scaled, changing the pixels.
function context(width: number, height: number, willReadFrequently: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently });
  if (!ctx) throw new Error("Canvas 2D is unavailable");
  return ctx;
}

/** Returns (form, opening 0–100) → mouth texture. 0 closes every form; 65 is the painted original. */
export function mouthAnimator(layer: Layer, bank: TextureBank) {
  const variants = layer.variants ?? {};
  const pictures = new Map<string, HTMLCanvasElement>();
  for (const [name, path] of Object.entries(variants)) {
    const data = texture(bank, path);
    const ctx = context(data.width, data.height, false);
    ctx.putImageData(data, 0, 0);
    pictures.set(name, ctx.canvas);
  }
  const closedFile = variants.closed ?? layer.image;
  const closed = pictures.get("closed");
  const { width, height } = texture(bank, layer.image);
  const ctx = context(width, height, true);
  const cache = new Map<string, ImageData>();
  return (form: string, value: number) => {
    const amount = Math.max(0, Math.min(100, Math.round(value)));
    const shape = pictures.get(form);
    if (form === "closed" || amount === 0 || !shape || !closed) return texture(bank, closedFile);
    if (amount === 65) return texture(bank, variants[form] ?? layer.image);
    const key = form + amount;
    const hit = cache.get(key);
    if (hit) return hit;
    const scale = amount < 65 ? 0.09 + (0.91 * amount) / 65 : 1 + (amount - 65) * 0.003;
    const seam = 19;
    const mix = Math.min(1, amount / 30);
    const eased = mix * mix * (3 - 2 * mix);
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = 1 - eased;
    ctx.drawImage(closed, 0, 0);
    ctx.globalAlpha = eased;
    ctx.drawImage(shape, 0, seam * (1 - scale), width, height * scale);
    ctx.globalAlpha = 1;
    const img = ctx.getImageData(0, 0, width, height);
    cache.set(key, img);
    return img;
  };
}
