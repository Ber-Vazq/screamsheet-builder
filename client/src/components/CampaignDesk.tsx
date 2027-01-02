import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { getMany } from "idb-keyval";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  MonitorPlay,
  Eye,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import ShareCode from "./ShareCode";
import HandoutReader from "./HandoutReader";
import { Reveals } from "./builder/Disclosure";
import { count } from "@/lib/traffic";
import { apiRequest } from "@/lib/queryClient";
import {
  useLibrary,
  useWorkspace,
  modifyDesk,
  studio,
  ownerRead,
  library,
  invalidate,
  cacheHandout,
  gmHeaders,
  errorText,
  problem,
} from "@/lib/workspace";
import type { Summary } from "@shared/library";
import type { Artifact } from "@shared/artifact";
import {
  docPath,
  type Tag,
  type Desk,
  type StudioCommand,
} from "@shared/studio";
import type { Block } from "@shared/schema";
import { archiveSheet, publicHandout } from "@shared/publicHandout";
import { buildWritePayload } from "@shared/writeMetadata";
import { sheetArtifactFromTemplate, getTemplate } from "@/lib/templates";

const selector = "bg-card border rounded-md p-2 max-w-full";
type Brief = Extract<Block, { type: "brief" }>;
type LocalTag = Tag & { queued?: number };
const tagName = (t: Tag) => [t.campaign, t.session].filter(Boolean).join(" / ");
const edit = (a: Summary) => "#" + docPath(a) + "?edit=" + a.id;
function DragRow({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className="relative flex flex-wrap items-center gap-1 border-b py-2 bg-card px-2"
    >
      <button
        {...attributes}
        {...listeners}
        className="touch-none cursor-grab p-2"
        aria-label={"Reorder " + title}
      >
        <GripVertical size={16} />
      </button>
      {children}
    </li>
  );
}
function TagEditor({
  item,
  tag,
  update,
}: {
  item: Summary;
  tag: Tag;
  update: (patch: Tag) => void;
}) {
  const { desk } = useWorkspace();
  return (
    <>
      {(["campaign", "session"] as const).map((field) => (
        <Input
          key={field + ":" + tag[field]}
          aria-label={field + " for " + item.title}
          placeholder={field === "campaign" ? "Campaign" : "Session"}
          list={field === "campaign" ? "profile-names" : undefined}
          maxLength={180}
          defaultValue={tag[field] || ""}
          className="w-32 min-w-0 flex-1 sm:flex-none"
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value === (tag[field] || "")) return;
            const c = desk.profiles.find((x) => x.name === value);
            update(
              field === "campaign"
                ? {
                    campaign: value,
                    profile: c?.id,
                    session: tag.session || c?.session,
                  }
                : { session: value },
            );
          }}
        />
      ))}
    </>
  );
}
export function GmPreview({ id, close }: { id: string; close: () => void }) {
  const { owner } = useWorkspace();
  const [player, toggle] = useState(false);
  const [image, expand] = useState("");
  const [busy, wait] = useState(false);
  const [status, tell] = useState("");
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ["studio-preview", owner, id],
    queryFn: () => ownerRead(id, owner),
    networkMode: "always",
    staleTime: 0,
    gcTime: 0,
  });
  async function publish(item: Artifact) {
    if (busy || !data || !navigator.onLine) return;
    wait(true);
    tell("Saving reveal…");
    try {
      const res = await apiRequest(
        "PUT",
        library + "/" + encodeURIComponent(id),
        {
          ...buildWritePayload(item, item.version === 0 ? "legacy" : "v1"),
          expectedAt: data.updatedAt ?? data.createdAt,
        },
        gmHeaders(owner),
      );
      const saved: Artifact = await res.json();
      await cacheHandout(owner, saved).catch(problem);
      await invalidate(owner);
      tell("Reveal saved. Players with access will see the update shortly.");
    } catch {
      tell(
        "Could not save the reveal. Check the latest handout before trying again.",
      );
    } finally {
      await refetch();
      wait(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-auto">
        <DialogTitle>GM preview</DialogTitle>
        <DialogDescription>
          Switch to the player copy to check your redactions. Viewing this
          preview does not change who has access.
        </DialogDescription>
        {error ? (
          <p role="alert">Preview unavailable. Refresh your library.</p>
        ) : data ? (
          <>
            <div className="flex gap-3 items-center flex-wrap justify-between">
              <label className="text-sm flex gap-2 items-center">
                <input
                  type="checkbox"
                  checked={player}
                  onChange={(e) => {
                    toggle(e.target.checked);
                    expand("");
                  }}
                />
                Player copy
              </label>
              <a href={edit(data)} className="underline text-primary">
                Edit handout
              </a>
            </div>
            {status && (
              <p role="status" className="text-sm">
                {status}
              </p>
            )}
            {!player && !image && (
              <Reveals
                item={data}
                apply={publish}
                live
                busy={busy || isFetching || !navigator.onLine}
              />
            )}
            {image ? (
              <button onClick={() => expand("")}>
                Close image
                <img
                  className="max-w-full"
                  src={image}
                  alt="Expanded handout"
                />
              </button>
            ) : (
              <HandoutReader
                item={player ? publicHandout(data) : data}
                expand={expand}
              />
            )}
          </>
        ) : (
          <p role="status">Opening preview…</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
export default function CampaignDesk({ owner }: { owner: string }) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="mb-4 border-y py-4"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="font-semibold cursor-pointer">
        Campaigns, search &amp; run session
      </summary>
      {open && owner && <SessionConsole />}
    </details>
  );
}
export function SessionConsole({ live = false }: { live?: boolean }) {
  const {
    desk,
    owner,
    stages,
    campaign,
    loading,
    error: deskError,
    reload,
  } = useWorkspace();
  const { data: all = [], isFetching, isError, refetch } = useLibrary();
  const [star, favorites] = useState(false),
    [search, find] = useState(""),
    [folder, filter] = useState("");
  const [preview, show] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  const [group, setGroup] = useState(""),
    [heading, setHeading] = useState(""),
    [scope, toggle] = useState(live);
  const [legacy, offer] = useState<Record<string, LocalTag>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const docs = all.filter((a) => a.template !== "session-index");
  const boards = all.filter((a) => a.template === "session-index");
  const board =
    boards.find((b) => b.id === (campaign ? campaign.archive : desk.board))
      ?.id || "";
  const archive = useQuery({
    queryKey: ["studio-board", owner, board],
    enabled: !!board,
    queryFn: () => ownerRead(board, owner),
    staleTime: 0,
    refetchInterval: live ? 8000 : false,
  });
  const sheet = archiveSheet(archive.data);
  const released =
    sheet?.blocks.filter((b): b is Brief => b.type === "brief") || [];
  const visibleDocs = docs.filter(
    (x) => !scope || !campaign || desk.tags[x.id]?.profile === campaign.id,
  );
  const items = visibleDocs.map((x) => ({ ...x, t: desk.tags[x.id] || {} }));
  const positions = new Map(desk.order.map((id, i) => [id, i]));
  const queue = items
    .filter((x) => stages[x.id] > 0)
    .sort(
      (a, b) =>
        (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) ||
        stages[a.id] - stages[b.id],
    );
  const gmOnly = items.filter((x) => stages[x.id] === 0);
  const folders = Array.from(
    new Set(items.map((x) => tagName(x.t)).filter(Boolean)),
  );
  const matches = items.filter(
    ({ title, t }) =>
      (!star || t.starred) &&
      (!folder || tagName(t) === folder) &&
      [title, t.campaign, t.session]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const url = location.origin + "/#/s/" + board;
  const ready = !!board && stages[board] == null;
  const disabled = busy || loading || !!deskError || !navigator.onLine;
  const ids = all.map((x) => x.id).join(",");
  useEffect(() => {
    if (!ids || loading) return;
    let active = true;
    const list = ids.split(",");
    getMany<LocalTag>(list.map((id) => "desk:" + id))
      .then((values) => {
        if (active)
          offer(
            Object.fromEntries(
              list.flatMap((id, i) =>
                values[i] && !desk.tags[id] ? [[id, values[i]]] : [],
              ),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ids, loading, desk.tags]);
  useEffect(() => {
    setGroup("");
    setHeading("");
    filter("");
  }, [campaign?.id, board]);
  async function act(fn: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(errorText(e));
    } finally {
      wait(false);
    }
  }
  const update = (id: string, patch: Tag) =>
    modifyDesk(
      (d) => ({ ...d, tags: { ...d.tags, [id]: { ...d.tags[id], ...patch } } }),
      owner,
    ).catch(problem);
  const command = async (cmd: StudioCommand) => {
    await studio(cmd, owner);
    if (
      board &&
      (cmd.action === "release" ||
        cmd.action === "cue" ||
        cmd.action === "stage")
    )
      await archive.refetch();
    if (cmd.action !== "cue") await reload();
  };
  const stage = (id: string, mode: "queue" | "private" | "public") =>
    act(async () => {
      await command({ action: "stage", id, mode });
      if (desk.order.includes(id))
        await modifyDesk((d) => ({
          ...d,
          order: d.order.filter((i) => i !== id),
        }));
    });
  const reveal = (id: string) =>
    act(async () => {
      await command({
        action: "release",
        id,
        board,
        group: group.trim(),
        heading: heading.trim(),
      });
      setHeading("");
      if (desk.order.includes(id))
        await modifyDesk((d) => ({
          ...d,
          order: d.order.filter((i) => i !== id),
        }));
    });
  const selectBoard = (id: string, created = false) =>
    modifyDesk(
      (d: Desk) =>
        campaign
          ? {
              ...d,
              profiles: d.profiles.map((p) =>
                p.id === campaign.id ? { ...p, archive: id || undefined } : p,
              ),
              tags: created
                ? {
                    ...d.tags,
                    [id]: { campaign: campaign.name, profile: campaign.id },
                  }
                : d.tags,
            }
          : { ...d, board: id },
      owner,
    );
  const create = () =>
    act(async () => {
      const item = sheetArtifactFromTemplate(getTemplate("blank"));
      item.template = "session-index";
      item.blocks = [];
      item.title = "Session " + new Date().toLocaleString();
      item.branding.outlet = "Session archive";
      item.branding.tagline = "";
      item.settings.hideStatus = true;
      const saved: Artifact = await (
        await apiRequest("POST", library, {
          ...buildWritePayload(item, "v1"),
          ownerKey: owner,
        })
      ).json();
      await selectBoard(saved.id, true);
      await invalidate(owner);
    });
  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= queue.length) return;
    const order = arrayMove(
      queue.map((q) => q.id),
      from,
      to,
    );
    act(() =>
      modifyDesk(
        (d) => ({
          ...d,
          order: [
            ...order,
            ...d.order.filter((x) => !order.includes(x) && stages[x] > 0),
          ],
        }),
        owner,
      ),
    );
  }
  const previewButton = (x: Summary) => (
    <Button
      size="sm"
      variant="ghost"
      aria-label={"Preview " + x.title}
      onClick={() => show(x.id)}
    >
      <Eye size={16} className="mr-1" />
      Preview
    </Button>
  );
  return (
    <div className="text-sm space-y-5 mt-4">
      {!live && (
        <div className="flex gap-3 flex-wrap items-center justify-between">
          <p className="text-muted-foreground">
            Queuing blocks the direct link. Removing a clue from the queue keeps
            it GM only.
          </p>
          <Button asChild variant="outline">
            <Link href="/session">Run session</Link>
          </Button>
        </div>
      )}
      {(error || deskError || isError || !navigator.onLine) && (
        <p role="alert" className="text-destructive">
          {error ||
            (!navigator.onLine
              ? "Reconnect to control a live session."
              : "Session data unavailable.")}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              warn("");
              reload();
              refetch();
            }}
          >
            Refresh
          </Button>
        </p>
      )}
      {Object.keys(legacy).length > 0 && (
        <div className="border p-3 space-y-2">
          <p>
            This device has older folders or favorites. Copy them to this key?
            Old queued links will become private until revealed.
          </p>
          <Button
            size="sm"
            disabled={disabled}
            onClick={() =>
              act(async () => {
                const ordered = Object.entries(legacy)
                  .filter(([, t]) => t.queued)
                  .sort((a, b) => a[1].queued! - b[1].queued!);
                for (const [id] of ordered)
                  await studio({ action: "stage", id, mode: "queue" }, owner);
                await modifyDesk(
                  (d) => ({
                    ...d,
                    tags: {
                      ...Object.fromEntries(
                        Object.entries(legacy).map(([id, { queued, ...t }]) => [
                          id,
                          t,
                        ]),
                      ),
                      ...d.tags,
                    },
                  }),
                  owner,
                );
                await reload();
                offer({});
              })
            }
          >
            Import device organizer
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        <select
          className={selector}
          aria-label="Session archive"
          value={board}
          disabled={disabled}
          onChange={(e) => {
            const value = e.target.value;
            act(() => selectBoard(value));
          }}
        >
          <option value="">Select session archive</option>
          {boards.map((b) => (
            <option value={b.id} key={b.id}>
              {b.title}
            </option>
          ))}
        </select>
        <Button variant="outline" onClick={create} disabled={disabled}>
          New session link
        </Button>
        {campaign && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={scope}
              onChange={(e) => toggle(e.target.checked)}
            />
            Only {campaign.name}
          </label>
        )}
      </div>
      {board && !ready && (
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => {
            if (
              confirm(
                "Reopen this restored archive to anyone with its link? Individual handouts will keep their own access settings.",
              )
            )
              stage(board, "public");
          }}
        >
          Reopen private archive
        </Button>
      )}
      {ready && (
        <div className="border-y py-4 grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="font-semibold mb-1">Player link</p>
            <a
              className="underline break-all text-primary"
              target="_blank"
              rel="noreferrer"
              href={url}
            >
              {url}
            </a>
            <ShareCode url={url} />
          </div>
          <div className="flex items-start flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  count("copy", "workspace");
                } catch {
                  problem(new Error("Select the player link and copy it manually."));
                }
              }}
            >
              Copy player link
            </Button>
            <Button asChild variant="outline">
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={"#/present/" + board}
              >
                <MonitorPlay size={16} className="mr-1" />
                Present
              </a>
            </Button>
            <Button
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                act(() => command({ action: "cue", board, id: null }))
              }
            >
              Idle screen
            </Button>
          </div>
          <label className="w-full">
            Public section for new reveals (optional)
            <Input
              value={group}
              maxLength={180}
              className="mt-1"
              placeholder="Session 7 · The missing convoy"
              onChange={(e) => setGroup(e.target.value)}
            />
          </label>
          <label className="w-full">
            Public title for the next reveal (optional)
            <Input
              value={heading}
              maxLength={180}
              className="mt-1"
              placeholder="Otherwise numbered automatically"
              onChange={(e) => setHeading(e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0 space-y-3">
          <div className="flex gap-3 flex-wrap items-center justify-between">
            <h2 className="text-lg font-semibold">
              Reveal queue ({queue.length})
            </h2>
            <Button
              disabled={disabled || !ready || !queue.length}
              onClick={() => reveal(queue[0].id)}
            >
              Reveal next
            </Button>
          </div>
          {queue.length === 0 && (
            <p className="text-muted-foreground">
              Queue a handout from the library. Its player link stays closed
              until you reveal it.
            </p>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(e) => {
              if (e.over)
                move(
                  queue.findIndex((q) => q.id === e.active.id),
                  queue.findIndex((q) => q.id === e.over?.id),
                );
            }}
          >
            <SortableContext
              items={queue.map((q) => q.id)}
              strategy={verticalListSortingStrategy}
            >
              <ol>
                {queue.map((x, i) => (
                  <DragRow key={x.id} id={x.id} title={x.title}>
                    <span className="min-w-24 flex-1 break-words">
                      {i + 1}. {x.title}
                    </span>
                    <div className="flex gap-1 flex-wrap items-center">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={"Move " + x.title + " up"}
                        disabled={disabled || !i}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp size={16} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={"Move " + x.title + " down"}
                        disabled={disabled || i === queue.length - 1}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown size={16} />
                      </Button>
                      {previewButton(x)}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={disabled}
                        onClick={() => stage(x.id, "private")}
                      >
                        Remove
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!ready || disabled}
                        onClick={() => reveal(x.id)}
                      >
                        Reveal
                      </Button>
                    </div>
                  </DragRow>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          {gmOnly.length > 0 && (
            <>
              <h2 className="text-lg font-semibold pt-2">GM only</h2>
              {gmOnly.map((x) => (
                <div
                  key={x.id}
                  className="flex gap-2 flex-wrap items-center border-t py-2"
                >
                  <span className="flex-1 min-w-28 break-words">{x.title}</span>
                  {previewButton(x)}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => stage(x.id, "queue")}
                  >
                    Add to queue
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!ready || disabled}
                    onClick={() => reveal(x.id)}
                  >
                    Reveal
                  </Button>
                </div>
              ))}
            </>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold mb-3">Revealed</h2>
          {archive.isError ? (
            <p role="alert">Archive unavailable. Refresh before revealing.</p>
          ) : released.length === 0 ? (
            <p className="text-muted-foreground">
              {board
                ? "No handouts released to this archive yet."
                : "Create one player link for the session or keep using an existing archive."}
            </p>
          ) : (
            released
              .slice()
              .reverse()
              .map((b) => {
                const x = docs.find((d) => d.id === b.text);
                return (
                  <div
                    className="border-t py-3 flex flex-wrap items-center gap-2"
                    key={b.id}
                  >
                    <div className="min-w-32 flex-1">
                      <p className="font-semibold break-words">
                        {x?.title || b.heading}
                      </p>
                      <p className="text-muted-foreground">
                        {b.group && b.group + " · "}
                        {b.releasedAt
                          ? new Date(b.releasedAt).toLocaleString()
                          : "Earlier release"}
                      </p>
                    </div>
                    {x &&
                      stages[x.id] == null &&
                      !b.visibility &&
                      previewButton(x)}
                    {x && stages[x.id] == null && !b.visibility ? (
                      <Button
                        disabled={disabled || !ready}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          act(() => command({ action: "cue", board, id: x.id }))
                        }
                      >
                        {sheet?.settings.onStage === x.id
                          ? "On screen"
                          : "Show on screen"}
                      </Button>
                    ) : (
                      <span>Unavailable</span>
                    )}
                  </div>
                );
              })
          )}
        </div>
      </div>
      <section className="border-t pt-4 space-y-3">
        <h2 className="font-semibold text-lg">Prepare handouts</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="flex-1 min-w-48"
            aria-label="Search all handouts"
            placeholder="Search titles, campaigns and sessions"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select
            className={selector}
            aria-label="Campaign folder"
            value={folder}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All folders</option>
            {folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <Button
            size="sm"
            variant={star ? "default" : "outline"}
            aria-pressed={star}
            onClick={() => favorites(!star)}
          >
            Favorites
          </Button>
        </div>
        <datalist id="profile-names">
          {desk.profiles.map((p) => (
            <option value={p.name} key={p.id} />
          ))}
        </datalist>
        <p role="status" className="text-muted-foreground">
          {isFetching
            ? "Loading titles…"
            : matches.length + " matching handouts"}
        </p>
        <div className={live ? "" : "max-h-96 overflow-auto"}>
          {matches.map((x) => (
            <div
              className="flex flex-wrap gap-2 py-2 items-center border-t"
              key={x.id}
            >
              <a
                href={edit(x)}
                className="w-full lg:flex-1 min-w-24 truncate text-primary underline"
              >
                {x.title}
              </a>
              <TagEditor
                item={x}
                tag={x.t}
                update={(patch) => {
                  filter("");
                  update(x.id, patch);
                }}
              />
              <div className="flex flex-wrap gap-1 items-center">
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={!!x.t.starred}
                  onClick={() => update(x.id, { starred: !x.t.starred })}
                >
                  {x.t.starred ? "Unstar" : "Star"}
                </Button>
                {stages[x.id] == null && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={disabled}
                      onClick={() => stage(x.id, "private")}
                    >
                      GM only
                    </Button>
                    {previewButton(x)}
                  </>
                )}
                <Button
                  size="sm"
                  disabled={disabled || stages[x.id] > 0}
                  onClick={() => stage(x.id, "queue")}
                >
                  {stages[x.id] > 0 ? "Queued" : "Queue"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
      {preview && (
        <GmPreview key={preview} id={preview} close={() => show("")} />
      )}
    </div>
  );
}
