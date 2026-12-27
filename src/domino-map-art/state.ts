// 選んだ絵と設定から、積み方を決める
import { useEffect, useMemo, useState } from "preact/hooks";
import { autoMask, kindsOf, readMask } from "./cells.ts";
import { type Picture, toPicture } from "./color.ts";
import { type Fall, fallTimes } from "./fall.ts";
import { type Fit, readImage, toRgba } from "./image.ts";
import { makePlan, type Plan, PlanError, type Shape } from "./plan.ts";
import { t } from "./i18n.ts";

/** 選んだ画像。before ははじめに見える絵、after は落ちたあとの絵、mask はマスの種類 */
export type Slot = "before" | "after" | "mask";

export interface Picked {
  readonly name: string;
  readonly sample: boolean;
  /** 選んだ画像か、ページの中で直したあとの 1 マスずつの値 (絵なら COLORS、マスクなら ROLES の番号) */
  readonly source: ImageBitmap | HTMLImageElement | Uint8Array;
}

export type Images = Readonly<Partial<Record<Slot, Picked>>>;

export interface Settings {
  readonly fit: Fit;
  readonly dither: boolean;
  readonly shape: Shape;
  readonly fewer: boolean;
  readonly light: boolean;
  /** 落ちたあとの絵ができる高さ (Y 座標) */
  readonly floorY: number;
  /** ブロックを置ける、いちばん上の高さ (Y 座標) */
  readonly topY: number;
  readonly seed: number;
}

/** オーバーワールドで置ける範囲。床のブロックを、絵の 1 段下に置く */
export const MIN_FLOOR_Y = -63;
export const MAX_TOP_Y = 319;

const INITIAL: Settings = { fit: "cover", dither: false, shape: "tall", fewer: false, light: true, floorY: 63, topY: MAX_TOP_Y, seed: 1 };

const SAMPLE = "/apps/domino-map-art/";
/** 2025 年のイベントで使った絵 (https://github.com/narumincho/morino-party-web-edit/tree/main/deno/2024-to-2025) */
const loadSample = async (): Promise<Images> => {
  const pick = async (file: string, name: string): Promise<Picked> => {
    const res = await fetch(`${SAMPLE}${file}.png`);
    if (!res.ok) throw new Error(`${res.status} ${res.url}`);
    return { name, source: await readImage(await res.blob()), sample: true };
  };
  const [before, after, mask] = await Promise.all([pick("sample-2024", "2024"), pick("sample-2025", "2025"), pick("sample-mask", "2024→2025")]);
  return { before, after, mask };
};

export type Result = { readonly plan: Plan; readonly fall: Fall } | { readonly error: string };

const errorText = (error: unknown): string => {
  if (!(error instanceof PlanError)) throw error;
  return error.reason === "same"
    ? t(
      "2 枚の絵に、違うところがありません。16 色にすると同じになる絵のときは、別の絵にするか、「色を混ぜる」を入れてください。",
      "The two pictures have no differences. If they turn out the same in 16 colors, choose another picture or turn on “Mix colors”.",
      "La du bildoj ne diferencas. Se ili fariĝas samaj en 16 koloroj, elektu alian bildon aŭ ŝaltu “Miksi kolorojn”.",
    )
    : t(
      "高さが足りません。地面を低くするか、「ブロックを置くいちばん上」を高くしてください。",
      "There is not enough height. Lower the ground, or raise the highest place for blocks.",
      "La alto ne sufiĉas. Malaltigu la grundon, aŭ altigu la plej altan lokon por blokoj.",
    );
};

const pictureOf = ({ source }: Picked, fit: Fit, dither: boolean): Picture => (source instanceof Uint8Array ? source : toPicture(toRgba(source, fit), dither));

export const useMaker = () => {
  const [images, setImages] = useState<Images>({});
  const [settings, setSettings] = useState<Settings>(INITIAL);
  const [problem, setProblem] = useState<string>();
  const { before, after, mask } = images;
  const { fit, dither, shape, fewer, light, floorY, topY, seed } = settings;

  const useSample = () => {
    setProblem(undefined);
    loadSample().then(setImages, () => setProblem(t("サンプルの絵を読み込めませんでした。", "Could not load the sample pictures.", "Ne eblis ŝargi la ekzemplajn bildojn.")));
  };
  useEffect(useSample, []);

  const choose = async (slot: Slot, file: File) => {
    setProblem(undefined);
    try {
      const picked: Picked = { name: file.name, source: await readImage(file), sample: false };
      setImages((now) => {
        const next: Images = { ...now, [slot]: picked };
        // サンプルのマスクは、サンプルの絵のためのもの
        if (slot === "mask" || !now.mask?.sample) return next;
        const { mask: _, ...rest } = next;
        return rest;
      });
    } catch {
      setProblem(t(`「${file.name}」を画像として読み込めませんでした。`, `Could not read “${file.name}” as an image.`, `Ne eblis legi “${file.name}” kiel bildon.`));
    }
  };
  /** ページの中で直したものに置き換える */
  const edit = (slot: Slot, cells: Uint8Array) => setImages((now) => ({ ...now, [slot]: { name: now[slot]?.name ?? "mask.png", source: cells, sample: false } }));
  const swap = () => setImages(({ before, after, ...rest }) => ({ ...rest, ...(after ? { before: after } : {}), ...(before ? { after: before } : {}) }));
  const clearMask = () => setImages(({ mask: _, ...rest }) => rest);

  const beforePicture = useMemo(() => before && pictureOf(before, fit, dither), [before, fit, dither]);
  const afterPicture = useMemo(() => after && pictureOf(after, fit, dither), [after, fit, dither]);
  const kinds = useMemo(() => {
    if (!beforePicture || !afterPicture) return undefined;
    const roles = !mask
      ? autoMask(beforePicture, afterPicture, light)
      : mask.source instanceof Uint8Array
      ? mask.source
      : readMask(toRgba(mask.source, "cover"));
    return kindsOf(roles, beforePicture, afterPicture);
  }, [beforePicture, afterPicture, mask, light]);
  const result = useMemo((): Result | undefined => {
    if (!beforePicture || !afterPicture || !kinds) return undefined;
    try {
      const plan = makePlan({ before: beforePicture, after: afterPicture, kinds, room: topY - floorY, shape, fewer: fewer && !mask, seed });
      return { plan, fall: fallTimes(plan) };
    } catch (error) {
      return { error: errorText(error) };
    }
  }, [beforePicture, afterPicture, kinds, mask, topY, floorY, shape, fewer, seed]);

  return {
    images,
    settings,
    change: (to: Partial<Settings>) => setSettings((now) => ({ ...now, ...to })),
    problem,
    choose,
    edit,
    swap,
    clearMask,
    useSample,
    pictures: { before: beforePicture, after: afterPicture },
    kinds,
    result,
  };
};

export type Maker = ReturnType<typeof useMaker>;
