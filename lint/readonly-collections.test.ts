import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import ts from "typescript";
import tseslint from "typescript-eslint";
import { readonlyCollections } from "./readonly-collections.ts";

/** ファイルごとに、知らせた行を並べる */
const linesOf = (files: Readonly<Record<string, string>>): Readonly<Record<string, ReadonlyArray<string>>> => {
  const options: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, noEmit: true, types: [] };
  const host = ts.createCompilerHost(options, true);
  const inMemory: ts.CompilerHost = {
    ...host,
    fileExists: (name) => Object.hasOwn(files, name) || host.fileExists(name),
    readFile: (name) => files[name] ?? host.readFile(name),
    getSourceFile: (name, ...rest) => (Object.hasOwn(files, name) ? ts.createSourceFile(name, files[name]!, ts.ScriptTarget.ESNext, true) : host.getSourceFile(name, ...rest)),
  };
  const program = ts.createProgram(Object.keys(files), options, inMemory);
  return Object.fromEntries(
    Object.entries(files).map(([name, text]) => {
      const messages = new Linter({ cwd: "/" }).verify(text, {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser, parserOptions: { programs: [program] } },
        plugins: { local: { rules: { "readonly-collections": readonlyCollections } } },
        rules: { "local/readonly-collections": "error" },
      }, name);
      return [name, messages.map(({ line, message }) => (message.startsWith("中身を") ? text.split("\n")[line - 1]!.trim() : message))];
    }),
  );
};
const reported = (text: string) => linesOf({ "/a.ts": text })["/a.ts"];

test("書きかえない引数・プロパティ・戻り値・変数を知らせる", () => {
  assert.deepEqual(
    reported(`
      export interface Shelf { books: string[]; loans: Map<string, number> }
      export const count = (shelf: Shelf, names: string[]): number => shelf.books.length + names.length;
      export const list = (): Set<string> | undefined => undefined;
      const known = new Set(["a"]);
      const ORDER = [1, 2, 3];
      export const has = (name: string) => known.has(name) && ORDER.includes(1);
    `),
    [
      "export interface Shelf { books: string[]; loans: Map<string, number> }",
      "export interface Shelf { books: string[]; loans: Map<string, number> }",
      "export const count = (shelf: Shelf, names: string[]): number => shelf.books.length + names.length;",
      "export const list = (): Set<string> | undefined => undefined;",
      `const known = new Set(["a"]);`,
      "const ORDER = [1, 2, 3];",
    ],
  );
});

test("書きかえるものと、もう読み取り専用のものは知らせない", () => {
  assert.deepEqual(
    reported(`
      interface Box { items: number[]; seen: Set<number>; rows: number[] }
      type Rows = Box["rows"];
      export const fill = (box: Box, out: number[], swap: number[]) => {
        out.push(1);
        [swap[0], swap[1]] = [swap[1]!, swap[0]!];
        const { items } = box;
        items.sort();
        const seen = box.seen;
        seen.add(1);
        const rows: Box["rows"] = [];
        rows.push(2);
      };
      export const read = (list: ReadonlyArray<number>, names: ReadonlyMap<string, number>) => list.length + names.size;
      const counts = new Map<string, number>();
      counts.set("a", 1);
      const NAMES = ["a", "b"] as const;
      export const first = NAMES[0];
    `),
    [],
  );
});

test("書きかえる関数へ渡しているものは知らせない", () => {
  assert.deepEqual(
    reported(`
      const add = (list: number[]) => { list.push(1); };
      export const use = (mine: number[], other: number[]) => { add(mine); return Math.max(...other); };
    `),
    ["export const use = (mine: number[], other: number[]) => { add(mine); return Math.max(...other); };"],
  );
});

test("ほかのファイルで書きかえているものは知らせない", () => {
  assert.deepEqual(
    linesOf({
      "/shelf.ts": "export interface Shelf { books: string[]; names: string[] }\nexport const make = (): number[] => [];",
      "/use.ts": `import { make, type Shelf } from "./shelf.ts";\nexport const buy = (shelf: Shelf) => { shelf.books.push("a"); make().push(1); return shelf.names.length; };`,
    }),
    { "/shelf.ts": ["export interface Shelf { books: string[]; names: string[] }"], "/use.ts": [] },
  );
});
