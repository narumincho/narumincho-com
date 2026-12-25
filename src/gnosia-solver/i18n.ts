import { i18n } from "../i18n/lang.ts";

/** 開いているページの言語。/en/apps/gnosia-solver/ なら英語で、テストでは日本語になる */
export const { t, path, lang } = i18n(globalThis.location?.pathname ?? "/");
