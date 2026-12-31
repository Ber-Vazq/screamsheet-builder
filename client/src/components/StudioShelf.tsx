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

export default function StudioShelf() {
  const [templates, set] = useState<Snapshot[]>([]);
  const [values, fill] = useState<Record<string, string>>({});
  const [, navigate] = useLocation();
  const { toast } = useToast();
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
    <details
      className="mb-8 border-y py-4"
      open={templates.length > 0 || undefined}
    >
      <summary className="cursor-pointer font-semibold">
        My templates &amp; editable backups ({templates.length})
      </summary>
      <p className="text-sm my-3 text-muted-foreground">
        Saved on this device, outside your GM library. Open a copy to leave the
        original untouched.
      </p>
      {templates.map((t) => {
        const fields = Array.from(
          new Set(
            Array.from(
              JSON.stringify(t.item).matchAll(/\{\{([\w.]+)\}\}/g),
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
              <small>{new Date(t.savedAt).toLocaleString()}</small>
            </div>
            {fields.map((k) => (
              <label key={k} className="text-sm">
                {k}
                <Input
                  value={values[k] || ""}
                  onChange={(e) => fill({ ...values, [k]: e.target.value })}
                />
              </label>
            ))}
            <Button
              size="sm"
              onClick={() =>
                navigate(startArtifact(resolveFields(t.item, values)))
              }
            >
              Use copy
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (!confirm("Remove this device template?")) return;
                await removeSnapshot(t.id);
                set((v) => v.filter((x) => x.id !== t.id));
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
