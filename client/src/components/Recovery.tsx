import { useState, useEffect } from "react";
import type { Artifact } from "@shared/artifact";
import { buildWritePayload } from "@shared/writeMetadata";
import {
  useWorkspace,
  studio,
  library,
  invalidate,
  cacheHandout,
  ownerRead,
  preparePack,
  isPacked,
  clearPack,
  discardPending,
  outbox,
  syncOutbox,
  errorText,
  type Pending,
  assignProfile,
} from "@/lib/workspace";
import { apiRequest } from "@/lib/queryClient";
import { importCampaign, exportCampaign } from "@/lib/campaignBackup";
import { downloadBackup } from "@/lib/studio";
import { Button } from "./ui/button";

export default function Recovery() {
  const { owner, campaign, trash } = useWorkspace();
  const [include, set] = useState(false),
    [ready, mark] = useState(false),
    [busy, wait] = useState(false),
    [online, track] = useState(navigator.onLine);
  const [items, show] = useState<Pending[]>([]),
    [message, report] = useState(""),
    [error, warn] = useState("");
  async function read() {
    track(navigator.onLine);
    const packed = await isPacked(owner);
    mark(packed);
    show(packed ? (await outbox(owner)).filter(Boolean) : []);
  }
  useEffect(() => {
    const check = () => {
      read().catch(() => warn("Offline files unavailable."));
    };
    check();
    const events = ["online", "offline", "outbox-changed"];
    events.forEach((n) => window.addEventListener(n, check));
    return () => events.forEach((n) => window.removeEventListener(n, check));
  }, [owner]);
  async function run(fn: () => Promise<string>) {
    if (busy) return;
    wait(true);
    warn("");
    report("");
    try {
      report(await fn());
      await read();
    } catch (e) {
      report("");
      warn(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <details className="text-sm mb-5 border-b pb-4 group/recovery">
      <summary className="font-semibold cursor-pointer">
        Backups &amp; recovery · Trash ({trash.length})
        {!online
          ? " · Offline"
          : items.length
            ? " · " + items.length + " pending"
            : ""}
      </summary>
      <div className="mt-4 grid lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <h3 className="font-semibold">Campaign backups</h3>
          <p className="text-muted-foreground">
            Includes the selected profile, private directory, portraits,
            handouts and archives. Keep the JSON private. Imported handouts get
            new links and stay GM only until shared.
          </p>
          {campaign && (
            <>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={include}
                  onChange={(e) => set(e.target.checked)}
                />
                Include all library templates and images
              </label>
              <Button
                variant="outline"
                disabled={busy || !online}
                onClick={() =>
                  run(async () => {
                    await exportCampaign(owner, campaign.id, include, report);
                    return "Campaign backup downloaded.";
                  })
                }
              >
                Export campaign
              </Button>
            </>
          )}
          {!campaign && <p>Select a campaign to export its files.</p>}
          <label className="block">
            Import a campaign backup
            <input
              type="file"
              className="block w-full mt-1"
              accept=".json,application/json"
              disabled={!online || busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  run(async () =>
                    (await importCampaign(file, owner, report))
                      ? "Campaign imported with new private links."
                      : "",
                  );
              }}
            />
          </label>
        </section>
        <section className="space-y-3">
          <h3 className="font-semibold">Offline files</h3>
          <p className="text-muted-foreground">
            On a trusted device, save the editor and this library for offline
            handout editing. Copies are not encrypted. Remote images, organizer
            changes and live sessions need a connection.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!online || busy}
              onClick={() =>
                run(async () => {
                  await preparePack(owner, report);
                  return "Ready for offline editing. Refresh after adding files on another device.";
                })
              }
            >
              {ready ? "Refresh offline files" : "Prepare offline access"}
            </Button>
            {ready && (
              <Button
                variant="ghost"
                disabled={busy || !!items.length}
                onClick={() =>
                  run(async () => {
                    if (
                      !confirm(
                        "Remove this library’s offline copies from this device?",
                      )
                    )
                      return "";
                    await clearPack(owner);
                    return "Offline copies removed.";
                  })
                }
              >
                Remove offline files
              </Button>
            )}
          </div>
          {!!items.length && (
            <>
              <p>
                Pending edits sync automatically. If the server changed, keep
                both versions with a private copy.
              </p>
              <Button
                size="sm"
                disabled={busy || !online}
                onClick={() =>
                  run(async () => {
                    await syncOutbox(owner);
                    return "Sync finished. Check for any remaining edits.";
                  })
                }
              >
                Retry sync
              </Button>
              {items.map((p) => (
                <div key={p.item.id} className="border-t pt-2">
                  <p className="font-medium truncate">{p.item.title}</p>
                  <Button
                    disabled={busy}
                    size="sm"
                    variant="ghost"
                    onClick={() => downloadBackup(p.item)}
                  >
                    Download edit
                  </Button>
                  <Button
                    disabled={busy || !online}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      run(async () => {
                        const saved: Artifact = await (
                          await apiRequest("POST", library, {
                            ...buildWritePayload(p.item, "v1"),
                            ownerKey: owner,
                            held: true,
                            title: p.item.title + " (offline copy)",
                          })
                        ).json();
                        await cacheHandout(owner, saved);
                        await discardPending(owner, p.item.id);
                        await assignProfile(owner, saved.id, p.profile);
                        await invalidate(owner);
                        return "Kept both versions. The new copy is GM only.";
                      })
                    }
                  >
                    Keep both
                  </Button>
                  <Button
                    disabled={busy || !online}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      run(async () => {
                        if (
                          !confirm(
                            "Discard only this offline edit? The server version will not change.",
                          )
                        )
                          return "";
                        await discardPending(owner, p.item.id);
                        await invalidate(owner);
                        return "Offline edit discarded.";
                      })
                    }
                  >
                    Discard edit
                  </Button>
                </div>
              ))}
            </>
          )}
        </section>
      </div>
      {error && (
        <p className="my-3 text-destructive" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="my-3 text-primary" role="status">
          {message}
        </p>
      )}
      {trash.length > 0 && (
        <section className="mt-4 border-t pt-3 space-y-2">
          <h3 className="font-semibold">Trash</h3>
          <p className="text-muted-foreground">
            Restored handouts stay private. Change access to reopen a player
            link.
          </p>
          {trash.map(({ id, title, stamp }) => (
            <div key={id} className="flex flex-wrap items-center gap-2">
              <p className="flex-1 min-w-32 break-words">
                {title} · {new Date(stamp).toLocaleDateString()}
              </p>
              <Button
                disabled={busy || !online}
                size="sm"
                variant="outline"
                onClick={() =>
                  run(async () => {
                    await studio({ action: "recover", id }, owner);
                    await invalidate(owner);
                    if (ready)
                      await cacheHandout(owner, await ownerRead(id, owner));
                    return "Restored to your GM library.";
                  })
                }
              >
                Restore
              </Button>
              <Button
                disabled={busy || !online}
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() =>
                  run(async () => {
                    if (
                      !confirm(
                        "Permanently delete “" +
                          title +
                          "” and all its revisions? This cannot be undone.",
                      )
                    )
                      return "";
                    await studio({ action: "purge", id }, owner);
                    await invalidate(owner);
                    return "Permanently deleted.";
                  })
                }
              >
                Delete forever
              </Button>
            </div>
          ))}
        </section>
      )}
    </details>
  );
}
