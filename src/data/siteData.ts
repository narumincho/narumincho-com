export interface AccountLink {
  id: string;
  name: string;
  url: string;
  handle: string;
  iconSvg: string;
}

export interface ArchiveArticle {
  title: string;
  url: string;
}

export interface PeticomProject {
  id: string;
  title: string;
  description: string;
  publicKey?: string;
  articles: ArchiveArticle[];
}


/** ほかの人の OSS へのコントリビュート。トップの活動履歴に並べる */
export interface Contribution {
  title: string;
  /** プルリクエスト */
  url: string;
  icon: string;
  /** マージされた日時 */
  mergedAt: string;
  /** 名前が載っているリリースのブログ */
  release?: { href: string; label: string };
}

/** トップの注目アイテム。記事か Webアプリの slug か、YouTube の動画の ID で指す */
export type Featured = ({ slug: string } | { youtube: string }) & {
  /** 横 2 マス分の大きさにする */
  wide?: boolean;
};

export const siteData = {
  title: "ナルミンチョの創作記録",
  author: "ナルミンチョ",
  url: "https://narumincho.com",
  description:
    "ナルミンチョの創作記録。マイクラのサーバー「もりのパーティ!」の隠れ鬼と地上絵、Webアプリ、definy、プチコン3号の作品などを紹介しています。",
  accounts: [
    {
      id: "twitter",
      name: "Twitter (@naru_mincho)",
      url: "https://twitter.com/naru_mincho",
      handle: "@naru_mincho",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`,
    },
    {
      id: "github",
      name: "GitHub",
      url: "https://github.com/narumincho",
      handle: "narumincho",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/></svg>`,
    },
    {
      id: "zenn",
      name: "Zenn",
      url: "https://zenn.dev/narumincho",
      handle: "narumincho",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M.264 23.771h4.984c.264 0 .498-.147.645-.352L19.614.874c.176-.293-.029-.645-.381-.645h-4.72c-.235 0-.44.117-.557.323L.03 23.361c-.088.176.029.41.234.41zM17.445 23.419l6.479-10.408c.205-.323-.029-.733-.41-.733h-4.691c-.176 0-.352.088-.44.235l-6.655 10.643c-.176.264.029.616.352.616h4.779c.234-.001.468-.118.586-.353z"/></svg>`,
    },
    {
      id: "youtube",
      name: "YouTube",
      url: "https://www.youtube.com/channel/UCDGsMJptdPNN_dbPkTl9qjA",
      handle: "ナルミンチョ",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`,
    },
    {
      id: "speedrun",
      name: "speedrun.com",
      url: "https://www.speedrun.com/users/narumincho",
      handle: "narumincho",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/></svg>`,
    },
  ] as AccountLink[],


  // 2018年サイトの創作記録 (public/archive/2018)
  // 先頭は縦横 2 マス。横 4 マスの枠がちょうど埋まるように、wide で大きさを調整する
  featured: [
    { slug: "moripa-2026-fukubukuro" },
    { youtube: "F5QaVlqv67I" }, // ドミノ倒し地上絵アート 2024→2025
    { slug: "chijoe" },
    { slug: "nonogram" },
    { slug: "blender-dodecadodecahedron" },
    { youtube: "C0m7bQSy8eM", wide: true }, // 観光地紹介 前編
    { youtube: "gKvEyCuBEow", wide: true }, // 観光地紹介 後編
  ] as Featured[],
  contributions: [
    {
      title: "Deno の LSP の TaskDefinition に description を追加",
      url: "https://github.com/denoland/deno/pull/29244",
      icon: "🦕",
      mergedAt: "2025-05-12T22:33:39Z",
      release: {
        href: "https://deno.com/blog/v2.4#other-fun-things:~:text=Walker%2C%20MikaelUrankar%2C%20nana4gonta%2C-,narumincho,-%2C%20Nicholas%20Berlette%2C%20scarf",
        label: "Deno 2.4 のブログ",
      },
    },
  ] as Contribution[],
  peticomProjects: [
    {
      id: "desired-route",
      title: "DESIRED Route",
      description:
        "現在、プチコン3号で作っているRPG「DESIRED Route」。ウィンドウの挙動、漢字の表示、GUIの配色などの技術解説を公開しています。",
      articles: [
        {
          title: "ウィンドウの挙動",
          url: "/archive/2018/desired_route/window",
        },
        {
          title: "漢字の表示",
          url: "/archive/2018/desired_route/font",
        },
        {
          title: "リストの選択の挙動",
          url: "/archive/2018/desired_route/list",
        },
        {
          title: "GUIの配色",
          url: "/archive/2018/desired_route/guicolor",
        },
        {
          title: "エンカウント",
          url: "/archive/2018/desired_route/encount",
        },
        {
          title: "入力の挙動",
          url: "/archive/2018/desired_route/input",
        },
        {
          title: "Excelでのデータ作成",
          url: "/archive/2018/desired_route/excel",
        },
        {
          title: "星の図形",
          url: "/archive/2018/desired_route/star",
        },
      ],
    },
    {
      id: "npime",
      title: "N Petitcom IME",
      description: "プチコン3号で動く漢字入力IMEです。",
      publicKey: "BEREV2HV",
      articles: [
        {
          title: "対応している文字",
          url: "/archive/2018/npime/char",
        },
        {
          title: "変換プログラム",
          url: "/archive/2018/npime/convert_prg",
        },
      ],
    },
  ] as PeticomProject[],
};
