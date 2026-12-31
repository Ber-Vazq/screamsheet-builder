import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMany, set } from "idb-keyval";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import ShareCode from "./ShareCode";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { LibraryPage, Summary } from "@shared/library";
import type { SheetArtifact } from "@shared/artifact";
import { buildWritePayload } from "@shared/writeMetadata";
import { sheetArtifactFromTemplate, getTemplate } from "@/lib/templates";

type Tag = {
  campaign?: string;
  session?: string;
  starred?: boolean;
  queued?: number;
};
const slot = (id: string) => "desk:" + id;
const api = "/api/screamsheets";
export default function CampaignDesk({ owner }: { owner: string }) {
  const [open, toggle] = useState(false);
  const [search, find] = useState("");
  const [star, favorites] = useState(false);
  const [folder, filter] = useState("");
  const [board, select] = useState("");
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [tags, edit] = useState<Record<string, Tag>>({});
  const {
    data = [],
    isFetching,
    isError,
  } = useQuery({
    queryKey: [api, "organizer", owner],
    enabled: open,
    queryFn: async ({ signal }) => {
      const all: Summary[] = [];
      for (let page = 0; !signal.aborted; page++) {
        const params = new URLSearchParams({
          summary: "1",
          owner,
          page: String(page),
        });
        const result: LibraryPage = await (
          await apiRequest("GET", api + "?" + params)
        ).json();
        all.push(...result.items);
        if (!result.more) break;
      }
      const stored = await getMany<Tag>(all.map((a) => slot(a.id))).catch(
        () => [],
      );
      return Array.from(
        new Map(
          all.map((a, i) => [a.id, { ...a, tag: stored[i] || ({} as Tag) }]),
        ).values(),
      );
    },
  });
  const items = data
    .filter((a) => a.template !== "session-index")
    .map((a) => ({ ...a, t: tags[a.id] || a.tag }));
  const boards = data.filter((a) => a.template === "session-index");
  const queue = items
    .filter((a) => a.t.queued)
    .sort((a, b) => a.t.queued! - b.t.queued!);
  const folders = Array.from(
    new Set(
      items
        .map((a) => [a.t.campaign, a.t.session].filter(Boolean).join(" / "))
        .filter(Boolean),
    ),
  );
  const visible = items.filter(
    ({ title, t }) =>
      (!star || t.starred) &&
      (!folder ||
        [t.campaign, t.session].filter(Boolean).join(" / ") === folder) &&
      [title, t.campaign, t.session]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  function update(id: string, t: Tag) {
    edit((old) => ({ ...old, [id]: t }));
    set(slot(id), t).catch(() =>
      warn("Changes are temporary. Device storage is unavailable."),
    );
  }
  async function publish(next?: Summary) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      let a: SheetArtifact;
      if (next) {
        if (!board || !boards.some((b) => b.id === board)) throw Error();
        a = await (await apiRequest("GET", api + "/" + board)).json();
        if (a.template !== "session-index" || a.type !== "sheet") throw Error();
        if (!a.blocks.some((b) => b.type === "brief" && b.text === next.id))
          a.blocks.push({
            type: "brief",
            id: next.id,
            heading: "Handout " + (a.blocks.length + 1),
            text: next.id,
          });
      } else {
        a = sheetArtifactFromTemplate(getTemplate("blank"));
        a.template = "session-index";
        a.blocks = [];
        a.title = "Session " + new Date().toLocaleString();
        a.branding.outlet = "Session archive";
        a.branding.tagline = "";
        a.settings.hideStatus = true;
      }
      const body = { ...buildWritePayload(a, "v1"), ownerKey: owner };
      const saved = await (
        await apiRequest(
          next ? "PUT" : "POST",
          next
            ? api + "/" + board + "?owner=" + encodeURIComponent(owner)
            : api,
          body,
        )
      ).json();
      if (next) {
        const item = queue.find((x) => x.id === next.id)!;
        update(next.id, { ...item.t, queued: undefined });
      } else select(saved.id);
      await queryClient.invalidateQueries({ queryKey: [api] });
    } catch {
      warn(
        "Could not confirm the session update. Check the player link before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  const url = location.origin + "/#/s/" + board;
  return (
    <details
      className="mb-5 border-y py-3"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="font-semibold cursor-pointer">
        Campaigns, search &amp; run session
      </summary>
      {open && (
        <div className="space-y-3 py-3 text-sm">
          <p>
            Folders, favorites and the queue stay on this device. The shared
            archive lists only revealed links. Existing direct links still work.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Session archive"
              className="bg-card border p-2 max-w-full"
              value={board}
              onChange={(e) => select(e.target.value)}
              disabled={busy}
            >
              <option value="">Select session archive</option>
              {boards.map((b) => (
                <option value={b.id} key={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            <Button size="sm" disabled={busy} onClick={() => publish()}>
              New session link
            </Button>
          </div>
          {board && (
            <>
              <a
                className="underline break-all"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                {url}
              </a>
              <ShareCode url={url} />
            </>
          )}
          {queue.length > 0 && (
            <div className="border p-3 space-y-2">
              <p>Reveal queue ({queue.length})</p>
              {queue.map(({ id, title, t }, i) => (
                <div className="flex gap-2 items-center" key={id}>
                  <span className="truncate flex-1">
                    {i + 1}. {title}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => update(id, { ...t, queued: undefined })}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                disabled={!board || busy}
                onClick={() => publish(queue[0])}
              >
                Reveal next
              </Button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <Input
            placeholder="Search all titles, campaigns and sessions"
            aria-label="Search all handouts"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <div className="flex gap-2 flex-wrap">
            <select
              className="bg-card border p-2 max-w-full"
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
          <p role="status">
            {isFetching
              ? "Loading titles…"
              : isError
                ? "Could not load titles."
                : visible.length + " matching handouts"}
          </p>
          <div className="max-h-96 overflow-auto">
            {visible.map(({ id, title, t }) => (
              <div
                key={id}
                className="border-t py-2 flex items-center gap-2 flex-wrap"
              >
                <a
                  href={"#/s/" + id}
                  className="underline truncate w-full sm:flex-1"
                >
                  {title}
                </a>
                {(["campaign", "session"] as const).map((k) => (
                  <Input
                    key={k}
                    className="w-32"
                    aria-label={k + " for " + title}
                    placeholder={k}
                    value={t[k] || ""}
                    onChange={(e) => {
                      filter("");
                      update(id, { ...t, [k]: e.target.value });
                    }}
                  />
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={!!t.starred}
                  onClick={() => update(id, { ...t, starred: !t.starred })}
                >
                  {t.starred ? "Unstar" : "Star"}
                </Button>
                <Button
                  size="sm"
                  disabled={!!t.queued || busy}
                  onClick={() => update(id, { ...t, queued: Date.now() })}
                >
                  {t.queued ? "Queued" : "Queue"}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </details>
  );
}
