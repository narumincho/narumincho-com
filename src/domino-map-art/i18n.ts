import { i18n } from "../i18n/lang.ts";

/** 開いているページの言語。/en/apps/domino-map-art/ なら英語で、テストでは日本語になる */
export const { t, path, lang, number, decimal, count } = i18n(globalThis.location?.pathname ?? "/");

/** 3 つの言語の名前を並べたものの、このページの言語の番号 */
export const LANG_INDEX = ({ ja: 0, en: 1, eo: 2 } as const)[lang];
