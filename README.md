# ナルミンチョの創作記録 (narumincho.com)

# 工事中

元情報サイト

- https://narumincho.notion.site/
- https://pub-1463f3b1a6d64d348162c5230dfdd105.r2.dev/HomePage/index.html

Notion ページの初期表示の重さを解消するため、高速なサイトを構築し、Cloudflare (Workers Static Assets) で配信する予定です

## 開発

Node.js のバージョンは `.node-version` を参照 (fnm などで切り替え)

```sh
npm install
npm run dev      # Astro の開発サーバー
npm run preview  # ビルドして wrangler dev で Workers 上と同じ配信を確認
npm run deploy   # ビルドして Cloudflare Workers にデプロイ
```

コンテンツは `src/data/siteData.ts`、ページは `src/pages/index.astro` で管理しています
