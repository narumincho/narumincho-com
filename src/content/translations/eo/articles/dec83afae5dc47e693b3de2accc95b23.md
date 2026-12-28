---
title: "3. Krei HTTP-servilon"
---

HTTP-servilo estas servilo, kiu liveras diversajn datumojn al retumiloj kaj simile. Por retaplikaĵoj ĝi estas nepra!

### Simple redoni HTML-on

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580"><span class="link-card-title">github.com/cpslab/deno-handson/commit/b43636057ea6e75aa67420adbcb77736a9a3d580</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-y14h1ydpwd2g.deno.dev/"><span class="link-card-title">HTTP-servilo farita per Deno</span><span class="link-card-url">cpslab-deno-handson-y14h1ydpwd2g.deno.dev</span></a>

La ĝisnunaj ekzemploj redonis nur tekston, do ni redonu HTML-on

<figure><img src="/notion/f8508309-25b6-4f0c-950e-ed3819ca833d.webp" alt="Paĝo kun helblua fono kaj &quot;やあ&quot; (Saluton) en la mezo" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

### Redoni dinamike generitan HTML-on

Ni faru, ke ĝi ŝanĝiĝu dinamike

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de"><span class="link-card-title">github.com/cpslab/deno-handson/commit/883ff7a7b97e4a5bd6f6f67e0d5a14124945b4de</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://cpslab-deno-handson-0gtyanxfavcg.deno.dev/"><span class="link-card-title">HTTP-servilo farita per Deno</span><span class="link-card-url">cpslab-deno-handson-0gtyanxfavcg.deno.dev</span></a>

<figure><img src="/notion/41be0f72-ccb4-4c95-990d-181dabaf931d.webp" alt="Paĝo kun helblua fono kaj japana teksto &quot;Nuna tempo: 2022-12-12T01:42:19.522Z&quot; en la mezo" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

Nun oni povas ŝanĝi la koloron, la grandon ktp, sed 

- estas malfacile rimarki erarajn indikojn
- estas problemo: la HTML ne estas eskapigita, do ekzistas injekta vundebleco

```ts
const message = `<script>console.log("Mi rulos skripton sen via permeso")</script>`;
```

<figure><img src="/notion/3e99657f-33f0-4ad1-9897-abeda4185166.webp" alt="Kodo, kiu kreas la HTML-on kaj rekte metas ${message} en la body post la nuna tempo" loading="lazy" decoding="async" style="max-width: 583px"></figure>

<figure><img src="/notion/4c934e87-3f76-4007-81a7-58f873bdf4e3.webp" alt="La konzolo de la retumilo montras la mesaĝon de la enŝovita skripto, do la skripto ruliĝis" loading="lazy" decoding="async" style="max-width: 905px"></figure>

### Malhelpi HTML-injekton per React

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b"><span class="link-card-title">github.com/cpslab/deno-handson/commit/619413d76b03e375bb4e283e883175e8c1ccd93b</span><span class="link-card-url">github.com</span></a>

<figure><img src="/notion/2f4fc837-06a1-4801-87cc-bcf5c9a7f511.webp" alt="Paĝo, en kiu la etikedo script aperas kiel simpla teksto post la nuna tempo" loading="lazy" decoding="async" style="max-width: 1920px"></figure>

Per React ni sukcesis malhelpi la injekton

### Funkciigi ĝin ankaŭ ĉe la kliento

La antaŭe montrita nuna horo restas tiu de la momento de la ricevo, kaj la aspekto ne ŝanĝiĝas

Ni funkciigu ĝin ankaŭ ĉe la kliento

Dume ni realigas tion rekte ŝanĝante la DOM-on

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017"><span class="link-card-title">github.com/cpslab/deno-handson/commit/c459908687e9fc2e38903058c7996e4e6cc53017</span><span class="link-card-url">github.com</span></a>

Nun la montro ŝanĝiĝas sen reŝargo

### React <strong><strong>Uzi hydrateRoot</strong></strong>

Poste ni ŝanĝas ĝin tiel, ke React funkciu ankaŭ ĉe la kliento

```text
graph TB
main(main.tsx)
client(client.tsx)
app(App.tsx)

app -- import --> client
app -- import --> main
client -- bundle --> main
```

La kodo, kiun ni antaŭe skribis en signoĉeno, estas JavaScript, kaj kun tipindikoj ĝi ne estas interpretebla, do okazas eraro. Kodon skribitan en TypeScript necesas konverti al JavaScript

Ni rulas esbuild kun la kromprogramo por deno

<a class="link-card" href="https://esbuild.github.io/"><span class="link-card-title">esbuild - An extremely fast JavaScript bundler</span><span class="link-card-desc">An extremely fast JavaScript bundler Above: the time to do a production bundle of 10 copies of the three.js library from scratch using default settings, including minification and source maps. More info here. Our current build tools for the web are 10-100x slower than they could be.</span><span class="link-card-url">esbuild.github.io</span></a>

<a class="link-card" href="https://github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668"><span class="link-card-title">github.com/cpslab/deno-handson/commit/9e537926a14154f2d5fd0629665edcea9a6e6668</span><span class="link-card-url">github.com</span></a>

<a class="link-card" href="https://zenn.dev/narumincho/articles/231e1e5347fa9d"><span class="link-card-title">Fari modulon, kiu funkcias en Deno eĉ importita de https://</span><span class="link-card-desc">Jen la artikolo de la 9-a tago de Deno Advent Calendar 2022. Malsame ol Node.js, Deno povas rekte importi kaj ruli TypeScript-kodon de URL, kiu komenciĝas per https://. Ne necesas package.json, kio estas oportuna. La URL ne devas esti ĉe https://deno.land; se la kodo estas publikigita en la Reto per HTTP, oni povas importi ĝin de ie ajn. …</span><span class="link-card-url">zenn.dev</span></a>

Ĉu konservi datumojn per la API de Notion?

Ĉu ni provu subteni OGP?

## Disponigi per Deno Deploy kaj publikigi al la tuta mondo

La kunligon mi jam agordis

<aside class="callout"><span class="callout-icon">👍</span><div class="callout-body">

La bonaj flankoj de Deno Deploy (Deno)

- Oni povas importi kaj ruli kodon indikante https-URL en import
- Oni povas ruli TypeScript senŝanĝe
- Kongruo kun JavaScript de retumiloj
- La disponigo finiĝas en ĉirkaŭ 10 sekundoj kaj tuj estas publika al la tuta mondo

</div></aside>

<aside class="callout"><span class="callout-icon">👎</span><div class="callout-body">

La malbonaj flankoj de Deno Deploy (Deno)

- Iuj bibliotekoj ne estas subtenataj, ekzemple Firestore de admin
- Pro sekureco oni ne povas uzi bibliotekojn skribitajn en aliaj lingvoj. Oni ne povas ekzemple skrapi per Headless Chrome (temas pri Deno Deploy)

</div></aside>

Kontroli, ĉu la kaŝmemoro funkcias
