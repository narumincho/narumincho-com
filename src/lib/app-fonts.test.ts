import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { APP_FONT_CHARS_PATH, APP_FONTS, appChars } from "./app-fonts.ts";

const included: Readonly<Record<string, string>> = JSON.parse(fs.readFileSync(APP_FONT_CHARS_PATH, "utf8"));

for (const app of Object.keys(APP_FONTS)) {
  test(`${app} のフォントに、アプリに出てくる文字が全部入っている`, () => {
    const chars: ReadonlySet<string> = new Set(included[app]);
    const missing = [...appChars(app)].filter((char) => !chars.has(char));
    assert.equal(missing.join(""), "", "足りない文字があります。npm run app-fonts を実行してください");
  });
}
