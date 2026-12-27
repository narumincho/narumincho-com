import { i18n } from "../i18n/lang.ts";

/** 開いているページの言語。/en/apps/domino-map-art/ なら英語で、テストでは日本語になる */
export const { t, path, lang, number, decimal, count } = i18n(globalThis.location?.pathname ?? "/");
