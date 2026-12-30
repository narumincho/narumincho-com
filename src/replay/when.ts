// その場面の、実際の日本時間。再生時刻の下に出す
const TPS = 20;
/** 日本時間は、世界協定時より 9 時間早い */
const JST = 9 * 60 * 60 * 1000;

/** 日付と時刻 ["2026-12-30", "17:35:41"]。見ている人の地域の時刻には変えない */
export const whenOf = (startedAt: string, t: number): [date: string, clock: string] => {
  const iso = new Date(Date.parse(startedAt) + (Math.floor(t) / TPS) * 1000 + JST).toISOString();
  return [iso.slice(0, 10), iso.slice(11, 19)];
};
