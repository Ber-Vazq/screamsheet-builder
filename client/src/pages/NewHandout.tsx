import { useEffect, useRef, useState } from "react";
import { preset, setupDefaults } from "@/lib/campaigns";
import { useWorkspace, useAsset } from "@/lib/workspace";
import { Link, useLocation } from "wouter";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  blankArtifact,
  formats,
  palette,
  startArtifact,
  worlds,
  type Setup,
} from "@/lib/blank";
import {
  Mail,
  MessageSquare,
  Newspaper,
  ScrollText,
  FileText,
  Image,
} from "lucide-react";
import { EMAIL_STYLE_LABELS } from "@/lib/emailTemplates";
import { PLATFORM_LABELS } from "@/lib/textTemplates";

const icons = [Newspaper, ScrollText, FileText, Image, Mail, MessageSquare];
export default function NewHandout() {
  const [, navigate] = useLocation();
  const { campaign, loading } = useWorkspace();
  const [contact, choose] = useState("");
  const [useDefaults, enable] = useState(true);
  const applied = useRef(false);
  const [s, set] = useState<Setup>({
    format: "Newspaper",
    world: "Custom",
    name: "",
    detail: "",
    recipient: "",
    title: "",
    subject: "",
    accent: palette.Custom,
    platform: "ios",
    style: "webmail",
  });
  const email = s.format === "Email",
    text = s.format === "Text";
  const entry = campaign?.directory.find((p) => p.id === contact);
  const image = useAsset(
    useDefaults && !email && !text
      ? entry?.portrait || campaign?.logo
      : undefined,
  );
  useEffect(() => {
    if (!campaign || applied.current) return;
    applied.current = true;
    set((v) => setupDefaults(campaign, v));
  }, [campaign]);
  const prop = preset(
    blankArtifact(s),
    useDefaults ? campaign : undefined,
    image.data,
    s.format === "Newspaper" && useDefaults ? campaign?.columns : undefined,
  );
  function field(
    key: "title" | "name" | "detail" | "recipient" | "subject",
    label: string,
    hint: string,
  ) {
    return (
      <label className="block min-w-0 text-sm font-medium">
        {label}
        <Input
          value={s[key]}
          maxLength={120}
          placeholder={hint}
          data-testid={"setup-" + key}
          className="mt-1.5 h-11 text-base"
          onChange={(e) => set({ ...s, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <AppShell>
      <div className="max-w-5xl mx-auto">
        <Link href="/" className="text-primary text-sm">
          Back to library
        </Link>
        <h1 className="font-bold text-3xl mt-4 mb-2">Start blank</h1>
        <p className="text-muted-foreground mb-6">
          Choose a format and make it yours. You can change the details in the
          editor.
        </p>
        {campaign && (
          <div className="flex flex-wrap items-center gap-3 mb-5 py-3 border-y text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={useDefaults}
                onChange={(e) => {
                  enable(e.target.checked);
                  choose("");
                  set(
                    e.target.checked
                      ? setupDefaults(campaign, s)
                      : {
                          ...s,
                          name: "",
                          detail: "",
                          world: "Custom",
                          accent: palette.Custom,
                          platform: "ios",
                          style: "webmail",
                        },
                  );
                }}
              />
              Use {campaign.name} defaults
            </label>
            {useDefaults && campaign.directory.length > 0 && (
              <select
                className="bg-card rounded-md border p-2 max-w-full"
                aria-label="From directory"
                value={contact}
                onChange={(e) => {
                  const p = campaign.directory.find(
                    (x) => x.id === e.target.value,
                  );
                  choose(e.target.value);
                  set(
                    p
                      ? {
                          ...s,
                          name: p.name,
                          detail: email ? p.contact : p.faction,
                          accent: p.color || campaign.accent,
                        }
                      : setupDefaults(campaign, s),
                  );
                }}
              >
                <option value="">Use default outlet</option>
                {campaign.directory.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.kind}: {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate(startArtifact(prop));
          }}
        >
          <fieldset>
            <legend className="font-semibold mb-3">What are you making?</legend>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {formats.map((format, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={format}
                    type="button"
                    aria-pressed={s.format === format}
                    onClick={() => {
                      if (format !== s.format)
                        set({
                          ...s,
                          format,
                          detail:
                            format === "Email"
                              ? entry?.contact || ""
                              : email
                                ? entry?.faction ||
                                  (useDefaults ? campaign?.tagline : "") ||
                                  ""
                                : s.detail,
                          subject: "",
                        });
                    }}
                    className="min-w-0 border rounded-md bg-card py-4 text-sm hover:border-primary aria-pressed:bg-primary/10 aria-pressed:border-primary aria-pressed:text-primary"
                  >
                    <Icon aria-hidden className="mx-auto mb-2 w-5 h-5" />
                    {format}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid md:grid-cols-2 gap-6 md:gap-10 mt-6">
            <div className="space-y-4 min-w-0">
              <fieldset>
                <legend className="font-semibold mb-2">Setting</legend>
                <div className="flex flex-wrap gap-2">
                  {worlds.map((world) => (
                    <button
                      key={world}
                      type="button"
                      className="rounded-md border bg-card px-3 py-2 text-sm min-h-11 hover:border-primary aria-pressed:text-primary-foreground aria-pressed:bg-primary"
                      aria-pressed={world === s.world}
                      onClick={() =>
                        set({
                          ...s,
                          world,
                          accent: palette[world],
                          platform:
                            world === "Cyberpunk"
                              ? "cyber"
                              : world === "Modern"
                                ? "android"
                                : "ios",
                          style:
                            world === "Sci-fi"
                              ? "terminal"
                              : world === "Cyberpunk"
                                ? "corporate"
                                : "webmail",
                        })
                      }
                    >
                      {world}
                    </button>
                  ))}
                </div>
              </fieldset>
              {field(
                "name",
                email
                  ? "Sender name"
                  : text
                    ? "Contact name"
                    : s.format === "Letter"
                      ? "Letterhead / author"
                      : "Outlet name",
                email
                  ? "Sender"
                  : text
                    ? "Contact"
                    : s.world === "Fantasy"
                      ? "The Crown Gazette"
                      : "Your publication",
              )}
              {!text &&
                field(
                  "detail",
                  email ? "Sender address" : "Tagline (optional)",
                  email ? "sender@example.com" : "A line beneath the name",
                )}
              {(email || text) &&
                field(
                  "recipient",
                  email ? "Recipient address" : "Phone owner",
                  email ? "recipient@example.com" : "You",
                )}
              {email && field("subject", "Subject", "Subject line")}
              {(email || text) && (
                <label className="block text-sm">
                  Appearance
                  <select
                    className="block w-full h-11 mt-1 rounded-md border bg-card px-2"
                    value={email ? s.style : s.platform}
                    onChange={(e) =>
                      set({
                        ...s,
                        [email ? "style" : "platform"]: e.target.value,
                      })
                    }
                  >
                    {Object.entries(
                      email ? EMAIL_STYLE_LABELS : PLATFORM_LABELS,
                    ).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {field(
                "title",
                "Library title (optional)",
                "For your own reference",
              )}
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="color"
                  className="bg-transparent w-12 h-10"
                  value={s.accent}
                  onChange={(e) => set({ ...s, accent: e.target.value })}
                />
                Accent color
              </label>
            </div>
            <div className="min-w-0">
              <div className="border rounded-md overflow-hidden bg-card [overflow-wrap:anywhere]">
                <div className="text-muted-foreground text-sm px-5 py-3">
                  {s.world} · {s.format} preview
                </div>
                {prop.type === "sheet" ? (
                  <div
                    className="p-6"
                    style={{
                      background: prop.branding.paper ? "#fff9eb" : "#fff",
                    }}
                  >
                    <div
                      className="p-4 text-center"
                      style={{
                        background: prop.branding.headerBg,
                        color: prop.branding.headerText,
                      }}
                    >
                      {image.data && (
                        <img
                          className="max-w-full h-14 mx-auto object-contain mb-2"
                          alt=""
                          src={image.data}
                        />
                      )}
                      <strong
                        className="text-2xl"
                        style={{
                          color: s.accent,
                          fontFamily: prop.branding.paper
                            ? "Georgia,serif"
                            : "Orbitron,sans-serif",
                        }}
                      >
                        {prop.branding.outlet}
                      </strong>
                      <p>{s.detail}</p>
                    </div>
                    {s.format === "Poster" && (
                      <div className="border border-dashed border-slate-400 mt-5 py-5">
                        <Image className="mx-auto text-slate-500" />
                      </div>
                    )}
                    <div
                      className="mt-6 gap-5 grid"
                      style={{
                        gridTemplateColumns:
                          "repeat(" + prop.settings.columns + ", 1fr)",
                      }}
                    >
                      {Array.from({ length: prop.settings.columns }, (_, i) => (
                        <div key={i}>
                          {[100, 92, 97, 75, 89, 56].map((n) => (
                            <div
                              key={n}
                              className="h-1.5 mb-2 bg-slate-300"
                              style={{ width: n + "%" }}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : text ? (
                  <div className="p-6 bg-background">
                    <strong style={{ color: s.accent }}>
                      {s.name || "Contact"}
                    </strong>
                    <p className="mt-8 rounded-lg bg-muted p-3 w-fit">
                      Incoming message
                    </p>
                    <p
                      className="mt-3 ml-auto p-3 w-fit rounded-lg border"
                      style={{ borderColor: s.accent }}
                    >
                      {s.recipient || "You"}
                    </p>
                  </div>
                ) : (
                  <div
                    className="p-6 bg-background border-t-4"
                    style={{ borderColor: s.accent }}
                  >
                    <strong>{s.subject || "Subject"}</strong>
                    <p className="mt-4">
                      From: {s.name || "Sender"} {s.detail}
                    </p>
                    <p>To: {s.recipient || "Recipient"}</p>
                    <hr className="my-5" />
                    <p className="text-muted-foreground">Message body</p>
                  </div>
                )}
              </div>
              <Button
                type="submit"
                disabled={loading || image.isLoading}
                className="w-full mt-5 h-12"
                data-testid="create-blank"
              >
                Create {s.format.toLowerCase()}
              </Button>
              <p className="text-sm text-muted-foreground mt-2">
                {image.error
                  ? "Image unavailable. You can continue without a logo."
                  : "Preview placeholders won’t be added to your handout."}
              </p>
            </div>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
