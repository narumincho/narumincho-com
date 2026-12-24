// 場所・タグ・動画の題など、データの中の日本語の名前の訳。
// データのほうは日本語のまま (記事と場所を名前で結びつけている) にして、表示するときだけここで訳す
import type { Lang } from "./lang.ts";
import dictionary from "./names.json";

const names: Readonly<Record<string, Readonly<Record<Exclude<Lang, "ja">, string>>>> = dictionary;

/**
 * 訳が無ければ日本語のまま返す (足りない訳は npm run translations で調べられる)。
 * 濁点を 2 文字に分けて書いた名前 (YouTube の題など) もあるので、1 文字にそろえてから引く
 */
export const nameIn = (lang: Lang, name: string): string => (lang === "ja" ? name : (names[name.normalize()]?.[lang] ?? name));
