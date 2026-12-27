import { useEffect, useMemo, useRef } from "preact/hooks";
import { paintRgba } from "../cells.ts";
import { COLORS, HIGH_SHADE, LOW_SHADE, type Picture, SIZE } from "../color.ts";

/** SIZE x SIZE の RGBA をそのまま出す */
export function RgbaCanvas({ rgba, label }: { readonly rgba: Uint8ClampedArray<ArrayBuffer>; readonly label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => ref.current?.getContext("2d")?.putImageData(new ImageData(rgba, SIZE, SIZE), 0, 0), [rgba]);
  return <canvas ref={ref} className="picture" width={SIZE} height={SIZE} role="img" aria-label={label} />;
}

type PictureCanvasProps = {
  readonly picture: Picture;
  /** マスごとの高さ。渡すと、地図と同じように、北隣より高いところを明るく、低いところを暗くする */
  readonly heights?: ArrayLike<number>;
  readonly label: string;
};

export function PictureCanvas({ picture, heights, label }: PictureCanvasProps) {
  const rgba = useMemo(() =>
    paintRgba((i) => {
      const rise = heights && i >= SIZE ? heights[i]! - heights[i - SIZE]! : 0;
      const shade = rise > 0 ? HIGH_SHADE : rise < 0 ? LOW_SHADE : 1;
      const [r, g, b] = COLORS[picture[i]!]!.rgb;
      return [r * shade, g * shade, b * shade];
    }), [picture, heights]);
  return <RgbaCanvas rgba={rgba} label={label} />;
}
