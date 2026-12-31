// 当日の動画 (YouTube) をリプレイと同じ時刻で流す。
// 流れているあいだは動画の時刻にリプレイを合わせるので、動画の中のボタンで止めたり飛ばしたりしても、リプレイがついていく
import { type Cue, cueAt, toFilm, toTick } from "./cue.ts";
import { t as say } from "./words.ts";

const TPS = 20;
/** YouTube で選べる再生速度。これより遅いときと速いときは、止めたまま少しずつ進める */
const RATES: ReadonlyArray<number> = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const [MIN_RATE, MAX_RATE] = [RATES[0]!, RATES.at(-1)!];
/** 動画の読み込みで、リプレイを待たせる長さ [ミリ秒] */
const PATIENCE = 8000;
/** こちらの操作による変化とみなす長さ [ミリ秒] */
const ECHO = 700;

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
}
interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
}
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const loadApi = () =>
  new Promise<YouTubeApi>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      reject(new Error(say("YouTube に接続できませんでした", "Could not connect to YouTube", "Ne eblis konektiĝi al YouTube")));
    };
    document.head.append(script);
  });

/** リプレイの時計。t の単位は tick (1/20 秒) */
export interface Clock {
  t: number;
  speed: number;
  readonly playing: boolean;
  setPlaying(playing: boolean): void;
}

export interface Film {
  /** 1 コマ分、時計を進める */
  step(dt: number): void;
}

/**
 * @param cues 動画の時刻とリプレイの時刻の対応
 * @param onFail 準備ができたあとで、再生できないと分かったとき
 */
export const createFilm = async (container: HTMLElement, videoId: string, cues: ReadonlyArray<Cue>, clock: Clock, onFail: (error: Error) => void): Promise<Film> => {
  const api = await loadApi();
  const element = document.createElement("div");
  container.replaceChildren(element);
  const now = () => performance.now();
  /** 動画の中での時刻 [秒]。動画に無い時刻では NaN */
  const at = () => toFilm(cues, clock.t) ?? Number.NaN;
  /** いまの区間の早送りの速さ */
  const fast = () => cueAt(cues, clock.t)?.rate ?? 1;
  /** リプレイと同じ時刻で流すための、動画の再生速度 */
  const needed = () => clock.speed / fast();
  const playable = () => needed() >= MIN_RATE && needed() <= MAX_RATE;

  /** 動画の長さ [秒]。分かるまでは無限 */
  let duration = Infinity;
  const inside = () => at() >= 0 && at() < duration - 0.5;
  /** 動画を流しておくべきか */
  const wanted = () => clock.playing && inside() && playable();

  /** 最後にこちらから操作した時刻 */
  let commandedAt = 0;
  let onChange = (_state: number) => {};
  const player = await new Promise<YouTubePlayer>((resolve, reject) => {
    const p: YouTubePlayer = new api.Player(element, {
      host: "https://www.youtube-nocookie.com",
      videoId,
      width: "100%",
      height: "100%",
      playerVars: { playsinline: 1, rel: 0, start: Math.max(0, Math.floor(at() || cues[0]!.at)) },
      events: {
        onReady: () => resolve(p),
        onStateChange: ({ data }) => onChange(data),
        // 再生できない動画でも先に onReady が来るので、そのあとは onFail で知らせる
        onError: ({ data }) => {
          const error = new Error(`${say("YouTube の動画を再生できませんでした", "Could not play the YouTube video", "Ne eblis ludi la YouTube-filmeton")} (${data})`);
          reject(error);
          onFail(error);
        },
      },
    });
  });
  duration = player.getDuration() || duration;

  const command = (action: () => void) => {
    commandedAt = now();
    action();
  };
  onChange = (state) => {
    if (now() - commandedAt < ECHO) return;
    if (state === PAUSED && wanted()) clock.setPlaying(false);
    else if (state === PLAYING && !wanted()) {
      clock.t = lastT = toTick(cues, player.getCurrentTime());
      if (!playable()) clock.speed = fast();
      clock.setPlaying(true);
    }
  };

  /** 前のコマの終わりの時刻。変わっていたら、シークバーなどで動かされている */
  let lastT = Number.NaN;
  let rate = 1;
  let seekPending = true;
  /** 一度でも流したか。流す前の動画は、シークしただけで再生が始まってしまう */
  let played = false;
  let seekedAt = 0;
  let pausedAt = 0;
  let steppedAt = now();
  let waitingSince = 0;
  let gaveUp = false;

  const step = (dt: number) => {
    const time = now();
    const elapsed = (time - steppedAt) / 1000;
    steppedAt = time;
    duration = player.getDuration() || duration;
    const state = player.getPlayerState();
    if (clock.t !== lastT) seekPending = true;
    const want = wanted();
    played ||= (clock.playing && inside()) || state === PLAYING;
    if (want) {
      // 選べる速さのうち、いちばん近いもの
      const nearest = RATES.reduce((a, b) => (Math.abs(b - needed()) < Math.abs(a - needed()) ? b : a));
      if (rate !== nearest) player.setPlaybackRate((rate = nearest));
    }
    // 流せない速さのときは、ときどき止め絵を進める
    if (clock.playing && !playable() && inside() && time - seekedAt > 800) seekPending = true;
    if (seekPending && played && time - seekedAt > 250) {
      seekPending = false;
      seekedAt = time;
      const to = Math.min(Math.max(at(), 0), duration - 0.5);
      if (Math.abs(player.getCurrentTime() - to) > 0.15) command(() => player.seekTo(to, true));
    }

    let moved = clock.playing ? dt * clock.speed : 0;
    if (!want) {
      waitingSince = 0;
      if (state === PLAYING && time - pausedAt > 300) {
        pausedAt = time;
        command(() => player.pauseVideo());
      }
      // 止めたまま、動画の中のシークバーで動かされた
      if (!clock.playing && state === PAUSED && inside() && !seekPending && time - seekedAt > 1500 && Math.abs(player.getCurrentTime() - at()) > 0.5) {
        clock.t = toTick(cues, player.getCurrentTime());
      }
    } else if (state === ENDED && !seekPending && time - seekedAt > ECHO) {
      // 画面が隠れているあいだに動画が終わっていた。もう一度流すと先頭に戻るので、リプレイを動画の終わりまで進める
      moved = (duration - at()) * fast();
    } else if (state !== PLAYING) {
      // 読み込みを待つ。長くかかるときはリプレイだけ先に進める
      waitingSince ||= time;
      if (state !== 3 && time - commandedAt > ECHO) command(() => player.playVideo());
      if (time - waitingSince > PATIENCE) gaveUp = true;
      else moved = 0;
    } else if (gaveUp) {
      gaveUp = false;
      waitingSince = 0;
      seekPending = true;
    } else {
      waitingSince = 0;
      if (!seekPending && time - seekedAt > ECHO) {
        // dt には上限があるので、コマが間引かれても遅れないように、実際に経った時間で進める
        moved = elapsed * clock.speed;
        const gap = (player.getCurrentTime() - at()) * fast();
        const drift = gap - moved;
        // 大きくずれたら、動画の中で飛ばされている。小さなずれは、進む速さを変えてならす
        if (Math.abs(drift) > fast()) {
          // 飛ばされた先は、別の区間のこともある
          clock.t = lastT = toTick(cues, player.getCurrentTime());
          return;
        }
        moved += Math.min(Math.max(drift * Math.min(1, elapsed * 6), -moved / 2), moved / 2);
      }
    }
    clock.t += moved * TPS;
    lastT = clock.t;
  };

  return { step };
};
