// 隠れ鬼の Flashback の録画から、額縁に入った地図の、場所とアイテムの名前を書き出す (public/replay/ のデータには名前を入れていない)。
// 会場の外の額縁や、だれからも見えなかった額縁も出る
//   node scripts/replay/frame-names.mjs 17 46
import path from "node:path";
import { keyOf, LOCAL_DIR } from "../../src/lib/recordings.mjs";
import { plain, readFlashback } from "./flashback.mjs";
import { loadMinecraft } from "./minecraft.mjs";

const CACHE = path.join(import.meta.dirname, "../../node_modules/.cache/replay");

for (const no of process.argv.slice(2).map(Number)) {
  const { frames } = readFlashback(path.join(LOCAL_DIR, keyOf(no)), (version) => loadMinecraft(version, CACHE).ids);
  const maps = [...frames.values()].filter(({ item }) => item?.components.map_id !== undefined);
  console.log(`第${no}回: 地図の額縁 ${maps.length}`);
  for (const { x, y, z, item } of maps.sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z)) {
    const { map_id, custom_name, item_name, lore = [] } = item.components;
    console.log([[x, y, z].map(Math.floor).join(", "), map_id, plain(custom_name ?? item_name) || "(名前なし)", ...lore.map(plain)].join("\t"));
  }
}
