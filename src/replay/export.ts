// 地形を 3D ファイル (.glb) で保存するボタン。書き出しは glb.ts
import type { PerspectiveCamera } from "three";
import type { ReplayData } from "./data.ts";
import { $, el, root } from "./tools.ts";
import { decimal, t as inLang } from "./words.ts";
import type { World } from "./world.ts";

export const listenExport = (world: World, camera: PerspectiveCamera, data: ReplayData) => {
  const status = $("export-status");
  for (const b of root.querySelectorAll<HTMLButtonElement>("[data-export]")) {
    b.addEventListener("click", async () => {
      status.textContent = inLang("書き出し中…", "Exporting…", "Eksportante…");
      await new Promise((r) => setTimeout(r, 30));
      try {
        const { exportGLB } = await import("./glb.ts");
        const radius = Number(b.dataset.export);
        const blob = await exportGLB(world, camera, data.origin, radius, typeof data.no === "string" ? document.title : inLang(`第${data.no}回 隠れ鬼 リプレイ`, `Hide-and-Tag #${data.no} replay`, `Kaŝkaptoludo #${data.no}, reludo`));
        const a = el("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${typeof data.no === "string" ? data.no : `kakure-oni-${data.no}`}-${radius || "all"}.glb`;
        a.click();
        const saved = `${a.download} (${decimal(blob.size / 1048576, 1)} MB)`;
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        status.textContent = inLang(`${saved} を保存しました`, `Saved ${saved}`, `Konservita: ${saved}`);
      } catch (error) {
        status.textContent = `${inLang("書き出せませんでした", "Could not export", "Ne eblis eksporti")}: ${error instanceof Error ? error.message : error}`;
      }
    });
  }
};
