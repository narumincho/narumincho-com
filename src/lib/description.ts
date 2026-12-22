import type { Entry } from "./entries.ts";
import { formatDate } from "./format.ts";

/** 検索結果やシェアで出す説明文の長さの上限 */
const MAX_LENGTH = 120;

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** 長い文は上限までの最後の文の終わりで切る。短くなりすぎるなら、途中で切って … を付ける */
const truncate = (text: string): string => {
  if (text.length <= MAX_LENGTH) return text;
  const head = text.slice(0, MAX_LENGTH);
  const end = Math.max(...["。", "．", "！", "? ", "! ", ". "].map((mark) => head.lastIndexOf(mark)));
  return end >= MAX_LENGTH / 2 ? head.slice(0, end + 1) : `${head.slice(0, -1)}…`;
};

/** 記事の本文から、文章だけを取り出す (リンクカード・コード・表・見出しなどは除く) */
const plainText = (body: string): string =>
  body
    .replace(/^```.*?^```/gms, "")
    .replace(/<(pre|table|nav|figcaption|script|style)\b.*?<\/\1>/gs, "")
    .replace(/<a class="[^"]*card[^"]*".*?<\/a>/gs, "")
    .replace(/<p class="collection-title">.*?<\/p>/gs, "")
    .replace(/^#+ .*$/gm, "")
    .replace(/^移植前の記事の作成日.*$/gm, "")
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
export const articleDescription = (article: Entry): string =>
  article.data.description ?? (truncate(plainText(article.body ?? "")) || article.data.title);

/** 隠れ鬼の回の説明文。例: 「マイクラ 隠れ鬼 #48「あわもり 初開催」の記録。2026年10月2日にあわもりで開催し、9人が参加しました。…」 */
export const kakureOniDescription = (
  event: Entry,
  { no, participants, hasReplay }: { no: number; participants: number; hasReplay: boolean },
): string => {
  const { title, description, eventDate, eventPlace } = event.data;
  if (description) return description;
  const held = `${eventDate ? `${formatDate(eventDate)}に` : ""}${eventPlace ? `${eventPlace}で` : ""}開催`;
  return [
    `マイクラ 隠れ鬼 #${no}「${title}」の記録。`,
    participants > 0 ? `${held}し、${participants}人が参加しました。` : `${held}しました。`,
    hasReplay ? "録画を 3D で再生できます。" : "",
  ].join("");
};
