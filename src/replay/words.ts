// リプレイの画面に出す言葉の訳。画面の部品だけで使い、録画を変換するスクリプトからは読まない
import { i18n } from "../i18n/lang.ts";
import type { Item } from "./data.ts";
import { englishItem, esperantoItem } from "./items.ts";

export const { t, number, decimal } = i18n(location.pathname);

/** 「名前 (アイテムの種類)」。プレイヤーが付けた名前は訳さない */
export const itemName = ({ id, n, l }: Item): string => {
  const kind = t(n, englishItem(id), esperantoItem(id));
  return l ? `${l} (${kind})` : kind;
};

/** 名前を並べる。「A、B」 / "A, B" */
export const list = (names: ReadonlyArray<string>): string => names.join(t("、", ", ", ", "));

/** 「A と B」 */
export const both = (names: ReadonlyArray<string>): string => names.join(t(" と ", " and ", " kaj "));

const people = (text: string): string => {
  const others = text.endsWith(" ほか");
  const names = (others ? text.slice(0, -3) : text)
    .split("、")
    .map((name) => name.replace(/^赤 /, t("", "Red ", "Ruĝa ")).replace(/^青 /, t("", "Blue ", "Blua ")));
  return names.join(", ") + (others ? t("", " and others", " kaj aliaj") : "");
};

/** 自動カメラのカットの説明の形 (scripts/replay/director.ts が書く) と、その訳。$1 と $2 に名前が入る */
const CAPTIONS: ReadonlyArray<[pattern: RegExp, en: string, eo: string]> = [
  [/^鬼 (\S+) の近くに (.+)$/, "$2 near seeker $1", "$2 proksime al ĉasanto $1"],
  [/^鬼 (\S+) のまわりに (.+)$/, "$2 around seeker $1", "$2 ĉirkaŭ ĉasanto $1"],
  [/^鬼 (\S+) が (\S+) に近づく$/, "Seeker $1 approaches $2", "Ĉasanto $1 alproksimiĝas al $2"],
  [/^鬼 (\S+) が (\S+) を発見$/, "Seeker $1 spots $2", "Ĉasanto $1 trovas $2"],
  [/^鬼 (\S+) が (\S+) を追う$/, "Seeker $1 chases $2", "Ĉasanto $1 postkuras $2"],
  [/^鬼 (\S+) が (\S+) をタッチ$/, "Seeker $1 tags $2", "Ĉasanto $1 tuŝas $2"],
  [/^鬼 (\S+)$/, "Seeker $1", "Ĉasanto $1"],
  [/^(.+) が得点$/, "Goal by $1", "Poento de $1"],
  [/^赤チーム (\d+) 点目$/, "Red Team, point $1", "Ruĝa teamo, $1-a poento"],
  [/^青チーム (\d+) 点目$/, "Blue Team, point $1", "Blua teamo, $1-a poento"],
  [/^全体$/, "Overview", "Superrigardo"],
  [/^(.+) と (.+)$/, "$1 and $2", "$1 kaj $2"],
  [/^(.+)$/, "$1", "$1"],
];

/** 自動カメラのカットの説明を、ページの言語にする */
export const caption = (text: string): string => {
  if (t(true, false, false)) return text;
  const [pattern, en, eo] = CAPTIONS.find(([p]) => p.test(text))!;
  const [, a = "", b = ""] = text.match(pattern)!;
  return t("", en, eo).replace(/\$([12])/g, (_, i: string) => people(i === "1" ? a : b));
};
