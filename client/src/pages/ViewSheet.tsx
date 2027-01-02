import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams, Link } from "wouter";
import { usePlayerItem } from "@/hooks/usePlayerItem";
import type { Artifact, EmailThreadArtifact, SheetArtifact, TextThreadArtifact } from "@shared/artifact";
import SheetRenderer from "@/components/SheetRenderer";
import TextThreadRenderer, { PHONE_WIDTH } from "@/components/text/TextThreadRenderer";
import EmailThreadRenderer, { EMAIL_WIDTH } from "@/components/email/EmailThreadRenderer";
import { Button } from "@/components/ui/button";
import HandoutReader from "@/components/HandoutReader";
import { useReadingPreferences,ReaderSettings,ReadingPage,Delivery,EvidenceArchive } from "@/components/ReadingRoom";
import { bookmarks,mark } from "@/lib/bookmarks";
import { BrandMark } from "@/components/AppShell";
import { Download, FileText, ArrowLeft, RotateCw } from "lucide-react";
import { classifyLoadError, type LoadErrorKind } from "@/lib/loadError";
import { ParodyDisclaimer, MadeWithLink } from "@/components/Disclaimer";
import { ConfirmFlash, useConfirmFlash } from "@/components/ConfirmFlash";

const SHEET_WIDTH = 816;

/** Artifact types this viewer can show (all three as of Phase 9). Anything else -> "unsupported". */
type Viewable = SheetArtifact | TextThreadArtifact | EmailThreadArtifact;
const isViewable = (a: Artifact): a is Viewable => a.type === "sheet" || a.type === "textThread" || a.type === "emailThread";

type ViewState =
  | { kind: "loading" }
  | { kind: "ready"; artifact: Viewable }
  | { kind: "error"; reason: LoadErrorKind | "unsupported" };

export default function ViewSheet() {
  const params = useParams();
  const id = params.id!;
  const ref = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const settings=useReadingPreferences();
  const large=settings.prefs.size>=22;
  const [zoom,enlarge]=useState("");
  const modal=useRef<HTMLDialogElement>(null);
  const [saved,refresh]=useState(bookmarks);
  const marked=saved.some(b=>b.id===id);
  const [playing,play]=useState<number|null>(null);
  const { flash, show } = useConfirmFlash();

  // Responsive scaling: the exported sheet is a fixed 816px-wide "page".
  // On narrow screens we scale it down to fit the available width so the
  // shareable link is fully readable on mobile without horizontal scroll.
  const fitRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [choice, setChoice] = useState<{id:string; read:boolean}>();
  const reading = choice?.id === id ? choice.read : scale < 0.7;
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);

  const { data, isLoading, error, refetch, isFetching } = usePlayerItem(id);

  // Phase 7: loading / not found / unreadable / offline are separate states.
  const view: ViewState = isLoading
    ? { kind: "loading" }
    : error
      ? { kind: "error", reason: classifyLoadError(error) }
      : data && isViewable(data)
        ? { kind: "ready", artifact: data }
        : { kind: "error", reason: data ? "unsupported" : "notfound" };
  const artifact = view.kind === "ready" ? view.artifact : null;
  const sheet = artifact?.type === "sheet" ? artifact : null;
  const thread = artifact?.type === "textThread" ? artifact : null;
  const email = artifact?.type === "emailThread" ? artifact : null;
  const archive=sheet?.template==="session-index";
  const conversation=thread||email;
  useEffect(()=>{enlarge("");modal.current?.close()},[id,artifact?.updatedAt,!!error]);
  useEffect(()=>{play(null)},[id,reading]);
  useEffect(()=>{
    if(!conversation||playing===null)return;
    const timer=setTimeout(()=>play(playing+1>=conversation.messages.length?null:playing+1),1500);
    return ()=>clearTimeout(timer);
  },[conversation,playing]);
  const bookmarkButton=<Button className="min-h-11" variant="outline" aria-pressed={marked} onClick={()=>{
    const label=marked?undefined:prompt("Bookmark name on this device",archive?"Session archive":sheet?.branding.outlet||email?.subject||thread?.headerTitle||"Handout")?.trim();
    if(!marked&&!label)return;
    if(!mark(id,label))show("Device storage unavailable","Use a browser bookmark instead.");
    refresh(bookmarks());
  }}>{marked?"Remove bookmark":"Bookmark"}</Button>;

  useEffect(() => {
    // A withdrawn handout should not leave its name in the player’s tab.
    const original = document.title;
    if (sheet) document.title = `${sheet.branding.outlet || "Screamsheet"} // Screamsheet`;
    else if (thread) document.title = `${thread.headerTitle || "Messages"} // Screamsheet`;
    else if (email) document.title = `${email.subject || "Email"} // Screamsheet`;
    return () => { document.title = original; };
  }, [sheet, thread, email]);

  const doExport = async (kind: "png" | "pdf") => {
    if (!ref.current || !artifact) return;
    setExporting(true);
    try {
      const { exportPng, exportPdf } = await import("@/lib/exportSheet");
      if (kind === "png") await exportPng(ref.current, artifact.title);
      else await exportPdf(ref.current, artifact.title);
      show(kind === "png" ? "PNG exported" : "PDF exported", "Check your downloads");
    } catch {
      show("Export failed", "Check your connection and try again");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground relative flex flex-col">
      {/* HUD wireframe field */}
      <div className="pointer-events-none fixed inset-0 hud-grid-field" aria-hidden />
      <div className="pointer-events-none fixed inset-0 hud-radial" aria-hidden />
      <div className="pointer-events-none fixed inset-0 hud-scanlines" aria-hidden />
      <ConfirmFlash flash={flash} announce />
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto max-w-5xl px-3 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="min-w-0 flex-1"><BrandMark /></div>
          {artifact && !archive && (
            <div className="flex items-center gap-2 shrink-0">
              <Button aria-label="Download PNG" size="sm" variant="outline" disabled={exporting} onClick={() => doExport("png")} data-testid="button-view-png">
                <Download className="w-4 h-4 sm:mr-1" /> <span className="hidden sm:inline">PNG</span>
              </Button>
              <Button aria-label="Download PDF" size="sm" variant="outline" disabled={exporting} onClick={() => doExport("pdf")} data-testid="button-view-pdf">
                <FileText className="w-4 h-4 sm:mr-1" /> <span className="hidden sm:inline">PDF</span>
              </Button>
            </div>
          )}
        </div>
      </header>

      <main
        className="relative z-10 mx-auto w-full max-w-5xl px-3 sm:px-4 py-8 flex-1"
        data-testid="view-main"
        data-state={view.kind === "error" ? view.reason : view.kind}
        data-artifact-type={artifact?.type}
      >
        {view.kind === "loading" && <LoadingState />}
        {view.kind === "error" && <ErrorState reason={view.reason} retrying={isFetching} onRetry={() => refetch()} />}
        {artifact&&<Delivery key={"delivery-" + id} item={artifact} motion={settings.motion}/>}
        {archive && <EvidenceArchive key={"archive-" + id} sheet={sheet} motion={settings.motion}>
          {bookmarkButton}
          <ReaderSettings settings={settings} archive/>
        </EvidenceArchive>}
        {artifact && !archive && <div role="group" aria-label="Reading mode" className="flex flex-wrap justify-center gap-2 mb-4">
          {[true,false].map(read => <Button key={String(read)} className="min-h-11" aria-pressed={reading === read}
            variant={reading === read ? "default" : "outline"} onClick={() => setChoice({id,read})}>{read ? "Read" : "Original"}</Button>)}
          {reading&&<Button variant="outline" className="min-h-11" aria-pressed={large} onClick={()=>{
            settings.update({size:large?18:22});
          }}>{large?"Standard text":"Larger text"}</Button>}
          <ReaderSettings settings={settings} onRead={()=>setChoice({id,read:true})}/>
          {document.fullscreenEnabled&&<Button className="min-h-11" variant="outline" onClick={()=>{
            (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
          }}>Toggle fullscreen</Button>}
          {bookmarkButton}
          {reading&&conversation&&conversation.messages.length>1&&
            <Button className="min-h-11" variant="outline" onClick={()=>play(playing===null?1:null)}>{playing===null?"Replay messages":"Skip replay"}</Button>}
          {exporting && <span role="status" className="self-center">Exporting…</span>}
        </div>}
        <dialog ref={modal} className="m-auto bg-card text-foreground p-3 backdrop:bg-black/80" onClose={()=>enlarge("")}>
          <Button onClick={()=>modal.current?.close()}>Close image</Button>
          {zoom&&<img className="max-h-[80vh] max-w-full" alt="Expanded handout" src={zoom}/>}
        </dialog>
        {artifact && reading && !archive && <ReadingPage prefs={settings.prefs}>
          <HandoutReader item={artifact} count={playing??undefined} expand={src=>{enlarge(src);modal.current?.showModal()}}/>
        </ReadingPage>}
        <div aria-hidden={reading} className={reading ? "absolute inset-x-3 top-0 sm:inset-x-4 pointer-events-none overflow-hidden h-0" : "overflow-hidden"}>
        {sheet && !archive && (
          <SheetFit
            width={SHEET_WIDTH}
            fitRef={fitRef}
            scale={scale}
            setScale={setScale}
            sheetHeight={sheetHeight}
            setSheetHeight={setSheetHeight}
          >
            <div className="shadow-2xl shadow-black/60">
              <SheetRenderer ref={ref} branding={sheet.branding} settings={sheet.settings} blocks={sheet.blocks} />
            </div>
          </SheetFit>
        )}
        {thread && (
          <SheetFit
            width={PHONE_WIDTH}
            fitRef={fitRef}
            scale={scale}
            setScale={setScale}
            sheetHeight={sheetHeight}
            setSheetHeight={setSheetHeight}
          >
            <div className="shadow-2xl shadow-black/60">
              <TextThreadRenderer ref={ref} thread={thread} />
            </div>
          </SheetFit>
        )}
        {email && (
          <SheetFit
            width={EMAIL_WIDTH}
            fitRef={fitRef}
            scale={scale}
            setScale={setScale}
            sheetHeight={sheetHeight}
            setSheetHeight={setSheetHeight}
          >
            <div className="shadow-2xl shadow-black/60">
              <EmailThreadRenderer ref={ref} thread={email} />
            </div>
          </SheetFit>
        )}
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/60 bg-background/70 backdrop-blur" data-testid="view-footer">
        <div className="mx-auto max-w-3xl px-4 py-4 flex flex-col items-center gap-2 text-center">
          <ParodyDisclaimer className="justify-center text-left sm:text-center" />
          {artifact && <MadeWithLink artifact={artifact} />}
        </div>
      </footer>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center gap-4 py-16" data-testid="view-loading" role="status" aria-live="polite">
      <div className="text-xs uppercase tracking-[0.35em] text-primary animate-pulse" style={{ fontFamily: "'Share Tech Mono',monospace" }}>
        Decrypting transmission…
      </div>
      {/* page-shaped skeleton so the layout doesn't jump when the sheet arrives */}
      <div className="w-full max-w-[816px] aspect-[8.5/11] border border-card-border bg-card/40 hud-panel animate-pulse" />
    </div>
  );
}

const ERROR_COPY: Record<LoadErrorKind | "unsupported", { code: string; title: string; body: string; retry: boolean }> = {
  notfound: {
    code: "404 // SIGNAL LOST",
    title: "Handout unavailable",
    body: "If you're in a live session, refresh after the GM reveals the handout. Otherwise, check the link with your GM.",
    retry: false,
  },
  unreadable: {
    code: "500 // CORRUPTED FEED",
    title: "This couldn't be read",
    body: "The server had trouble opening it. Try again in a moment. If it keeps happening, let the GM know.",
    retry: true,
  },
  network: {
    code: "NO CARRIER",
    title: "Can't reach the server",
    body: "Check your connection, then try again.",
    retry: true,
  },
  unsupported: {
    code: "UNKNOWN FORMAT",
    title: "This link needs a newer version of the app",
    body: "Reload the page to get the latest version.",
    retry: true,
  },
};

function ErrorState({ reason, retrying, onRetry }: { reason: LoadErrorKind | "unsupported"; retrying: boolean; onRetry: () => void }) {
  const c = ERROR_COPY[reason];
  return (
    <div className="max-w-lg mx-auto text-center py-16 border border-card-border bg-card/50 hud-panel hud-brackets px-6" data-testid={`view-error-${reason}`} role="alert">
      <div className="text-xs tracking-[0.35em] text-destructive mb-3" style={{ fontFamily: "'Share Tech Mono',monospace" }}>{c.code}</div>
      <h1 className="text-lg font-bold uppercase tracking-wide" style={{ fontFamily: "'Orbitron',sans-serif" }}>{c.title}</h1>
      <p className="text-sm text-muted-foreground mt-2">{c.body}</p>
      <div className="flex justify-center gap-2 mt-5">
        {c.retry && (
          <Button variant="default" disabled={retrying} onClick={onRetry} data-testid="button-view-retry">
            <RotateCw className={`w-4 h-4 mr-1 ${retrying ? "animate-spin" : ""}`} /> Try again
          </Button>
        )}
        <Link href="/"><a><Button variant="outline" data-testid="button-view-home"><ArrowLeft className="w-4 h-4 mr-1" /> Back to terminal</Button></a></Link>
      </div>
    </div>
  );
}

// Scales a fixed-width page (816px sheet or 390px phone) down to fit the container width on small screens.
// Uses transform: scale (keeps the export ref at native resolution) plus a
// height-collapsing wrapper so scaled content doesn't leave dead space.
function SheetFit({
  children, width, fitRef, scale, setScale, sheetHeight, setSheetHeight,
}: {
  children: React.ReactNode;
  width: number;
  fitRef: React.RefObject<HTMLDivElement>;
  scale: number;
  setScale: (n: number) => void;
  sheetHeight: number | null;
  setSheetHeight: (n: number | null) => void;
}) {
  const outerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    const compute = () => {
      const avail = outer.clientWidth;
      const next = avail >= width ? 1 : Math.max(avail / width, 0.1);
      setScale(next);
      const inner = fitRef.current;
      if (inner) setSheetHeight(inner.offsetHeight * next);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(outer);
    if (fitRef.current) ro.observe(fitRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recompute after fonts/images settle so the height wrapper stays accurate.
  useEffect(() => {
    const t = setTimeout(() => {
      const inner = fitRef.current;
      if (inner) setSheetHeight(inner.offsetHeight * scale);
    }, 400);
    return () => clearTimeout(t);
  }, [scale, fitRef, setSheetHeight]);

  return (
    <div ref={outerRef} className="flex justify-center">
      <div style={{ width: width * scale, height: sheetHeight ?? undefined }}>
        <div ref={fitRef} style={{ transform: `scale(${scale})`, transformOrigin: "top left", width }}>
          {children}
        </div>
      </div>
    </div>
  );
}
