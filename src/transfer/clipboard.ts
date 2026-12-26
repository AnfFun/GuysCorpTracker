/** The clipboard only takes PNG, so other formats are redrawn as PNG first. */
async function toPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not convert the screenshot'))), 'image/png'));
}

export const copyText = (text: string): Promise<void> => navigator.clipboard.writeText(text);

/** The promise goes into ClipboardItem as it is: Safari refuses a write that starts after an await. */
export const copyImage = (blob: Blob): Promise<void> => navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(blob) })]);

/** Files in a paste, screenshots included. Office apps put a picture of the copied text next to the text itself:
 *  then it is a text. A file copied in Finder comes with its name as the text: then it is still a file. */
export function pastedFiles(d: DataTransfer | null): File[] {
  if (!d) return [];
  const files = [...d.files];
  const names = files.map((f) => f.name);
  const lines = d.getData('text/plain').split(/[\r\n]+/).filter(Boolean);
  return lines.every((l) => names.includes(l)) ? files : [];
}
