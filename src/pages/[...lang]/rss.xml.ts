// RSS。トップの活動履歴と同じものに、隠れ鬼の各回を加えて、新しい順に並べる
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { siteData } from "../../data/siteData.ts";
import { i18n, langStaticPaths } from "../../i18n/lang.ts";
import { getActivities } from "../../lib/activity.ts";
import { kakureOniDescription } from "../../lib/description.ts";
import { entryPath, KAKURE_ONI_ID, newestFirst, participantsOf } from "../../lib/entries.ts";
import { oniLabelOf, replayNumber } from "../../lib/replays.ts";
import { getArticles } from "../../lib/translations.ts";

export const getStaticPaths = langStaticPaths;

/** 載せる数 */
const MAX_ITEMS = 50;

const escape = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = async ({ site, url }) => {
  const locale = i18n(url.pathname);
  const { lang, path } = locale;
  const absolute = (href: string) => new URL(href, site).href;
  const users = await getCollection("minecraftUsers");
  const events = (await getArticles(lang)).filter((a) => a.data.parent === KAKURE_ONI_ID && a.data.eventDate).sort(newestFirst);
  const items = [
    ...(await getActivities(locale)),
    ...events.map((event, i) => {
      const no = events.length - i;
      return {
        title: `${event.data.title} | ${oniLabelOf(no, locale)}`,
        description: kakureOniDescription(event, { no, participants: participantsOf(event, users).length, hasReplay: replayNumber(event) !== undefined }, locale),
        href: path(entryPath(event)),
        date: event.data.eventDate!,
      };
    }),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, MAX_ITEMS);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${escape(siteData.title[lang])}</title>
<link>${absolute(path("/"))}</link>
<description>${escape(siteData.description[lang])}</description>
<language>${lang}</language>
<atom:link href="${absolute(url.pathname)}" rel="self" type="application/rss+xml"/>
${items.map(({ title, description, href, date }) => `<item>
<title>${escape(title)}</title>
<link>${escape(absolute(href))}</link>
<guid>${escape(absolute(href))}</guid>
<pubDate>${date.toUTCString()}</pubDate>${description ? `\n<description>${escape(description)}</description>` : ""}
</item>`).join("\n")}
</channel>
</rss>
`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
};
