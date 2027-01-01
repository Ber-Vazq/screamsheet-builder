import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type KeyboardEvent as ReactKey,
} from "react";
import type { Artifact } from "@shared/artifact";

type Tab = "edit" | "preview";
const rowSelector = "[data-block-id],[data-msg-id]";
const targetSelector = "[data-preview-id],[data-msg-id]";
const describe = (el?: HTMLElement | null) =>
  el?.dataset.blockId || el?.dataset.previewId || el?.dataset.msgId || "";
const find = (
  pane: HTMLElement | null,
  id: string,
  side: "edit" | "preview",
) => {
  if (!id) return null;
  const match = '="' + CSS.escape(id) + '"]';
  return pane?.querySelector<HTMLElement>(
    "[data-" +
      (side === "edit" ? "block" : "preview") +
      "-id" +
      match +
      ",[data-msg-id" +
      match,
  );
};

/** Keep the outer window anchored to the field being edited. Only the
 * preview's inner viewport moves when an editor field receives focus. */
export function useEditorNavigation(
  item: Artifact,
  tab: Tab,
  switchTab: (v: Tab) => void,
  activatePage?: (id: string) => void,
) {
  const edit = useRef<HTMLDivElement>(null),
    preview = useRef<HTMLDivElement>(null);
  const [selected, select] = useState("");
  const rows = item.type === "sheet" ? item.blocks : item.messages;
  const selectedRow = rows.some((b) => b.id === selected) ? selected : "";
  function align(id: string) {
    const node = find(preview.current, id, "preview");
    const viewport = node?.closest<HTMLElement>(
      '[data-testid="preview-box"],[data-preview-scroll]',
    );
    if (node && viewport) {
      const rect = node.getBoundingClientRect(),
        bounds = viewport.getBoundingClientRect();
      if (rect.top < bounds.top + 8 || rect.bottom > bounds.bottom - 8)
        viewport.scrollTop +=
          rect.top -
          bounds.top -
          Math.max(12, (bounds.height - rect.height) / 2);
    }
  }
  // The export target stays mounted off screen on phones. Keep the hidden
  // pane out of the focus order without changing its measured size.
  useLayoutEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const sync = () => {
      if (preview.current)
        preview.current.inert = !mq.matches && tab !== "preview";
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [tab]);
  useLayoutEffect(() => {
    const a = find(edit.current, selectedRow, "edit");
    const b = find(preview.current, selectedRow, "preview");
    a?.setAttribute("data-linked", "true");
    b?.setAttribute("data-linked", "true");
    return () => {
      a?.removeAttribute("data-linked");
      b?.removeAttribute("data-linked");
    };
  }, [selectedRow, item, tab]);
  useEffect(() => {
    align(selectedRow);
  }, [selectedRow, tab]);
  function focus(id: string) {
    select(id);
    if (!id) return;
    switchTab("edit");
    activatePage?.(id);
    requestAnimationFrame(() => {
      const el = find(edit.current, id, "edit");
      el?.scrollIntoView({ block: "center" });
      const field =
        el?.querySelector<HTMLElement>(
          'textarea[data-testid^="input-body-"]',
        ) ||
        el?.querySelector<HTMLElement>(
          "input:not([type=file],[type=range],[type=color]),textarea",
        ) ||
        el?.querySelector<HTMLElement>("button[aria-expanded],select,button");
      field?.focus({ preventScroll: true });
      align(id);
    });
  }
  function showPreview() {
    switchTab("preview");
    requestAnimationFrame(() => {
      preview.current?.scrollIntoView({ block: "center" });
      preview.current?.focus({ preventScroll: true });
      align(selectedRow);
    });
  }
  function step(by: number) {
    if (!rows.length) return;
    let i = rows.findIndex((b) => b.id === selectedRow);
    if (i < 0 && by < 0) i = 0;
    focus(rows[(i + by + rows.length) % rows.length].id);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        !e.altKey ||
        document.querySelector(
          '[role="dialog"],[role="listbox"],[data-dragging=true]',
        )
      )
        return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function mark(e: FocusEvent | MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('button,[role="button"]')) return;
    const el = target.closest<HTMLElement>(rowSelector);
    if (!el || el.querySelector('button[aria-expanded="false"]:not([role])'))
      return;
    select(describe(el));
  }
  return {
    selected: selectedRow,
    select,
    focus,
    showPreview,
    step,
    editor: { ref: edit, onFocusCapture: mark, onClickCapture: mark },
    preview: {
      ref: preview,
      tabIndex: 0,
      role: "region",
      "aria-label": "Player preview. Select an item to edit it.",
      onClick: (e: MouseEvent) => {
        const id = describe(
          (e.target as HTMLElement).closest<HTMLElement>(targetSelector),
        );
        if (id) focus(id);
      },
      onKeyDown: (e: ReactKey) => {
        if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey)
          return;
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          if (rows.length) focus(selectedRow || rows[0].id);
          else switchTab("edit");
        }
      },
    },
  };
}
