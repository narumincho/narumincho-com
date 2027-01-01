// 流れる水と溶岩の模様を、手元の Minecraft から取り出して public/replay/flow.png にする。どの回でも同じなので 1 枚だけ作る
//   node scripts/replay/flow.ts
// 左が水、右が溶岩。遠くから見ても隣がにじまないように、端の色をまわりに伸ばしておく
import path from "node:path";
import sharp from "sharp";
import { FLOW_PAD, FLOW_SIZE } from "../../src/replay/fluid.ts";
import { loadMinecraft } from "./minecraft.ts";

const ROOT = path.join(import.meta.dirname, "../..");
const mc = loadMinecraft("1.21.4", path.join(ROOT, "node_modules/.cache/replay"));
const cell = FLOW_SIZE + FLOW_PAD * 2;
const tiles = await Promise.all(
  ["water_flow", "lava_flow"].map(async (name, i) => ({
    // 動く模様の、はじめの 1 コマ
    input: await sharp(mc.asset.read(`textures/block/${name}.png`)).ensureAlpha()
      .extract({ left: 0, top: 0, width: FLOW_SIZE, height: FLOW_SIZE })
      .extend({ top: FLOW_PAD, bottom: FLOW_PAD, left: FLOW_PAD, right: FLOW_PAD, extendWith: "copy" })
      .png().toBuffer(),
    left: i * cell,
    top: 0,
  })),
);
const out = path.join(ROOT, "public/replay/flow.png");
const { size } = await sharp({ create: { width: cell * 2, height: cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(tiles).png({ compressionLevel: 9 }).toFile(out);
console.log(`${path.relative(ROOT, out)} ${size} バイト`);
