import { useEffect, useState, useRef } from "react";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

type Action = { label: string; run: () => void; disabled?: boolean };

export default function EditTools({
  item,
  history,
  preview,
  save,
  duplicate,
  pages,
  persistence,
  navigation,
  extras,
}: {
  navigation: {
    focus: (id: string) => void;
    step: (direction: number) => void;
  };
  extras: Action[];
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
  const [query, search] = useState("");
  const pending = useRef<(() => void) | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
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
    search("");
    setName(item.title);
    setOpen(true);
  }
  function perform(run: () => void) {
    pending.current = run;
    setOpen(false);
  }
  const actions: Action[] = [
    {
      label: editId ? "Save changes" : "Save handout",
      run: save,
      disabled: persistence.isSaving,
    },
    {
      label: "Undo last change",
      run: history.undo,
      disabled: !history.canUndo,
    },
    { label: "Redo change", run: history.redo, disabled: !history.canRedo },
    {
      label: "Duplicate selected item",
      run: duplicate ?? (() => {}),
      disabled: !duplicate,
    },
    { label: "Previous item", run: () => navigation.step(-1) },
    { label: "Next item", run: () => navigation.step(1) },
    ...extras,
    {
      label: "Redactions and GM-only content",
      run: () =>
        document
          .querySelector<HTMLElement>('[data-testid="open-redactions"]')
          ?.click(),
    },
    ...(owner && editId && !editId.startsWith("local_")
      ? [
          {
            label: "Versions and checkpoints",
            run: () =>
              document
                .querySelector<HTMLElement>('[data-testid="open-versions"]')
                ?.click(),
          },
        ]
      : []),
    ...(query
      ? [
          { label: "Open preview", run: preview },
          {
            label: "Download editable backup",
            run: () => downloadBackup(item),
          },
          { label: "Full-width PDF (multiple pages if needed)", run: pages },
          ...(profile
            ? [
                {
                  label: "Fill campaign fields",
                  run: () =>
                    persistence.applyContent(
                      resolveFields(item, variables(profile)),
                    ),
                },
              ]
            : []),
        ]
      : []),
  ];
  const rows = item.type === "sheet" ? item.blocks : item.messages;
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
      <Redactions item={item} apply={persistence.applyContent} />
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
              disabled={busy || !navigator.onLine}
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
            disabled={persistence.isSaving}
            onChange={(e) => persistence.setPrivateStart(e.target.checked)}
          />
          GM only until revealed
        </label>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[90dvh] overflow-auto"
          onCloseAutoFocus={(e) => {
            const run = pending.current;
            pending.current = null;
            if (run) {
              e.preventDefault();
              requestAnimationFrame(run);
            }
          }}
        >
          <DialogTitle>Handout tools</DialogTitle>
          <DialogDescription>
            Search commands or jump to a block or message. Use the arrow keys to
            choose, then Enter.
          </DialogDescription>
          <Command loop className="h-auto min-w-0 border">
            <CommandInput
              placeholder="Search commands and content"
              aria-label="Search commands and content"
              value={query}
              onValueChange={search}
            />
            <CommandList className={query ? "max-h-[52dvh]" : "max-h-36"}>
              <CommandEmpty>
                No matches. Try “preview” or a word in your handout.
              </CommandEmpty>
              <CommandGroup>
                {actions.map((a) => (
                  <CommandItem
                    key={a.label}
                    value={a.label}
                    disabled={a.disabled}
                    onSelect={() => perform(a.run)}
                    className="cursor-pointer min-h-9"
                  >
                    {a.label}
                  </CommandItem>
                ))}
                {query && (
                  <CommandItem
                    value="Save as template"
                    onSelect={() => {
                      search("");
                      requestAnimationFrame(() => nameInput.current?.focus());
                    }}
                  >
                    Save as template
                  </CommandItem>
                )}
              </CommandGroup>
              {query && (
                <CommandGroup
                  heading={item.type === "sheet" ? "Blocks" : "Messages"}
                >
                  {rows.map((row, index) => {
                    const title =
                      ("type" in row
                        ? row.type
                        : "subject" in row
                          ? "Email"
                          : "Message") +
                      " " +
                      (index + 1);
                    const value =
                      "body" in row
                        ? ("subject" in row
                            ? row.subject + " " + row.fromName + " "
                            : "") + row.body
                        : "text" in row
                          ? ("heading" in row ? row.heading + " " : "") +
                            row.text
                          : "caption" in row
                            ? row.caption
                            : "author" in row
                              ? row.author
                              : "";
                    const detail = value?.trim().replace(/\s+/g, " ");
                    return (
                      <CommandItem
                        value={title + " " + detail?.slice(0, 1000)}
                        key={row.id}
                        className="cursor-pointer min-h-10"
                        onSelect={() => perform(() => navigation.focus(row.id))}
                      >
                        <span className="capitalize shrink-0">{title}</span>
                        <span className="truncate ml-2">{detail}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
          {!query && (
            <>
              <p className="text-sm text-muted-foreground">
                Make a reusable copy or download an editable backup. Both
                include GM-only content.
              </p>
              <Input
                ref={nameInput}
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
                Ctrl or ⌘ with S saves, Enter previews, Z undoes and Shift Z
                redoes. Alt with ↑ or ↓ moves between items. Text fields keep
                their own undo history.
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
