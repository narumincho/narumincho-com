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
npm run preview  # ビルドし、ローカルの D1 にテーブルを作って wrangler dev で Workers 上と同じ配信を確認
npm run deploy   # ビルドして Cloudflare Workers にデプロイし、本番の D1 にもテーブルの変更を適用
npm run zenn     # Zenn の記事一覧を取り直して src/data/zenn-articles.json を更新
npm run youtube  # YouTube の新しい動画を src/data/youtube-videos.json に加える
npm run link-icons  # 記事のリンクカードの先のサイトのアイコンを public/link-icons/ に取得 (カードを足したら実行)
npm run dead-links  # 記事の外部リンクを調べ、リンク切れを src/data/dead-links.json に保存 (サイトに「リンク切れ」と表示)
npm run minecraft-skins  # Minecraft のユーザーのスキンを Mojang から取得し、顔と全身の画像を作り直す (ユーザーを足したら実行)
npm run kakure-oni-games  # 3D リプレイのデータから鬼の交代を取り出し、うまさランキングの元の src/data/kakure-oni-games.json を作り直す (回を足したら、リプレイを作ったあとに実行)
```

## コンテンツ

- `src/content/articles/*.md`: Notion から移植した記事・Webアプリ紹介・子ページ (ファイル名は Notion のページ ID、URL は frontmatter の `slug`)。検索結果やシェアで出す説明文は frontmatter の `description` に書き、なければ本文の始まりから作る (隠れ鬼の回は、日付・場所・参加人数から作る)
- `src/content/chijoe/*.md`: もりのパーティ! の地上絵 (`/chijoe/<番号>/`)
- `src/data/minecraft-users.json`: Minecraft のユーザー (`/minecraft/users/<UUID>/`)。隠れ鬼の参加記録はここの `kakureOni`。アカウントを変えた人は今のアカウントにまとめ、前のものを `formerAccounts` に書く (前の URL は今のページへ転送する)
- `src/data/minecraft-places.json`: Minecraft の場所 (`/minecraft/places/<slug>/`)。記事の `eventPlace` と地上絵の `place` はここの `name` で指す。`locations` はサーバーの地図 (seikatsumain.map.morino.party) で開く座標
- `src/data/kakure-oni-games.json`: 隠れ鬼の、いつ誰が鬼で誰が誰を捕まえたか。`/kakure-oni/` のうまさランキングは、これを `src/lib/oni-ranking.ts` で計算する。数えない回は `scripts/kakure-oni-games.mjs` の `SKIPPED`
- `src/data/giant-labyrinth-challenges.json`: 巨大迷宮への挑戦 (プレイヤー・クリア日・スクリーンショット)
- `src/data/zenn-articles.json`: Zenn の記事 (トップの一覧に zenn.dev へのリンクとして並べる)
- `src/data/youtube-videos.json`: YouTube の動画 (トップの一覧に YouTube へのリンクとして並べる)。隠れ鬼の動画を 3D リプレイと同じ時刻で流すには、`src/lib/replays.ts` の `REPLAY_VIDEOS` に足す
- `worker/index.ts`: ページへのリクエストを先に受けて、アクセスログを D1 に記録してからアセットを返す。アセットに無いパスは、2018 年のサイトや Notion の古い URL なら今のページへ転送する。記事のいいね (`/api/likes/<ページID>`、一覧用に全部の数を返す `/api/likes/`) もここで受ける
- `migrations/`: Cloudflare D1 (`narumincho-com`) のテーブル。いいね数 (`likes`) とアクセスログ (`access_logs`、IP アドレスは保存しない)。D1 は初めての `wrangler deploy` で自動で作られる
- `public/notion/`: 記事内の画像・ファイル (PNG は WebP に変換済み)
- `src/replay/`: 隠れ鬼の録画を 3D で再生するビューアー (`/kakure-oni/<回>/replay/`)
- `public/replay/<回>/`: ビューアーが読むデータ。`scripts/replay/convert.mjs` が Flashback の録画から作る
- `public/link-icons/`: リンクカードに付けるサイトのアイコン (ファイル名はホスト名)
- `public/robots.txt`: 検索エンジン向けに `/sitemap.xml` の場所を書いたもの。`sitemap.xml` は `astro.config.mjs` の `sitemap` が、ビルドのたびに全ページから作る
- `public/minecraft-skins/`: Minecraft のユーザーの顔 (`head/`) と全身 (`body/`) の画像 (ファイル名は UUID)。取得済みのスキンは `src/data/minecraft-skins.json`
- `public/archive/2018/`: 2018 年のサイト (R2 から移植)
- `public/assets/`: 旧 narumincho.com の画像 (記事から参照)。`og-top.jpg` はトップページをシェアしたときの画像 (1200×630)
- `src/data/siteData.ts`: サイト名・アカウントのリンク・トップの注目アイテム・OSS へのコントリビュート

## 隠れ鬼の 3D リプレイ

Flashback の録画は `kakure-oni-<回 (2桁)>.zip` という名前で `r2-upload/flashback/` に置き (git には入れない)、R2 (`old-narumincho-com` バケット) の `flashback/` にも上げて、記事の frontmatter の `flashback` に URL と大きさを書く (録画は各回に 1 つ)。そのあと次を実行する

```sh
node scripts/replay/convert.mjs 48  # 回を省くと全部
```

- ブロックの形とテクスチャは、Modrinth App が保存した Minecraft の jar から読む。スキンは textures.minecraft.net から取る
- 鬼の時間は、記録の画像がある回 (1〜6, 8〜17) は `scripts/replay/tables.json`、ほかの回は頭にかぶったものから決める
- ゲームの開始と終了の時刻は `scripts/replay/games.mjs`
- 録画の中の名前が今と違う人 (改名、サブアカウント) は、`src/data/minecraft-users.json` の `formerAccounts` か `note`、または `scripts/replay/names.mjs` の `RENAMED` で今のユーザーと結びつける
- 第1回の「動画のカメラに合わせる」の位置は `scripts/replay/video-1.json`。1 行が動画の 1 カットで、`panes` が動画と重ねて合わせた位置 (画面を分けているカットは 2 つ)
- 録画した人から見えなかったところは、サーバーが偽のブロックを送っていることがあるので、石で埋めている
