import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef } from "preact/hooks";
import { X } from "lucide-preact";
import { t } from "../../i18n.ts";

type ModalProps = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: ComponentChildren;
  readonly size?: "normal" | "wide" | undefined;
  readonly children: ComponentChildren;
  /** 下に固定して、いつも見せておくボタン */
  readonly footer?: ComponentChildren | undefined;
};

/** 画面の上に重ねる窓。スマホでは下から出る。閉じているあいだは中身を作らない */
export function Modal(
  { open, onClose, title, size = "normal", children, footer }: ModalProps,
) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal modal-${size}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        // 中身は .modal-box が隙間なく覆うので、dialog そのものが押されるのは外側だけ
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="modal-box">
          <header className="modal-head">
            <h2 id={titleId}>{title}</h2>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={t("閉じる", "Close", "Fermi")}
            >
              <X size={20} />
            </button>
          </header>
          <div className="modal-body">{children}</div>
          {footer && <footer className="modal-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
