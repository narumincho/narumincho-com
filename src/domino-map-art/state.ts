// 選んだ絵と設定から、積み方を決める
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { autoMask, kindsOf, readMask } from "./cells.ts";
import { type Picture, resize, sideOf, SIZE, toPicture } from "./color.ts";
import { type Fall, fallTimes } from "./fall.ts";
import { type Fit, readImage, toRgba } from "./image.ts";
import { makePlan, type Plan, PlanError } from "./plan.ts";
import { browserStore, type ImageFile, loadSaved, save, type Saved, type SavedPicked, type SavedWork, type Slot, SLOTS, toSavedWork } from "./saved.ts";
import { INITIAL, type Settings } from "./settings.ts";
import { t } from "./i18n.ts";

/** 描けるようにした画像 */
export interface LoadedImage extends ImageFile {
  readonly image: ImageBitmap | HTMLImageElement;
}

export interface Picked extends SavedPicked {
  readonly source: LoadedImage | Uint8Array;
}

export type Images = Readonly<Partial<Record<Slot, Picked>>>;

interface Work extends SavedWork {
  readonly images: Images;
}

/** 絵を読み込む前 */
const EMPTY: Work = { images: {}, size: SIZE };

/** 編集の画面で直しているもの。draft は、前に開いたときの直しかけ */
export interface Editing {
  readonly slot: Slot;
  readonly draft?: Uint8Array;
}

export interface Sample {
  readonly name: string;
  readonly size: number;
  /** 絵の名前と、public/apps/domino-map-art/ の PNG */
  readonly files: Readonly<Record<Slot, readonly [name: string, file: string]>>;
}

export const SAMPLES: readonly [Sample, ...ReadonlyArray<Sample>] = [
  // 2025 年のイベントで使った絵 (https://github.com/narumincho/morino-party-web-edit/tree/main/deno/2024-to-2025)
  { name: "2024→2025", size: SIZE, files: { before: ["2024", "sample-2024"], after: ["2025", "sample-2025"], mask: ["2024→2025", "sample-mask"] } },
  // 地上絵博物館の最上階にあるもの。隠れ鬼の 3D リプレイ (第46回) の、x 3171〜3177、z -2011〜-2005、y 96〜107 のブロックから読んだ
  {
    name: t("小さい 24→ヘビ", "Small 24→snake", "Eta 24→serpento"),
    size: 7,
    files: { before: ["24", "sample-24"], after: [t("ヘビ", "snake", "serpento"), "sample-snake"], mask: ["24→", "sample-24-mask"] },
  },
];

const loadImage = async (blob: Blob): Promise<LoadedImage> => ({ image: await readImage(blob), bytes: await blob.arrayBuffer(), type: blob.type });

const loadSample = async (sample: Sample): Promise<Work> => {
  const pick = async ([name, file]: readonly [name: string, file: string]): Promise<Picked> => {
    const res = await fetch(`/apps/domino-map-art/${file}.png`);
    if (!res.ok) throw new Error(`${res.status} ${res.url}`);
    return { name, source: await loadImage(await res.blob()), sample: file };
  };
  const { files, size } = sample;
  const [before, after, mask] = await Promise.all([pick(files.before), pick(files.after), pick(files.mask)]);
  return { images: { before, after, mask }, size };
};

/** ブラウザに残した絵を、描けるようにする */
const loadWork = async ({ images, size }: SavedWork): Promise<Work> => {
  const sampleFiles = SAMPLES.flatMap(({ files }) => Object.values(files));
  const loaded: Partial<Record<Slot, Picked>> = {};
  await Promise.all(SLOTS.map(async (slot) => {
    const picked = images[slot];
    if (!picked) return;
    const { source, sample } = picked;
    loaded[slot] = {
      // 残したときと、ページの言語が違うことがある
      name: sampleFiles.find(([, file]) => file === sample)?.[0] ?? picked.name,
      sample,
      source: source instanceof Uint8Array ? source : await loadImage(new Blob([source.bytes], { type: source.type })),
    };
  }));
  return { images: loaded, size };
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

const pictureOf = ({ source }: Picked, fit: Fit, size: number, dither: boolean): Picture => (source instanceof Uint8Array ? resize(source, size) : toPicture(toRgba(source.image, fit, size), dither));

export const useMaker = () => {
  const [work, setWork] = useState(EMPTY);
  const { images, size } = work;
  const setImages = (to: (now: Images) => Images) => setWork((now) => ({ ...now, images: to(now.images) }));
  const [settings, setSettings] = useState(INITIAL);
  const [editing, setEditing] = useState<Editing>();
  const [problem, setProblem] = useState<string>();
  const { before, after, mask } = images;
  const { fit, dither, shape, fewer, light, floorY, topY, seed } = settings;

  /** ブラウザに残せなかったもの */
  const [failed, setFailed] = useState<Readonly<Partial<Record<keyof Saved, boolean>>>>({});
  const keep = async <K extends keyof Saved>(key: K, value: Saved[K]) => {
    const ok = await save(browserStore, key, value);
    setFailed((now) => (now[key] ?? false) === !ok ? now : { ...now, [key]: !ok });
  };
  // 開いたときのままなら残さない。読めなかったときに、残っているものをサンプルの絵で消さないため
  const opened = useRef(new WeakSet<object>([EMPTY, INITIAL]));
  useEffect(() => {
    if (!opened.current.has(work)) void keep("work", toSavedWork(work));
  }, [work]);
  useEffect(() => {
    if (!opened.current.has(settings)) void keep("settings", settings);
  }, [settings]);

  const sampleProblem = () => setProblem(t("サンプルの絵を読み込めませんでした。", "Could not load the sample pictures.", "Ne eblis ŝargi la ekzemplajn bildojn."));
  const useSample = (sample: Sample) => {
    setProblem(undefined);
    loadSample(sample).then(setWork, sampleProblem);
  };
  /** 前の続きを開く。残っていなければ、サンプルの絵を開く */
  const open = async () => {
    const saved = await loadSaved(browserStore);
    if (saved.settings) {
      const { settings } = saved;
      opened.current.add(settings);
      setSettings((now) => (now === INITIAL ? settings : now));
    }
    const restored = saved.work && await loadWork(saved.work).catch(() => undefined);
    const lost = saved.broken || (saved.work !== undefined && !restored);
    if (lost) {
      setProblem(t(
        "前の続きの絵を読み込めなかったので、サンプルの絵を開きました。",
        "Could not load your previous pictures, so the sample is shown.",
        "Ne eblis ŝargi viajn antaŭajn bildojn, do la ekzemplo estas montrata.",
      ));
    }
    const first = restored ?? await loadSample(SAMPLES[0]).catch(() => undefined);
    if (!first) return sampleProblem();
    opened.current.add(first);
    setWork((now) => (now === EMPTY ? first : now));
    const { draft } = saved;
    if (draft && !lost && sideOf(draft.cells) === first.size) setEditing((now) => now ?? { slot: draft.slot, draft: draft.cells });
  };
  useEffect(() => void open(), []);

  const choose = async (slot: Slot, file: File) => {
    setProblem(undefined);
    try {
      const picked: Picked = { name: file.name, source: await loadImage(file), sample: undefined };
      setWork(({ images: now, size }) => {
        const next: Images = { ...now, [slot]: picked };
        if (slot === "mask") return { images: next, size };
        // 小さいサンプルから選んだときも、地図 1 枚の大きさにする
        if (!now.mask?.sample) return { images: next, size: SIZE };
        // サンプルのマスクは、サンプルの絵のためのもの
        const { mask: _, ...rest } = next;
        return { images: rest, size: SIZE };
      });
    } catch {
      setProblem(t(`「${file.name}」を画像として読み込めませんでした。`, `Could not read “${file.name}” as an image.`, `Ne eblis legi “${file.name}” kiel bildon.`));
    }
  };
  /** ページの中で直したものに置き換える */
  const edit = (slot: Slot, cells: Uint8Array) => setImages((now) => ({ ...now, [slot]: { name: now[slot]?.name ?? "mask.png", source: cells, sample: undefined } }));
  /** 編集の画面で直すたびに残す。cells がなければ、何も直していない */
  const keepDraft = (slot: Slot, cells: Uint8Array | undefined) => void keep("draft", cells && { slot, cells });
  const closeEditor = () => {
    setEditing(undefined);
    void keep("draft", undefined);
  };
  const swap = () => setImages(({ before, after, ...rest }) => ({ ...rest, ...(after ? { before: after } : {}), ...(before ? { after: before } : {}) }));
  const clearMask = () => setImages(({ mask: _, ...rest }) => rest);

  const beforePicture = useMemo(() => before && pictureOf(before, fit, size, dither), [before, fit, size, dither]);
  const afterPicture = useMemo(() => after && pictureOf(after, fit, size, dither), [after, fit, size, dither]);
  const kinds = useMemo(() => {
    if (!beforePicture || !afterPicture) return undefined;
    const roles = !mask
      ? autoMask(beforePicture, afterPicture, light)
      : mask.source instanceof Uint8Array
      ? resize(mask.source, size)
      : readMask(toRgba(mask.source.image, "cover", size));
    return kindsOf(roles, beforePicture, afterPicture);
  }, [beforePicture, afterPicture, mask, size, light]);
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
    /** いまの内容を、ブラウザに残せていない */
    unsaved: Object.values(failed).some(Boolean),
    editing,
    openEditor: (slot: Slot) => setEditing({ slot }),
    keepDraft,
    closeEditor,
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
