// 型のまちがいを隠す書き方と、読み取り専用でない型を防ぐ。npm run lint と、GitHub の check で実行する
import type { Linter } from "eslint";
import astro from "eslint-plugin-astro";
import tseslint from "typescript-eslint";
import { readonlyCollections } from "./lint/readonly-collections.ts";

const ASTRO = ["**/*.astro", "**/*.astro/*.ts"];

const config: ReadonlyArray<Linter.Config> = [
  { ignores: ["dist/", "public/", ".astro/", ".wrangler/"] },
  ...astro.configs.base,
  {
    files: ["**/*.{ts,tsx}", ...ASTRO],
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      // 型は、変数定義に書くか satisfies で確かめる。as const は、型を偽らないのでよい
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "no-restricted-syntax": ["error", { selector: "TSTypeOperator[operator='readonly'] > TSArrayType", message: "readonly T[] ではなく ReadonlyArray<T> と書いてください。" }],
    },
  },
  { files: ["**/*.astro"], languageOptions: { parserOptions: { parser: tseslint.parser } } },
  { files: ["**/*.astro/*.ts"], languageOptions: { parser: tseslint.parser } },
  {
    // ほかのファイルで書きかえていないかも調べるので、型の情報が要る。.astro では使えない
    files: ["**/*.{ts,tsx}"],
    ignores: ASTRO,
    languageOptions: { parser: tseslint.parser, parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    plugins: { local: { rules: { "readonly-collections": readonlyCollections } } },
    rules: { "local/readonly-collections": "error" },
  },
];
export default config;
