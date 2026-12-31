import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Artifact } from "@shared/artifact";
import type { Revision } from "@shared/studio";
import { problem, studio, useWorkspace } from "@/lib/workspace";
import { detached } from "@/lib/studio";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../ui/dialog";
import { History } from "lucide-react";

function flatten(a: Artifact) {
  const fields = new Map<string, string>();
  function walk(node: unknown, path: string) {
    if (typeof node === "object" && node !== null) {
      for (const [key, value] of Object.entries(node))
        walk(
          value,
          [path, Array.isArray(node) ? String(Number(key) + 1) : key]
            .filter(Boolean)
            .join(" · "),
        );
    } else if (node !== undefined) fields.set(path, String(node));
  }
  walk(detached(a), "");
  // A new template can start as a v0 document and be stored as v1.
  // Its on-disk schema is not a change to the handout.
  fields.delete("version");
  return fields;
}
function display(s?: string) {
  return s === undefined
    ? "(absent)"
    : s.startsWith("data:image/")
      ? "Image (" + s.length + " characters)"
      : s || "(empty)";
}
function Compare({ a, b }: { a: Artifact; b: Artifact }) {
  const { left, right, changes } = useMemo(() => {
    const left = flatten(a),
      right = flatten(b);
    const changes = Array.from(
      new Set([...Array.from(left.keys()), ...Array.from(right.keys())]),
    ).filter((k) => left.get(k) !== right.get(k));
    return { left, right, changes };
  }, [a, b]);
  return (
    <div className="text-sm space-y-3">
      {!changes.length && <p>These versions match.</p>}
      {changes.map((k) => (
        <div key={k} className="border-t pt-2">
          <h4 className="font-medium text-muted-foreground">{k}</h4>
          <div className="grid grid-cols-2 gap-4 whitespace-pre-wrap [overflow-wrap:anywhere]">
            <p>{display(left.get(k))}</p>
            <p>{display(right.get(k))}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
export function Versions({
  id,
  current,
  blocked,
  restore,
}: {
  id: string;
  current: Artifact;
  blocked: boolean;
  restore: (a: Artifact) => void;
}) {
  const { owner } = useWorkspace();
  const [open, set] = useState(false),
    [label, name] = useState(""),
    [busy, wait] = useState(false);
  const [a, select] = useState(""),
    [b, against] = useState("");
  const list = useQuery({
    queryKey: ["studio-history", owner, id],
    enabled: open,
    staleTime: 0,
    queryFn: () => studio<Revision[]>({ action: "history", id }, owner),
  });
  const snap = (sid: string) => ({
    queryKey: ["studio-snapshot", owner, id, sid],
    enabled: open && !!sid,
    queryFn: () => studio<Artifact>({ action: "snapshot", id: sid }, owner),
  });
  const first = useQuery(snap(a)),
    second = useQuery(snap(b));
  const old = first.data,
    compare = b ? second.data : current;
  const options = list.data?.map((r) => (
    <option value={r.id} key={r.id}>
      {r.label || "Autosnapshot"} · {new Date(r.stamp).toLocaleString()}
    </option>
  ));
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        data-testid="open-versions"
        onClick={() => {
          set(true);
          select("");
          against("");
        }}
      >
        <History className="w-4 h-4 mr-1" />
        Versions
      </Button>
      <Dialog open={open} onOpenChange={set}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-auto">
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>
            Keep the last 20 changes plus named checkpoints. A restore keeps the
            same link and follows your autosave setting.
          </DialogDescription>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || blocked || !label.trim()) return;
              wait(true);
              try {
                await studio({ action: "checkpoint", label, id });
                name("");
                const next = await list.refetch();
                select(next.data?.[0]?.id || "");
                against("");
              } catch (err) {
                problem(err);
              } finally {
                wait(false);
              }
            }}
          >
            <Input
              className="flex-1 min-w-36"
              placeholder="Before the ambush"
              aria-label="Checkpoint name"
              maxLength={180}
              value={label}
              onChange={(e) => name(e.target.value)}
            />
            <Button disabled={busy || blocked || !label.trim()}>
              Save checkpoint
            </Button>
          </form>
          {blocked && (
            <p role="status" className="text-sm">
              Finish saving or sync your edits before creating or restoring
              checkpoints.
            </p>
          )}
          {list.isLoading ? (
            <p role="status">Loading versions…</p>
          ) : list.error ? (
            <p role="alert">Couldn’t load history. Check your connection.</p>
          ) : !list.data?.length ? (
            <p>
              No earlier versions yet. Edit and save, or name the current save.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <label>
                  Restore from
                  <select
                    className="mt-1 w-full border p-2 bg-card"
                    value={a}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">Select a version</option>
                    {options}
                  </select>
                </label>
                <label>
                  Compare with
                  <select
                    className="mt-1 w-full border p-2 bg-card"
                    value={b}
                    onChange={(e) => against(e.target.value)}
                  >
                    <option value="">Current editor</option>
                    {options}
                  </select>
                </label>
              </div>
              {first.error || second.error ? (
                <p role="alert">
                  Version unavailable. Reopen history to refresh the list.
                </p>
              ) : a && old && compare ? (
                <Compare a={old} b={compare} />
              ) : a ? (
                <p role="status">Loading comparison…</p>
              ) : null}
              <Button
                className="sticky bottom-0"
                disabled={blocked || !old || old.id !== id}
                onClick={() => {
                  if (
                    old?.id === id &&
                    confirm(
                      "Restore the selected version into this handout? The next save updates its existing link.",
                    )
                  ) {
                    restore(old);
                    set(false);
                  }
                }}
              >
                Restore selected version
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
