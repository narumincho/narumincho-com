// 曲の長さと形、画面に出す説明
import type { Lang } from "../../i18n/lang.ts";
import type { Tune } from "../data.ts";
import type { Effect } from "./tunes.ts";

type Localized = Readonly<Record<Lang, string>>;

/** 場面。どの版の曲も、同じ場面に合わせて作る */
export const TUNES: Record<Tune, { title: Localized; /** 流れる場面 */ scene: Localized; color: string }> = {
  wait: {
    title: { ja: "始まる前", en: "Before the start", eo: "Antaŭ la komenco" },
    scene: { ja: "始まりの角笛が鳴るまで", en: "Until the starting horn sounds", eo: "Ĝis sonas la komenca korno" },
    color: "#34d399",
  },
  hide: {
    title: { ja: "隠れる", en: "Hiding", eo: "Kaŝiĝo" },
    scene: { ja: "ゲーム中の静かな場面。「探す」と 110 秒ごとに入れ替わる", en: "Quiet scenes during the game. Alternates with \"Seeking\" every 110 seconds", eo: "Trankvilaj scenoj dum la ludo. Alternas kun \"Serĉado\" ĉiujn 110 sekundojn" },
    color: "#818cf8",
  },
  seek: {
    title: { ja: "探す", en: "Seeking", eo: "Serĉado" },
    scene: { ja: "ゲーム中の静かな場面。「隠れる」と 110 秒ごとに入れ替わる", en: "Quiet scenes during the game. Alternates with \"Hiding\" every 110 seconds", eo: "Trankvilaj scenoj dum la ludo. Alternas kun \"Kaŝiĝo\" ĉiujn 110 sekundojn" },
    color: "#c084fc",
  },
  chase: {
    title: { ja: "追いかけ", en: "Chase", eo: "Postkuro" },
    scene: { ja: "鬼がだれかを追いかけているあいだ。追いかけのたびに、違うところから始まる", en: "While the seeker is chasing someone. It starts from a different part for each chase", eo: "Dum la ĉasanto postkuras iun. Ĉe ĉiu postkuro ĝi komenciĝas de alia parto" },
    color: "#fb7185",
  },
  last: {
    title: { ja: "残り 1 分", en: "One minute left", eo: "Restas unu minuto" },
    scene: { ja: "終わりの角笛までの 60 秒", en: "The 60 seconds before the ending horn", eo: "La 60 sekundoj antaŭ la fina korno" },
    color: "#fbbf24",
  },
  after: {
    title: { ja: "終わったあと", en: "After the game", eo: "Post la fino" },
    scene: { ja: "終わりの角笛のあと", en: "After the ending horn", eo: "Post la fina korno" },
    color: "#38bdf8",
  },
};
/** 流れる順 */
export const TUNE_ORDER = Object.keys(TUNES) as Tune[];

/** 曲の形 */
export interface Arrangement {
  /** 曲の様子 */
  about: Localized;
  seconds: number;
  bars: number;
  /** 曲の中の区切り [始まる小節, 名前] */
  parts: [bar: number, name: Localized][];
  /** 曲を始められるところ [小節]。追いかけの曲は、追いかけのたびに違うところから始める */
  starts?: number[];
}
/** 速さ (1 分の拍の数) と小節の数 → 長さ [秒] */
const length = (bars: number, tempo: number) => (bars * 4 * 60) / tempo;

/** 曲の版。どちらにも、6 つの場面の曲がそろっている */
export type Version = "japanese" | "electronic";
export const VERSIONS: Record<Version, { title: Localized; about: Localized; tunes: Record<Tune, Arrangement> }> = {
  japanese: {
    title: { ja: "和風", en: "Japanese-style", eo: "Japaneca" },
    about: { ja: "箏・尺八・太鼓と、オーケストラ", en: "Koto, shakuhachi and taiko with an orchestra", eo: "Kotoo, ŝakuhaĉio kaj tajkoo kun orkestro" },
    tunes: {
      wait: {
        about: { ja: "箏と笛で、のんびりと始まりを待つ曲。主題がはじめて出てくる", en: "Koto and flute wait calmly for the start. The main theme appears for the first time", eo: "Kotoo kaj fluto trankvile atendas la komencon. La ĉefa temo aperas unuafoje" },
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
        about: { ja: "はじいた弦と低い音で、忍び足のように進む曲。まんなかで息をひそめる", en: "Plucked strings and low notes move along on tiptoe. In the middle, it holds its breath", eo: "Plukitaj kordoj kaj malaltaj sonoj paŝas piedpinte. Meze ĝi retenas la spiron" },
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
        about: { ja: "鬼の側から見た曲。尺八と箏の下で、足音がだんだん近づく", en: "The game from the seeker's side. Under shakuhachi and koto, footsteps slowly come closer", eo: "La ludo el la vidpunkto de la ĉasanto. Sub ŝakuhaĉio kaj kotoo paŝoj iom post iom proksimiĝas" },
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
        about: { ja: "太鼓と速い弦の上で、金管が主題を吹く曲", en: "Brass plays the main theme over drums and fast strings", eo: "Latunaj blovinstrumentoj ludas la ĉefan temon super tamburoj kaj rapidaj kordoj" },
        seconds: length(48, 152),
        bars: 48,
        starts: [0, 16, 32],
        parts: [
          [0, { ja: "主題", en: "Main theme", eo: "Ĉefa temo" }],
          [16, { ja: "弦", en: "Strings", eo: "Kordoj" }],
          [32, { ja: "太鼓と三味線", en: "Drums and shamisen", eo: "Tamburoj kaj ŝamiseno" }],
          [40, { ja: "1 音高く", en: "One step higher", eo: "Unu tonon pli alte" }],
        ],
      },
      last: {
        about: { ja: "時計の音に合わせて、8 小節ごとに高く、にぎやかになる曲。ちょうど 60 秒", en: "To the ticking of a clock, it gets higher and livelier every 8 bars. Exactly 60 seconds", eo: "Laŭ la tiktako de horloĝo ĝi iĝas pli alta kaj pli vigla ĉiujn 8 taktojn. Ĝuste 60 sekundoj" },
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
        about: { ja: "主題が明るい調子に戻って、お祭りのように締めくくる曲", en: "The main theme returns in a bright key and closes like a festival", eo: "La ĉefa temo revenas en gaja tonalo kaj finas ĉion kiel festo" },
        seconds: 74,
        bars: 32,
        parts: [
          [0, { ja: "箏", en: "Koto", eo: "Kotoo" }],
          [8, { ja: "笛と太鼓", en: "Flute and drums", eo: "Fluto kaj tamburoj" }],
          [16, { ja: "手拍子", en: "Hand claps", eo: "Manfrapoj" }],
          [24, { ja: "そろって", en: "All together", eo: "Ĉiuj kune" }],
        ],
      },
    },
  },
  electronic: {
    title: { ja: "電子音", en: "Electronic", eo: "Elektronika" },
    about: { ja: "シンセサイザーと、ドラムマシン", en: "Synthesizers and drum machines", eo: "Sintezatoroj kaj tamburmaŝinoj" },
    tunes: {
      wait: {
        about: { ja: "電気ピアノとレコードの雑音で、ゆるやかに待つローファイ。同じ主題が、少し大人びた和音に乗る", en: "Laid-back lo-fi with electric piano and record crackle. The same theme over richer chords", eo: "Trankvila lofi kun elektra piano kaj diska kraketado. La sama temo super pli riĉaj akordoj" },
        seconds: length(32, 84),
        bars: 32,
        parts: [
          [0, { ja: "電気ピアノ", en: "Electric piano", eo: "Elektra piano" }],
          [8, { ja: "ビート", en: "Beat", eo: "Ritmo" }],
          [16, { ja: "寄り道", en: "Detour", eo: "Kromvojo" }],
          [24, { ja: "そろって", en: "All together", eo: "Ĉiuj kune" }],
        ],
      },
      hide: {
        about: { ja: "短い音がやまびこのように返り、低い音が忍び歩く曲。まんなかで拍が消える", en: "Short notes come back as echoes while a low bass sneaks along. In the middle, the beat disappears", eo: "Mallongaj sonoj revenas kiel eĥoj, dum malalta baso ŝteliras. Meze la ritmo malaperas" },
        seconds: 110,
        bars: 44,
        parts: [
          [0, { ja: "出だし", en: "Opening", eo: "Enkonduko" }],
          [4, { ja: "忍び足", en: "Tiptoe", eo: "Piedpinte" }],
          [12, { ja: "重なる", en: "Layers", eo: "Tavoloj" }],
          [20, { ja: "息をひそめる", en: "Holding breath", eo: "Sen spiro" }],
          [28, { ja: "すき間から", en: "Peeking out", eo: "Tra fendo" }],
          [36, { ja: "遠のく", en: "Slipping away", eo: "Forŝteliĝo" }],
        ],
      },
      seek: {
        about: { ja: "鬼の側から見た曲。同じ低音が脈を打ち続け、フィルターが開くにつれて近づいてくる", en: "The game from the seeker's side. One bass note keeps pulsing, coming closer as the filter opens", eo: "La ludo el la vidpunkto de la ĉasanto. Unu basa noto pulsas senĉese kaj proksimiĝas, dum la filtrilo malfermiĝas" },
        seconds: 110,
        bars: 48,
        parts: [
          [0, { ja: "気配", en: "Presence", eo: "Antaŭsento" }],
          [8, { ja: "脈", en: "Pulse", eo: "Pulso" }],
          [16, { ja: "呼ぶ声", en: "Calling", eo: "Voko" }],
          [24, { ja: "近づく", en: "Closer", eo: "Pli proksime" }],
          [32, { ja: "盛り上がり", en: "Climax", eo: "Kulmino" }],
          [40, { ja: "遠ざかる", en: "Fading away", eo: "Malproksimiĝo" }],
        ],
      },
      chase: {
        about: { ja: "うなる低音と細かいドラムで駆け抜ける、ドラムンベース", en: "Drum and bass, racing along on growling bass and rapid drums", eo: "Drum-and-bass, kiu kuregas per grumblanta baso kaj rapidaj tamburoj" },
        seconds: length(64, 174),
        bars: 64,
        starts: [0, 16, 32, 48],
        parts: [
          [0, { ja: "主題", en: "Main theme", eo: "Ĉefa temo" }],
          [16, { ja: "見晴らし", en: "Open sky", eo: "Vasta ĉielo" }],
          [32, { ja: "うなる低音", en: "Growling bass", eo: "Grumblanta baso" }],
          [48, { ja: "1 音高く", en: "One step higher", eo: "Unu tonon pli alte" }],
        ],
      },
      last: {
        about: { ja: "1 秒ごとの時計に、四つ打ちが重なっていく曲。最後の 10 秒は時報が数える。ちょうど 60 秒", en: "A steady dance beat builds over a clock that ticks every second. Beeps count the last 10 seconds. Exactly 60 seconds", eo: "Dancritmo kreskas super horloĝo, kiu tiktakas ĉiusekunde. Bipoj nombras la lastajn 10 sekundojn. Ĝuste 60 sekundoj" },
        seconds: 60,
        bars: 30,
        parts: [
          [0, { ja: "時計", en: "Clock", eo: "Horloĝo" }],
          [6, { ja: "四つ打ち", en: "Dance beat", eo: "Dancritmo" }],
          [14, { ja: "開く", en: "Opening up", eo: "Malfermiĝo" }],
          [22, { ja: "1 音高く", en: "One step higher", eo: "Unu tonon pli alte" }],
          [25, { ja: "10 秒前", en: "10 seconds", eo: "10 sekundoj" }],
        ],
      },
      after: {
        about: { ja: "はねる低音と手拍子で、エンドロールのように明るく終わるディスコ", en: "Bright disco with a bouncing bass and claps, like the end credits", eo: "Gaja diskomuziko kun saltanta baso kaj manfrapoj, kvazaŭ fina titolaro" },
        seconds: length(32, 116),
        bars: 32,
        parts: [
          [0, { ja: "電気ピアノ", en: "Electric piano", eo: "Elektra piano" }],
          [8, { ja: "低音と手拍子", en: "Bass and claps", eo: "Baso kaj manfrapoj" }],
          [16, { ja: "ふり返る", en: "Looking back", eo: "Rerigardo" }],
          [24, { ja: "そろって", en: "All together", eo: "Ĉiuj kune" }],
        ],
      },
    },
  },
};
export const VERSION_ORDER = Object.keys(VERSIONS) as Version[];
/** どの版の、どの場面の曲か */
export type Piece = `${Version}/${Tune}`;

export const EFFECTS: Record<Effect, { title: Localized; scene: Localized }> = {
  ponder: { title: { ja: "始まりの角笛", en: "Starting horn", eo: "Komenca korno" }, scene: { ja: "ヤギの角笛「沈思」に似せた音", en: "Made to resemble the goat horn \"Ponder\"", eo: "Simila al la kaprokorno \"Ponder\"" } },
  sing: { title: { ja: "終わりの角笛", en: "Ending horn", eo: "Fina korno" }, scene: { ja: "ヤギの角笛「歌声」に似せた音", en: "Made to resemble the goat horn \"Sing\"", eo: "Simila al la kaprokorno \"Sing\"" } },
  find: { title: { ja: "発見", en: "Spotted", eo: "Trovo" }, scene: { ja: "鬼がだれかを見つけたとき", en: "When the seeker spots someone", eo: "Kiam la ĉasanto trovas iun" } },
  goal: { title: { ja: "得点", en: "Goal", eo: "Poento" }, scene: { ja: "#38 で得点したとき", en: "When someone scores in #38", eo: "Kiam iu gajnas poenton en #38" } },
};
