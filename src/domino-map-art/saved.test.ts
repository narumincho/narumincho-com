import assert from "node:assert/strict";
import { test } from "node:test";
import { AREA } from "./color.ts";
import { loadSaved, readDraft, readSettings, readWork, save, type Saved, type SavedWork, type Store, toSavedWork } from "./saved.ts";
import { INITIAL, type Settings } from "./settings.ts";

/** IndexedDB と同じように、写しを残す */
const memoryStore = (): Store & { readonly rows: Map<keyof Saved, unknown> } => {
  const rows = new Map<keyof Saved, unknown>();
  return {
    rows,
    get: async (key) => structuredClone(rows.get(key)),
    put: async (key, value) => void rows.set(key, structuredClone(value)),
  };
};

const bytes = Uint8Array.of(0x89, 0x50, 0x4e, 0x47).buffer;
const work: SavedWork = {
  images: {
    before: { name: "空.png", sample: undefined, source: { bytes, type: "image/png" } },
    after: { name: "2025", sample: "sample-2025", source: { bytes, type: "image/png" } },
    mask: { name: "mask.png", sample: undefined, source: new Uint8Array(AREA).fill(2) },
  },
  size: 128,
};
const settings: Settings = { fit: "contain", dither: true, shape: "low", fewer: true, light: false, floorY: -10, topY: 200, seed: 7 };

test("絵・マスク・設定・直しかけのものを残して、同じものを読める", async () => {
  const store = memoryStore();
  const draft = { slot: "before", cells: new Uint8Array(AREA).fill(15) } as const;
  assert.equal(await save(store, "work", toSavedWork(work)), true);
  assert.equal(await save(store, "settings", settings), true);
  assert.equal(await save(store, "draft", draft), true);
  assert.deepEqual(await loadSaved(store), { work, settings, draft, broken: false });
  await save(store, "draft", undefined);
  assert.equal((await loadSaved(store)).draft, undefined);
});

test("描けるようにした画像は、写しを作れないので残さない", async () => {
  const store = memoryStore();
  const image = () => {};
  const loaded = { images: { before: { name: "a", sample: undefined, source: { bytes, type: "image/png", image } } }, size: 128 };
  assert.equal(await save(store, "work", loaded), false);
  assert.equal(await save(store, "work", toSavedWork(loaded)), true);
  assert.ok((await loadSaved(store)).work?.images.before);
});

test("何も残っていないときや、保存領域が使えないときは、はじめから", async () => {
  const empty = await loadSaved(memoryStore());
  assert.deepEqual([empty.work, empty.settings, empty.draft, empty.broken], [undefined, undefined, undefined, false]);
  const fail = () => Promise.reject(new Error("QuotaExceededError"));
  const refused: Store = { get: fail, put: fail };
  assert.deepEqual(await loadSaved(refused), { broken: false });
  assert.equal(await save(refused, "settings", settings), false);
});

test("壊れた絵は読まず、壊れていたと分かる", async () => {
  const { before, mask } = work.images;
  const broken: ReadonlyArray<unknown> = [
    null,
    "work",
    { size: 128 },
    { ...work, size: 0 },
    { ...work, size: 129 },
    { ...work, images: { before: { ...before, source: "絵" } } },
    { ...work, images: { before: { ...before, name: undefined } } },
    // 正方形でない
    { ...work, images: { mask: { ...mask, source: new Uint8Array(10) } } },
    { ...work, images: { mask: { ...mask, source: new Uint8Array(0) } } },
    // マスクにない番号
    { ...work, images: { mask: { ...mask, source: new Uint8Array(AREA).fill(3) } } },
    { ...work, images: { before: { ...before, source: new Uint8Array(AREA).fill(16) } } },
  ];
  for (const value of broken) {
    assert.equal(readWork(value), undefined);
    const store = memoryStore();
    store.rows.set("work", value).set("settings", settings);
    const loaded = await loadSaved(store);
    assert.equal(loaded.broken, true);
    assert.deepEqual(loaded.settings, settings);
  }
});

test("設定は、読めない項目だけをはじめの値にする", () => {
  assert.deepEqual(readSettings(settings), settings);
  assert.deepEqual(readSettings(undefined), INITIAL);
  assert.deepEqual(readSettings({ ...settings, fit: "wide", dither: 1, seed: 0.5 }), { ...settings, fit: INITIAL.fit, dither: INITIAL.dither, seed: INITIAL.seed });
  // 上と下が逆になる高さや、置けない高さは使わない
  for (const wrong of [{ floorY: 200, topY: 200 }, { floorY: -64 }, { topY: 320 }, { topY: "319" }]) {
    assert.deepEqual(readSettings({ ...settings, ...wrong }), { ...settings, floorY: INITIAL.floorY, topY: INITIAL.topY });
  }
});

test("直しかけのものは、どの絵か分からなければ読まない", () => {
  const cells = new Uint8Array(49);
  assert.deepEqual(readDraft({ slot: "mask", cells }), { slot: "mask", cells });
  assert.equal(readDraft({ slot: "sky", cells }), undefined);
  assert.equal(readDraft({ slot: "mask", cells: [...cells] }), undefined);
  assert.equal(readDraft(undefined), undefined);
});
