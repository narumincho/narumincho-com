// 開き直しても続きから始められるように、絵・マスク・設定を、このブラウザの中に残す。
// 選んだ画像は localStorage に入らない大きさのことがあるので、IndexedDB を使う
import { ROLES } from "./cells.ts";
import { COLORS, sideOf, SIZE } from "./color.ts";
import { INITIAL, MAX_TOP_Y, MIN_FLOOR_Y, type Settings } from "./settings.ts";

/** 選んだ画像。before ははじめに見える絵、after は落ちたあとの絵、mask はマスの種類 */
export type Slot = "before" | "after" | "mask";
export const SLOTS = ["before", "after", "mask"] as const satisfies ReadonlyArray<Slot>;

/** 画像ファイルの中身。Blob のまま残せないブラウザがあるので、バイト列にする */
export interface ImageFile {
  readonly bytes: ArrayBuffer;
  readonly type: string;
}

export interface SavedPicked {
  readonly name: string;
  /** サンプルの絵のままなら、その PNG の名前 */
  readonly sample: string | undefined;
  /** 選んだ画像か、ページの中で直したあとの 1 マスずつの値 (絵なら COLORS、マスクなら ROLES の番号) */
  readonly source: ImageFile | Uint8Array;
}

export interface SavedWork {
  readonly images: Readonly<Partial<Record<Slot, SavedPicked>>>;
  /** できあがる絵の、1 辺のマスの数 */
  readonly size: number;
}

/** 編集の画面で、「完了」を押す前のもの */
export interface Draft {
  readonly slot: Slot;
  readonly cells: Uint8Array;
}

/** 別々に残すもの。画像は大きいので、設定を変えるたびに書き直さないようにする */
export interface Saved {
  readonly work: SavedWork;
  readonly settings: Settings;
  readonly draft: Draft | undefined;
}

export interface Store {
  readonly get: (key: keyof Saved) => Promise<unknown>;
  readonly put: (key: keyof Saved, value: unknown) => Promise<void>;
}

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields => typeof value === "object" && value !== null;
const isWhole = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

const isCells = (value: unknown, slot: Slot): value is Uint8Array => {
  if (!(value instanceof Uint8Array) || !isWhole(sideOf(value), 1, SIZE)) return false;
  const count = slot === "mask" ? ROLES.length : COLORS.length;
  return value.every((cell) => cell < count);
};

const readPicked = (value: unknown, slot: Slot): SavedPicked | undefined => {
  if (!isObject(value) || typeof value.name !== "string") return undefined;
  const { name, source } = value;
  const sample = typeof value.sample === "string" ? value.sample : undefined;
  if (isCells(source, slot)) return { name, sample, source };
  if (!isObject(source) || !(source.bytes instanceof ArrayBuffer) || typeof source.type !== "string") return undefined;
  return { name, sample, source: { bytes: source.bytes, type: source.type } };
};

/** 1 枚でも読めなければ、ほかの絵と組み合わせが変わってしまうので、全部を読めなかったことにする */
export const readWork = (value: unknown): SavedWork | undefined => {
  if (!isObject(value) || !isObject(value.images) || !isWhole(value.size, 1, SIZE)) return undefined;
  const images: Partial<Record<Slot, SavedPicked>> = {};
  for (const slot of SLOTS) {
    if (value.images[slot] === undefined) continue;
    const picked = readPicked(value.images[slot], slot);
    if (!picked) return undefined;
    images[slot] = picked;
  }
  return { images, size: value.size };
};

/** 読めない項目は、はじめの設定にする */
export const readSettings = (value: unknown): Settings => {
  if (!isObject(value)) return INITIAL;
  const flag = (key: "dither" | "fewer" | "light"): boolean => {
    const saved = value[key];
    return typeof saved === "boolean" ? saved : INITIAL[key];
  };
  const { fit, shape, floorY, topY, seed } = value;
  const isRoom = isWhole(floorY, MIN_FLOOR_Y, MAX_TOP_Y) && isWhole(topY, MIN_FLOOR_Y, MAX_TOP_Y) && floorY < topY;
  return {
    fit: fit === "cover" || fit === "contain" ? fit : INITIAL.fit,
    dither: flag("dither"),
    shape: shape === "tall" || shape === "low" ? shape : INITIAL.shape,
    fewer: flag("fewer"),
    light: flag("light"),
    floorY: isRoom ? floorY : INITIAL.floorY,
    topY: isRoom ? topY : INITIAL.topY,
    seed: isWhole(seed, 0, Number.MAX_SAFE_INTEGER) ? seed : INITIAL.seed,
  };
};

export const readDraft = (value: unknown): Draft | undefined => {
  if (!isObject(value)) return undefined;
  const slot = SLOTS.find((to) => to === value.slot);
  return slot && isCells(value.cells, slot) ? { slot, cells: value.cells } : undefined;
};

export interface Loaded extends Partial<Saved> {
  /** 残っていたのに、絵を読めなかった */
  readonly broken: boolean;
}

/** 残したものを読む。IndexedDB が使えないときは、何も残っていないことにする */
export const loadSaved = async (store: Store): Promise<Loaded> => {
  try {
    const [work, settings, draft] = await Promise.all([store.get("work"), store.get("settings"), store.get("draft")]);
    const read = readWork(work);
    return {
      ...(read ? { work: read } : {}),
      ...(settings === undefined ? {} : { settings: readSettings(settings) }),
      draft: readDraft(draft),
      broken: work !== undefined && !read,
    };
  } catch {
    return { broken: false };
  }
};

/** 描けるようにした画像などは除いて、残すものだけにする */
export const toSavedWork = ({ images, size }: SavedWork): SavedWork => {
  const saved: Partial<Record<Slot, SavedPicked>> = {};
  for (const slot of SLOTS) {
    const picked = images[slot];
    if (!picked) continue;
    const { name, sample, source } = picked;
    saved[slot] = { name, sample, source: source instanceof Uint8Array ? source : { bytes: source.bytes, type: source.type } };
  }
  return { images: saved, size };
};

/** 残せたら true。容量が足りないときや、IndexedDB が使えないときは false */
export const save = async <K extends keyof Saved>(store: Store, key: K, value: Saved[K]): Promise<boolean> => {
  try {
    await store.put(key, value);
    return true;
  } catch {
    return false;
  }
};

const DATABASE = "domino-map-art";
const TABLE = "saved";
/** IndexedDB の返事がないまま、サンプルの絵も出ないことがないようにする */
const WAIT = 5000;

const transact = async <T>(mode: IDBTransactionMode, run: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(TABLE, mode);
      const request = run(transaction.objectStore(TABLE));
      // 容量が足りないことは、書き終えるときに分かることがある
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
};

export const browserStore: Store = {
  get: (key) =>
    Promise.race([
      transact<unknown>("readonly", (table) => table.get(key)),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("IndexedDB の返事がありません")), WAIT)),
    ]),
  put: async (key, value) => {
    await transact("readwrite", (table) => table.put(value, key));
  },
};
