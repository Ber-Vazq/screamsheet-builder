import { useState, useEffect, useRef, type ReactNode } from "react";
import { Mail, MessageSquare, Newspaper, X } from "lucide-react";
import type { Artifact, SheetArtifact } from "@shared/artifact";
import type { Block } from "@shared/schema";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";

type Brief = Extract<Block, { type: "brief" }>;
type Preferences = {
  size: number;
  spacing: number;
  contrast: boolean;
  font: "system" | "serif" | "mono";
  motion: boolean;
};
const key = "screamsheet:reading-v1";
function read(): Preferences {
  let saved: Partial<Preferences> = {};
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    if (value) saved = value;
    else if (localStorage.getItem("large-reader") === "yes") saved.size = 22;
  } catch {}
  return {
    size: [16, 18, 22, 26].includes(saved.size!) ? saved.size! : 18,
    spacing: [1.4, 1.65, 2].includes(saved.spacing!) ? saved.spacing! : 1.65,
    font:
      saved.font === "serif" || saved.font === "mono" ? saved.font : "system",
    contrast: saved.contrast === true,
    motion: saved.motion === true,
  };
}
export function useReadingPreferences() {
  const [prefs, set] = useState(read);
  const [reduced, reduce] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => reduce(motion.matches);
    motion.addEventListener("change", change);
    return () => motion.removeEventListener("change", change);
  }, []);
  function update(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch };
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  return { prefs, update, reduced, motion: prefs.motion && !reduced };
}

export function ReaderSettings({
  settings,
  onRead,
  archive = false,
}: {
  settings: ReturnType<typeof useReadingPreferences>;
  onRead?: () => void;
  archive?: boolean;
}) {
  const { prefs, update, reduced, motion } = settings;
  const selectClass = "rounded-md border bg-card px-3 h-11 text-foreground";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="min-h-11">
          Reading preferences
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogTitle>Reading preferences</DialogTitle>
        <DialogDescription>
          Text settings apply in Read mode on this device. The original design
          and downloads stay unchanged.
        </DialogDescription>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Text size
            <select
              className={selectClass}
              value={prefs.size}
              onChange={(e) => {
                update({ size: Number(e.target.value) });
                onRead?.();
              }}
            >
              {[16, 18, 22, 26].map((n) => (
                <option value={n} key={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Line spacing
            <select
              className={selectClass}
              value={prefs.spacing}
              onChange={(e) => {
                update({ spacing: Number(e.target.value) });
                onRead?.();
              }}
            >
              <option value="1.4">Compact</option>
              <option value="1.65">Standard</option>
              <option value="2">Wide</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Typeface
            <select
              className={selectClass}
              value={prefs.font}
              onChange={(e) => {
                update({ font: e.target.value as Preferences["font"] });
                onRead?.();
              }}
            >
              <option value="system">Sans serif</option>
              <option value="serif">Serif</option>
              <option value="mono">Monospace</option>
            </select>
          </label>
          <label className="self-end min-h-11 flex items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.contrast}
              onChange={(e) => {
                update({ contrast: e.target.checked });
                onRead?.();
              }}
            />
            High contrast
          </label>
        </div>
        <label className="min-h-11 flex items-center gap-2 border-t pt-3">
          <input
            type="checkbox"
            checked={motion}
            disabled={reduced}
            onChange={(e) => update({ motion: e.target.checked })}
          />
          Animate deliveries{reduced ? " (reduced motion is on)" : ""}
        </label>
        {!archive && (
          <p className="text-muted-foreground text-sm">
            New editions and messages appear here while this page is open.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function ReadingPage({
  prefs,
  children,
}: {
  prefs: Preferences;
  children: ReactNode;
}) {
  return (
    <div
      data-reading={prefs.contrast ? "high" : "normal"}
      style={{
        fontSize: prefs.size / 16 + "rem",
        lineHeight: prefs.spacing,
        fontFamily:
          prefs.font === "serif"
            ? "Georgia,serif"
            : prefs.font === "mono"
              ? "ui-monospace,monospace"
              : "system-ui,sans-serif",
      }}
    >
      {children}
    </div>
  );
}

const format = (kind?: string) =>
  kind === "emailThread"
    ? "Email"
    : kind === "textThread"
      ? "Messages"
      : "Edition";
const icon = (kind?: string) =>
  kind === "emailThread"
    ? Mail
    : kind === "textThread"
      ? MessageSquare
      : Newspaper;
function briefs(sheet: SheetArtifact) {
  return sheet.blocks.filter(
    (b): b is Brief => b.type === "brief" && /^[\w-]+$/.test(b.text),
  );
}
/** Announce only new releases, not the GM changing slides on the projector. */
export function Delivery({
  item,
  motion,
}: {
  item: Artifact;
  motion: boolean;
}) {
  const [notice, set] = useState<{
    message: string;
    kind?: string;
    at: number;
  } | null>(null);
  const prev = useRef<string>();
  const seen = useRef<Set<string>>();
  useEffect(() => {
    const board = item.type === "sheet" && item.template === "session-index";
    const stamp = String(item.updatedAt ?? item.createdAt);
    if (stamp === prev.current) return;
    const first = prev.current == null;
    prev.current = stamp;
    let kind: string = item.type;
    if (board) {
      const entries = briefs(item);
      const token = (b: Brief) => b.id + ":" + (b.releasedAt ?? "");
      const latest = entries.filter((b) => !seen.current?.has(token(b))).at(-1);
      seen.current = new Set(entries.map(token));
      // Do not announce a prior release as new when a later one is withdrawn.
      if (first || !latest) return;
      kind = latest.format ?? "sheet";
    }
    const label =
      kind === "emailThread"
        ? "Incoming email"
        : kind === "textThread"
          ? "New messages"
          : "New edition";
    const message = board
      ? label + " in the archive"
      : first
        ? label
        : format(kind) + " updated";
    set({ message, kind, at: Date.now() });
  }, [item]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => set(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  const Icon = icon(notice?.kind);
  return (
    <div role="status" aria-live="polite" className="relative z-20">
      {notice && (
        <div
          key={notice.at}
          data-testid="delivery"
          className={
            "fixed bottom-5 inset-x-4 mx-auto w-fit max-w-[90vw] rounded-md bg-card shadow-lg text-foreground px-4 py-1 flex gap-3 items-center " +
            (motion
              ? notice.kind === "sheet"
                ? "ss-edition"
                : "ss-arrival"
              : "")
          }
        >
          <Icon size={18} className="text-primary shrink-0" />
          {notice.message}
          <Button
            size="icon"
            variant="ghost"
            aria-label="Dismiss delivery"
            onClick={() => set(null)}
          >
            <X size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}

export function EvidenceArchive({
  sheet,
  children,
  motion,
}: {
  sheet: SheetArtifact;
  children: ReactNode;
  motion: boolean;
}) {
  const [query, find] = useState("");
  const [kind, filter] = useState("");
  const all = briefs(sheet);
  const groups = new Map<string, Brief[]>();
  for (const b of all.slice().reverse()) {
    if (kind && format(b.format) !== kind) continue;
    const group = b.group || "Handouts";
    if (
      ![group, b.heading, format(b.format)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
      continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(b);
  }
  return (
    <section
      className="mx-auto max-w-2xl space-y-5"
      data-testid="evidence-archive"
    >
      <h1 className="text-2xl font-semibold">Session archive</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
      <p className="text-muted-foreground" aria-live="polite">
        {all.length ? all.length + " revealed" : "Waiting for the first reveal"}
        . Updates automatically.
      </p>
      {all.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Input
            className="min-w-32 flex-1"
            type="search"
            aria-label="Search archive"
            value={query}
            onChange={(e) => find(e.target.value)}
            placeholder="Search handouts and sections"
          />
          <select
            className="bg-card border rounded-md px-2"
            value={kind}
            onChange={(e) => filter(e.target.value)}
            aria-label="Evidence type"
          >
            <option value="">All formats</option>
            {["Email", "Messages", "Edition"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      )}
      {!!all.length && !groups.size && (
        <p>No matches. Try a different title or format.</p>
      )}
      {Array.from(groups, ([group, items]) => (
        <section key={group} className="[overflow-wrap:anywhere]">
          <h2 className="font-semibold mb-2">{group}</h2>
          <ul className="divide-y border-y">
            {items.map((b) => {
              const Icon = icon(b.format);
              return (
                <li key={b.id}>
                  <a
                    href={"#/s/" + b.text}
                    className={
                      "flex gap-4 items-center py-4 hover:bg-muted focus-visible:outline-primary " +
                      (motion ? "ss-arrival" : "")
                    }
                  >
                    <Icon
                      size={20}
                      aria-hidden
                      className="text-muted-foreground shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-primary underline underline-offset-4">
                        {b.heading}
                      </div>
                      <div className="text-sm text-muted-foreground mt-1">
                        {b.format ? format(b.format) : "Handout"}
                        {b.releasedAt
                          ? " · " + new Date(b.releasedAt).toLocaleString()
                          : ""}
                      </div>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
