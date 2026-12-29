---
title: "deploy の playground 使おうかと思ってたやつ"
description: "Deno Deploy の Playground で、最初の HTTP サーバーを動かすまでの手順。"
slug: "deno-deploy-playground"
kind: subpage
order: 53
createdAt: 2022-11-04T12:12:34.128Z
updatedAt: 2022-11-04T13:20:00.001Z
notionId: "d1f7a5ca21bc47dead8d3558b2afff6c"
---

<a class="link-card" href="https://deno.com/deploy"><span class="link-card-title">Deno Deploy</span><span class="link-card-desc">The service deeply integrates the V8 JavaScript runtime with a high performance asynchronous web server to provide optimal performance without unnecessary intermediate abstractions.</span><span class="link-card-url">deno.com</span></a>

この Deno Deploy を開き，Sign Up をする

Project を作成し，Playground で作成する

<figure><img src="/notion/f2cc922e-b3e8-4447-a528-84b85a0406e6.webp" alt="Deno Deploy の「New Project」の画面。Playground の「Play」ボタンが赤い丸で囲まれている" loading="lazy" decoding="async" style="max-width: 1821px"></figure>

<figure><img src="/notion/51a4aeaf-45a5-41ed-9624-32e89737fbb9.webp" alt="Playground の画面。左に「Hello World」を返すコード、右にその表示結果が並ぶ" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

次のコードが最初に入力されている

```ts
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

serve((req: Request) => new Response("Hello World"));
```

このコードの意味は，

```ts
// ↓ 標準ライブラリから HTTP のサーバーを作成する関数 serve をインポートしている
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

// サーバーの起動. どんなリクエストが来ても, "Hello World" というテキストを返す
serve((req: Request) => new Response("Hello World"));
```

- JavaScript とは
- TypeScript とは

<a class="page-link" href="/deno-deploy-playground/editor-tips/">📄 エディタの操作 Tips</a>
