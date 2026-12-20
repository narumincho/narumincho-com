const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "Asia/Tokyo",
});

export const formatDate = (date: Date): string => dateFormat.format(date);

export const tagPath = (tag: string): string =>
  `/tags/${encodeURIComponent(tag)}/`;
