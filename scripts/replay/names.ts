// 録画の中のアカウントを、src/data/minecraft-users.json のユーザーと結びつける
import fs from "node:fs";
import path from "node:path";

/** src/data/minecraft-users.json の、ここで使うところ */
interface User {
  uuid: string;
  name: string;
  kakureOni: ReadonlyArray<string>;
  formerAccounts?: ReadonlyArray<{ uuid: string }>;
}

export const users: ReadonlyArray<User> = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../src/data/minecraft-users.json"), "utf8"));

/** アカウントの UUID → 今のアカウントの UUID。録画に映っている人は、名前を変えていても UUID で分かる */
export const accountOf: ReadonlyMap<string, string> = new Map(users.flatMap(({ uuid, formerAccounts = [] }) => [uuid, ...formerAccounts.map((a) => a.uuid)].map((id): [string, string] => [id, uuid])));

/** 録画に映っていない人の、記録の画像の中の名前 → 今の名前 */
const RENAMED: Record<string, string> = { Umisango0408: "AozoraSizuku", HaginoDragon: "SakuraCat000" };
const byName: ReadonlyMap<string, string> = new Map(users.map(({ uuid, name }): [string, string] => [name, uuid]));
/** 録画に映っていなくて UUID が分からない人 (第5回) を、名前から探す */
export const uuidByName = (name: string): string | undefined => byName.get(RENAMED[name] ?? name);
