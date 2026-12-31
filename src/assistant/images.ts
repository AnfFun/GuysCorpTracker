import type Anthropic from '@anthropic-ai/sdk';

const LONGEST = 1568;
const THUMB = 240;

export interface Picture {
  block: Anthropic.Beta.BetaImageBlockParam;
  /** A small data URL for the chat. */
  thumb: string;
}

/** The size a picture is sent in: as it is, or smaller with the same proportions. */
export const fit = (w: number, h: number, max = LONGEST): { w: number; h: number } => {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
};

const drawn = (bmp: ImageBitmap, max: number): string => {
  const { w, h } = fit(bmp.width, bmp.height, max), canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  // JPEG has no transparency: without this it would turn black.
  c.fillStyle = '#fff';
  c.fillRect(0, 0, w, h);
  c.drawImage(bmp, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.9);
};

/** Makes a screenshot small enough to send: digits stay readable, and the request stays short. */
export async function readPicture(file: File): Promise<Picture> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("Couldn't read that picture. Try a PNG or JPEG.");
  }
  try {
    const data = drawn(bmp, LONGEST).split(',')[1];
    return { block: { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, thumb: drawn(bmp, THUMB) };
  } finally {
    bmp.close();
  }
}
