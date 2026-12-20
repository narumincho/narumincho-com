const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "Asia/Tokyo",
});

export const formatDate = (date: Date): string => dateFormat.format(date);

export const tagPath = (tag: string): string =>
  `/tags/${encodeURIComponent(tag)}/`;

const shortDateFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Tokyo",
});

/** 2026/10/02 の形式 */
export const formatShortDate = (date: Date): string =>
  shortDateFormat.format(date);
