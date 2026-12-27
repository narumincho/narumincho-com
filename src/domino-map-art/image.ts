// 選んだ画像を、正方形の絵にする。画像はブラウザの外へ送らない

/** 正方形でない画像の置き方。cover は切り抜き、contain は全体を入れて、余りを白くする */
export type Fit = "cover" | "contain";

export const readImage = async (blob: Blob): Promise<ImageBitmap | HTMLImageElement> => {
  try {
    return await createImageBitmap(blob);
  } catch {
    // SVG は、img に読み込まないと描けないブラウザがある
    const image = new Image();
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      if (image.naturalWidth === 0) throw new Error("大きさのない画像です");
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
};

const canvasOf = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
};

/** size x size の RGBA にする */
export const toRgba = (image: ImageBitmap | HTMLImageElement, fit: Fit, size: number): Uint8ClampedArray => {
  let source: CanvasImageSource = image;
  let [w, h] = [image.width, image.height];
  const scale = (width: number, height: number) => (fit === "cover" ? Math.max(size / width, size / height) : Math.min(size / width, size / height));
  // 一度に小さくすると細かいところが抜けるので、半分ずつ小さくする
  while (scale(w, h) < 0.5) {
    const [canvas, context] = canvasOf(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    [source, w, h] = [canvas, canvas.width, canvas.height];
  }
  const [, context] = canvasOf(size, size);
  const k = scale(w, h);
  // ドット絵は、ぼかさずに大きくする
  context.imageSmoothingEnabled = k < 1;
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.drawImage(source, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
  return context.getImageData(0, 0, size, size).data;
};

/** 正方形の RGBA を、描けるようにする */
export const imageDataOf = (rgba: Uint8ClampedArray<ArrayBuffer>): ImageData => new ImageData(rgba, Math.sqrt(rgba.length / 4));

/** ファイルとして保存する */
export const download = (content: BlobPart, type: string, name: string): void => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const pngOf = async (rgba: Uint8ClampedArray<ArrayBuffer>): Promise<Blob> => {
  const image = imageDataOf(rgba);
  const [canvas, context] = canvasOf(image.width, image.height);
  context.putImageData(image, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("画像を書き出せませんでした"))), "image/png"));
};
