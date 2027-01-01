import { useState } from "react";
import { Link } from "wouter";
import {
  BookOpen,
  Check,
  Eye,
  FilePlus2,
  Mail,
  MessageSquare,
  MonitorPlay,
  Newspaper,
  Star,
} from "lucide-react";
import { docPath, type Recent } from "@shared/studio";
import type { Summary } from "@shared/library";
import { useWorkspace, useLibrary, modifyDesk, problem } from "@/lib/workspace";
import { GmPreview } from "./CampaignDesk";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

const edit = (item: Summary) =>
  docPath(item) + "?edit=" + encodeURIComponent(item.id);
const icons = {
  sheet: Newspaper,
  textThread: MessageSquare,
  emailThread: Mail,
};
const labels = { sheet: "Sheet", textThread: "Text", emailThread: "Email" };
const clean = (value?: string) =>
  value?.replace(/\[\[[\s\S]*?(?:\]\]|$)/g, "[Redacted]").trim();
function when(stamp: number) {
  const m = Math.floor((Date.now() - stamp) / 60000);
  if (m < 1) return "Just edited";
  if (m < 60) return "Edited " + m + " min ago";
  if (m < 1440) return "Edited " + Math.floor(m / 60) + " hr ago";
  return (
    "Edited " +
    new Date(stamp).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );
}
function library() {
  const section = document.getElementById("library");
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ block: "start" });
}
function Excerpt({ item }: { item: Recent }) {
  const heading = clean(item.heading) || labels[item.type];
  const excerpt = clean(item.excerpt);
  const Icon = icons[item.type];
  return (
    <div
      aria-hidden
      className={
        "flex flex-col justify-center gap-1 h-24 px-3 py-2 overflow-hidden [overflow-wrap:anywhere] " +
        (item.type === "sheet"
          ? "bg-slate-200 text-slate-950"
          : "bg-muted text-foreground")
      }
    >
      <div
        className={
          "flex items-center gap-2 font-semibold text-sm " +
          (item.type === "sheet"
            ? "border-b pb-1 border-slate-400 font-serif"
            : "")
        }
      >
        <Icon size={15} className="shrink-0" />
        <span className="truncate">{heading}</span>
      </div>
      {excerpt && (
        <div
          className={
            "line-clamp-2 text-sm " +
            (item.type === "sheet"
              ? "font-serif font-bold leading-tight"
              : item.type === "textThread"
                ? "self-start bg-card rounded-md px-2 py-1"
                : "leading-5")
          }
        >
          {excerpt}
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ resume }: { resume: string | null }) {
  const { desk, recent, campaign, stages, loading, error, reload } =
    useWorkspace();
  const [latest, ...previous] = recent;
  const tag = latest && desk.tags[latest.id];
  const [preview, show] = useState("");
  const [busy, wait] = useState(false);
  const stars = Object.keys(desk.tags).filter((id) => desk.tags[id].starred);
  const older = useLibrary(
    stars.some((id) => !recent.some((r) => r.id === id)),
  );
  const favorites = (older.data ?? recent).filter(
    (s) => desk.tags[s.id]?.starred,
  );
  const select = async (active: string) => {
    wait(true);
    try {
      await modifyDesk((d) => ({ ...d, active }));
    } catch (e) {
      problem(e);
    } finally {
      wait(false);
    }
  };
  return (
    <section className="mb-8 space-y-6 min-w-0" aria-label="GM dashboard">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
        <nav
          className="flex items-center flex-wrap gap-2"
          aria-label="Quick actions"
        >
          <Button asChild>
            <Link href="/new">
              <FilePlus2 size={16} className="mr-2" />
              New handout
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/session">
              <MonitorPlay size={16} className="mr-2" />
              Run session
            </Link>
          </Button>
          <Button variant="ghost" onClick={library}>
            <BookOpen size={16} className="mr-2" />
            Open library
          </Button>
        </nav>
      </header>
      {resume && (
        <div className="flex flex-wrap items-center gap-3 justify-between text-sm">
          <p>There’s an unfinished draft on this device.</p>
          <Button asChild size="sm" variant="outline">
            <Link href={resume}>Resume draft</Link>
          </Button>
        </div>
      )}
      {loading ? (
        <Skeleton className="h-36 rounded-md" />
      ) : error ? (
        <p role="alert" className="text-sm">
          Recent handouts unavailable.{" "}
          <button className="underline" onClick={() => reload()}>
            Try again
          </button>
        </p>
      ) : latest ? (
        <section
          className="border border-card-border bg-card/80 hud-panel hud-brackets p-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] items-center"
          data-testid="continue-working"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Continue working
            </h2>
            <p className="text-xl font-semibold my-1 [overflow-wrap:anywhere]">
              {latest.title}
            </p>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {[
                tag?.campaign,
                tag?.session,
                when(latest.modified),
                stages[latest.id] != null
                  ? stages[latest.id] === 0
                    ? "GM only"
                    : "Queued"
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button
            className="text-left overflow-hidden rounded-sm focus-visible:outline-primary"
            onClick={() => show(latest.id)}
            aria-label={"Quick view " + latest.title}
          >
            <Excerpt item={latest} />
          </button>
          <Button asChild variant="outline">
            <Link href={edit(latest)}>Resume</Link>
          </Button>
        </section>
      ) : (
        <p className="text-muted-foreground">
          Your next saved handout will appear here.{" "}
          <Link className="text-primary underline" href="/build/nct-tech">
            Try a sample
          </Link>
        </p>
      )}
      {!!previous.length && (
        <section aria-label="Recent documents">
          <h2 className="text-lg font-semibold mb-3">Recent documents</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {previous.slice(0, 3).map((s) => (
              <li key={s.id} className="min-w-0">
                <button
                  onClick={() => show(s.id)}
                  aria-label={"Quick view " + s.title}
                  className="block text-left w-full rounded-sm overflow-hidden hover:opacity-90 focus-visible:outline-primary"
                >
                  <Excerpt item={s} />
                </button>
                <div className="flex items-center gap-2 justify-between pt-2">
                  <Link
                    href={edit(s)}
                    className="block min-w-0 hover:underline underline-offset-4"
                  >
                    <p className="truncate font-semibold">{s.title}</p>
                    <p className="text-muted-foreground text-sm">
                      {when(s.modified)}
                    </p>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={"View details for " + s.title}
                    onClick={() => show(s.id)}
                  >
                    <Eye size={16} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(desk.profiles.length > 0 || stars.length > 0) && (
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5">
          {!!desk.profiles.length && (
            <section className="min-w-0">
              <h2 className="text-lg font-semibold mb-2">My campaigns</h2>
              <div className="divide-y border-y max-h-56 overflow-auto">
                {desk.profiles.map((c) => (
                  <button
                    key={c.id}
                    disabled={busy}
                    onClick={() => select(c.id === campaign?.id ? "" : c.id)}
                    aria-pressed={c.id === campaign?.id}
                    className="w-full text-left p-3 flex items-center gap-3 justify-between hover:bg-muted aria-pressed:bg-card disabled:opacity-60"
                    aria-label={"Use campaign " + c.name}
                  >
                    <span className="min-w-0">
                      <span className="block font-medium truncate">
                        {c.name}
                      </span>
                      <span className="block text-sm truncate text-muted-foreground">
                        {[c.city, c.session, c.date]
                          .filter(Boolean)
                          .join(" · ") || c.world}
                      </span>
                    </span>
                    {c.id === campaign?.id && (
                      <span className="flex text-primary gap-1 items-center text-sm">
                        <Check size={16} />
                        Active
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="min-w-0">
            <h2 className="text-lg font-semibold mb-2">Favorites</h2>
            {favorites.length ? (
              <ul className="divide-y border-y max-h-56 overflow-auto">
                {favorites.map((f) => (
                  <li key={f.id}>
                    <Link
                      href={edit(f)}
                      className="flex items-center gap-3 py-3 hover:underline"
                    >
                      <Star
                        size={16}
                        className="text-primary shrink-0"
                        aria-hidden
                      />
                      <span className="truncate">{f.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">
                {older.isLoading
                  ? "Loading favorites…"
                  : older.error
                    ? "Favorites unavailable."
                    : "Star a handout in the campaign organizer to keep it here."}
              </p>
            )}
          </section>
        </div>
      )}
      {preview && <GmPreview id={preview} close={() => show("")} />}
    </section>
  );
}
