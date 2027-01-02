import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Artifact } from "@shared/artifact";
import type { Summary, LibraryPage } from "@shared/library";
import TemplatePicker from "@/components/builder/TemplatePicker";
import StudioShelf from "@/components/StudioShelf";
import { bookmarks,mark } from "@/lib/bookmarks";
import CampaignDesk from "@/components/CampaignDesk";
import Dashboard from "@/components/Dashboard";
import CampaignProfiles from "@/components/CampaignProfiles";
import Recovery from "@/components/Recovery";
import { invalidate,libraryItems,gmHeaders,forgetHandout,problem,useWorkspace } from "@/lib/workspace";
import { PAGE_SIZE } from "@shared/library";
import { guides } from "@shared/discovery";
import { latestDraftPath } from "@/lib/drafts";
import { getGmKey, setGmKey, clearGmKey } from "@/lib/gmKey";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Trash2, ExternalLink, Plus, KeyRound, LogOut, ShieldCheck, Pencil, CopyPlus, ChevronDown } from "lucide-react";

type LibraryFilter = "all" | "sheet" | "textThread" | "emailThread";
const FILTERS: { id: LibraryFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sheet", label: "Sheets" },
  { id: "textThread", label: "Texts" },
  { id: "emailThread", label: "Emails" },
];
const TYPE_BADGE: Record<Artifact["type"], string> = { sheet: "Sheet", textThread: "Text", emailThread: "Email" };

/** Where Edit / Duplicate go for each artifact type. */
function builderPath(a: Summary): string {
  if (a.type === "textThread") return `/build/text/${a.template}`;
  if (a.type === "emailThread") return `/build/email/${a.template}`;
  return `/build/${a.template}`;
}

export default function Home() {
  const [showGuides, setShowGuides] = useState(false);
  const [resume] = useState(latestDraftPath);
  const [saved,refresh]=useState(bookmarks);
  const { toast } = useToast();

  // GM key state — gates the private library. Seeded from guarded storage.
  const [gmKey, setGmKeyState] = useState<string>(() => getGmKey());
  const [draftKey, setDraftKey] = useState<string>("");
  const hasKey = gmKey.length > 0;
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [page, setPage] = useState(0);
  const {stages}=useWorkspace();

  const unlock = () => {
    const k = draftKey.trim();
    if (!k) return;
    setGmKey(k);
    setGmKeyState(k);
    setPage(0);
    setFilter("all");
    setDraftKey("");
    queryClient.invalidateQueries({ queryKey: ["/api/screamsheets"] });
    toast({ title: "Library unlocked", description: "Showing handouts saved with this GM key." });
  };

  const lock = () => {
    clearGmKey();
    setGmKeyState("");
    queryClient.removeQueries({ queryKey: ["/api/screamsheets"] });
    queryClient.removeQueries({ queryKey: ["studio"] });
    queryClient.removeQueries({ queryKey: ["studio-file"] });
    queryClient.removeQueries({predicate:q=>String(q.queryKey[0]).startsWith("studio-")});
    toast({ title: "Library locked", description: "Drafts, bookmarks and offline files stay on this device." });
  };

  // Only fetch the library when a key is present. Keep it out of URLs.
  const { data, isLoading, isError, error, refetch } = useQuery<LibraryPage>({
    queryKey: ["/api/screamsheets", { owner: gmKey, page, filter }],
    enabled: hasKey,
    networkMode:"always",
    queryFn: async () => {
      if(!navigator.onLine){
        const all=(await libraryItems(gmKey)).filter(a=>filter==="all"||a.type===filter);
        return {items:all.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE),more:all.length>(page+1)*PAGE_SIZE};
      }
      const params = new URLSearchParams({summary:"1",page:String(page),kind:filter});
      const res = await apiRequest("GET", "/api/screamsheets?" + params,undefined,gmHeaders(gmKey));
      return res.json();
    },
  });
  const sheets = data?.items;

  const del = useMutation({
    mutationFn: (id: string) =>
      apiRequest("DELETE", `/api/screamsheets/${encodeURIComponent(id)}`,undefined,gmHeaders(gmKey)),
    onSuccess: (_,id) => {
      forgetHandout(gmKey,id).catch(problem);
      invalidate(gmKey);
      toast({ title: "Moved to trash", description: "Restore it from Backups & recovery." });
    },
    onError: () => toast({ title: "Delete failed", description: "That sheet isn't tied to your GM key.", variant: "destructive" }),
  });


  return (
    <AppShell>
      {/* Hero */}
      {hasKey ? <Dashboard resume={resume} key={gmKey}/> : <section className="mb-10 relative border border-card-border bg-card/60 hud-panel hud-brackets px-6 py-6 overflow-hidden">
        <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-primary mb-3" style={{ fontFamily: "'Share Tech Mono',monospace" }}>
          <span className="w-2 h-2 bg-primary rounded-full animate-pulse" /> Night City Press Terminal
        </div>
        <h1 className="text-xl font-bold uppercase tracking-tight max-w-3xl" style={{ fontFamily: "'Orbitron',sans-serif" }}>
          Make a handout for your next session
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
          Use the free screamsheet generator to edit a newspaper, text thread or email.
          Print it or send players a link. No key needed to try it.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          {resume && <Button asChild><Link href={resume}>Resume draft</Link></Button>}
          <Button asChild variant={resume ? "outline" : "default"}><Link href="/build/nct-tech">Try a sample</Link></Button>
          <Button asChild variant="outline"><Link href="/new">Start blank</Link></Button>
          <Button variant="outline" onClick={() => document.getElementById("library")?.focus()}>Open library</Button>
        </div>
        <div className="mt-4 border-t border-border pt-2 text-base">
          <button type="button" aria-controls="guides" aria-expanded={showGuides} onClick={() => setShowGuides(!showGuides)}
            className="flex min-h-11 w-full items-center justify-between gap-2 font-semibold text-primary sm:hidden">
            Handout guides <ChevronDown aria-hidden className={showGuides ? "size-4 rotate-180" : "size-4"} />
          </button>
          <nav id="guides" aria-label="Handout guides"
            className={`${showGuides ? "grid" : "hidden"} grid-cols-2 items-center gap-x-3 sm:flex sm:flex-wrap sm:gap-x-5`}>
            <span className="hidden font-semibold sm:block">Guides</span>
            {guides.map(g => <a key={g.id} href={"/" + g.slug}
              className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2">
              {g.label}
            </a>)}
          </nav>
        </div>
      </section>}

      {!!saved.length&&<details className="mb-5">
        <summary className="cursor-pointer">Player bookmarks on this device ({saved.length})</summary>
        {saved.map(b=><div key={b.id} className="flex items-center justify-between gap-3 py-2">
          <a className="underline truncate" href={"#/s/"+b.id}>{b.label}</a>
          <Button size="sm" variant="ghost" onClick={()=>{mark(b.id);refresh(bookmarks())}}>Remove</Button>
        </div>)}
      </details>}
      <StudioShelf />
      {!hasKey && <TemplatePicker />}

      {/* Library */}
      <section id="library" tabIndex={-1} className="scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Your private library
          </h2>
          {hasKey && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1" role="group" aria-label="Filter library" data-testid="library-filters">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => { setPage(0); setFilter(f.id); }}
                    data-testid={`filter-${f.id}`}
                    className={`px-2.5 py-1 text-xs uppercase tracking-widest border transition-colors ${
                      filter === f.id ? "bg-primary text-primary-foreground border-primary" : "border-card-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={lock} data-testid="button-lock-library">
                <LogOut className="w-3.5 h-3.5 mr-1" /> Lock
              </Button>
            </div>
          )}
        </div>

        {hasKey && <CampaignProfiles key={"profile"+gmKey}/>}
        {hasKey && <CampaignDesk key={gmKey} owner={gmKey}/>}
        {hasKey && <Recovery key={"restore"+gmKey}/>}
        {!hasKey ? (
          <div className="border border-card-border p-6 hud-panel hud-brackets bg-card/50">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-primary mb-2" style={{ fontFamily: "'Share Tech Mono',monospace" }}>
              <KeyRound className="w-3.5 h-3.5" /> GM access key
            </div>
            <p className="text-sm text-muted-foreground max-w-xl mb-4">
              Use the same secret GM key on each device to open your private library. Anyone with a player link can read that handout unless you choose GM only or queue it for a reveal.
            </p>
            <form
              onSubmit={(e) => { e.preventDefault(); unlock(); }}
              className="flex flex-col sm:flex-row gap-2 max-w-xl"
            >
              <Input
                type="password"
                aria-label="GM key"
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="Enter or create a GM key…"
                autoComplete="off"
                data-testid="input-gmkey"
              />
              <Button type="submit" disabled={!draftKey.trim()} data-testid="button-unlock-library">
                <KeyRound className="w-4 h-4 mr-1" /> Unlock library
              </Button>
            </form>
            <p className="text-xs text-muted-foreground/70 mt-3">
              New here? Choose a long, unique key and save it in a password manager. Anyone with this key can edit your handouts. There is no reset option.
            </p>
          </div>
        ) : isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-md" />)}
          </div>
        ) : isError ? (
          // A failed request is NOT the same as an empty library — say so.
          <div className="border border-destructive/60 p-6 hud-panel bg-card/40" data-testid="library-error">
            <p className="text-sm font-semibold text-destructive">Couldn't load your library.</p>
            <p className="text-xs text-muted-foreground mt-1 break-all">{(error instanceof Error ? error.message : String(error)).slice(0, 300)}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => refetch()} data-testid="button-retry-library">Retry</Button>
          </div>
        ) : filter !== "all" && sheets && sheets.length === 0 ? (
          <div className="border border-dashed border-border p-8 text-center hud-panel bg-card/40" data-testid="library-filter-empty">
            <p className="text-muted-foreground text-sm">Nothing of this type yet.</p>
          </div>
        ) : !sheets || sheets.length === 0 ? (
          <div className="border border-dashed border-border p-8 text-center hud-panel bg-card/40">
            <p className="text-muted-foreground text-sm">No screamsheets saved under this GM key yet. Build one and hit Save — it'll be filed under your key.</p>
            <Link href="/new">
              <a><Button className="mt-4" data-testid="button-start-building"><Plus className="w-4 h-4 mr-1" /> Start building</Button></a>
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sheets.map((s) => (
              <div key={s.id} className="border border-card-border bg-card p-4 hover-elevate hud-panel" data-testid={`card-saved-${s.id}`} data-artifact-type={s.type}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate" data-testid={`text-title-${s.id}`}>{s.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5 min-w-0">
                      <span
                        className="shrink-0 px-1.5 py-px text-[10px] uppercase tracking-widest border border-primary/50 text-primary"
                        data-testid={`badge-type-${s.id}`}
                      >
                        {TYPE_BADGE[s.type]}
                      </span>
                      <span className="truncate">{s.template.startsWith("blank-")?"Custom":s.template.replace(/-/g," ")}{s.createdAt != null ? ` · ${new Date(s.createdAt).toLocaleDateString()}` : ""}</span>
                    </div>
                  </div>
                  <Button
                    size="icon" variant="ghost"
                    className="shrink-0 text-destructive"
                    disabled={del.isPending||!navigator.onLine}
                    onClick={() => { if (window.confirm("Move “" + s.title + "” to trash? Its player link will stop working.")) del.mutate(s.id); }}
                    data-testid={`button-delete-${s.id}`}
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                <div className="flex gap-2 mt-3">
                  {s.template!=="session-index" && <Link href={`${builderPath(s)}?edit=${s.id}`}>
                    <a className="flex-1"><Button size="sm" className="w-full" data-testid={`button-edit-${s.id}`}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Button></a>
                  </Link>}
                  {s.id.startsWith("local_")?<span className="text-sm self-center">Offline</span>:stages[s.id]!=null?
                    <span className="flex-1 text-sm self-center text-center">{stages[s.id]===0?"GM only":"Queued"}</span>:
                  <Link href={`/s/${s.id}`}>
                    <a className="flex-1"><Button size="sm" variant="outline" className="w-full" data-testid={`button-view-${s.id}`}><ExternalLink className="w-3.5 h-3.5 mr-1" /> Open</Button></a>
                  </Link>}
                  {s.template!=="session-index" && <Link href={`${builderPath(s)}?load=${s.id}`}>
                    <a><Button size="sm" variant="secondary" data-testid={`button-duplicate-${s.id}`} aria-label="Duplicate" title="Duplicate as a new copy"><CopyPlus className="w-3.5 h-3.5" /></Button></a>
                  </Link>}
                </div>
              </div>
            ))}
          </div>
        )}
        {hasKey && (page > 0 || data?.more) && <nav className="flex justify-center items-center gap-4 mt-4" aria-label="Library pages">
          <Button variant="outline" disabled={!page} onClick={() => setPage(page-1)}>Previous</Button>
          <span aria-live="polite">Page {page+1}</span>
          <Button variant="outline" disabled={!data?.more} onClick={() => setPage(page+1)}>Next</Button>
        </nav>}
      </section>
      {hasKey && <div className="mt-12"><TemplatePicker /></div>}
    </AppShell>
  );
}
