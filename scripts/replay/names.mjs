// 録画の中の名前から、src/data/minecraft-users.json のユーザーを探す。
// 名前を変えた人や別のアカウントで参加した人は、録画の中では今と違う名前になっている
import fs from "node:fs";
import path from "node:path";

export const users = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../src/data/minecraft-users.json"), "utf8"));

/** minecraft-users.json に書いていない、録画の中の名前 → 今の名前 */
const RENAMED = { Umisango0408: "AozoraSizuku", HaginoDragon: "SakuraCat000", Senpai412Hello: "land2__", Subman_42: "Igyman_42" };

/** 名前 → 今のアカウントの UUID。前のアカウントの名前や、note に書いた旧名・サブアカウントも含む */
export const uuidOf = new Map(
  users.flatMap(({ uuid, name, note, formerAccounts = [] }) =>
    [name, ...formerAccounts.map((a) => a.name), ...note.flatMap((line) => line.match(/[A-Za-z0-9_]{3,16}/g) ?? [])].map((n) => [n, uuid]),
  ),
);
for (const [old, name] of Object.entries(RENAMED)) uuidOf.set(old, uuidOf.get(name));
