// 録画の始まりの日本時間。録画には始まりの時刻が書かれていないので、保存した時刻から長さを引いて求める

/** zip に入っている、ファイルの時刻 (録画した PC の時刻。2 秒きざみ) を "2025-02-08T20:35:14" の形にする */
export const zipTime = (/** @type {number} */ day, /** @type {number} */ clock) => {
  const two = (/** @type {number} */ v) => String(v).padStart(2, "0");
  return `${(day >> 9) + 1980}-${two((day >> 5) & 15)}-${two(day & 31)}T${two(clock >> 11)}:${two((clock >> 5) & 63)}:${two((clock & 31) * 2)}`;
};

/**
 * 名前を付けずに保存した録画は、名前が終わりの時刻になっている。名前を付けたものは zip の時刻を使うので、
 * 名前を入力していた時間だけ (たいてい数秒から数十秒) 遅いことがある
 * @param {string} name 録画の名前
 * @param {string} saved zipTime の値
 * @param {number} ticks 録画の長さ
 * @returns {string} "2025-02-08T20:20:38+09:00" の形
 */
export const startOf = (name, saved, ticks) => {
  const end = name.match(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/)?.[0] ?? saved;
  // 日本時間の数字のまま引き算をする
  return `${new Date(Date.parse(`${end}Z`) - ticks * 50).toISOString().slice(0, 19)}+09:00`;
};
