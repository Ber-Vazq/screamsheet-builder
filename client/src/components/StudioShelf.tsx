import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listSnapshots,
  removeSnapshot,
  importBackup,
  resolveFields,
  type Snapshot,
} from "@/lib/studio";
import { startArtifact } from "@/lib/blank";
import { useToast } from "@/hooks/use-toast";
import { variables } from "@shared/studio";
import type { Artifact } from "@shared/artifact";
import {
  invalidate,
  problem,
  putResource,
  resource,
  studio,
  useWorkspace,
} from "@/lib/workspace";
import { detached } from "@/lib/studio";

export default function StudioShelf() {
  const [templates, set] = useState<Snapshot[]>([]);
  const [values, fill] = useState<Record<string, string>>({});
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { campaign, resources, owner } = useWorkspace();
  const cloud = resources.filter((t) => t.slot.startsWith("template_"));
  const defaults = variables(campaign);
  const [loaded, show] = useState<{
    owner: string;
    id: string;
    item: Artifact;
  }>();
  useEffect(() => {
    fill({});
    show(undefined);
  }, [owner, campaign?.id]);
  const all = [
    ...cloud.map((t) => ({
      id: t.slot,
      name: t.label,
      savedAt: 0,
      item:
        loaded?.owner === owner && loaded.id === t.slot
          ? loaded.item
          : undefined,
    })),
    ...templates,
  ];
  useEffect(() => {
    listSnapshots()
      .then(set)
      .catch(() =>
        toast({
          title: "Device templates unavailable",
          description: "Check browser storage permissions.",
        }),
      );
  }, []);
  return (
    <details className="mb-8 border-y py-4" open={all.length > 0 || undefined}>
      <summary className="cursor-pointer font-semibold">
        My templates &amp; editable backups ({all.length})
      </summary>
      <p className="text-sm my-3 text-muted-foreground">
        Open a copy to keep the original untouched.{" "}
        {owner
          ? "Library templates sync with this key. Device copies stay here until you copy them."
          : "Device templates stay in this browser."}
      </p>
      {all.map((t) => {
        const fields = Array.from(
          new Set(
            Array.from(
              JSON.stringify(t.item ?? {}).matchAll(/\{\{([\w.]+)\}\}/g),
              (m) => m[1],
            ),
          ),
        );
        return (
          <div
            key={t.id}
            className="border-b py-3 flex items-center gap-2 flex-wrap"
          >
            <div className="flex-1 min-w-32">
              <p className="break-words">{t.name}</p>
              <small>
                {t.savedAt
                  ? "Device · " + new Date(t.savedAt).toLocaleString()
                  : "GM library"}
              </small>
            </div>
            {fields.map((k) => (
              <label key={k} className="text-sm">
                {k}
                <Input
                  value={values[k] ?? defaults[k] ?? ""}
                  onChange={(e) => fill({ ...values, [k]: e.target.value })}
                />
              </label>
            ))}
            <Button
              size="sm"
              onClick={async () => {
                try {
                  const item = t.item || (await resource<Artifact>(t.id));
                  if (!t.item && /\{\{[\w.]+\}\}/.test(JSON.stringify(item))) {
                    show({ item, id: t.id, owner });
                    return;
                  }
                  navigate(
                    startArtifact(
                      resolveFields(item, { ...defaults, ...values }),
                    ),
                  );
                } catch (e) {
                  problem(e);
                }
              }}
            >
              {fields.length && t.item ? "Open filled copy" : "Use copy"}
            </Button>
            {!!t.savedAt && owner && (
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await putResource(t.name, detached(t.item!));
                    toast({ title: "Copied to your GM library" });
                  } catch (e) {
                    problem(e);
                  }
                }}
              >
                Copy to library
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (
                  !confirm(
                    "Remove this " +
                      (t.savedAt ? "device" : "library") +
                      " template?",
                  )
                )
                  return;
                try {
                  if (!t.savedAt) {
                    await studio({ action: "remove", slot: t.id });
                    await invalidate();
                    return;
                  }
                  await removeSnapshot(t.id);
                  set((v) => v.filter((x) => x.id !== t.id));
                } catch (e) {
                  problem(e);
                }
              }}
            >
              Remove
            </Button>
          </div>
        );
      })}
      <label className="mt-4 block text-sm">
        Import a trusted handout backup
        <input
          className="block max-w-full mt-2"
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const a = await importBackup(file);
              if (confirm("Open “" + a.title + "” as a new draft?"))
                navigate(startArtifact(a));
            } catch {
              toast({
                title: "Could not import backup",
                description: "Choose a valid handout JSON file under 12 MB.",
                variant: "destructive",
              });
            }
          }}
        />
      </label>
      <p className="text-sm mt-3 text-muted-foreground">
        Use placeholders like {"{{city}}"} in template text. Fill them in here
        before opening a copy.
      </p>
    </details>
  );
}
