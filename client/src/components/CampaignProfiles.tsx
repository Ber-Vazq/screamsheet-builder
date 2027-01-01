import { useState } from "react";
import { useLocation } from "wouter";
import type { Campaign, Contact } from "@shared/studio";
import { variables } from "@shared/studio";
import { newCampaign, person, readImage } from "@/lib/campaigns";
import {
  modifyDesk,
  putResource,
  problem,
  studio,
  invalidate,
  useAsset,
  useWorkspace,
} from "@/lib/workspace";
import { palette, worlds, type World } from "@/lib/blank";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Plus, Settings2, Trash2 } from "lucide-react";

const fieldStyle = "block mt-1";
const selectStyle = "bg-card border rounded-md h-10 px-2 max-w-full text-sm";
export function AssetPicker({
  value = "",
  onPick,
  label,
  upload = false,
}: {
  value?: string;
  label: string;
  onPick: (slot: string) => void;
  upload?: boolean;
}) {
  const { resources } = useWorkspace();
  const [busy, wait] = useState(false);
  const { data } = useAsset(value);
  const assets = resources.filter((r) => r.slot.startsWith("asset_"));
  return (
    <div className="flex flex-wrap gap-2 items-end">
      {data && <img className="w-11 h-11 object-contain" src={data} alt="" />}
      <label className="min-w-0 flex-1 text-sm">
        {label}
        <select
          className={selectStyle + " w-full block mt-1"}
          value={value}
          onChange={(e) => onPick(e.target.value)}
        >
          <option value="">No image</option>
          {assets.map((r) => (
            <option value={r.slot} key={r.slot}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {upload && (
        <label className="rounded-md border py-2 px-3 cursor-pointer text-sm hover:border-primary focus-within:ring-2">
          {busy ? "Uploading…" : "Add image"}
          <input
            type="file"
            className="sr-only"
            accept="image/png,image/webp,image/jpeg,image/gif"
            disabled={busy}
            aria-label={"Upload " + label}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              wait(true);
              try {
                onPick(
                  await putResource(
                    file.name.slice(0, 180),
                    await readImage(file),
                  ),
                );
              } catch (error) {
                problem(error);
              } finally {
                wait(false);
              }
            }}
          />
        </label>
      )}
    </div>
  );
}
function ProfileForm({
  initial,
  close,
}: {
  initial: Campaign;
  close: () => void;
}) {
  const { desk } = useWorkspace();
  const [c, edit] = useState(initial);
  const [pending, wait] = useState(false);
  const [vars, setVars] = useState(Object.entries(c.variables));
  const [error, warn] = useState("");
  const [entry, setEntry] = useState("");
  const patch = (v: Partial<Campaign>) => edit((x) => ({ ...x, ...v }));
  const field = (
    k: "name" | "city" | "date" | "outlet" | "tagline" | "session",
    label: string,
    hint: string,
  ) => (
    <label>
      {label}
      <Input
        className={fieldStyle}
        maxLength={180}
        required={k === "name"}
        placeholder={hint}
        value={c[k]}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </label>
  );
  const change = (id: string, v: Partial<Contact>) =>
    edit((d) => ({
      ...d,
      directory: d.directory.map((x) => (x.id === id ? { ...x, ...v } : x)),
    }));
  const selected = c.directory.find((x) => x.id === entry);
  async function save() {
    const name = c.name.trim();
    const keys = vars
      .map(([k]) => k)
      .concat(c.directory.map((x) => x.alias).filter(Boolean));
    if (
      !name ||
      desk.profiles.some(
        (p) => p.id !== c.id && p.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return warn("Give this campaign a unique name.");
    if (c.directory.some((x) => !x.name.trim()))
      return warn("Name every directory entry or remove unfinished entries.");
    const builtin = Object.keys(variables(newCampaign()));
    const aliases = keys.concat(
      c.directory
        .filter((x) => x.alias)
        .flatMap((x) =>
          ["name", "contact", "faction"].map((k) => x.alias + "." + k),
        ),
    );
    if (
      keys.some((k) => !/^\w[\w.]*$/.test(k)) ||
      aliases.some((k) => builtin.includes(k) || k === "__proto__") ||
      new Set(aliases).size !== aliases.length
    )
      return warn(
        "Choose unique variable names and aliases with letters, numbers, dots or underscores. Don’t reuse built-in fields.",
      );
    wait(true);
    try {
      await modifyDesk((d) => {
        const old = d.profiles.find((p) => p.id === c.id);
        if (old && JSON.stringify(old) !== JSON.stringify(initial))
          throw Error("This profile changed. Reopen it before saving.");
        const next = { ...c, name, variables: Object.fromEntries(vars) };
        const tags = { ...d.tags };
        for (const [id, t] of Object.entries(tags))
          if (t.profile === c.id || (!t.profile && t.campaign === name))
            tags[id] = { ...t, profile: c.id, campaign: name };
        return {
          ...d,
          active: c.id,
          profiles: old
            ? d.profiles.map((p) => (p.id === next.id ? next : p))
            : [...d.profiles, next],
          tags,
        };
      });
      close();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not save the campaign.");
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-4 text-sm"
    >
      <div className="grid sm:grid-cols-2 gap-3">
        {field("name", "Campaign name", "Broken Promises")}
        <label>
          Setting
          <select
            className={selectStyle + " w-full mt-1"}
            value={c.world}
            onChange={(e) =>
              patch({
                world: e.target.value,
                accent: palette[e.target.value as World],
              })
            }
          >
            {worlds.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
        {field("city", "Location", "Night City")}
        {field("date", "In-world date", "October 14, 2045")}
        {field("session", "Current session", "Session 7")}
        {field("outlet", "Default outlet", "Night City Today")}
        {field("tagline", "Tagline", "City desk")}
        <div className="flex gap-4">
          <label>
            Accent
            <input
              className="block mt-2 w-16 h-8 bg-transparent"
              type="color"
              value={c.accent}
              onChange={(e) => patch({ accent: e.target.value })}
            />
          </label>
          <label>
            News columns
            <select
              className={selectStyle + " block mt-1"}
              value={c.columns ?? 2}
              onChange={(e) =>
                patch({ columns: Number(e.target.value) as 1 | 2 | 3 })
              }
            >
              {[1, 2, 3].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <AssetPicker
        upload
        value={c.logo}
        onPick={(logo) => patch({ logo })}
        label="Publication logo"
      />
      <div className="border-t pt-4 space-y-2">
        <h3 className="font-semibold">People, organizations &amp; brands</h3>
        <div className="flex gap-2 flex-wrap">
          {c.directory.map((p) => (
            <Button
              type="button"
              size="sm"
              variant={entry === p.id ? "secondary" : "outline"}
              key={p.id}
              onClick={() => setEntry(p.id)}
            >
              {p.name || "Unnamed " + p.kind}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const p = person();
              patch({ directory: [...c.directory, p] });
              setEntry(p.id);
            }}
          >
            Add entry
          </Button>
        </div>
        {selected && (
          <div className="bg-muted/40 p-3 rounded-md grid sm:grid-cols-2 gap-3">
            <label>
              Type
              <select
                className={selectStyle + " w-full block mt-1"}
                value={selected.kind}
                onChange={(e) =>
                  change(entry, { kind: e.target.value as Contact["kind"] })
                }
              >
                {["NPC", "Organization", "Brand"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {(["name", "alias", "contact", "faction", "notes"] as const).map(
              (k, i) => (
                <label key={k}>
                  {
                    [
                      "Entry name",
                      "Placeholder alias",
                      "Contact / address",
                      "Affiliation",
                      "Private notes",
                    ][i]
                  }
                  <Input
                    className={fieldStyle}
                    maxLength={k === "notes" ? 2048 : 180}
                    placeholder={
                      [
                        "Marcus Vale",
                        "fixer",
                        "name@example.com",
                        "Guild",
                        "GM only",
                      ][i]
                    }
                    value={selected[k]}
                    onChange={(e) => change(entry, { [k]: e.target.value })}
                  />
                </label>
              ),
            )}
            <AssetPicker
              upload
              value={selected.portrait}
              onPick={(portrait) => change(entry, { portrait })}
              label="Portrait or logo"
            />
            <div className="flex gap-3 items-end">
              <label>
                Color
                <input
                  type="color"
                  className="block mt-1 w-16 h-9 bg-transparent"
                  value={selected.color || c.accent}
                  onChange={(e) => change(entry, { color: e.target.value })}
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  patch({
                    directory: c.directory.filter((p) => p.id !== entry),
                  });
                  setEntry("");
                }}
              >
                Remove entry
              </Button>
            </div>
          </div>
        )}
      </div>
      <section className="space-y-2 pt-4 border-t">
        <h3 className="font-semibold">Reusable fields</h3>
        <p className="text-muted-foreground">
          Use {"{{city}}"}, {"{{campaign.date}}"} or an entry alias like{" "}
          {"{{fixer.name}}"} in templates. Fields expand into a copy, never a
          live reference.
        </p>
        {vars.map(([k, v], i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder="Variable"
              aria-label={"Variable " + (i + 1)}
              value={k}
              maxLength={180}
              onChange={(e) =>
                setVars(vars.map((t, j) => (i === j ? [e.target.value, v] : t)))
              }
            />
            <Input
              placeholder="Value"
              aria-label={"Value " + (i + 1)}
              value={v}
              maxLength={2048}
              onChange={(e) =>
                setVars(vars.map((t, j) => (i === j ? [k, e.target.value] : t)))
              }
            />
            <Button
              type="button"
              variant="ghost"
              aria-label="Remove variable"
              onClick={() => setVars(vars.filter((_, j) => i !== j))}
            >
              <Trash2 size={16} />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setVars([...vars, ["", ""]])}
        >
          Add variable
        </Button>
      </section>
      <div className="sticky bottom-0 bg-background py-3 border-t">
        {error && (
          <p role="alert" className="mb-2 text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2 justify-end">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button disabled={pending} type="submit">
            {pending ? "Saving…" : "Save campaign"}
          </Button>
        </div>
      </div>
    </form>
  );
}
export default function CampaignProfiles() {
  const { desk, campaign, error, resources } = useWorkspace();
  const [editing, open] = useState<Campaign>();
  const [, navigate] = useLocation();
  const [asset, pick] = useState("");
  return (
    <section className="mb-6" aria-label="Campaign profiles">
      <div className="flex items-center gap-2 flex-wrap">
        <select
          className={selectStyle}
          aria-label="Active campaign"
          value={desk.active}
          onChange={(e) => {
            const active = e.target.value;
            modifyDesk((d) => ({ ...d, active })).catch(problem);
          }}
        >
          <option value="">No campaign defaults</option>
          {desk.profiles.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {campaign && (
          <Button size="sm" variant="outline" onClick={() => open(campaign)}>
            <Settings2 size={16} className="mr-2" />
            Edit campaign
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => open(newCampaign())}>
          <Plus size={16} className="mr-1" />
          New campaign
        </Button>
        {campaign && (
          <Button variant="ghost" size="sm" onClick={() => navigate("/new")}>
            Create with defaults
          </Button>
        )}
      </div>
      {campaign && (
        <p className="mt-2 text-sm text-muted-foreground">
          {[
            campaign.world,
            campaign.city,
            campaign.date,
            campaign.session,
            campaign.directory.length + " directory entries",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {error && (
        <p role="alert">
          Campaign sync unavailable. Check your connection and retry before
          editing profiles.
        </p>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer">
          Library images (
          {resources.filter((r) => r.slot.startsWith("asset_")).length})
        </summary>
        <div className="flex flex-wrap items-end gap-2 mt-2 max-w-xl">
          <AssetPicker
            value={asset}
            onPick={pick}
            label="Reusable image"
            upload
          />
          {asset && (
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (
                  desk.profiles.some(
                    (c) =>
                      c.logo === asset ||
                      c.directory.some((p) => p.portrait === asset),
                  )
                )
                  return problem(
                    Error(
                      "Remove this image from your campaign profiles first.",
                    ),
                  );
                if (
                  !confirm(
                    "Remove this reusable image? Existing handouts will keep their copies.",
                  )
                )
                  return;
                try {
                  await studio({ action: "remove", slot: asset });
                  pick("");
                  await invalidate();
                } catch (e) {
                  problem(e);
                }
              }}
            >
              Remove image
            </Button>
          )}
        </div>
      </details>
      <Dialog
        open={!!editing}
        onOpenChange={(v) => {
          if (!v) open(undefined);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-auto pb-0 scroll-pb-20">
          <DialogTitle>Campaign profile</DialogTitle>
          <DialogDescription>
            Defaults for new handouts, private to your GM library. Saving
            selects this campaign.
          </DialogDescription>
          {editing && (
            <ProfileForm initial={editing} close={() => open(undefined)} />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
