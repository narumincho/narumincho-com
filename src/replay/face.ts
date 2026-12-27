// 参加者の顔の絵。スキンの画像から、顔と帽子のところを切り出して重ねる
import type { ReplayData } from "./data.ts";
import { loadImage } from "./player.ts";
import { el } from "./tools.ts";

/** 表に出す顔。skin が無ければ何も描かない */
export const portrait = (base: string, skin?: string): HTMLElement => {
  const c = el("canvas", "rp-face");
  c.width = c.height = 8;
  c.setAttribute("aria-hidden", "true");
  if (skin) {
    void loadImage(`${base}skins/${skin}`).then((img) => {
      const g = c.getContext("2d")!;
      g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8);
      g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8);
    }, () => {});
  }
  return c;
};

/** 3D 表示の上やカットの帯に出す、小さな顔を作る関数。大きさは font-size で決まる */
export const smallFaces = (base: string, data: ReplayData) => (player: number): HTMLElement => {
  const skin = data.players[player]?.skin;
  const f = el("i", "rp-face");
  // 顔の上に、帽子の部分を重ねる
  if (skin) f.style.background = `url(${base}skins/${skin}) -5em -1em / 8em auto, url(${base}skins/${skin}) -1em -1em / 8em auto`;
  return f;
};
