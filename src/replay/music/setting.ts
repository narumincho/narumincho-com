// 音の設定。リプレイと、曲を聴く画面で同じものを使う
import { type Version, VERSIONS } from "./list.ts";

const STORE = "replay-sound";

export interface SoundSetting {
  on: boolean;
  /** 0〜1 */
  volume: number;
  /** 曲の版 */
  version: Version;
}
export const readSetting = (): SoundSetting => {
  const setting: SoundSetting = { on: true, volume: 0.8, version: "japanese" };
  try {
    const saved = { ...setting, ...(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<SoundSetting>) };
    return saved.version in VERSIONS ? saved : { ...saved, version: setting.version };
  } catch {
    // 保存を使えないときは、はじめの設定のまま
    return setting;
  }
};
export const saveSetting = (setting: SoundSetting) => {
  try {
    localStorage.setItem(STORE, JSON.stringify(setting));
  } catch {
    // 保存できなくても、このページでは効く
  }
};
