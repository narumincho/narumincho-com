---
title: "The Deploy Playground I Was Thinking of Using"
description: "Steps up to running your first HTTP server in the Playground of Deno Deploy."
---

<a class="link-card" href="https://deno.com/deploy"><span class="link-card-title">Deno Deploy</span><span class="link-card-desc">The service deeply integrates the V8 JavaScript runtime with a high performance asynchronous web server to provide optimal performance without unnecessary intermediate abstractions.</span><span class="link-card-url">deno.com</span></a>

Open Deno Deploy and Sign Up

Create a Project, choosing Playground

<figure><img src="/notion/f2cc922e-b3e8-4447-a528-84b85a0406e6.webp" alt="The &quot;New Project&quot; page of Deno Deploy. The &quot;Play&quot; button of Playground is circled in red" loading="lazy" decoding="async" style="max-width: 1821px"></figure>

<figure><img src="/notion/51a4aeaf-45a5-41ed-9624-32e89737fbb9.webp" alt="The Playground: code that returns &quot;Hello World&quot; on the left, and its output on the right" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

The following code is there at the beginning

```ts
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

serve((req: Request) => new Response("Hello World"));
```

This code means:

```ts
// ↓ Imports serve, a function that creates an HTTP server, from the standard library
import { serve } from "https://deno.land/std@0.155.0/http/server.ts";

// Starts the server. Whatever request comes in, it returns the text "Hello World"
serve((req: Request) => new Response("Hello World"));
```

- What is JavaScript?
- What is TypeScript?

<a class="page-link" href="/en/deno-deploy-playground/editor-tips/">📄 Editor tips</a>
