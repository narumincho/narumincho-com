// 録画の中のアカウントを、src/data/minecraft-users.json のユーザーと結びつける
import fs from "node:fs";
import path from "node:path";

export const users = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../src/data/minecraft-users.json"), "utf8"));

/** アカウントの UUID → 今のアカウントの UUID。録画に映っている人は、名前を変えていても UUID で分かる */
export const accountOf = new Map(users.flatMap(({ uuid, formerAccounts = [] }) => [uuid, ...formerAccounts.map((a) => a.uuid)].map((id) => [id, uuid])));

/** 録画に映っていない人の、記録の画像の中の名前 → 今の名前 */
const RENAMED = { Umisango0408: "AozoraSizuku", HaginoDragon: "SakuraCat000" };
const byName = new Map(users.map(({ uuid, name }) => [name, uuid]));
/** 録画に映っていなくて UUID が分からない人 (第5回) を、名前から探す */
export const uuidByName = (name) => byName.get(RENAMED[name] ?? name);
