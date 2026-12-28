import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import { type Role, ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import {
  type Advice,
  type AdviceResult,
  advisesRole,
  groupClose,
} from "../advice/advice.ts";
import {
  attackReasons,
  guardReasons,
  investigateReasons,
  joinNames,
  knownText,
  lieLabel,
  lieLeads,
  lieReasons,
  reportText,
  targetLeads,
} from "../advice/reasons.ts";
import { useAdvice } from "../advice/useAdvice.ts";
import { formatPercent } from "../utils/labels.ts";
import { toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

type AdviceModalProps = {
  readonly open: boolean;
  readonly store: GameStore;
  readonly onClose: () => void;
};

/** 選んだ視点と役職で、どう動くのが有利かを、根拠と一緒に出す窓 */
export function AdviceModal({ open, store, onClose }: AdviceModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("有利な行動", "Best moves", "Avantaĝaj agoj")}
    >
      <AdviceContent store={store} />
    </Modal>
  );
}

function AdviceContent({ store }: { readonly store: GameStore }) {
  const { solverOptions: { perspectivePlayerId, perspectiveRole } } = store;
  return perspectivePlayerId !== undefined && advisesRole(perspectiveRole)
    ? <Calculated store={store} />
    : <ChooseRole store={store} />;
}

/** おすすめのある役職をまだ選んでいないとき */
function ChooseRole({ store }: { readonly store: GameStore }) {
  const { settings: { roles, players }, solverOptions } = store;
  const role = solverOptions.perspectiveRole;
  const choices: ReadonlyArray<readonly [Role, boolean]> = [
    ["GNOSIA", roles.gnosiaCount > 0],
    ["AC_FOLLOWER", roles.hasACFollower],
    ["BUG", roles.hasBug],
    ["ENGINEER", roles.hasEngineer],
    ["GUARDIAN_ANGEL", roles.hasGuardianAngel],
  ];
  const hasPlayer = players.some((p) => p.id === "player");
  return (
    <>
      <p className="form-lead">
        {role
          ? t(
            `${
              ROLE_DEFINITIONS[role].name
            }には、夜に選ぶ相手も、つく嘘もないので、おすすめはありません。`,
            `There is no advice for ${
              ROLE_DEFINITIONS[role].name
            }: this role chooses no one at night and tells no lies.`,
            `Ne estas konsilo por ${
              ROLE_DEFINITIONS[role].name
            }: ĉi tiu rolo elektas neniun nokte kaj ne mensogas.`,
          )
          : t(
            "役職を決めると、だれを襲う・調べる・守るのが有利か、どう嘘をつくのが有利かを、根拠と一緒に出します。",
            "Choose a role to see whom to attack, investigate or protect, or how best to lie, with the reasons.",
            "Elektu rolon por vidi, kiun ataki, esplori aŭ protekti, aŭ kiel plej bone mensogi, kun la kialoj.",
          )}
      </p>
      {hasPlayer
        ? (
          <>
            <h3 className="section-title">
              {t(
                "主人公の役職",
                "The protagonist’s role",
                "La rolo de la ĉefrolulo",
              )}
            </h3>
            <div className="actions">
              {choices.filter(([, exists]) => exists).map(([id]) => (
                <button
                  key={id}
                  type="button"
                  className="action"
                  style={toneStyle(id)}
                  onClick={() => {
                    store.lookAs("player");
                    store.assumeRole(id);
                  }}
                >
                  {ROLE_DEFINITIONS[id].name}
                </button>
              ))}
            </div>
          </>
        )
        : (
          <p className="notice">
            {t(
              "画面の上の「視点」で、人と役職を選んでください。",
              "Choose a person and a role under “Point of view” at the top.",
              "Elektu personon kaj rolon ĉe “Vidpunkto” supre.",
            )}
          </p>
        )}
    </>
  );
}

function Calculated({ store }: { readonly store: GameStore }) {
  const { settings, effectiveEvents, solverOptions, statuses } = store;
  const { perspectivePlayerId, perspectiveRole } = solverOptions;
  const nameOf = (id: string) =>
    settings.players.find((p) => p.id === id)?.name ?? id;
  const input = useMemo(() => ({
    settings,
    events: effectiveEvents,
    options: solverOptions,
    aliveIds: settings.players.map((p) => p.id)
      .filter((id) => (statuses[id] ?? "ALIVE") === "ALIVE"),
  }), [settings, effectiveEvents, solverOptions, statuses]);
  const advice = useAdvice(input);

  const missingComrades = perspectiveRole === "GNOSIA" &&
    (solverOptions.gnosiaComrades?.length ?? 0) <
      settings.roles.gnosiaCount - 1;

  return (
    <>
      <p className="note">
        {perspectivePlayerId !== undefined && perspectiveRole && t(
          `${nameOf(perspectivePlayerId)}が${
            ROLE_DEFINITIONS[perspectiveRole].name
          }のときのおすすめです。ありうる配役の数から計算したもので、勝つ確率ではありません。`,
          `Advice for ${nameOf(perspectivePlayerId)} as ${
            ROLE_DEFINITIONS[perspectiveRole].name
          }. It is calculated from the number of possible role assignments and is not a chance of winning.`,
          `Konsilo por ${nameOf(perspectivePlayerId)} kiel ${
            ROLE_DEFINITIONS[perspectiveRole].name
          }. Ĝi estas kalkulita el la nombro de eblaj disdonoj de roloj kaj ne estas probablo de venko.`,
        )}
      </p>
      {missingComrades && (
        <p className="note note-warning">
          {t(
            "仲間のグノーシアをまだ全員選んでいません。「視点」のところで選ぶと、もっと正確になります。",
            "Not all fellow Gnosia are selected. Select them under “Point of view” for better advice.",
            "Ne ĉiuj kunuloj Gnosia estas elektitaj. Elektu ilin ĉe “Vidpunkto” por pli bona konsilo.",
          )}
        </p>
      )}
      {advice.state === "running"
        ? (
          <p className="notice" role="status">
            {t(
              `計算しています… (${advice.done}回目)`,
              `Calculating… (step ${advice.done})`,
              `Kalkulado… (paŝo ${advice.done})`,
            )}
          </p>
        )
        : advice.state === "failed"
        ? (
          <p className="notice" role="alert">
            {t(
              "計算できませんでした。ページを読み込み直してください。",
              "The calculation failed. Please reload the page.",
              "La kalkulo malsukcesis. Bonvolu reŝargi la paĝon.",
            )}
          </p>
        )
        : <AdviceView result={advice.result} nameOf={nameOf} />}
    </>
  );
}

/** 計算した結果 */
export function AdviceView({ result, nameOf }: {
  readonly result: AdviceResult;
  readonly nameOf: (id: string) => string;
}) {
  if (result.status !== "ok") {
    return (
      <p className="notice">
        {result.status === "dead"
          ? t(
            "この人はもう冷凍されたか消滅したので、選べる行動がありません。",
            "This person is already in cold sleep or gone, so there is nothing to choose.",
            "Ĉi tiu persono jam estas frostigita aŭ malaperis, do nenio estas elektebla.",
          )
          : t(
            "この記録と役職では、成り立つ配役がありません。記録か役職を確かめてください。",
            "No role assignment fits this record and role. Please check them.",
            "Neniu disdono de roloj kongruas kun ĉi tiu registro kaj rolo. Bonvolu kontroli ilin.",
          )}
      </p>
    );
  }
  const isBeforeVote = result.phase !== "night" &&
    result.advices.some((advice) => advice.kind !== "LIE");
  return (
    <>
      {isBeforeVote && (
        <p className="note">
          {t(
            "まだ今日の投票の前です。冷凍された人を記録すると、夜の分を計算し直します。",
            "Today’s vote has not happened yet. Record who is put into cold sleep to recalculate for the night.",
            "La hodiaŭa voĉdono ankoraŭ ne okazis. Registru la frostigiton por rekalkuli por la nokto.",
          )}
        </p>
      )}
      {result.advices.map((advice) => (
        <AdviceSection key={advice.kind} advice={advice} nameOf={nameOf} />
      ))}
      <Method />
    </>
  );
}

type Row = {
  readonly key: string;
  readonly label: string;
  /** 順位を決めた数 */
  readonly value: string;
  readonly reasons: ReadonlyArray<string>;
  readonly isBad?: boolean | undefined;
};

/** 開いたまま見せる順位の数。これより下は、押すと開く */
const OPEN_RANKS = 3;
/** 1 位と次の差がこれより小さければ、わずかだと知らせる */
const CLOSE = 0.04;

function AdviceSection({ advice, nameOf }: {
  readonly advice: Advice;
  readonly nameOf: (id: string) => string;
}) {
  switch (advice.kind) {
    case "ATTACK":
    case "GUARD": {
      const isAttack = advice.kind === "ATTACK";
      const grouped = groupClose(advice.items, (item) => item.score);
      return (
        <Section
          title={isAttack
            ? t("襲う相手", "Whom to attack", "Kiun ataki")
            : t("守る相手", "Whom to protect", "Kiun protekti")}
          leads={targetLeads(advice)}
          groups={grouped.map((group) =>
            group.map((item): Row => ({
              key: item.playerIds.join(),
              label: joinNames(item.playerIds, nameOf),
              value: advice.isLastNight
                ? formatPercent(Math.max(0, item.score))
                : pointsBelow((advice.items[0]?.score ?? 0) - item.score),
              reasons: isAttack
                ? attackReasons(item, advice)
                : guardReasons(item, advice),
            }))
          )}
          margin={marginOf(grouped, (item) => item.score)}
        />
      );
    }
    case "INVESTIGATE": {
      const grouped = groupClose(advice.items, (item) => item.remaining);
      const known = knownText(advice, nameOf);
      return (
        <Section
          title={t("調べる相手", "Whom to investigate", "Kiun esplori")}
          leads={[]}
          groups={grouped.map((group) =>
            group.map((item): Row => ({
              key: item.playerIds.join(),
              label: joinNames(item.playerIds, nameOf),
              value: t(
                `残り${formatPercent(item.remaining)}`,
                `${formatPercent(item.remaining)} left`,
                `restas ${formatPercent(item.remaining)}`,
              ),
              reasons: investigateReasons(item, nameOf),
            }))
          )}
          margin={marginOf(grouped, (item) => item.remaining)}
        >
          {known && <p className="note">{known}</p>}
        </Section>
      );
    }
    case "LIE": {
      // すぐに破綻する嘘は、疑いの数がたまたま近くても、同じ順位にしない
      const valueOf = (item: (typeof advice.items)[number]) =>
        item.score + (item.isBroken ? 10 : 0);
      const grouped = groupClose(advice.items, valueOf);
      return (
        <Section
          title={advice.stage === "report"
            ? advice.isNext
              ? t(
                "次の朝の嘘の報告",
                "What to report next morning",
                "Kion raporti la sekvan matenon",
              )
              : t(
                "今朝の嘘の報告",
                "What to report this morning",
                "Kion raporti ĉi-matene",
              )
            : t("嘘のつき方", "How to lie", "Kiel mensogi")}
          leads={lieLeads(advice)}
          groups={grouped.map((group) =>
            group.map((item): Row => ({
              key: lieLabel(item.lie, nameOf),
              label: lieLabel(item.lie, nameOf),
              value: t(
                `疑い${formatPercent(item.score)}`,
                `suspicion ${formatPercent(item.score)}`,
                `suspekto ${formatPercent(item.score)}`,
              ),
              reasons: lieReasons(item, advice),
              isBad: item.isBroken,
            }))
          )}
          margin={marginOf(grouped, valueOf)}
        >
          {advice.broken.length > 0 && (
            <>
              <h4 className="advice-sub">
                {t(
                  "すぐに嘘だと決まる報告",
                  "Reports proven false at once",
                  "Raportoj tuj pruvitaj falsaj",
                )}
              </h4>
              <ul className="pattern-reasons">
                {advice.broken.map(({ targetIds, result }) => (
                  <li key={targetIds.join() + result}>
                    {reportText(targetIds, result, nameOf)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {advice.omitted > 0 && (
            <p className="note">
              {t(
                `これより疑われやすい報告が、ほかに${advice.omitted}通りあります。`,
                `${advice.omitted} other possible reports draw more suspicion than these.`,
                `${advice.omitted} aliaj eblaj raportoj vekas pli da suspekto ol ĉi tiuj.`,
              )}
            </p>
          )}
        </Section>
      );
    }
  }
}

/**
 * 1 位との差。1 点は、ありうる配役の 1%。
 * 点そのものは、1 位でもマイナスになることがあって、悪い手に見えるので出さない
 */
function pointsBelow(difference: number): string {
  const value = Math.round(difference * 100);
  return value === 0 ? "" : t(
    `1位と${value}点差`,
    `${value} pt behind #1`,
    `${value} p. malantaŭ la 1-a`,
  );
}

/** 1 位と 2 位の差。1 位しかなければ undefined */
function marginOf<T>(
  groups: ReadonlyArray<ReadonlyArray<T>>,
  valueOf: (item: T) => number,
): number | undefined {
  const [first, second] = [groups[0]?.[0], groups[1]?.[0]];
  return first === undefined || second === undefined
    ? undefined
    : Math.abs(valueOf(first) - valueOf(second));
}

function Section({ title, leads, groups, margin, children }: {
  readonly title: string;
  readonly leads: ReadonlyArray<string>;
  readonly groups: ReadonlyArray<ReadonlyArray<Row>>;
  readonly margin: number | undefined;
  readonly children?: ComponentChildren;
}) {
  const rows = groups.flat().length;
  const open = groups.slice(0, OPEN_RANKS);
  const rest = groups.slice(OPEN_RANKS);
  const firstRank = (index: number) =>
    1 + groups.slice(0, index).flat().length;
  const list = (part: typeof groups, offset: number) => (
    <ol className="advice-list">
      {part.map((group, i) =>
        group.map((row) => (
          <li
            key={row.key}
            className={`advice-row${
              row.isBad ? " is-bad" : i + offset === 0 ? " is-best" : ""
            }`}
          >
            <span className="advice-rank">
              {t(
                `${firstRank(i + offset)}位`,
                `#${firstRank(i + offset)}`,
                `${firstRank(i + offset)}-a`,
              )}
            </span>
            <div>
              <p className="advice-name">
                <b>{row.label}</b>
                {row.value && <small>{row.value}</small>}
              </p>
              <ul className="pattern-reasons">
                {row.reasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </div>
          </li>
        ))
      )}
    </ol>
  );
  return (
    <section className="advice">
      <h3 className="section-title">{title}</h3>
      {leads.map((lead) => <p key={lead} className="note">{lead}</p>)}
      {groups.length === 1 && rows > 0 &&
        (
          <p className="note note-warning">
            {t(
              "いまの記録では、どれを選んでも差がほとんどありません。",
              "With the current record, there is hardly any difference between the choices.",
              "Laŭ la nuna registro apenaŭ estas diferenco inter la elektoj.",
            )}
          </p>
        )}
      {margin !== undefined && margin < CLOSE && (
        <p className="note note-warning">
          {t(
            "1位と次の差はわずかです。話の流れや相手の性格で選んでもかまいません。",
            "The first choice is only slightly ahead. Feel free to go by the discussion or the characters instead.",
            "La unua elekto apenaŭ superas la sekvan. Vi povas elekti ankaŭ laŭ la diskuto aŭ la karakteroj.",
          )}
        </p>
      )}
      {open.length > 0 && list(open, 0)}
      {rest.length > 0 && (
        <details className="advice-more">
          <summary>
            {t(
              `${firstRank(OPEN_RANKS)}位から下 (${rest.flat().length})`,
              `Lower choices (${rest.flat().length})`,
              `Pli malaltaj elektoj (${rest.flat().length})`,
            )}
          </summary>
          {list(rest, OPEN_RANKS)}
        </details>
      )}
      {rows === 0 && leads.length === 0 && (
        <p className="notice">
          {t(
            "選べる人がいません",
            "No one can be chosen",
            "Neniu estas elektebla",
          )}
        </p>
      )}
      {children}
    </section>
  );
}

/** 何で有利さを決めたかと、考えに入れていないこと */
function Method() {
  return (
    <details className="advice-more">
      <summary>
        {t(
          "有利さの決め方と、考えに入れていないこと",
          "How this is decided, and what is left out",
          "Kiel tio estas decidita, kaj kio mankas",
        )}
      </summary>
      <ul className="pattern-reasons">
        <li>
          {t(
            "襲う相手・守る相手の点: 1点は、ありうる配役の1%です。本物のエンジニアやドクターを失うと、これからの報告で消せなくなる配役を足します。襲う側は、消えた人の疑いが晴れて消える配役を引きます。守る側は、グノーシアを守ってむだになる分を引きます。バグに当たる分は、どちらも引きます。",
            "Points for attacking and protecting: one point is 1% of the possible role assignments. Added: the assignments that future reports of a real Engineer or Doctor would have ruled out. Subtracted for attacks: the assignments ruled out because the person who disappeared is cleared. Subtracted for protection: the chance of wasting it on a Gnosia. Hitting the Bug is subtracted from both.",
            "Poentoj por ataki kaj protekti: unu poento estas 1% de la eblaj disdonoj de roloj. Aldonite: la disdonoj, kiujn estontaj raportoj de vera Inĝeniero aŭ Doktoro forigus. Subtrahite ĉe atako: la disdonoj, kiuj malaperas, ĉar la malaperinto estas senkulpigita. Subtrahite ĉe protekto: la risko vane protekti Gnosia. La Cimo estas subtrahita ĉe ambaŭ.",
          )}
        </li>
        <li>
          {t(
            "調べる相手: 調べたあとに残る配役が、平均でいちばん少なくなる人です。",
            "Whom to investigate: the person whose result leaves the fewest possible role assignments on average.",
            "Kiun esplori: la persono, kies rezulto averaĝe lasas la plej malmultajn eblajn disdonojn.",
          )}
        </li>
        <li>
          {t(
            "嘘: みんなに見えている記録に、その嘘を足して数え直した疑いです。自分が気づいた嘘と、夜に聞いた密告は、ほかの人は知らないものとしています。留守番は、本物しか名乗れないので出しません。",
            "Lies: suspicion recounted after adding the lie to what everyone can see. Lies you noticed and tips you heard at night are treated as unknown to others. Guard Duty is not offered, because only the real ones can claim it.",
            "Mensogoj: la suspekto kalkulita denove, post aldono de la mensogo al tio, kion ĉiuj vidas. Mensogojn, kiujn vi rimarkis, kaj noktajn denuncojn la aliaj laŭsupoze ne scias. Deĵoranto ne aperas, ĉar nur la veraj povas deklari ĝin.",
          )}
        </li>
        <li>
          {t(
            "考えに入れていないこと: キャラクターの性格・能力値・好き嫌い、話し方、だれが実際に何を信じてだれに投票するか、グノーシアや守護天使が実際にだれを選ぶか、何日も先までの読み合い。",
            "Left out: the characters’ personalities, abilities and likes; how they talk; what they actually believe and whom they vote for; whom the Gnosia or the Guardian Angel actually choose; and planning several days ahead.",
            "Ne enkalkulita: la karaktero, kapabloj kaj ŝatoj de la personoj; ilia parolmaniero; kion ili vere kredas kaj kontraŭ kiu ili voĉdonas; kiun Gnosia aŭ la Gardanĝelo vere elektas; kaj planado por pluraj tagoj.",
          )}
        </li>
      </ul>
    </details>
  );
}
