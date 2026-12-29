// 隠れ鬼に出た回数と、地上絵と動画の数。一覧と地図で同じ書き方にする
import type { I18n } from "./lang.ts";

/** 「隠れ鬼 3回」 */
export const oniCount = ({ t, count }: I18n, value: number): string =>
  `${t("隠れ鬼 ", "", "")}${count(value, "回", ["hide-and-tag game", "hide-and-tag games"], ["kaŝkaptoludo", "kaŝkaptoludoj"])}`;

/** 「地上絵 3点」 */
export const chijoeCount = ({ t, count }: I18n, value: number): string =>
  `${t("地上絵 ", "", "")}${count(value, "点", ["map art piece", "map art pieces"], ["mapbildo", "mapbildoj"])}`;

/** 「動画 1本」 */
export const videoCount = ({ t, count }: I18n, value: number): string =>
  `${t("動画 ", "", "")}${count(value, "本", ["video", "videos"], ["filmeto", "filmetoj"])}`;
