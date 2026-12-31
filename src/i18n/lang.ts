// ページの言語。日本語が元で、英語とエスペラント語は URL の先頭に /en, /eo を付けたページで出す。
// ブラウザで動くコードからも読むので、大きな辞書はここに置かない (名前の辞書は names.ts)

export const LANGS = ["ja", "en", "eo"] as const;

export type Lang = (typeof LANGS)[number];

/** 訳したページのある言語 */
export type TranslatedLang = Exclude<Lang, "ja">;

export const TRANSLATED_LANGS = ["en", "eo"] as const satisfies ReadonlyArray<TranslatedLang>;

/** その言語での、言語の名前 */
export const LANG_NAMES: Readonly<Record<Lang, string>> = { ja: "日本語", en: "English", eo: "Esperanto" };

/** 翻訳に使ったモデル。訳したすべてのページに載せる */
export const TRANSLATOR = "Claude Opus 5.6";

/** src/pages/[...lang]/ の params に入れる値。日本語は URL に何も付けない */
export const LANG_PARAMS = [undefined, ...TRANSLATED_LANGS] as const;

/** 言語だけで決まるページの getStaticPaths */
export const langStaticPaths = () => LANG_PARAMS.map((lang) => ({ params: { lang } }));

const PREFIX = /^\/(en|eo)(?=\/|$)/;

export const langOf = (pathname: string): Lang => {
  const prefix = pathname.match(PREFIX)?.[1];
  return TRANSLATED_LANGS.find((lang) => lang === prefix) ?? "ja";
};

/** 日本語のページのパス → その言語のページのパス */
export const langPath = (lang: Lang, path: string): string => (lang === "ja" ? path : `/${lang}${path}`);

/** 同じページの、別の言語のパス */
export const switchLang = (pathname: string, lang: Lang): string => langPath(lang, pathname.replace(PREFIX, "") || "/");

const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  eo: ["januaro", "februaro", "marto", "aprilo", "majo", "junio", "julio", "aŭgusto", "septembro", "oktobro", "novembro", "decembro"],
} as const;

/** 日本時間での年月日。エスペラント語の日付はブラウザや Node によっては出せないので、どの言語も自分で組み立てる */
const dateParts = (date: Date): readonly [year: number, month: number, day: number] => {
  const japan = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return [japan.getUTCFullYear(), japan.getUTCMonth() + 1, japan.getUTCDate()];
};

const pad = (value: number): string => String(value).padStart(2, "0");

/** その言語で文や日付を出すための関数をまとめたもの */
export const i18n = (pathname: string) => {
  const lang = langOf(pathname);

  /** 3 つの言語で書いたものから、このページの言語のものを選ぶ */
  const t = <T>(ja: T, en: T, eo: T): T => (lang === "en" ? en : lang === "eo" ? eo : ja);

  /** 3 桁ごとに区切った整数 */
  const number = (value: number): string =>
    String(value).replace(/\B(?=(\d{3})+(?!\d))/g, t(",", ",", "\u00a0"));

  return {
    lang,
    t,
    number,
    /** このページの言語でのパス。日本語のページのパスを渡す */
    path: (path: string): string => langPath(lang, path),
    /** 小数。エスペラント語では小数点にコンマを使う */
    decimal: (value: number, digits: number): string => value.toFixed(digits).replace(".", t(".", ".", ",")),
    /** 数と名詞。「3回」 / "3 events" / "3 ludoj"。en と eo は [1 つのとき, ほか] */
    count: (value: number, ja: string, en: readonly [string, string], eo: readonly [string, string]): string =>
      `${number(value)}${t(ja, ` ${en[value === 1 ? 0 : 1]}`, ` ${eo[value === 1 ? 0 : 1]}`)}`,
    /** 2026年10月2日 / October 2, 2026 / 2-a de oktobro 2026 */
    date: (date: Date): string => {
      const [year, month, day] = dateParts(date);
      return t(
        `${year}年${month}月${day}日`,
        `${MONTHS.en[month - 1]} ${day}, ${year}`,
        `${day}-a de ${MONTHS.eo[month - 1]} ${year}`,
      );
    },
    /** 2026/10/02 / Oct 2, 2026 / 2026-10-02 */
    shortDate: (date: Date): string => {
      const [year, month, day] = dateParts(date);
      return t(
        `${year}/${pad(month)}/${pad(day)}`,
        `${MONTHS.en[month - 1]!.slice(0, 3)} ${day}, ${year}`,
        `${year}-${pad(month)}-${pad(day)}`,
      );
    },
  };
};

export type I18n = ReturnType<typeof i18n>;
