// 曲の長さと形、画面に出す説明
import { CHASE } from "../action.ts";
import type { Lang } from "../../i18n/lang.ts";
import type { Tune } from "../data.ts";
import type { Effect } from "./tunes.ts";

type Localized = Readonly<Record<Lang, string>>;

export interface TuneInfo {
  title: Localized;
  /** 流れる場面 */
  scene: Localized;
  /** 曲の様子 */
  about: Localized;
  color: string;
  seconds: number;
  bars: number;
  /** 曲の中の区切り [始まる小節, 名前] */
  parts: [bar: number, name: Localized][];
}

export const TUNES: Record<Tune, TuneInfo> = {
  wait: {
    title: { ja: "始まる前", en: "Before the start", eo: "Antaŭ la komenco" },
    scene: { ja: "始まりの角笛が鳴るまで", en: "Until the starting horn sounds", eo: "Ĝis sonas la komenca korno" },
    about: { ja: "箏と笛で、のんびりと始まりを待つ曲。主題がはじめて出てくる", en: "Koto and flute wait calmly for the start. The main theme appears for the first time", eo: "Kotoo kaj fluto trankvile atendas la komencon. La ĉefa temo aperas unuafoje" },
    color: "#34d399",
    seconds: 82,
    bars: 32,
    parts: [
      [0, { ja: "箏", en: "Koto", eo: "Kotoo" }],
      [8, { ja: "笛の相づち", en: "Flute replies", eo: "Fluto respondas" }],
      [16, { ja: "笛", en: "Flute", eo: "Fluto" }],
      [24, { ja: "そろって", en: "All together", eo: "Ĉiuj kune" }],
    ],
  },
  hide: {
    title: { ja: "隠れる", en: "Hiding", eo: "Kaŝiĝo" },
    scene: { ja: "ゲーム中の静かな場面。「探す」と 110 秒ごとに入れ替わる", en: "Quiet scenes during the game. Alternates with \"Seeking\" every 110 seconds", eo: "Trankvilaj scenoj dum la ludo. Alternas kun \"Serĉado\" ĉiujn 110 sekundojn" },
    about: { ja: "はじいた弦と低い音で、忍び足のように進む曲。まんなかで息をひそめる", en: "Plucked strings and low notes move along on tiptoe. In the middle, it holds its breath", eo: "Plukitaj kordoj kaj malaltaj sonoj paŝas piedpinte. Meze ĝi retenas la spiron" },
    color: "#818cf8",
    seconds: 110,
    bars: 48,
    parts: [
      [0, { ja: "出だし", en: "Opening", eo: "Enkonduko" }],
      [4, { ja: "忍び足", en: "Tiptoe", eo: "Piedpinte" }],
      [12, { ja: "重なる", en: "Layers", eo: "Tavoloj" }],
      [20, { ja: "ファゴット", en: "Bassoon", eo: "Fagoto" }],
      [28, { ja: "息をひそめる", en: "Holding breath", eo: "Sen spiro" }],
      [36, { ja: "忍び足", en: "Tiptoe", eo: "Piedpinte" }],
      [44, { ja: "結び", en: "Ending", eo: "Fino" }],
    ],
  },
  seek: {
    title: { ja: "探す", en: "Seeking", eo: "Serĉado" },
    scene: { ja: "ゲーム中の静かな場面。「隠れる」と 110 秒ごとに入れ替わる", en: "Quiet scenes during the game. Alternates with \"Hiding\" every 110 seconds", eo: "Trankvilaj scenoj dum la ludo. Alternas kun \"Kaŝiĝo\" ĉiujn 110 sekundojn" },
    about: { ja: "鬼の側から見た曲。尺八と箏の下で、足音がだんだん近づく", en: "The game from the seeker's side. Under shakuhachi and koto, footsteps slowly come closer", eo: "La ludo el la vidpunkto de la ĉasanto. Sub ŝakuhaĉio kaj kotoo paŝoj iom post iom proksimiĝas" },
    color: "#c084fc",
    seconds: 110,
    bars: 36,
    parts: [
      [0, { ja: "気配", en: "Presence", eo: "Antaŭsento" }],
      [4, { ja: "尺八", en: "Shakuhachi", eo: "Ŝakuhaĉio" }],
      [12, { ja: "近づく", en: "Closer", eo: "Pli proksime" }],
      [20, { ja: "盛り上がり", en: "Climax", eo: "Kulmino" }],
      [28, { ja: "遠ざかる", en: "Fading away", eo: "Malproksimiĝo" }],
    ],
  },
  chase: {
    title: { ja: "追いかけ", en: "Chase", eo: "Postkuro" },
    scene: { ja: "鬼がだれかを追いかけているあいだ。追いかけのたびに、違うところから始まる", en: "While the seeker is chasing someone. It starts from a different part for each chase", eo: "Dum la ĉasanto postkuras iun. Ĉe ĉiu postkuro ĝi komenciĝas de alia parto" },
    about: { ja: "太鼓と速い弦の上で、金管が主題を吹く曲", en: "Brass plays the main theme over drums and fast strings", eo: "Latunaj blovinstrumentoj ludas la ĉefan temon super tamburoj kaj rapidaj kordoj" },
    color: "#fb7185",
    seconds: CHASE.bars * CHASE.bar,
    bars: CHASE.bars,
    parts: [
      [0, { ja: "主題", en: "Main theme", eo: "Ĉefa temo" }],
      [16, { ja: "弦", en: "Strings", eo: "Kordoj" }],
      [32, { ja: "太鼓と三味線", en: "Drums and shamisen", eo: "Tamburoj kaj ŝamiseno" }],
      [40, { ja: "1 音高く", en: "One step higher", eo: "Unu tonon pli alte" }],
    ],
  },
  last: {
    title: { ja: "残り 1 分", en: "One minute left", eo: "Restas unu minuto" },
    scene: { ja: "終わりの角笛までの 60 秒", en: "The 60 seconds before the ending horn", eo: "La 60 sekundoj antaŭ la fina korno" },
    about: { ja: "時計の音に合わせて、8 小節ごとに高く、にぎやかになる曲。ちょうど 60 秒", en: "To the ticking of a clock, it gets higher and livelier every 8 bars. Exactly 60 seconds", eo: "Laŭ la tiktako de horloĝo ĝi iĝas pli alta kaj pli vigla ĉiujn 8 taktojn. Ĝuste 60 sekundoj" },
    color: "#fbbf24",
    seconds: 60,
    bars: 32,
    parts: [
      [0, { ja: "時計", en: "Clock", eo: "Horloĝo" }],
      [8, { ja: "弦", en: "Strings", eo: "Kordoj" }],
      [16, { ja: "1 音高く", en: "One step higher", eo: "Unu tonon pli alte" }],
      [24, { ja: "さらに高く", en: "Higher still", eo: "Ankoraŭ pli alte" }],
    ],
  },
  after: {
    title: { ja: "終わったあと", en: "After the game", eo: "Post la fino" },
    scene: { ja: "終わりの角笛のあと", en: "After the ending horn", eo: "Post la fina korno" },
    about: { ja: "主題が明るい調子に戻って、お祭りのように締めくくる曲", en: "The main theme returns in a bright key and closes like a festival", eo: "La ĉefa temo revenas en gaja tonalo kaj finas ĉion kiel festo" },
    color: "#38bdf8",
    seconds: 74,
    bars: 32,
    parts: [
      [0, { ja: "箏", en: "Koto", eo: "Kotoo" }],
      [8, { ja: "笛と太鼓", en: "Flute and drums", eo: "Fluto kaj tamburoj" }],
      [16, { ja: "手拍子", en: "Hand claps", eo: "Manfrapoj" }],
      [24, { ja: "そろって", en: "All together", eo: "Ĉiuj kune" }],
    ],
  },
};
/** 流れる順 */
export const TUNE_ORDER = Object.keys(TUNES) as Tune[];

export const EFFECTS: Record<Effect, { title: Localized; scene: Localized }> = {
  ponder: { title: { ja: "始まりの角笛", en: "Starting horn", eo: "Komenca korno" }, scene: { ja: "ヤギの角笛「沈思」に似せた音", en: "Made to resemble the goat horn \"Ponder\"", eo: "Simila al la kaprokorno \"Ponder\"" } },
  sing: { title: { ja: "終わりの角笛", en: "Ending horn", eo: "Fina korno" }, scene: { ja: "ヤギの角笛「歌声」に似せた音", en: "Made to resemble the goat horn \"Sing\"", eo: "Simila al la kaprokorno \"Sing\"" } },
  find: { title: { ja: "発見", en: "Spotted", eo: "Trovo" }, scene: { ja: "鬼がだれかを見つけたとき", en: "When the seeker spots someone", eo: "Kiam la ĉasanto trovas iun" } },
  goal: { title: { ja: "得点", en: "Goal", eo: "Poento" }, scene: { ja: "#38 で得点したとき", en: "When someone scores in #38", eo: "Kiam iu gajnas poenton en #38" } },
};
