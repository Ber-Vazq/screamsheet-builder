import { useMemo, useState } from "react";
import { EyeOff } from "lucide-react";
import type { Artifact } from "@shared/artifact";
import { passages, revealPassage, revealRow } from "@shared/publicHandout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type Visibility = "hidden" | "sealed" | undefined;

export function VisibilitySelect({
  name,
  value,
  update,
}: {
  name: string;
  value: Visibility;
  update: (v: Visibility) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      Players
      <select
        aria-label={name + " visibility"}
        value={value ?? ""}
        className="rounded-md border bg-card min-h-9 text-foreground px-2"
        onChange={(e) => update((e.target.value || undefined) as Visibility)}
      >
        <option value="">Visible</option>
        <option value="sealed">Redacted</option>
        <option value="hidden">GM only</option>
      </select>
    </label>
  );
}

function controls(item: Artifact) {
  const rows = item.type === "sheet" ? item.blocks : item.messages;
  return [
    ...rows.flatMap((row, i) => {
      if (!row.visibility) return [];
      const name =
        "type" in row ? row.type : "subject" in row ? "email" : "message";
      const detail =
        "body" in row
          ? row.body || ("subject" in row ? row.subject : "")
          : "text" in row
            ? row.text
            : "caption" in row
              ? row.caption
              : "author" in row
                ? row.author
                : "";
      return [
        {
          name:
            i +
            1 +
            ". " +
            name +
            " · " +
            (row.visibility === "hidden" ? "GM only" : "Redacted"),
          key: "row:" + row.id,
          detail,
          open: () => revealRow(item, row.id),
        },
      ];
    }),
    ...passages(item).map((p) => ({
      name: "Passage " + (p.index + 1) + " · " + p.field,
      detail: p.text,
      key: "passage:" + p.index,
      open: () => revealPassage(item, p.index),
    })),
  ];
}

type Props = {
  item: Artifact;
  apply: (a: Artifact) => void;
  busy?: boolean;
  live?: boolean;
};
export function Reveals({ item, apply, busy, live }: Props) {
  const clues = useMemo(() => controls(item), [item]);
  if (!clues.length)
    return live ? null : (
      <p className="text-muted-foreground text-sm">
        No hidden content in this handout yet.
      </p>
    );
  return (
    <section className="space-y-3 text-sm" aria-label="Protected content">
      {live && (
        <p>
          Reveal saves this change immediately. The handout keeps its current
          access setting.
        </p>
      )}
      <ul className="divide-y border-y">
        {clues.map((c) => (
          <li key={c.key} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-muted-foreground">{c.name}</div>
              <p className="line-clamp-2 [overflow-wrap:anywhere]">
                {c.detail}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={"Reveal " + c.name}
              onClick={() => {
                if (
                  live &&
                  !confirm(
                    "Save this reveal now? Anyone with access to the handout will see the change.",
                  )
                )
                  return;
                apply(c.open());
              }}
            >
              Reveal
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Redactions({ item, apply }: Props) {
  const [open, set] = useState(false);
  return (
    <Dialog open={open} onOpenChange={set}>
      <Button
        size="sm"
        variant="ghost"
        data-testid="open-redactions"
        onClick={() => set(true)}
      >
        <EyeOff size={16} className="mr-1" />
        Redactions
      </Button>
      <DialogContent className="max-h-[90dvh] overflow-auto">
        <DialogTitle>Redactions</DialogTitle>
        <DialogDescription>
          In a text field, wrap a clue in double brackets, like [[the safe
          code]]. Players see a redaction until you reveal it. Choose GM only on
          a block or message to hide it completely.
        </DialogDescription>
        <p className="text-sm">
          Check the preview for copies in replies, headings and images. Reveals
          follow your usual save settings, including autosave.
        </p>
        <Reveals item={item} apply={apply} />
      </DialogContent>
    </Dialog>
  );
}
