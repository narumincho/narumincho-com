// 2 チームで得点を争う試合 (第38回の闘技場) の表示。画面の上に、会場のライトと同じように 1 点ずつ点くライトと、時間を出す。
// 得点したときと、勝ちが決まったときは、その下に知らせを出す
import type { Match, ReplayData, ReplayPlayer, Team } from "./data.ts";
import { both, t as say } from "./words.ts";

const TPS = 20;
/** 先にこれだけ取ったチームの勝ち */
const GOAL = 5;
/** 知らせを出しておく長さ */
const NEWS = { goal: 3.5 * TPS, win: 7 * TPS };

export const TEAMS = [
  { kind: "red", name: say("赤チーム", "Red Team", "Ruĝa teamo"), color: "#c22f38" },
  { kind: "blue", name: say("青チーム", "Blue Team", "Blua teamo"), color: "#2f56d0" },
] as const;

/** その時刻に着ている上着のチーム */
export const teamAt = (player: ReplayPlayer, t: number): Team | undefined => player.team?.find(([a, b]) => t >= a && t < b)?.[2];

/** 勝ちが決まるまでの得点 [赤, 青] */
export const scoreAt = ({ goals, end }: Match, t: number): [number, number] => {
  const count = (team: Team) => goals.filter((g) => g.team === team && g.at <= Math.min(t, end)).length;
  return [count(0), count(1)];
};

/** その時刻に見せる試合。終わったあとも会場のライトが消えるまでは残し、消えたら次の試合を待つ表示にする */
export const matchAt = (matches: ReadonlyArray<Match>, t: number): number => {
  const i = matches.findIndex((m, k) => {
    const next = matches[k + 1];
    return !next || t < Math.min(m.reset ?? next.start, next.start);
  });
  return Math.max(0, i);
};

const el = (tag: string, className = "", text = "") => {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
};
/** 変わったところだけを書きかえる */
const write = (e: HTMLElement, text: string) => {
  if (e.textContent !== text) e.textContent = text;
};
const time = (ticks: number) => {
  const s = Math.max(0, Math.floor(ticks / TPS));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** 5 つのライト。相手の側へ向かって点いていく */
const lampsOf = () => {
  const box = el("span", "rp-lamps");
  const lamps = Array.from({ length: GOAL }, () => el("i"));
  box.append(...lamps);
  return { box, lamps };
};

export class Scoreboard {
  readonly #data: ReplayData;
  readonly #matches: ReadonlyArray<Match>;
  readonly #face: (player: number) => HTMLElement;
  readonly #label = el("small");
  readonly #clock = el("b");
  readonly #sides = TEAMS.map(({ kind, name }) => {
    const root = el("div", `rp-versus-team is-${kind}`);
    const { box, lamps } = lampsOf();
    const members = el("span", "rp-versus-members");
    const score = el("b", "rp-versus-score");
    const main = el("div");
    main.append(el("span", "rp-versus-name", name), box, members);
    root.append(main, score);
    const counts: ReadonlyArray<{ player: number; count: HTMLElement }> = [];
    return { root, lamps, members, score, counts };
  });
  readonly #news: HTMLElement;
  #match = -1;
  #shown = "";

  /** root は得点の表示、news は得点や勝ちの知らせを入れるところ。face は、その人の顔の絵を作る */
  constructor(root: HTMLElement, news: HTMLElement, data: ReplayData, matches: ReadonlyArray<Match>, face: (player: number) => HTMLElement) {
    this.#news = news;
    this.#data = data;
    this.#matches = matches;
    this.#face = face;
    const center = el("div", "rp-versus-clock");
    center.append(this.#label, this.#clock);
    root.replaceChildren(this.#sides[0]!.root, center, this.#sides[1]!.root);
  }

  update(t: number) {
    const index = matchAt(this.#matches, t);
    const match = this.#matches[index]!;
    if (index !== this.#match) {
      this.#match = index;
      this.#sides.forEach((side, team) => {
        side.counts = match.members[team]!.map((player) => ({ player, count: el("b") }));
        side.members.replaceChildren(...side.counts.map(({ player, count }) => {
          const e = el("span");
          e.append(this.#face(player), el("span", "", this.#data.players[player]!.name), count);
          return e;
        }));
      });
    }
    const label = this.#data.games[index]?.label ?? "";
    write(this.#label, t < match.start ? say(`${label}まで`, `Until ${label}`, `Ĝis: ${label}`) : t < match.end ? label : say(`${label} 終了`, `${label} over`, `${label} finita`));
    write(this.#clock, time(t < match.start ? match.start - t : Math.min(t, match.end) - match.start));
    const score = scoreAt(match, t);
    this.#sides.forEach((side, team) => {
      const goals = match.goals.filter((g) => g.team === team && g.at <= t);
      side.lamps.forEach((lamp, i) => {
        lamp.classList.toggle("is-on", i < goals.length);
        // 勝ちが決まったあとの分は、会場のライトは点くが、得点には数えない
        lamp.classList.toggle("is-late", i < goals.length && goals[i]!.at > match.end);
      });
      write(side.score, String(score[team]));
      side.root.classList.toggle("is-winner", t >= match.end && match.winner === team);
      for (const { player, count } of side.counts) {
        const n = goals.filter((g) => g.at <= match.end && g.by.includes(player)).length;
        write(count, n ? String(n) : "");
      }
    });
    this.#tell(t, match, score);
  }

  #tell(t: number, match: Match, score: [number, number]) {
    const won = t >= match.end && t < match.end + NEWS.win;
    const goal = won ? match.goals.find((g) => g.at === match.end) : match.goals.findLast((g) => g.at <= t && t < g.at + NEWS.goal && g.at <= match.end);
    const key = goal ? `${goal.at} ${won}` : "";
    if (key === this.#shown) return;
    this.#shown = key;
    this.#news.hidden = !goal;
    if (!goal) return;
    const { kind, name } = TEAMS[goal.team];
    const names = both(goal.by.map((p) => this.#data.players[p]!.name));
    const card = el("div", `rp-news-card is-${kind}${won ? " is-win" : ""}`);
    const words = el("span");
    if (won) {
      const by = names && say(`　決めたのは ${names}`, `, final point by ${names}`, `, lasta poento de ${names}`);
      words.append(el("b", "", say(`${name}の勝ち！`, `${name} wins!`, `${name} venkis!`)), el("small", "", `${score.join(" − ")}${by}`));
    } else {
      const n = match.goals.filter((g) => g.team === goal.team && g.at <= goal.at).length;
      const by = names || name;
      words.append(
        el("b", "", say(names ? `${names} が得点！` : `${name}が得点！`, `Goal by ${by}!`, `Poento de ${by}!`)),
        el("small", "", say(`${name} ${n} 点目`, `${name}, point ${n}`, `${name}, ${n}-a poento`)),
      );
    }
    card.append(...(won ? match.members[goal.team] : goal.by).map((p) => this.#face(p)), words);
    // 入れ替えるたびに、出てくる動きを付ける
    this.#news.replaceChildren(card);
  }
}

/** 試合ごとの結果の一覧。押すと、その試合の始まりへ移る */
export const makeResults = (data: ReplayData, matches: ReadonlyArray<Match>, face: (player: number) => HTMLElement, open: (match: Match) => void): ReadonlyArray<HTMLElement> =>
  matches.map((match, i) => {
    const li = el("li");
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => open(match));
    const score = scoreAt(match, match.end);
    const head = el("span", "rp-result-head");
    head.append(el("b", "", data.games[i]?.label ?? ""), el("small", "", say(`${time(match.end - match.start)}　${TEAMS[match.winner].name}の勝ち`, `${time(match.end - match.start)}, ${TEAMS[match.winner].name} won`, `${time(match.end - match.start)}, venkis ${TEAMS[match.winner].name}`)));
    b.append(head, ...TEAMS.map(({ kind, name }, team) => {
      const row = el("span", `rp-result-team is-${kind}${match.winner === team ? " is-winner" : ""}`);
      const { box, lamps } = lampsOf();
      lamps.forEach((lamp, k) => lamp.classList.toggle("is-on", k < score[team]));
      const members = el("span", "rp-result-members");
      members.append(...match.members[team]!.map((p) => {
        const f = face(p);
        f.title = data.players[p]!.name;
        return f;
      }));
      const count = el("b", "", String(score[team]));
      count.setAttribute("aria-label", `${name}: ${score[team]}${say(" 点", "", "")}`);
      row.append(members, box, count);
      return row;
    }));
    li.append(b);
    return li;
  });
