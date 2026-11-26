/**
 * Compress a camera photo on the phone to roughly 200 KB before storing it,
 * so 1 GB of free storage holds ~5,000 photos (plan §2).
 */
export async function compressImage(
  file: Blob,
  { maxSide = 1280, targetBytes = 200_000 } = {},
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  let quality = 0.82;
  let blob = await toJpeg(canvas, quality);
  while (blob.size > targetBytes && quality > 0.4) {
    quality -= 0.12;
    blob = await toJpeg(canvas, quality);
  }
  return blob;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode image"))),
      "image/jpeg",
      quality,
    ),
  );
}

/** Business cards keep more resolution so small print stays readable. */
export const compressCard = (file: Blob) => compressImage(file, { maxSide: 1800, targetBytes: 400_000 });
