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


export const siteData = {
  title: "ナルミンチョの創作記録",
  author: "ナルミンチョ",
  url: "https://narumincho.com",
  description:
    "ナルミンチョの創作記録。Webアプリ、definy、プチコン3号（DESIRED Route / NPIME）などの創作物を紹介しています。",
  bio: [
    "世界樹の迷宮に感動し、プチコン3号で RPGを創作(頓挫)。RPG のシナリオを入力するためにIMEつきエディタを作成。",
    "つくマート、重力星など様々なWebアプリを得意の型安全を意識して開発。",
    "マイクラのサバイバルサーバーで作った 巨大な迷宮が自信作。",
    "Elmを元にした最強のビジュアルプログラミング言語などを日々開発中。",
  ],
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
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M.264 23.771h4.984c.264 0 .498-.147.645-.352L19.98 4.776H15.02L.264 23.771zm18.06-18.995h5.412c.147 0 .264-.117.264-.264V.264A.264.264 0 0 0 23.736 0H18.06c-.147 0-.264.117-.264.264v4.248c0 .147.117.264.264.264z"/></svg>`,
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
      id: "notion",
      name: "Notion (ナルミンチョの創作記録)",
      url: "https://narumincho.notion.site/22961d0ee2924074a22ce37f405b941a",
      handle: "Notion",
      iconSvg:
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.093-.373L18.172 2.11c-.56-.42-1.307-.7-2.146-.653L3.992 2.25c-.466.047-.56.28-.373.467l.84 1.491zm-.093 3.312v12.593c0 .84.467 1.166 1.493 1.12l14.194-.84c1.026-.046 1.166-.653 1.166-1.4v-12.64c0-.746-.373-1.026-1.12-1.026l-14.614.887c-.793.047-1.119.42-1.119 1.306zm13.447.886c.093.373 0 .747-.373.793l-.84.14v8.956c0 .793-.42 1.12-1.166 1.12-.56 0-.84-.28-1.26-.84l-4.757-7.464v7.091l1.492.327c.373.093.466.42.466.746 0 .373-.28.467-.653.467l-3.5-.047c-.373 0-.56-.14-.56-.467 0-.373.187-.653.56-.746l1.213-.327V9.48l-1.4-.14c-.374-.047-.467-.373-.467-.653 0-.327.28-.467.653-.467l3.687.047c.56 0 .84.28 1.213.84l4.804 7.51V9.574l-1.306-.187c-.373-.093-.467-.42-.467-.746 0-.374.28-.467.653-.467l3.22.046c.373 0 .56.14.56.467 0 .374-.187.654-.56.747z"/></svg>`,
    },
  ] as AccountLink[],


  // 2018年サイトの創作記録 (public/archive/2018)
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
    {
      id: "gladsheim",
      title: "Gladsheim",
      description: "Gladsheim の制作記録。当時のページは残っていません。",
      articles: [],
    },
  ] as PeticomProject[],
};
