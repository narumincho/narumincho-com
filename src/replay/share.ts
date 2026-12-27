// いまの時刻とカメラで開くリンクを、コピーするか送るボタン。リンクの形は link.ts
import { type Link, makeLink } from "./link.ts";
import { $ } from "./tools.ts";
import { t as inLang } from "./words.ts";

/** now は、いまの時刻とカメラを返す */
export const listenShare = (now: () => Link) => {
  const share = $<HTMLButtonElement>("share");
  const text = share.textContent;
  let timer = 0;
  share.addEventListener("click", async () => {
    const url = makeLink(location.origin + location.pathname, now());
    try {
      // スマホでは、アプリを選んで送れるようにする
      if (matchMedia("(pointer: coarse)").matches && "share" in navigator) return await navigator.share({ title: document.title, url });
      await navigator.clipboard.writeText(url);
      share.textContent = inLang("コピーしました", "Copied", "Kopiita");
      clearTimeout(timer);
      timer = window.setTimeout(() => { share.textContent = text; }, 2000);
    } catch (error) {
      // 送るのをやめただけなら、何もしない
      if (error instanceof DOMException && error.name === "AbortError") return;
      prompt(inLang("このリンクをコピーしてください", "Please copy this link", "Bonvolu kopii ĉi tiun ligilon"), url);
    }
  });
};
