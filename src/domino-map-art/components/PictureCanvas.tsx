import { useEffect, useMemo, useRef } from "preact/hooks";
import { paintRgba } from "../cells.ts";
import { COLORS, HIGH_SHADE, LOW_SHADE, type Picture, sideOf } from "../color.ts";
import { imageDataOf } from "../image.ts";

/** 正方形の RGBA をそのまま出す */
export function RgbaCanvas({ rgba, label }: { readonly rgba: Uint8ClampedArray<ArrayBuffer>; readonly label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = useMemo(() => imageDataOf(rgba), [rgba]);
  useEffect(() => ref.current?.getContext("2d")?.putImageData(image, 0, 0), [image]);
  return <canvas ref={ref} className="picture" width={image.width} height={image.height} role="img" aria-label={label} />;
}

type PictureCanvasProps = {
  readonly picture: Picture;
  /** マスごとの高さ。渡すと、地図と同じように、北隣より高いところを明るく、低いところを暗くする */
  readonly heights?: ArrayLike<number>;
  readonly label: string;
};

export function PictureCanvas({ picture, heights, label }: PictureCanvasProps) {
  const rgba = useMemo(() => {
    const size = sideOf(picture);
    return paintRgba(picture.length, (i) => {
      const rise = heights && i >= size ? heights[i]! - heights[i - size]! : 0;
      const shade = rise > 0 ? HIGH_SHADE : rise < 0 ? LOW_SHADE : 1;
      const [r, g, b] = COLORS[picture[i]!]!.rgb;
      return [r * shade, g * shade, b * shade];
    });
  }, [picture, heights]);
  return <RgbaCanvas rgba={rgba} label={label} />;
}
