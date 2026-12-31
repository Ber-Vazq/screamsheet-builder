import { nanoid } from "nanoid";
import type { Campaign, Contact } from "@shared/studio";
import { variables } from "@shared/studio";
import type { Artifact } from "@shared/artifact";
import { resolveFields } from "./studio";
import { resource } from "./workspace";
import { palette, worlds, type Setup, type World } from "./blank";

export const newCampaign = (): Campaign => ({
  id: nanoid(),
  name: "",
  date: "",
  city: "",
  session: "",
  world: "Custom",
  logo: "",
  accent: palette.Custom,
  outlet: "",
  tagline: "",
  directory: [],
  variables: {},
  columns: 2,
});
export const person = (): Contact => ({
  id: nanoid(),
  alias: "",
  kind: "NPC",
  name: "",
  contact: "",
  faction: "",
  portrait: "",
  notes: "",
  color: "",
});
export function setupDefaults(c: Campaign, s: Setup): Setup {
  const world = worlds.includes(c.world as World)
    ? (c.world as World)
    : "Custom";
  return {
    ...s,
    world,
    accent: c.accent || palette[world],
    name: c.outlet,
    detail: s.format === "Email" || s.format === "Text" ? "" : c.tagline,
    style:
      world === "Cyberpunk"
        ? "corporate"
        : world === "Sci-fi"
          ? "terminal"
          : "webmail",
    platform:
      world === "Cyberpunk" ? "cyber" : world === "Modern" ? "android" : "ios",
  };
}
export function preset(
  item: Artifact,
  c?: Campaign,
  logo?: string,
  columns?: 1 | 2 | 3,
): Artifact {
  if (!c) return item;
  const a = resolveFields(item, variables(c));
  if (a.type === "sheet") {
    if (logo) {
      a.branding.logoSrc = logo;
      a.branding.logoStyle = "custom-image";
    }
    if (columns) a.settings.columns = columns;
    for (const b of a.blocks)
      if (b.type === "byline" && !b.dateline)
        b.dateline = [c.city, c.date].filter(Boolean).join(" · ");
  }
  return a;
}
export async function applyContact(
  a: Artifact,
  p: Contact,
  logo?: string,
): Promise<Artifact> {
  if (a.type === "sheet") {
    const src = p.portrait ? await resource<string>(p.portrait) : logo;
    return {
      ...a,
      branding: {
        ...a.branding,
        outlet: p.name,
        tagline: p.faction,
        accent: p.color || a.branding.accent,
        logoStyle: src ? "custom-image" : "text",
        logoSrc: src,
      },
    };
  }
  if (a.type === "textThread") {
    const contact = a.participants.find((x) => x.id !== a.selfId);
    if (!contact) throw Error("Add a participant first.");
    return {
      ...a,
      headerTitle: p.name,
      participants: a.participants.map((x) =>
        x === contact ? { ...x, name: p.name, color: p.color || x.color } : x,
      ),
    };
  }
  if (!a.messages.length) throw Error("Add a message first.");
  return {
    ...a,
    messages: a.messages.map((x, i) =>
      i === 0 ? { ...x, fromName: p.name, fromAddress: p.contact } : x,
    ),
  };
}
// Asset slots are private; saved handouts contain an independent, portable copy.
export async function readImage(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type))
    throw Error("Use a PNG, JPEG, GIF or WebP image.");
  if (file.size > 15_000_000) throw Error("Choose an image under 15 MB.");
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(Error("Could not read the image."));
    r.readAsDataURL(file);
  });
  if (data.length < 1_000_000) return data;
  const img = new Image();
  img.src = data;
  await img.decode();
  const ratio = Math.min(1, 1440 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(img.width * ratio));
  canvas.height = Math.max(1, Math.floor(img.height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image resizing unavailable.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.82);
}
