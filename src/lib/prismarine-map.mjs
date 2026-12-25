// 巨大迷宮 floor 6「プリズマリンの迷宮」の地図を HTML の表で描く。astro.config.mjs が、記事の <div data-prismarine-map="<言語>"></div> をこれに置き換える。
// 元は Google スプレッドシート「迷宮最後の迷路」。src/data/prismarine-labyrinth.json の 1 行が地図の 1 行で、
// text が文字、color がマスの色、right と bottom がマスの右と下の壁 (# が壁、: が点線、. が何も無し)。top は一番上の壁で、左端はどの行も壁
import fs from "node:fs";

/** @typedef {"ja" | "en" | "eo"} Lang */
/** @typedef {{ text: string[]; color: string; right: string; bottom: string }} Row */
/** @type {{ name: string; legend: [mark: string, meaning: string][]; top: string; rows: Row[] }[]} */
const FLOORS = JSON.parse(fs.readFileSync(new URL("../data/prismarine-labyrinth.json", import.meta.url), "utf8"));

/** 地図の中の日本語 → 訳 @type {Readonly<Record<string, Readonly<Record<"en" | "eo", string>>>>} */
const WORDS = {
  矢印指示: { en: "follow the arrows", eo: "sekvu la sagojn" },
  "ジャック・オー・ランタンで文字": { en: "letters drawn by the jack-o'-lanterns", eo: "literoj el la lanternaj kukurboj" },
  外から乗り移り: { en: "jump across from outside", eo: "saltu de ekstere" },
  滝の裏: { en: "behind the waterfall", eo: "malantaŭ la akvofalo" },
  動物部屋: { en: "animal room", eo: "ĉambro de bestoj" },
  アスレチック: { en: "parkour", eo: "parkuro" },
  レッドストーンランプ: { en: "redstone lamps", eo: "ruĝonaj lampoj" },
  "エメラルドの数は?": { en: "how many emeralds?", eo: "kiom da smeraldoj?" },
  アスレ: { en: "Parkour", eo: "Parkuro" },
  "アスレ 下": { en: "Parkour (lower)", eo: "Parkuro (malsupre)" },
  アスレ上: { en: "Parkour (upper)", eo: "Parkuro (supre)" },
};

const TITLE = { ja: "プリズマリンの迷宮の地図", en: "Map of the Prismarine Labyrinth", eo: "Mapo de la Prismarina Labirinto" };
const NOTE = {
  ja: "同じアルファベット (A〜F) のマスで、上下の階がつながっています。",
  en: "Squares with the same letter (A–F) connect the floors above and below.",
  eo: "Kvadratoj kun la sama litero (A–F) ligas la etaĝojn supre kaj malsupre.",
};

/** @type {Readonly<Record<string, string>>} */
const COLORS = { g: "is-green", G: "is-deep-green", b: "is-blue", r: "is-red", x: "is-outside" };
/** @param {string} side @param {string | undefined} mark */
const wall = (side, mark) => (mark === "#" ? `wall-${side}` : mark === ":" ? `dots-${side}` : "");

/** @param {string} text */
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** @param {string} lang */
export const prismarineMap = (lang) => {
  const to = /** @type {Lang} */ (lang);
  /** @param {string} word */
  const word = (word) => {
    if (to === "ja" || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(word)) return word;
    const translated = WORDS[word]?.[to];
    if (!translated) throw new Error(`src/lib/prismarine-map.mjs に「${word}」の訳がありません`);
    return translated;
  };
  const floors = FLOORS.map(({ name, legend, top, rows }) => {
    const body = rows.map(({ text, color, right, bottom }, y) => {
      const cells = text.map((value, x) => {
        const classes = [
          COLORS[color[x] ?? ""],
          y === 0 && wall("top", top[x]),
          x === 0 && "wall-left",
          wall("right", right[x]),
          wall("bottom", bottom[x]),
          /^[A-F]$/.test(value) && "is-stairs",
        ].filter(Boolean).join(" ");
        const label = word(value);
        // マスに入りきらない文字は、右の空いているマスにはみ出させる
        return `<td${classes ? ` class="${classes}"` : ""}>${label.length > 4 ? `<span>${escape(label)}</span>` : escape(label)}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    });
    const marks = legend.map(([mark, meaning]) => `<div><dt>${escape(mark)}</dt><dd>${escape(word(meaning))}</dd></div>`);
    return `<div class="prismarine-floor"><table><caption>${name}</caption><tbody>${body.join("")}</tbody></table><dl>${marks.join("")}</dl></div>`;
  });
  return `<figure class="prismarine-map"><figcaption><b>${TITLE[to]}</b> ${NOTE[to]}</figcaption><div class="prismarine-floors">${floors.join("")}</div></figure>`;
};
