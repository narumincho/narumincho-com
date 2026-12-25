import type { ComponentChildren } from "preact";
import {
  type GameEvent,
  getAttackerId,
  getGuarderId,
  type ReportJudgement,
  type Role,
  ROLE_DEFINITIONS,
} from "../../types.ts";
import { Chip } from "../ui/Chip.tsx";

type EventDescriptionProps = {
  readonly event: GameEvent;
  readonly players: ReadonlyArray<
    { readonly id: string; readonly name: string }
  >;
};

function RoleName({ role }: { readonly role: Role }) {
  return <Chip tone={role}>{ROLE_DEFINITIONS[role].name}</Chip>;
}

function Judgement({ result }: { readonly result: ReportJudgement }) {
  return result === "GNOSIA"
    ? <Chip tone="GNOSIA">グノーシア</Chip>
    : <Chip tone="CREW">人間</Chip>;
}

/** 記録の 1 件を文にする */
export function EventDescription({ event, players }: EventDescriptionProps) {
  const name = (id: string): ComponentChildren => (
    <b>{players.find((p) => p.id === id)?.name ?? id}</b>
  );

  switch (event.type) {
    case "CO":
      return (
        <span>
          {name(event.playerId)}
          {event.partnerPlayerId && <>と{name(event.partnerPlayerId)}</>}が
          <RoleName role={event.claimedRole} />と名乗り出た
        </span>
      );
    case "INVESTIGATION":
      return (
        <span>
          {name(event.investigatorId)}の調査で、{name(event.targetId)}は
          <Judgement result={event.result} />
        </span>
      );
    case "DOCTOR_REPORT":
      return (
        <span>
          {name(event.reporterId)}の診察で、{name(event.targetId)}は
          <Judgement result={event.result} />
        </span>
      );
    case "DEFINITE_LIE": {
      const isSelf = !event.witnessId || event.witnessId === "player";
      return isSelf
        ? <span>自分が{name(event.targetId)}の嘘に気づいた</span>
        : (
          <span>
            {name(event.witnessId)}が、{name(
              event.targetId,
            )}は嘘つきだと教えてくれた
          </span>
        );
    }
    case "VOTE":
      return <span>投票で{name(event.frozenPlayerId)}がコールドスリープ</span>;
    case "DISAPPEARANCE": {
      const [first, second] = event.disappearedPlayerIds;
      return (
        <span>
          {first === undefined ? "だれも消えない、平和な夜だった" : (
            <>
              夜に{name(first)}
              {second !== undefined && <>と{name(second)}</>}が消滅
            </>
          )}
          {event.guardedPlayerId && (
            <>（{name(event.guardedPlayerId)}を守っていた）</>
          )}
        </span>
      );
    }
    case "GNOSIA_ATTACK":
      return (
        <span title="襲った相手はグノーシアしか知らないので、本人と仲間の目で見るときだけ推理に使います">
          夜に{name(getAttackerId(event))}が{name(event.targetId)}を襲撃
          <small>グノーシアの目だけ</small>
        </span>
      );
    case "GUARDIAN_GUARD":
      return (
        <span title="守った相手は本人しか知らないので、この人の目で見るときだけ推理に使います">
          夜に{name(getGuarderId(event))}が{name(event.targetId)}を護衛
          <small>本人の目だけ</small>
        </span>
      );
    case "ATTACK":
      return <span>夜に{name(event.attackedPlayerId)}が消滅</span>;
    case "NO_ATTACK":
      return (
        <span>
          だれも消えない、平和な夜だった
          {event.guardedPlayerId && (
            <>（{name(event.guardedPlayerId)}を守っていた）</>
          )}
          {event.note && <small>{event.note}</small>}
        </span>
      );
    case "DAY_CHANGE":
      return (
        <span>
          次の日へ進んだ{event.note && <small>{event.note}</small>}
        </span>
      );
  }
}
