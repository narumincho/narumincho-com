// 曲の長さと形、画面に出す説明
import { CHASE } from "../action.ts";
import type { Tune } from "../data.ts";
import type { Effect } from "./tunes.ts";

export interface TuneInfo {
  title: string;
  /** 流れる場面 */
  scene: string;
  /** 曲の様子 */
  about: string;
  color: string;
  seconds: number;
  bars: number;
  /** 曲の中の区切り [始まる小節, 名前] */
  parts: [bar: number, name: string][];
}

export const TUNES: Record<Tune, TuneInfo> = {
  wait: {
    title: "始まる前",
    scene: "始まりの角笛が鳴るまで",
    about: "箏と笛で、のんびりと始まりを待つ曲。主題がはじめて出てくる",
    color: "#34d399",
    seconds: 82,
    bars: 32,
    parts: [[0, "箏"], [8, "笛の相づち"], [16, "笛"], [24, "そろって"]],
  },
  hide: {
    title: "隠れる",
    scene: "ゲーム中の静かな場面。「探す」と 110 秒ごとに入れ替わる",
    about: "はじいた弦と低い音で、忍び足のように進む曲。まんなかで息をひそめる",
    color: "#818cf8",
    seconds: 110,
    bars: 48,
    parts: [[0, "出だし"], [4, "忍び足"], [12, "重なる"], [20, "ファゴット"], [28, "息をひそめる"], [36, "忍び足"], [44, "結び"]],
  },
  seek: {
    title: "探す",
    scene: "ゲーム中の静かな場面。「隠れる」と 110 秒ごとに入れ替わる",
    about: "鬼の側から見た曲。尺八と箏の下で、足音がだんだん近づく",
    color: "#c084fc",
    seconds: 110,
    bars: 36,
    parts: [[0, "気配"], [4, "尺八"], [12, "近づく"], [20, "盛り上がり"], [28, "遠ざかる"]],
  },
  chase: {
    title: "追いかけ",
    scene: "鬼がだれかを追いかけているあいだ。追いかけのたびに、違うところから始まる",
    about: "太鼓と速い弦の上で、金管が主題を吹く曲",
    color: "#fb7185",
    seconds: CHASE.bars * CHASE.bar,
    bars: CHASE.bars,
    parts: [[0, "主題"], [16, "弦"], [32, "太鼓と三味線"], [40, "1 音高く"]],
  },
  last: {
    title: "残り 1 分",
    scene: "終わりの角笛までの 60 秒",
    about: "時計の音に合わせて、8 小節ごとに高く、にぎやかになる曲。ちょうど 60 秒",
    color: "#fbbf24",
    seconds: 60,
    bars: 32,
    parts: [[0, "時計"], [8, "弦"], [16, "1 音高く"], [24, "さらに高く"]],
  },
  after: {
    title: "終わったあと",
    scene: "終わりの角笛のあと",
    about: "主題が明るい調子に戻って、お祭りのように締めくくる曲",
    color: "#38bdf8",
    seconds: 74,
    bars: 32,
    parts: [[0, "箏"], [8, "笛と太鼓"], [16, "手拍子"], [24, "そろって"]],
  },
};
/** 流れる順 */
export const TUNE_ORDER = Object.keys(TUNES) as Tune[];

export const EFFECTS: Record<Effect, { title: string; scene: string }> = {
  ponder: { title: "始まりの角笛", scene: "ヤギの角笛「沈思」に似せた音" },
  sing: { title: "終わりの角笛", scene: "ヤギの角笛「歌声」に似せた音" },
  find: { title: "発見", scene: "鬼がだれかを見つけたとき" },
  goal: { title: "得点", scene: "#38 で得点したとき" },
};
