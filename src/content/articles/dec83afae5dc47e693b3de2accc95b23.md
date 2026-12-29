---
title: "3. HTTP サーバーを作成する"
slug: "deno-hands-on/3-http-server"
kind: subpage
order: 52
icon: "🌐"
parent: "b8ff2124c4964e5bafb5c2f503873379"
createdAt: 2022-11-04T13:20:38.160Z
updatedAt: 2022-12-12T07:28:00.001Z
notionId: "dec83afae5dc47e693b3de2accc95b23"
---

HTTP サーバーとは, Web ブラウザなどにいろいろとデータを提供するサーバーである. Webアプリには必要不可欠!

### 単純にHTMLを返す

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580"><span class="link-card-title">github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-y14h1ydpwd2g.deno.dev/"><span class="link-card-title">Deno で作成したHTTPサーバー</span><span class="link-card-url">cpslab-deno-handson-y14h1ydpwd2g.deno.dev</span></a>

今までの例はただのテキストを返していたので HTML を返すようにしてみる

<figure><img src="/notion/f8508309-25b6-4f0c-950e-ed3819ca833d.webp" alt="水色の背景の中央に「やあ」と表示されたページ" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

### 動的に生成したHTMLを返す

動的に変わるようにしてみる

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de"><span class="link-card-title">github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-0gtyanxfavcg.deno.dev/"><span class="link-card-title">Deno で作成したHTTPサーバー</span><span class="link-card-url">cpslab-deno-handson-0gtyanxfavcg.deno.dev</span></a>

<figure><img src="/notion/41be0f72-ccb4-4c95-990d-181dabaf931d.webp" alt="水色の背景の中央に「現在時刻: 2022-12-12T01:42:19.522Z」と表示されたページ" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

これで色とか大きさとか変更できるようになったが, 

- 指定を間違えても気づきにくい
- HTML のエスケープ処理をしていないためインジェクションの脆弱性が発生するという問題がある

```ts
const message = `<script>console.log("勝手にスクリプトを動作させてやる")</script>`;
```

<figure><img src="/notion/3e99657f-33f0-4ad1-9897-abeda4185166.webp" alt="HTML を作るコードの body の中に、現在時刻に続けて ${message} をそのまま入れているところ" loading="lazy" decoding="async" style="max-width: 583px"></figure>

<figure><img src="/notion/4c934e87-3f76-4007-81a7-58f873bdf4e3.webp" alt="ブラウザのコンソールに「勝手にスクリプトを動作させてやる」と出ていて、埋め込まれたスクリプトが動いたことがわかる" loading="lazy" decoding="async" style="max-width: 905px"></figure>

### React を使ってHTMLのインジェクションを防ぐ

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b"><span class="link-card-title">github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b</span><span class="link-card-url">github.com</span></a>

<figure><img src="/notion/2f4fc837-06a1-4801-87cc-bcf5c9a7f511.webp" alt="現在時刻のあとに、script のタグがそのまま文字として表示されたページ" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

React を使うことによってインジェクションを防ぐことができました

### クライアント側でも動くようにする

さっきの現在時刻の表示は取得したタイミングの時刻の表示のままで見た目が変化しません

クライアント側でも動くようにしましょう

とりあえず直接 DOM を書き換えるという方法で実装します

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017"><span class="link-card-title">github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017</span><span class="link-card-url">github.com</span></a>

リロードしなくても表示が変わるようになりました

### React <strong><strong>hydrateRoot を使う</strong></strong>

つぎに React をクライアントサイドでも動かす形に変えます

```text
graph TB
main(main.tsx)
client(client.tsx)
app(App.tsx)

app -- import --> client
app -- import --> main
client -- bundle --> main
```

さっき文字列内に書いたコードは, JavaScript であり 型注釈があると解釈できないのでエラーになってしまう. TypeScript で書いたコードを JavaScript に変換する必要がある

esbuild に deno のプラグインをつけて動かす

<a class="link-card" href="https://esbuild.github.io/"><span class="link-card-title">esbuild - An extremely fast JavaScript bundler</span><span class="link-card-desc">An extremely fast JavaScript bundler Above: the time to do a production bundle of 10 copies of the three.js library from scratch using default settings, including minification and source maps. More info here. Our current build tools for the web are 10-100x slower than they could be.</span><span class="link-card-url">esbuild.github.io</span></a>

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668"><span class="link-card-title">github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://zenn.dev/narumincho/articles/231e1e5347fa9d"><span class="link-card-title">Deno で https:// から import しても動くモジュールにする</span><span class="link-card-desc">Deno Advent Calendar 2022 の9日目の記事です Deno は Node.js とは違い, 直接 https:// から始まるURLでTypeScript のコードを import して実行することができます. package.json が不要で手軽ですね. import する URL は https://deno.land のオリジンである必要もなく, HTTP としてWebに公開していれば, どこからでも import できます. npm registry などにアップロードする必要はありません. 1番手軽に公開できるのは GitHub でしょう. GitHub ではファイルのページの Raw ボタンから移動できる コードだけを返すURLを用意してくれています. 例 https://raw.githubusercontent.com/narumincho/deno-https-import-test/main/sampleServer.ts ただ この URL には commit hash が入っていないため, main ブランチのファイルを変更したら内容が変わってしまいます.</span><span class="link-card-url">zenn.dev</span></a>

Notion API を使ってデータを保持させる?

OGP の対応をしてみましょう?

## Deno Deploy へデプロイし全世界に公開する

連携はこっちで設定済み

<aside class="callout"><span class="callout-icon">👍</span><div class="callout-body">

Deno Deploy (Deno) の良いところ

- import 文で https の urlを指定してインポートして実行できること
- TypeScript をそのまま実行できること
- WebブラウザのJavaScriptとの互換性
- 10 秒くらいでデプロイが終わり、すぐに全世界に公開できること

</div></aside>

<aside class="callout"><span class="callout-icon">👎</span><div class="callout-body">

Deno Deploy (Deno) の悪いところ

- 対応していないライブラリがたまにある. admin の firestore など
- セキュリティの都合上, 他の言語で作られたライブラリは利用できない. Headless Chrome でスクレイピングなどができない (Deno Deployの話)

</div></aside>

キャッシュが機能するか確かめる
