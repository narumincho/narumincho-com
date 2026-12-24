import type { I18n } from "../i18n/lang.ts";
import { nameIn } from "../i18n/names.ts";
import type { Entry } from "./entries.ts";

/** 検索結果やシェアで出す説明文の長さの上限。英語とエスペラント語は、同じ内容でも文字の数が増える */
const maxLength = ({ t }: I18n): number => t(120, 200, 200);

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** 長い文は上限までの最後の文の終わりで切る。短くなりすぎるなら、途中で切って … を付ける */
const truncate = (text: string, i18n: I18n): string => {
  const max = maxLength(i18n);
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = Math.max(...["。", "．", "！", "? ", "! ", ". "].map((mark) => head.lastIndexOf(mark)));
  if (end >= max / 2) return head.slice(0, end + 1);
  // 単語を空白で区切る言語では、単語の途中で切らない
  return `${head.slice(0, i18n.lang === "ja" ? -1 : head.lastIndexOf(" "))}…`;
};

/** 記事の本文から、文章だけを取り出す (リンクカード・コード・表・見出しなどは除く) */
const plainText = (body: string): string =>
  body
    .replace(/^```.*?^```/gms, "")
    .replace(/<(pre|table|nav|figcaption|script|style)\b.*?<\/\1>/gs, "")
    .replace(/<a class="[^"]*card[^"]*".*?<\/a>/gs, "")
    .replace(/<p class="collection-title">.*?<\/p>/gs, "")
    .replace(/^#+ .*$/gm, "")
    .replace(/^(?:移植前の記事の作成日|Date of the article before it was moved here|Dato de la artikolo antaŭ la translokigo).*$/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*(?:[-*>]|\d+\.) /gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\\([!-/:-@[-`{-~])/g, "$1")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name] ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** 記事の説明文。frontmatter の description か、なければ本文の始まり */
export const articleDescription = (article: Entry, i18n: I18n): string =>
  article.data.description ?? (truncate(plainText(article.body ?? ""), i18n) || article.data.title);

/** 隠れ鬼の回の説明文。例: 「マイクラ 隠れ鬼 #48「あわもり 初開催」の記録。2026年10月2日にあわもりで開催し、9人が参加しました。…」 */
export const kakureOniDescription = (
  event: Entry,
  { no, participants, hasReplay }: { no: number; participants: number; hasReplay: boolean },
  { lang, t, date, count }: I18n,
): string => {
  const { title, description, eventDate, eventPlace } = event.data;
  if (description) return description;
  const day = eventDate && date(eventDate);
  const place = eventPlace && nameIn(lang, eventPlace);
  const people = count(participants, "人", ["player", "players"], ["ludanto", "ludantoj"]);
  const joined = participants > 0;
  return [
    t(
      `マイクラ 隠れ鬼 #${no}「${title}」の記録。`,
      `Record of Minecraft Hide-and-Tag #${no}, "${title}".`,
      `Raporto pri la Minecraft-kaŝkaptoludo #${no}, "${title}".`,
    ),
    t(
      `${day ? `${day}に` : ""}${place ? `${place}で` : ""}開催${joined ? `し、${people}が参加しました。` : "しました。"}`,
      `Held${day ? ` on ${day}` : ""}${place ? ` at ${place}` : ""}${joined ? ` with ${people}` : ""}.`,
      // 日付は「いつ」を表す対格 (la 2-an de oktobro) にする
      `Okazis${day ? ` la ${day.replace("-a ", "-an ")}` : ""}${place ? ` ĉe ${place}` : ""}${joined ? ` kun ${people}` : ""}.`,
    ),
    hasReplay ? t("録画を 3D で再生できます。", "You can play the recording in 3D.", "Eblas spekti la registraĵon en 3D.") : "",
  ].filter(Boolean).join(t("", " ", " "));
};
