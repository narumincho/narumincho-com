---
title: "La playground de Deploy, kiun mi pensis uzi"
description: "Paŝoj ĝis la rulado de la unua HTTP-servilo en la Playground de Deno Deploy."
---

<a class="link-card" href="https://deno.com/deploy"><span class="link-card-title">Deno Deploy</span><span class="link-card-desc">The service deeply integrates the V8 JavaScript runtime with a high performance asynchronous web server to provide optimal performance without unnecessary intermediate abstractions.</span><span class="link-card-url">deno.com</span></a>

Malfermu Deno Deploy kaj faru Sign Up

Kreu projekton (Project), elektante Playground

<figure><img src="/notion/f2cc922e-b3e8-4447-a528-84b85a0406e6.webp" alt="La paĝo &quot;New Project&quot; de Deno Deploy. La butono &quot;Play&quot; de Playground estas ruĝe ĉirkaŭita" loading="lazy" decoding="async" style="max-width: 1821px"></figure>

<figure><img src="/notion/51a4aeaf-45a5-41ed-9624-32e89737fbb9.webp" alt="La Playground: maldekstre kodo, kiu redonas &quot;Hello World&quot;, dekstre ĝia rezulto" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

Komence tie estas la jena kodo

```ts
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

serve((req: Request) => new Response("Hello World"));
```

Ĉi tiu kodo signifas:

```ts
// ↓ Importas serve, funkcion kiu kreas HTTP-servilon, el la norma biblioteko
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

// Startas la servilon. Kia ajn peto venas, ĝi redonas la tekston "Hello World"
serve((req: Request) => new Response("Hello World"));
```

- Kio estas JavaScript?
- Kio estas TypeScript?

<a class="page-link" href="/eo/deno-deploy-playground/editor-tips/">📄 Konsiletoj pri la redaktilo</a>
