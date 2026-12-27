import { useEffect, useRef } from "preact/hooks";
import { AREA, COLORS, HIGH_SHADE, LOW_SHADE, type Picture, SIZE } from "../color.ts";

type PictureCanvasProps = {
  readonly picture: Picture;
  /** マスごとの高さ。渡すと、地図と同じように、北隣より高いところを明るく、低いところを暗くする */
  readonly heights?: ArrayLike<number>;
  readonly label: string;
};

export function PictureCanvas({ picture, heights, label }: PictureCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const image = context.createImageData(SIZE, SIZE);
    for (let i = 0; i < AREA; i++) {
      const rise = heights && i >= SIZE ? heights[i]! - heights[i - SIZE]! : 0;
      const shade = rise > 0 ? HIGH_SHADE : rise < 0 ? LOW_SHADE : 1;
      const [r, g, b] = COLORS[picture[i]!]!.rgb;
      image.data.set([r * shade, g * shade, b * shade, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
  }, [picture, heights]);
  return <canvas ref={ref} className="picture" width={SIZE} height={SIZE} role="img" aria-label={label} />;
}
