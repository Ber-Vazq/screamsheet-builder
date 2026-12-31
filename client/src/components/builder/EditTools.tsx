import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Undo2, Redo2 } from "lucide-react";
import {
  saveSnapshot,
  downloadBackup,
  detached,
  resolveFields,
} from "@/lib/studio";
import { useWorkspace, putResource, problem, studio } from "@/lib/workspace";
import { applyContact } from "@/lib/campaigns";
import { variables } from "@shared/studio";
import type { Artifact } from "@shared/artifact";
import { useToast } from "@/hooks/use-toast";
import { Versions } from "./Versions";
import { Redactions } from "./Disclosure";

export default function EditTools({
  item,
  history,
  preview,
  save,
  duplicate,
  pages,
  persistence,
}: {
  persistence: {
    editingId: string | null;
    dirty: boolean;
    isSaving: boolean;
    queued: boolean;
    privateStart: boolean;
    setPrivateStart: (v: boolean) => void;
    applyContent: (a: Artifact) => void;
  };
  pages: () => void;
  item: Artifact;
  history: {
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
  };
  preview: () => void;
  save: () => void;
  duplicate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { toast } = useToast();
  const { owner, campaign, desk, stages, reload } = useWorkspace();
  const editId = persistence.editingId;
  const mode =
    editId && stages[editId] != null
      ? stages[editId] === 0
        ? "private"
        : "queue"
      : "public";
  const profile =
    desk.profiles.find(
      (p) => p.id === desk.tags[persistence.editingId || ""]?.profile,
    ) ?? campaign;
  const [deviceOnly, local] = useState(false);
  const [busy, wait] = useState(false);
  function launch() {
    setName(item.title);
    setOpen(true);
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        open ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        document.querySelector('[role="dialog"]')
      )
        return;
      const typing = (e.target as HTMLElement)?.closest(
        "input, textarea, [contenteditable=true],select",
      );
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        save();
      }
      if (key === "k") {
        e.preventDefault();
        launch();
      }
      if (key === "enter") {
        e.preventDefault();
        preview();
      }
      if (typing) return;
      if (key === "z" || key === "y") {
        e.preventDefault();
        if (e.shiftKey || key === "y") history.redo();
        else history.undo();
      }
      if (key === "d" && duplicate) {
        e.preventDefault();
        duplicate();
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  async function store() {
    wait(true);
    try {
      const label = (name.trim() || item.title || "Untitled").slice(0, 180);
      if (owner && !deviceOnly) await putResource(label, detached(item));
      else await saveSnapshot(item, label);
      setOpen(false);
      toast({
        title:
          owner && !deviceOnly
            ? "Template saved in your library"
            : "Template saved on this device",
        description: "Open it under My templates on the home page.",
      });
    } catch {
      toast({
        title: "Storage unavailable. Download a backup instead.",
        variant: "destructive",
      });
    } finally {
      wait(false);
    }
  }
  return (
    <div className="flex items-center flex-wrap gap-2 mb-3">
      <Button
        size="sm"
        variant="outline"
        onClick={history.undo}
        disabled={!history.canUndo}
      >
        <Undo2 className="w-4 h-4 mr-1" />
        Undo
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={history.redo}
        disabled={!history.canRedo}
      >
        <Redo2 className="w-4 h-4 mr-1" />
        Redo
      </Button>
      <Button size="sm" variant="ghost" onClick={launch}>
        Tools <kbd className="hidden sm:inline ml-2 text-xs">Ctrl K</kbd>
      </Button>
      <Redactions item={item} apply={persistence.applyContent}/>
      {owner && editId && !editId.startsWith("local_") && (
        <>
          <Versions
            key={editId}
            id={editId}
            current={item}
            blocked={
              persistence.dirty || persistence.isSaving || persistence.queued
            }
            restore={persistence.applyContent}
          />
          <label className="text-sm flex items-center gap-2 ml-auto">
            Access
            <select
              value={mode}
              className="h-9 border rounded-md bg-card px-2"
              disabled={busy}
              onChange={async (e) => {
                const next = e.target.value as "private" | "public" | "queue";
                if (
                  next === "public" &&
                  !confirm(
                    "Allow anyone with the player link to view this handout?",
                  )
                )
                  return;
                wait(true);
                try {
                  await studio({ action: "stage", id: editId, mode: next });
                  await reload();
                } catch (error) {
                  problem(error);
                } finally {
                  wait(false);
                }
              }}
            >
              <option value="private">GM only</option>
              <option value="queue">Queued</option>
              <option value="public">Anyone with link</option>
            </select>
          </label>
        </>
      )}
      {owner && !editId && (
        <label className="text-sm ml-auto flex gap-2 items-center">
          <input
            type="checkbox"
            checked={persistence.privateStart}
            onChange={(e) => persistence.setPrivateStart(e.target.checked)}
          />
          GM only until revealed
        </label>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-auto">
          <DialogTitle>Handout tools</DialogTitle>
          <DialogDescription>
            Make a reusable copy or download an editable backup. Backups include
            GM-only content.
          </DialogDescription>
          <Input
            aria-label="Template name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {owner && (
            <label className="text-sm">
              <input
                type="checkbox"
                checked={deviceOnly}
                onChange={(e) => local(e.target.checked)}
              />{" "}
              Save template only on this device
            </label>
          )}
          <Button onClick={store} disabled={busy}>
            Save as template
          </Button>
          {profile && (
            <section className="space-y-2 text-sm border-y py-3">
              <h3 className="font-semibold">{profile.name}</h3>
              <p className="break-words text-muted-foreground">
                {Object.keys(variables(profile))
                  .map((k) => "{{" + k + "}}")
                  .join(" · ")}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  persistence.applyContent(
                    resolveFields(item, variables(profile)),
                  );
                  setOpen(false);
                }}
              >
                Fill campaign fields
              </Button>
              {profile.directory.length > 0 && (
                <select
                  className="block max-w-full bg-card border p-2"
                  aria-label="Apply directory entry"
                  value=""
                  onChange={async (e) => {
                    const person = profile.directory.find(
                      (p) => p.id === e.target.value,
                    );
                    if (!person) return;
                    try {
                      persistence.applyContent(
                        await applyContact(item, person),
                      );
                      setOpen(false);
                    } catch (err) {
                      problem(err);
                    }
                  }}
                >
                  <option value="">
                    {item.type === "sheet"
                      ? "Replace outlet & logo"
                      : item.type === "emailThread"
                        ? "Set first sender"
                        : "Set first contact"}
                  </option>
                  {profile.directory.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </section>
          )}
          <Button variant="outline" onClick={() => downloadBackup(item)}>
            Download editable backup
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              pages();
            }}
          >
            Full-width PDF (multiple pages if needed)
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              preview();
            }}
          >
            Open preview
          </Button>
          <p className="text-sm text-muted-foreground">
            Ctrl or ⌘ with S saves, Enter previews, Z undoes and Shift Z redoes.
            Text fields keep their own undo history.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
