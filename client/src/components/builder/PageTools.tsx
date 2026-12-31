import type { SheetArtifact } from "@shared/artifact";
import type { Section, Page, PageAction } from "@shared/documentPages";
import { assemble } from "@shared/documentPages";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { effects } from "../DocumentEffect";
import { ChevronLeft, ChevronRight, Plus, Copy, Trash2 } from "lucide-react";

function Thumbnail({
  section,
  active,
  label,
  accent,
  onSelect,
}: {
  section: Section;
  active: boolean;
  label: number;
  accent: string;
  onSelect: () => void;
}) {
  return (
    <button
      className="shrink-0 rounded-sm border p-1 aria-pressed:border-primary aria-pressed:bg-primary/10 hover:bg-muted text-sm"
      onClick={onSelect}
      aria-pressed={active}
      aria-label={"Edit page " + label}
    >
      <div className="bg-white w-16 h-[82px] p-1 overflow-hidden" aria-hidden>
        <div className="mb-1 h-2" style={{ background: accent }} />
        <div style={{ columnCount: section.page.columns, columnGap: 3 }}>
          {section.blocks
            .slice(0, 12)
            .map((b) =>
              b.type === "image" && b.src ? (
                <img
                  className="mb-1 max-h-6 object-cover"
                  key={b.id}
                  alt=""
                  src={b.src}
                />
              ) : (
                <div
                  key={b.id}
                  className="mb-1"
                  style={{
                    height:
                      b.type === "headline"
                        ? 5
                        : b.type === "paragraph"
                          ? 15
                          : 7,
                    opacity: b.visibility ? 0.4 : 1,
                    background:
                      b.type === "headline"
                        ? "#1d2836"
                        : "repeating-linear-gradient(#8591a0 0 1px,transparent 1px 3px)",
                  }}
                />
              ),
            )}
        </div>
      </div>
      {label}
    </button>
  );
}

export default function PageTools({
  sheet,
  parts,
  index,
  pick,
  action,
  apply,
  guides,
  guide,
}: {
  sheet: SheetArtifact;
  parts: Section[];
  index: number;
  pick: (id: string) => void;
  action: (action: PageAction) => void;
  apply: (s: SheetArtifact) => void;
  guides: boolean;
  guide: (v: boolean) => void;
}) {
  const page = parts[index].page;
  const s = sheet.settings;
  const patch = (p: Partial<Page>) =>
    apply(
      assemble(
        sheet,
        parts.map(({ page, blocks }, i) => ({
          blocks,
          page: i === index ? { ...page, ...p } : page,
        })),
      ),
    );
  const settings = (p: Partial<typeof s>, explicit = false) => {
    const base = explicit ? assemble(sheet, parts) : sheet;
    apply({ ...base, settings: { ...base.settings, ...p } });
  };
  return (
    <section className="text-sm border-y py-3 space-y-3">
      <details open={parts.length > 1 || undefined} className="min-w-0">
        <summary className="cursor-pointer font-medium">
          Pages &amp; layout · {index + 1} / {parts.length}
        </summary>
        <div className="flex gap-2 overflow-x-auto py-3">
          {parts.map((section, i) => (
            <Thumbnail
              section={section}
              key={section.page.id}
              active={i === index}
              label={i + 1}
              accent={sheet.branding.accent}
              onSelect={() => pick(section.page.id)}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={parts.length >= 40}
            variant="outline"
            onClick={() => action("add")}
          >
            <Plus size={14} className="mr-1" />
            Add page
          </Button>
          <Button
            size="sm"
            disabled={parts.length >= 40}
            variant="outline"
            onClick={() => action("duplicate")}
          >
            <Copy size={14} className="mr-1" />
            Duplicate page
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Move page earlier"
            disabled={index === 0}
            onClick={() => action("earlier")}
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Move page later"
            disabled={index === parts.length - 1}
            onClick={() => action("later")}
          >
            <ChevronRight size={16} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Delete page"
            disabled={parts.length === 1}
            onClick={() => {
              if (
                confirm(
                  "Delete page " +
                    (index + 1) +
                    " and its blocks? You can undo this.",
                )
              )
                action("delete");
            }}
          >
            <Trash2 size={16} />
          </Button>
        </div>
        <div className="flex flex-wrap gap-4 items-center my-3">
          <label>
            Page columns{" "}
            <select
              aria-label="Page columns"
              className="border p-2 rounded-md bg-card"
              value={page.columns}
              onChange={(e) =>
                patch({ columns: Number(e.target.value) as Page["columns"] })
              }
            >
              {[1, 2, 3].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="flex-1 min-w-32">
            Print margin: {page.margin} px
            <input
              type="range"
              min={0}
              max={96}
              step={4}
              className="block w-full"
              value={page.margin}
              onChange={(e) => patch({ margin: Number(e.target.value) })}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3 mb-3">
          <label>
            <input
              type="checkbox"
              checked={s.repeatHeader !== false}
              onChange={(e) =>
                settings({ repeatHeader: e.target.checked }, true)
              }
            />{" "}
            Repeat header
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!s.pages && s.numberPages !== false}
              onChange={(e) =>
                settings({ numberPages: e.target.checked }, true)
              }
            />{" "}
            Page numbers
          </label>
          <label>
            <input
              type="checkbox"
              checked={guides}
              onChange={(e) => {
                if (!s.pages) patch({});
                guide(e.target.checked);
              }}
            />{" "}
            Show margin guides
          </label>
        </div>
        <label>
          Repeating footer
          <Input
            className="mt-1"
            value={s.footer || ""}
            placeholder="Publication or issue"
            onChange={(e) => settings({ footer: e.target.value }, true)}
          />
        </label>
      </details>
      <details>
        <summary className="cursor-pointer font-medium">
          Document effects
        </summary>
        <div className="mt-3 space-y-3">
          <select
            className="w-full border rounded-md p-2 bg-card"
            aria-label="Document effect"
            value={s.effect || ""}
            onChange={(e) =>
              settings({ effect: e.target.value, effectText: "" })
            }
          >
            <option value="">No effect</option>
            {Object.entries(effects).map(([key, options]) => (
              <optgroup key={key} label={key}>
                {Object.entries(options).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {s.effect && (
            <>
              <label className="block">
                Strength · {s.intensity ?? 45}%
                <input
                  type="range"
                  aria-label="Effect strength"
                  className="block w-full"
                  min={0}
                  max={100}
                  value={s.intensity ?? 45}
                  onChange={(e) =>
                    settings({ intensity: Number(e.target.value) })
                  }
                />
              </label>
              {[
                "stamp",
                "seal",
                "crest",
                "security",
                "error",
                "script",
              ].includes(s.effect) && (
                <Input
                  aria-label="Inscription"
                  placeholder="Custom inscription"
                  maxLength={50}
                  value={s.effectText || ""}
                  onChange={(e) => settings({ effectText: e.target.value })}
                />
              )}
            </>
          )}
          <p className="text-muted-foreground">
            Visual effects apply to the original and print exports. Use evidence
            controls, not a visual overlay, to hide clues.
          </p>
        </div>
      </details>
    </section>
  );
}
