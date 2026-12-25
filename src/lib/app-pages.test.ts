import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { TRANSLATED_LANGS } from "../i18n/lang.ts";
import { appPage, TRANSLATED_APPS } from "./app-pages.ts";

for (const app of TRANSLATED_APPS) {
  for (const lang of TRANSLATED_LANGS) {
    const { html, unused, untranslated } = appPage(app, lang);

    test(`${app} (${lang}) に、日本語が残っていない`, () => {
      assert.deepEqual(untranslated.map((line) => line.slice(0, 200)), [], `src/i18n/apps/${app}.txt に訳を足してください`);
    });

    test(`${app} (${lang}) の訳を、全部使っている`, () => {
      assert.deepEqual(unused, [], `元の文が変わりました。src/i18n/apps/${app}.txt を直してください`);
    });

    test(`${app} (${lang}) の JavaScript が、訳しても壊れていない`, () => {
      const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(([, code]) => code!);
      assert.notEqual(scripts.length, 0);
      for (const code of scripts) assert.doesNotThrow(() => new vm.Script(code));
    });

    test(`${app} (${lang}) の、言語ごとに変わる URL`, () => {
      assert.match(html, new RegExp(`<html lang="${lang}"`));
      assert.ok(html.includes(`<link rel="canonical" href="https://narumincho.com/${lang}/apps/${app}/">`));
      assert.ok(html.includes(`<meta property="og:url" content="https://narumincho.com/${lang}/apps/${app}/">`));
      assert.ok(html.includes(`<a href="/${lang}/${app}/">`));
      assert.ok(html.includes(`<a href="/apps/${app}/" lang="ja" hreflang="ja">日本語</a>`));
    });
  }
}
