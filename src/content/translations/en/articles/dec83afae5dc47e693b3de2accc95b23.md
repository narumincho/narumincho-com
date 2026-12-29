---
title: "3. Creating an HTTP Server"
---

An HTTP server is a server that provides all sorts of data to web browsers and the like. Web apps can't do without it!

### Simply return HTML

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580"><span class="link-card-title">github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-y14h1ydpwd2g.deno.dev/"><span class="link-card-title">An HTTP server made with Deno</span><span class="link-card-url">cpslab-deno-handson-y14h1ydpwd2g.deno.dev</span></a>

The examples so far returned plain text, so let's return HTML

<figure><img src="/notion/f8508309-25b6-4f0c-950e-ed3819ca833d.webp" alt="A page with a light blue background and &quot;やあ&quot; (Hi) in the middle" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

### Return dynamically generated HTML

Let's make it change dynamically

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de"><span class="link-card-title">github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-0gtyanxfavcg.deno.dev/"><span class="link-card-title">An HTTP server made with Deno</span><span class="link-card-url">cpslab-deno-handson-0gtyanxfavcg.deno.dev</span></a>

<figure><img src="/notion/41be0f72-ccb4-4c95-990d-181dabaf931d.webp" alt="A page with a light blue background and &quot;Current time: 2022-12-12T01:42:19.522Z&quot; in Japanese in the middle" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

Now you can change the color, the size and so on, but 

- it's hard to notice when you specify something wrongly
- there's a problem: the HTML isn't escaped, so there is an injection vulnerability

```ts
const message = `<script>console.log("I'll run a script without your permission")</script>`;
```

<figure><img src="/notion/3e99657f-33f0-4ad1-9897-abeda4185166.webp" alt="Code that builds the HTML, putting ${message} straight into the body after the current time" loading="lazy" decoding="async" style="max-width: 583px"></figure>

<figure><img src="/notion/4c934e87-3f76-4007-81a7-58f873bdf4e3.webp" alt="The browser console shows the message from the injected script, so the script has run" loading="lazy" decoding="async" style="max-width: 905px"></figure>

### Prevent HTML injection by using React

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b"><span class="link-card-title">github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b</span><span class="link-card-url">github.com</span></a>

<figure><img src="/notion/2f4fc837-06a1-4801-87cc-bcf5c9a7f511.webp" alt="A page where the script tag appears as plain text after the current time" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

By using React, we could prevent the injection

### Make it work on the client side too

The current time displayed earlier stays at the time when it was fetched, and the display doesn't change

Let's make it work on the client side too

For now, we'll implement it by rewriting the DOM directly

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017"><span class="link-card-title">github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017</span><span class="link-card-url">github.com</span></a>

Now the display changes without reloading

### React <strong><strong>Using hydrateRoot</strong></strong>

Next, we change it so that React runs on the client side too

```text
graph TB
main(main.tsx)
client(client.tsx)
app(App.tsx)

app -- import --> client
app -- import --> main
client -- bundle --> main
```

The code we wrote inside a string earlier is JavaScript, and it can't be interpreted if it has type annotations, so there is an error. Code written in TypeScript has to be converted to JavaScript

We run esbuild with the deno plugin

<a class="link-card" href="https://esbuild.github.io/"><span class="link-card-title">esbuild - An extremely fast JavaScript bundler</span><span class="link-card-desc">An extremely fast JavaScript bundler Above: the time to do a production bundle of 10 copies of the three.js library from scratch using default settings, including minification and source maps. More info here. Our current build tools for the web are 10-100x slower than they could be.</span><span class="link-card-url">esbuild.github.io</span></a>

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668"><span class="link-card-title">github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://zenn.dev/narumincho/articles/231e1e5347fa9d"><span class="link-card-title">Making a module that works even when imported from https:// in Deno</span><span class="link-card-desc">This is the article for day 9 of the Deno Advent Calendar 2022. Unlike Node.js, Deno can directly import and run TypeScript code from a URL that starts with https://. No package.json is needed, which is handy. The URL needn't be at the origin https://deno.land; as long as it is published on the web over HTTP, you can import from anywhere. …</span><span class="link-card-url">zenn.dev</span></a>

Keep data using the Notion API?

Let's try supporting OGP?

## Deploy to Deno Deploy and publish to the whole world

The integration is already set up on my side

<aside class="callout"><span class="callout-icon">👍</span><div class="callout-body">

The good points of Deno Deploy (Deno)

- You can import and run code by giving an https URL in an import statement
- You can run TypeScript as it is
- Compatibility with JavaScript in web browsers
- Deployment finishes in about 10 seconds and is published to the whole world at once

</div></aside>

<aside class="callout"><span class="callout-icon">👎</span><div class="callout-body">

The bad points of Deno Deploy (Deno)

- Some libraries aren't supported, for example the admin Firestore
- For security reasons, libraries written in other languages can't be used. You can't do things like scraping with Headless Chrome (in Deno Deploy, that is)

</div></aside>

Check whether caching works
