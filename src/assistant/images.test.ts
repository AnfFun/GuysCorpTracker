import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fit, readPicture } from './images';

const drawn: number[][] = [];
beforeEach(() => {
  drawn.length = 0;
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3136, height: 1568, close: vi.fn() })));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: (_b: unknown, _x: number, _y: number, w: number, h: number) => drawn.push([w, h]) } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation((type) => `data:${type};base64,QUJD`);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('a picture keeps its proportions and is never enlarged', () => {
  expect(fit(3136, 1568)).toEqual({ w: 1568, h: 784 });
  expect(fit(400, 300)).toEqual({ w: 400, h: 300 });
  expect(fit(1000, 4000)).toEqual({ w: 392, h: 1568 });
  expect(fit(10000, 1, 100)).toEqual({ w: 100, h: 1 });
});

test('a picture becomes a small JPEG for Claude and a thumbnail for the chat', async () => {
  const p = await readPicture(new File(['x'], 'order.png', { type: 'image/png' }));
  expect(p.block).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } });
  expect(p.thumb).toBe('data:image/jpeg;base64,QUJD');
  expect(drawn).toEqual([[1568, 784], [240, 120]]);
});

test('a picture the browser cannot open says so', async () => {
  vi.mocked(createImageBitmap).mockRejectedValue(new DOMException('The source image could not be decoded.'));
  await expect(readPicture(new File(['x'], 'photo.heic', { type: 'image/heic' }))).rejects.toThrow("Couldn't read that picture. Try a PNG or JPEG.");
});
