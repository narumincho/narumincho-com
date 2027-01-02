# ナルミンチョの創作記録 https://narumincho.com

## 開発

Node.js のバージョンは `.node-version` を参照 (fnm などで切り替え)

```sh
npm install
npm run dev      # Astro の開発サーバー
npm run preview  # ビルドし、ローカルの D1 にテーブルを作って wrangler dev で Workers 上と同じ配信を確認
npm run deploy   # ビルドして、本番の D1 にテーブルの変更を適用し、Cloudflare Workers にデプロイ (main にマージすれば自動で行われるので、ふだんは使わない)
npm run lint     # 型の as と、書きかえないのに読み取り専用でない型 (Array, Map, Set) が無いかを調べる (ESLint。設定は eslint.config.ts)
npm run test     # GNOSIA SOLVER の推理や、メガミンクスの色の計算、ドミノ倒し地上絵の積み方、地上絵博物館の額縁、Worker のいいねと転送などのテスト (node:test)
npm run zenn     # Zenn の記事一覧を取り直して src/data/zenn-articles.json を更新
npm run youtube  # YouTube の新しい動画を src/data/youtube-videos.json に加える
npm run link-icons  # 記事のリンクカードの先のサイトのアイコンを public/link-icons/ に取得 (カードを足したら実行)
npm run dead-links  # 記事の外部リンクを調べ、リンク切れを src/data/dead-links.json に保存 (サイトに「リンク切れ」と表示)
npm run minecraft-skins  # Minecraft のユーザーのスキンを Mojang から取得し、顔と全身の画像を作り直す (ユーザーを足したら実行)
npm run kakure-oni-games  # 3D リプレイのデータから鬼の交代を取り出し、うまさランキングの元の src/data/kakure-oni-games.json を作り直す (回を足したら、リプレイを作ったあとに実行)
npm run auto-camera  # 3D リプレイのデータから、自動カメラのカット割りと、曲や効果音を鳴らす時刻を作り直す (回を足したら、リプレイを作ったあとに npm run auto-camera -- <回> を実行。省くと全部で 2 分ほど)
npm run recordings  # 手元の隠れ鬼と催しの録画が、ハッシュ値の一覧 src/data/recordings.json と同じかを調べる (R2 との比較・R2 からの保存や一覧の作り方は「隠れ鬼の 3D リプレイ」)
npm run translations  # 英語とエスペラント語の訳に、足りないものや、元の記事と形が合わないものがないかを調べる (記事を足したり直したりしたら実行)
npm run app-fonts  # サイト内のアプリで使う Web フォントを、アプリに出てくる文字だけにして public/fonts/ に作り直す (アプリの文を直したら実行。忘れると npm run test が失敗する)
```

### 本番への自動デプロイ

main にマージすると、Cloudflare の Workers Builds がビルドし、`npm run release` で `migrations/` のまだ適用していないものを本番の D1 に適用してからデプロイする。適用に失敗したらデプロイしない。この設定はリポジトリではなく、Cloudflare のダッシュボードの Worker の Settings → Build にある

- Build command: `npm run build`
- Deploy command: `npm run release`
- API token: 自動で作られるトークンには D1 の権限が無いので、Account の D1 の Edit を足しておく

## コンテンツ

- `src/content/articles/*.md`: Notion から移植した記事・Webアプリ紹介・子ページと、移植のあとに書いたもの (ファイル名は Notion のページ ID、Notion に無いものは同じ形の 16 進数 32 文字。URL は frontmatter の `slug`)。検索結果やシェアで出す説明文は frontmatter の `description` に書き、なければ本文の始まりから作る (隠れ鬼の回は、日付・場所・参加人数から作る)
- `src/content/chijoe/*.md`: もりのパーティ! の地上絵 (`/map-art/<番号>/`)。博物館の書見台の本は、1 ページを 1 つの ` ```book ` に、改行もゲームの中のとおりに書く (Minecraft の本の見た目になる。訳も同じページ数にする)。本に間違いがあれば、本文は直して書き、ゲームの中で直すまで `bookFixes` に書いておくと、博物館の地図に ✏️ が付く
- `src/data/minecraft-users.json`: Minecraft のユーザー (`/minecraft/users/<UUID>/`)。隠れ鬼の参加記録はここの `kakureOni`。アカウントを変えた人は今のアカウントにまとめ、前のものを `formerAccounts` に書く (前の URL は今のページへ転送する)。使い分けている別のアカウントも、`alt` を付けてここに書く
- `src/data/minecraft-places.json`: Minecraft の場所 (`/minecraft/places/<slug>/`)。記事の `eventPlace` と地上絵の `place` はここの `name` で指す。`locations` はサーバーの地図 (seikatsumain.map.morino.party) で開く座標。`videos` に `youtube-videos.json` の動画の ID を書くと、場所のページで再生でき、一覧と地図にもサムネイルが出る
- `src/data/sightseeing-routes.ts`: 観光地紹介の動画で巡った順路。`/minecraft/places/` の地図に線と番号で出し、下に一覧を並べる。座標は動画の左上の札から読んだもの。鉄道に乗ったところの線は `src/data/railway-tracks.ts` (サーバーの地図が配信している路線の座標) に沿わせる。観光地の名前の訳は `src/i18n/names.json` に足す
- `src/data/map-art-museum.ts`: 地上絵博物館の、どの額縁にどの地上絵が飾られているか。`/map-art/?view=map` の地図に出し、額縁の中の絵は一覧の画像にも使う。間取りと額縁の中の絵は、`src/lib/museum.ts` がビルドのときに、博物館で開いた隠れ鬼の 3D リプレイ (`public/replay/<回>/`) から取り出す。博物館でまた開いて展示が変わったら、`replay` を新しい回にして座標を直す。隠れ鬼ではない録画に写ったものは、`recording` に録画の日付を書いて `node scripts/museum-frames.ts <日付> <録画の zip>` を実行すると、額縁と絵が `public/museum/<日付>/` に入る (`npm run test` が、額縁との食い違いを知らせる)
- `src/data/kakure-oni-games.json`: 隠れ鬼の、いつ誰が鬼で誰が誰を捕まえたか。`/kakure-oni/` のうまさランキングは、これを `src/lib/oni-ranking.ts` で計算する。数えない回は `scripts/kakure-oni-games.ts` の `SKIPPED`
- `src/pages/[...lang]/giant-labyrinth/index.astro`: 巨大迷宮のページ。題・説明文・シェアの画像だけを記事 (`src/content/articles/426bcc108ec94e95a8d9733b3190ad47.md`) から取り、中身はここに 3 つの言語で書く。ヒントと建築風景は記事のまま
- `src/data/giant-labyrinth-challenges.json`: 巨大迷宮への挑戦 (プレイヤー・クリア日・スクリーンショット)。`/giant-labyrinth/challengers/` と、ユーザーのページに出す
- `src/data/prismarine-labyrinth.json`: プリズマリンの迷宮の地図 (0F〜3F)。壁の元は Google スプレッドシートで、階段・エメラルド・滝などの位置と、壁の細かい違いは、隠れ鬼 #12 の 3D リプレイのブロックに合わせてある。書き方は `src/lib/prismarine-map.ts` の先頭にあり、記事に `<div data-prismarine-map="ja"></div>` と書いたところへ、これが地図を描いて入れる
- `src/lib/labyrinth-figures.ts`: 巨大迷宮のヒントの図 (地図・ランタンの矢印・看板の順番など)。記事に `<div data-labyrinth-figure="0f-map" data-lang="ja"></div>` と書いたところへ、`astro.config.ts` がビルドのときに SVG を入れる。壁・看板・ランプ・かぼちゃの位置は 3D のデータ (`public/labyrinth/`) から読み、道順だけが手書き。道順のとおりに歩けることと、図から読める答えは `labyrinth-figures.test.ts` で確かめる
- `src/data/zenn-articles.json`: Zenn の記事 (トップの一覧に zenn.dev へのリンクとして並べる)
- `src/data/youtube-videos.json`: YouTube の動画 (トップの一覧に YouTube へのリンクとして並べる)。隠れ鬼の動画を 3D リプレイと同じ時刻で流すには、`src/lib/replays.ts` の `REPLAY_VIDEOS` に足す
- `worker/index.ts`: ページへのリクエストを先に受けて、アクセスログを D1 に記録してからアセットを返す。アセットに無いパスは、2018 年のサイトや Notion の古い URL なら今のページへ転送する。記事のいいね (`/api/likes/<ページID>`、一覧用に全部の数を返す `/api/likes/`) もここで受ける
- `migrations/`: Cloudflare D1 (`narumincho-com`) のテーブル。いいね数 (`likes`) とアクセスログ (`access_logs`、IP アドレスは保存しない)。D1 は初めての `wrangler deploy` で自動で作られる
- `public/notion/`: 記事内の画像・ファイル (PNG は WebP に変換済み)
- `public/thumbs/`: `public/notion/` と `public/assets/` の画像を、表示サイズに合わせて AVIF にしたもの (git には入れない)。ビルドの前に `scripts/thumbnails.ts` が作り、`src/components/ResponsiveImg.astro` や記事の画像の `srcset` に入る。元の画像は、シェアしたときの画像と、AVIF を表示できない古いブラウザで使う。作ったものは `node_modules/.astro/thumbs/` に取っておき、画像か作り方が変わったものだけ作り直す
- `public/_headers`: ブラウザに画像などを取っておかせる時間。`/thumbs/` のようにファイル名にハッシュが入るものは 1 年、`/notion/` のように同じ名前で差し替えられるものは 1 日。同じ名前で差し替えた画像は、前に見た人には 1 日ほど古いまま出ることがある。この時間は 404 にも付くので、公開の直後にまだ無いと画面が崩れる `/_astro/` と `/fonts/` は、`worker/index.ts` を通して、404 を取っておかせない (`wrangler.jsonc` の `run_worker_first`)
- `src/replay/`: 隠れ鬼の録画を 3D で再生するビューアー (`/kakure-oni/<回>/replay/`)。`viewer.ts` が全体をまとめて毎回の描画をし、再生位置は `playback.ts`、どこから見るかは `camera.ts`、キーやドラッグの操作は `controls.ts`、描画は `stage.ts`、参加者の表は `table.ts`、カメラを選ぶボタンは `chooser.ts`、自動カメラのカットの帯は `reel.ts`、見せ場のボタンは `highlights.ts` にある
- `public/replay/<回>/`: ビューアーが読むデータ。`scripts/replay/convert.ts` が Flashback の録画から作る。`camera.bin` は自動カメラのカット割りと音を鳴らす時刻で、`scripts/auto-camera.ts` が作る。`skins/` と `gear/` は、参加者のスキンと、防具・マントの絵
- `src/labyrinth/`: 巨大迷宮の配布マップを 3D で見る画面 (`/giant-labyrinth/3d/`)。場所だけを見せる 3D (`/minecraft/places/<slug>/3d/`) でも使う。世界の描き方は `src/replay/world.ts` を使い回し、フロアの一覧は `floors.ts`、歩く体は `body.ts`、看板の文字は `signs.ts`、天井を外したときの壁の切り口は `caps.ts` にある。リンクに `?floor=4` を付けるとフロアを、`?at=x_y_z_向き_見下ろす角度` を付けると場所を開く (座標はゲームの中と同じ)
- `public/labyrinth/`: その画面が読むデータ。`node scripts/labyrinth.ts <ワールドの zip>` が、配布マップの Java 版のワールドから作る。元にした zip (v1.1) は、R2 (`old-narumincho-com` バケット) の `maps/narumincho-labyrinth-java-v1.1.zip` に控えがあり、巨大迷宮のページからもダウンロードできる。SHA-256 は `c709ea6976119ff631d592ff2579bbe73af757924d03598bc179dba6d42f5c65`
- `public/link-icons/`: リンクカードに付けるサイトのアイコン (ファイル名はホスト名)
- `public/robots.txt`: 検索エンジン向けに `/sitemap.xml` の場所を書いたもの。`sitemap.xml` は `astro.config.ts` の `sitemap` が、ビルドのたびに全ページから作る
- `public/minecraft-skins/`: Minecraft のユーザーの顔 (`head/`) と全身 (`body/`) の画像 (ファイル名は UUID)。取得済みのスキンは `src/data/minecraft-skins.json`
- `public/apps/<名前>/`: このサイトに置いた Webアプリ (巨大数バトル、メガミンクスの模様)。元は Claude のアーティファクトで、1 つの HTML でそのまま動く。変えたのは、`<head>` の題と説明文、フォントの読み込み先 (`/fonts/<名前>.css`)、このサイトへのリンク、公開向けの言い回し。メガミンクスはさらに、幅に余裕がある画面で裏面を横に並べるところと、色を入力したときに変わる枚数を最少にする計算 (テストは `src/lib/megaminx.test.ts`) を、このサイトで直したので、元のアーティファクトより新しい。英語とエスペラント語のページは、この HTML の日本語を、ビルドのときに `src/i18n/apps/<名前>.txt` の訳に置き換えて作る。紹介ページは `src/content/articles/` にあり、frontmatter の `url` に `/apps/<名前>/` を書く
- `src/gnosia-solver/`: ゲーム『グノーシア』の推理を手伝う Webアプリ GNOSIA SOLVER (Preact)。[narumincho/gnosia-solver](https://github.com/narumincho/gnosia-solver) の `3691d1a` から移し、画面を作り直した。配役を調べるのは `solver/`、役職ごとの有利な行動 (襲う・調べる・守る相手と、嘘のつき方) とその根拠を出すのは `advice/` (Web Worker で計算する。決め方は `advice.ts` のコメント)、入力した内容と元に戻す操作は `state/`、画面は `components/`。ページとマニフェストは `src/pages/[...lang]/apps/gnosia-solver/`、アイコンは `public/apps/gnosia-solver/` にある。文は `t("日本語", "English", "Esperanto")` のように 3 つ並べて書く (`src/gnosia-solver/i18n.ts`)。`public/apps/` のアプリと同じように、紹介ページを付けている
- `src/domino-map-art/`: 好きな画像 2 枚から、マイクラの 2 層の地上絵の設計図を作る Webアプリ、ドミノ倒し地上絵メーカー (Preact と three.js)。2025 年のイベントのプログラム [2024-to-2025](https://github.com/narumincho/morino-party-web-edit/tree/main/deno/2024-to-2025) をもとに、どんな絵でも積めるようにした。色は `color.ts`、マスの種類とマスクは `cells.ts`、積み方は `plan.ts`、置くブロックは `blocks.ts`、落ちる時刻は `fall.ts`、Litematica の設計図は `litematic.ts`、3D は `viewer.ts`、画面は `components/`。ページの中で絵とマスクを描いて直す画面は `components/Editor.tsx` で、塗り方と元に戻す記録は `paint.ts`。絵・マスク・設定と、編集の途中のものは、`saved.ts` がブラウザの IndexedDB に自動で残し、次に開いたときに戻す。`plan.test.ts` は、置いたブロックをゲームの決まりだけで崩して、上から見た絵が合うかを確かめる。ページは `src/pages/[...lang]/apps/domino-map-art/`、サンプルの絵とアイコンは `public/apps/domino-map-art/` にある。Web フォントは使わない
- `public/fonts/`: サイト内のアプリの Web フォント。Google Fonts から、アプリに出てくる文字だけを取り出したもの。アプリと書体の一覧は `src/lib/app-fonts.ts` にあり、`npm run app-fonts` で作り直す
- `public/archive/2018/`: 2018 年のサイト (R2 から移植)
- `public/assets/`: 旧 narumincho.com の画像 (記事から参照)。`og-top.jpg` はトップページをシェアしたときの画像 (1200×630)
- `src/data/siteData.ts`: サイト名・アカウントのリンク・トップの注目アイテム・OSS へのコントリビュート

## 一覧・検索・RSS

- 活動履歴: 中身は `src/lib/activity.ts` が集める。絞り込みは URL に残る (`/?kind=youtube#articles`、`/?tag=Minecraft#articles`)。タグだけのページは無く、前にあった `/tags/<タグ>/` は `worker/index.ts` が絞り込んだ活動履歴へ転送する
- 次に読む: 記事の終わりに出す記事は、`src/lib/related.ts` が、同じタグ (少ないタグほど強い)・種類・日付の近さで 3 つまで選ぶ
- 検索: [Pagefind](https://pagefind.app/) の索引を、`astro.config.ts` の `searchIndex` がビルドのたびに `dist/pagefind/` に作る (`npm run dev` では使えないので、`npm run preview` で試す)。`data-pagefind-body` を付けたところだけが対象で、言語ごとに分かれる。画面は `src/components/SiteSearch.astro`
- RSS: `/rss.xml` (英語は `/en/rss.xml`、エスペラント語は `/eo/rss.xml`)。活動履歴と隠れ鬼の各回の、新しい 50 件

## 英語とエスペラント語

日本語が元で、`public/archive/` のほかのすべてのページに、英語 (`/en/…`) とエスペラント語 (`/eo/…`) の訳がある。`/en` や `/eo` の後ろは日本語のページと同じ (絞り込みの `?tag=` に入るタグの名前も日本語のまま)。訳は Claude Opus 5.6 によるもので、訳したページには、そのことと元のページへのリンクを `src/components/TranslationNote.astro` が載せる。別のモデルで訳し直したら、`src/i18n/lang.ts` の `TRANSLATOR` を変える

- `npm run translations`: 訳の漏れを調べる。GitHub の check でも実行し、「要修正」があれば失敗する。訳したあとに元の記事が変わったことを知らせる「確認」は、コミットの履歴が要るので、check では出ない
- `src/pages/[...lang]/`: 3 つの言語で共通のページ。`src/pages/[...slug].astro` (記事) だけは、`slug` の先頭に言語を付けている
- `src/i18n/lang.ts`: `i18n(Astro.url.pathname)` (ブラウザでは `location.pathname`) が、そのページの言語の関数を返す。文は `t("日本語", "English", "Esperanto")` のように 3 つ並べて書き、リンクは日本語のページのパスを `path()` に通す。日付と数は `date()` `shortDate()` `number()` `decimal()` `count()`
- `src/i18n/names.json`: 場所・タグ・動画の題など、`src/data/` や frontmatter にある日本語の名前の訳。元のデータは日本語のままにして、表示するときに `nameIn()` で訳す
- `src/content/translations/<言語>/<articles か chijoe>/<元のファイル名>.md`: 記事と地上絵の訳。題・説明文・本文だけを書き、ほかは元の記事から取る。本文の中のサイト内のリンクは `/en/…` `/eo/…` にする。訳がまだ無い記事は、日本語の本文に「まだ訳していない」と添えて出す
- `src/i18n/apps/<名前>.txt`: `public/apps/<名前>/index.html` の訳。元の文と訳を 1 行ずつ並べたもので、書き方は、置き換えをする `src/lib/app-pages.ts` の先頭にある。アプリの文を変えて訳が合わなくなると、`npm run test` が、訳の無い文と、使わなくなった訳を知らせる。アプリの画面は狭いので、訳したモデルは紹介ページのほうに書いている
- `src/replay/words.ts` と `src/replay/items.ts`: 3D リプレイだけで使う、自動カメラの説明とアイテムの名前の訳。`scripts/replay/director.ts` の説明の書き方を変えたら、`words.ts` の `CAPTIONS` も直す。チャットは当時のまま、日本語で出す

## 隠れ鬼の 3D リプレイ

Flashback の録画は `kakure-oni-<回 (2桁)>.zip` という名前で `r2-upload/flashback/` に置き (git には入れない)、R2 (`old-narumincho-com` バケット) の `flashback/` にも上げて、記事の frontmatter の `flashback` に URL と大きさを書く (録画は各回に 1 つ)。そのあと次を実行する

```sh
npm run recordings update 48        # 録画の大きさとハッシュ値を src/data/recordings.json に足す (これは git に入れる)
npm run recordings r2 48            # R2 に上げたものが同じかを確かめる
node scripts/replay/convert.ts 48  # 回を省くと全部
npm run auto-camera -- 48           # 動きが変わったらカット割りも作り直す
```

- 隠れ鬼ではない催しの録画も、同じ画面で再生できる。録画を `r2-upload/flashback/<場所の slug>.zip` に置き、`scripts/replay/games.ts` の `EVENTS` に時間・範囲・説明を書いて、`node scripts/replay/convert.ts domino-map-art-2025` のように実行すると、`/minecraft/places/<slug>/replay/` ができ、場所のページに入口が出る (入口の絵は `public/assets/replay-<slug>.webp`)。録画の確認は、回の代わりに slug を書いて `npm run recordings update domino-map-art-2025` のようにする (R2 では隠れ鬼と同じバケットの `flashback/<slug>.zip`)。自動カメラには対応していない。落ちるブロックは `data.bin` の `falls` に入れ、`src/replay/falls.ts` が描く。画面は隠れ鬼と共通の `src/components/ReplayScreen.astro`
- 場所だけを 3D で見せたい録画は、`EVENTS` に `area`・`view` と `scenery` (歩き始めるところ) を書く。`node scripts/replay/convert.ts frederica-irving-statue` のように実行すると、地形だけが `public/replay/places/<slug>/` にでき (人・チャット・録画した人の名前・日時・看板の文字は入れない)、`/minecraft/places/<slug>/3d/` のページと、場所のページの入口ができる (入口の絵は `public/assets/3d-<slug>.webp`)。画面は巨大迷宮の 3D と共通の `src/components/Scenery.astro` と `src/labyrinth/viewer.ts`。元の録画は R2 に上げず (`npm run recordings r2` などの対象にもしない)、手元の `r2-upload/flashback/` にだけ置く。ページの表示には要らず、データを作り直すときに使う
- 変換は Mac と Windows の Modrinth App に対応している。別のところにあるときは、環境変数 `MINECRAFT_META` に `meta` フォルダを書く
- 録画は git に入れない代わりに、大きさと SHA-256 と MD5 を `src/data/recordings.json` に書いておき、手元と R2 が同じかを `scripts/recordings.ts` で確かめる。比べ方は `src/lib/recordings.ts`。どれも、回と催しの slug を省くと全部が対象になる
  - `npm run recordings`: 手元の録画を一覧と比べる。`convert.ts` も、作る前に同じように比べ、違っていたら止まる (一覧に無い回は、知らせるだけ)
  - `npm run recordings r2`: R2 がアップロードのときに計算したハッシュ値 (ETag) を、一覧の MD5 と比べる。ダウンロードはしない。分けてアップロードしたものは ETag がファイル全体の MD5 にならないので、手元の録画から同じ値を作れるかを試し、作れなければ「分からない」と出す
  - `npm run recordings download`: R2 からダウンロードして SHA-256 を比べる (全部で 1.4 GB ほど。保存はしない)
  - `npm run recordings save`: 手元に無い録画を R2 からダウンロードして `r2-upload/flashback/` に保存する。手元にあるものは上書きしない。一覧にある録画は SHA-256 が、無い録画は R2 の MD5 が違ったら保存しない
  - `npm run recordings update`: 一覧に無い録画を足す。前と中身が変わった録画は、`update 48` のように回を書いたときだけ直す
- 額縁に入った地図のアイテムの名前は `public/replay/` に入れていない。見たいときは `node scripts/replay/frame-names.ts 46` が録画から書き出す
- ブロックの形とテクスチャは、Modrinth App が保存した Minecraft の jar から読む。スキンとマントは textures.minecraft.net から取る
- 水と溶岩の面の高さと流れの向きは、`src/replay/fluid.ts` がゲームと同じ式で、まわりの水の高さから決める。流れる模様 (`public/replay/flow.png`) はどの回でも同じで、`node scripts/replay/flow.ts` が手元の Minecraft から取り出す。動きは付けず、はじめの 1 コマで止めてある
- 防具・エリトラ・マントの絵は `public/replay/gear/` (どの回でも同じものは 1 つ)。染色と装飾は `scripts/replay/gear.ts` で 1 枚に重ねておく。エンチャントの光沢は描いていない
- 絵画と額縁は、ブロックではなくエンティティとして録画に入っているので、`convert.ts` が場所と種類を取り出す。絵画の絵はほかのテクスチャと同じ `blocks.webp` に入れ、`src/replay/world.ts` の `addPaintings` で壁に掛ける。だれからも見えない部屋のものは除く
- 手に持っているものの形・絵・持ち方は `scripts/replay/look.ts` がゲームのモデルから取り出す。弓を引く、望遠鏡をのぞくなどの腕の動きは `src/replay/player.ts` の `#hold`
- 録画した本人のほかは、位置が 0.1 秒に 1 回ほどしか届かず、通信が遅れると止まってからまとめて進む。そのまま再生するとカクつくので、`scripts/replay/motion.ts` が、先に届いた位置も使って間を埋める (瞬間移動はつながない)
- 位置と向き (`tracks.bin`) は 0.2 秒ごとに書き、あいだは読むとき (`src/replay/data.ts` の `trace`) に補完する。補完が 0.05 ブロックか 0.5 度以上ずれるところには、そのずれも書いてある。録画した本人の動きは、毎 tick 書く
- 人に乗っている人は、録画の位置だと 0.1 秒ほど遅れて付いてくるので、`convert.ts` の `seat` で、乗られている人の位置から決め直している
- 鬼の時間は、記録の画像がある回 (1〜6, 8〜17) は `scripts/replay/tables.json`、ほかの回は頭にかぶったものから決める
- ゲームの開始と終了の時刻は `scripts/replay/games.ts` (第38回だけは `scripts/replay/arena.ts` が録画から決める)
- 参加者とサイトのユーザーは、録画に入っている UUID で結びつける (`data.bin` の `players` の `uuid`)。名前を変えただけなら何もしなくてよい。別のアカウントで参加した人は、`src/data/minecraft-users.json` の `formerAccounts` に足す。録画に映っていない人 (第5回) だけは、`scripts/replay/names.ts` で名前から探す
- 画面を開いたときのカメラは、第1回が「動画のカメラ」、ほかの回が「自動カメラ」
- 「自動カメラ」のカットの割り方とカメラの置き方は `scripts/replay/director.ts`。タッチの前後と、鬼が見つけた瞬間は必ず写す。見つけた瞬間は、鬼の側から見せたあと、発見の音と同時に、見つかった人へ一気に寄る (`camera.bin` の `zoom`)。追いかけが始まったら、終わるまでその 2 人を写す。ほかの時間は、隠れている人と近くの鬼を両方の側から交互に見せ、ときどき鬼のまわりを上から引いて見せる。壁に隠れている相手は枠で見せ (`glow`)、引きの絵が屋根でふさがるときは、屋根を外す (`clip`)。カメラは、カットごとに数百か所を試して、人がよく見えるところに置く
- だれがだれをタッチしたかは `src/replay/changes.ts`。鬼の印を外した時刻とかぶった時刻に加えて、そのころに 2 人が近くにいたかで組を決める。うまさランキングの元のデータも同じ決め方
- 曲と効果音 (第1回には無い) は、録音やゲームの音を使わず、`src/replay/music/` で合成している。音声ファイルは配らず、ブラウザが裏 (Web Worker) で作る。すぐ要る音はページを開いたときに、残りは再生を始めたときに作るので、楽譜を変えたら画面で再生すれば聴ける。曲は、始まる前 `wait`、隠れる `hide`、探す `seek`、追いかけ `chase`、残り 1 分 `last`、終わったあと `after`。どの曲にも同じ主題が形を変えて出てくる。6 曲とも、和風 (`japanese`)・電子音 (`electronic`)・ケルト (`celtic`) の 3 つの版があり、リプレイの画面か曲のページで選ぶ。はじめは和風。選んだ版は、音量と同じところ (`setting.ts`) に保存する
  - `tunes.ts` が和風の版と効果音の楽譜、`electronic.ts` が電子音の版の楽譜、`celtic.ts` がケルトの版の楽譜、`harmony.ts` が和音の進み方から伴奏の音を決めるところ、`song.ts` が楽譜の文字を読んで楽器を鳴らすところ、`synth.ts` が楽器、`electric.ts` がシンセサイザーとドラムマシン、`folk.ts` がケルト音楽の楽器、`mixer.ts` が残響と仕上げ。曲の大きさは、どの版でも場面ごとに同じにそろえる (`tunes.ts` の `LEVELS`)
  - `hide` と `seek` は、`score.ts` が 2 曲を入れ替える間隔 (110 秒) と同じ長さで、1 回でちょうど終わる。`last` は 60 秒ちょうど。電子音の版の `last` は 1 秒に 2 拍で、最後の 10 秒を数える時報も拍に合う。ケルトの版の `last` は、だんだん速くなる (`list.ts` の `rush`)。小節の始まりの時刻は、速さの変わる曲もあるので、`timeAt` で求める。`chase` は、追いかけのたびに違う入り口 (`list.ts` の `starts`) から始まる
  - 作った曲は 1 つで 30 MB ほどになるので、貯めておくのは 6 曲まで (`maker.ts` の `KEEP`)
  - 角笛は、Minecraft の「沈思」(Ponder) と「歌声」(Sing) を手元で測って、高さ・長さ・音色を合わせたもの。本物の音のファイルは、[Minecraft の利用ガイドライン](https://www.minecraft.net/en-us/usage-guidelines)がゲームのファイルを配り直すことを認めていないので使わない。録画に吹いた角笛が残っていれば、その種類を鳴らす
- どの時刻にどの曲を流すかは `scripts/replay/score.ts`。角笛は、録画に残っていればその時刻、無ければゲームの開始と終了に鳴らす。発見の音は、5 秒以上見えていなかった人を鬼が画面のまんなかで見て、そのまま近づくかタッチしたときに鳴らす (視線と動きからの推測)。再生は `src/replay/sound.ts`
- 曲と効果音だけを聴くページは `/kakure-oni/music/` (`src/pages/[...lang]/kakure-oni/music.astro`、動きは `src/replay/music/jukebox.ts`)。場面の題は `src/replay/music/list.ts` の `TUNES`、版ごとの長さ・小節の数・区切りの名前は `VERSIONS` にあり、楽譜もここの長さで作る。曲へのリンクは、和風が `#hide`、ほかの版が `#electronic/hide` や `#celtic/hide` の形
- 「見せ場」のボタンと再生位置の上の印は、鬼がタッチした時刻 (`src/replay/changes.ts`) と、`camera.bin` に入っている発見の時刻。続いているものは 1 つにまとめる
- 第38回 (闘技場) は隠れ鬼ではなく、3 人対 3 人で、相手の陣地の穴に飛び込んで得点を争う試合。会場のライトが点いた時刻から試合の時間と得点を、革の上着の色からチームを、ライトが点く直前に穴へ落ちた人から得点した人を、`scripts/replay/arena.ts` が読み取って `data.bin` の `versus` に入れる。画面の上の得点と結果の一覧は `src/replay/scoreboard.ts`。勝ちが決まったあとに点いたライトは、薄く出して得点には数えない
- 頂上をめざす競争では、右下に、写っている人が登り始めてからの時間を出す (`src/replay/race.ts`)。動画のカメラにだれが写っているかは、`scripts/replay/starring.ts` が位置と向きから求め、`data.bin` の `casts` に入る
- ユーザーのページの順位は `src/lib/results.ts` が、リプレイのデータから求める (賞金の順。賞金のない回は逃げた秒数の順)
- 再生時刻の下の日本時間は `src/replay/when.ts`。録画には始まりの時刻が無いので、`scripts/replay/when.ts` が、保存した時刻 (録画の名前か zip の中のファイルの時刻) から長さを引いて求め、`data.bin` の `startedAt` に入れる。名前を付けて保存した録画では、名前を入力していた時間だけ遅いことがある
- 空の色・太陽・月・星は `src/replay/sky.ts` が、録画に入っているゲーム内の時刻と天気から、ゲームと同じ式で決める。花火は `src/replay/fireworks.ts`。もとは `data.bin` の `sky` と `fireworks` で、`scripts/replay/sky.ts` が取り出す (`node scripts/replay/sky.ts 46` で、できている回にこの 2 つだけを入れ直せる)。太陽・月・火の粉の絵は `public/replay/sky.png`。建物の明るさは時刻で変えない
- 右下の時間と賞金の表示は `src/replay/board.ts`、額の数え方は `src/replay/prize.ts`。1 秒逃げるごとに 1 増え、違う決まりの回 (第2・16・17回など) は `RULES` に書く。終わりの額は、必ず記録の賞金と同じになる。賞金がない回は、逃げていた秒数を出す
- 第1回の動画のカットは、`scripts/replay/video-1.json` の `player` が主役、`with` が一緒にはっきり映っている人
- 共有リンクは `?t=<録画の始まりからの秒数>` に、カメラを足した形 (`src/replay/link.ts`)。`cam=x,y,z,yaw,pitch` が自由カメラ、`all=…` が全体、`player=<名前>&mode=fp` が人の視点、`chase=1` が鬼を追う、何も無ければ自動カメラ。発光表示は、はじめからオンなので、オフのときだけ `glow=0` を足す。座標はゲームの中と同じ。前からある `#t=<秒数>` も読める
- 「動画のカメラ」の位置は `scripts/replay/video-1.json`。1 行が動画の 1 カットで、`panes` が動画と重ねて合わせた位置 (画面を分けているカットは 2 つ)
- 編集した動画 (ドミノ倒し地上絵アート) の「動画のカメラ」は、Flashback の編集画面のキーフレーム (`flashback/editor_states/<録画の uuid>.json`) を写した `scripts/replay/video-<slug>.json` を、`scripts/replay/camera-path.ts` が Flashback と同じ式でつなぐ。動画の時刻との対応 (`cues`。早送りの区間は `rate`) とカットの切り替わり (`cuts`) は `games.ts` の `EVENTS` の `film` に書く。時刻の換算は `src/replay/cue.ts`
- 録画した人から見えなかったところは、サーバーが偽のブロックを送っていることがあるので、石で埋めている
