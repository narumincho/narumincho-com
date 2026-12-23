// 音の設定。リプレイと、曲を聴く画面で同じものを使う
const STORE = "replay-sound";

export interface SoundSetting {
  on: boolean;
  /** 0〜1 */
  volume: number;
}
export const readSetting = (): SoundSetting => {
  const setting = { on: true, volume: 0.8 };
  try {
    return { ...setting, ...(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<SoundSetting>) };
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
