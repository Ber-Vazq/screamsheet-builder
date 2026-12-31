import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Artifact } from "@shared/artifact";
import { archiveSheet } from "@shared/publicHandout";
import { Button } from "@/components/ui/button";
import SheetRenderer from "@/components/SheetRenderer";
import TextThreadRenderer, {
  PHONE_WIDTH,
} from "@/components/text/TextThreadRenderer";
import EmailThreadRenderer, {
  EMAIL_WIDTH,
} from "@/components/email/EmailThreadRenderer";
import { ArrowLeft, ArrowRight, Maximize, Minus, Plus } from "lucide-react";

// This route deliberately has no GM dependencies, even in a second tab on
// the same device. Only public archive items may be selected or projected.
function usePlayerItem(id: string, interval: number) {
  return useQuery<Artifact>({
    queryKey: ["/api/screamsheets", id],
    enabled: !!id,
    refetchInterval: interval,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });
}
export default function Present() {
  const { id = "" } = useParams();
  const board = usePlayerItem(id, 3500);
  const archive = board.error?null:archiveSheet(board.data);
  const links =
    archive?.blocks.flatMap((b) =>
      b.type === "brief" && /^[\w-]+$/.test(b.text) ? [b.text] : [],
    ) ?? [];
  const [local, choose] = useState<string | null>(null);
  const remote = archive?.settings.onStage || "";
  const selected = local ?? remote;
  const current = links.includes(selected) ? selected : "";
  const doc = usePlayerItem(current, 7000);
  const item =
    current && !doc.error && doc.data?.id === current ? doc.data : null;
  const [zoom, adjust] = useState(1),
    [width, resize] = useState(innerWidth);
  const [motion, animate] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [tools, show] = useState(true);
  const [message, tell] = useState("");
  const size =
    item?.type === "emailThread"
      ? EMAIL_WIDTH
      : item?.type === "textThread"
        ? PHONE_WIDTH
        : 816;
  const step = (by: number) => {
    const index = links.indexOf(current);
    if (links.length)
      choose(
        links[
          index < 0
            ? by > 0
              ? 0
              : links.length - 1
            : (index + by + links.length) % links.length
        ],
      );
  };
  const bigger = (delta: number) =>
    adjust((n) => Math.max(0.4, Math.min(3, n + delta)));
  const full = () => {
    if (document.fullscreenEnabled)
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => tell("Fullscreen unavailable."));
  };
  useEffect(() => {
    choose(null);
  }, [id]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [current]);
  useEffect(() => {
    let t: number;
    const move = () => {
      show(true);
      clearTimeout(t);
      t = window.setTimeout(() => {
        if (!document.activeElement?.closest("nav")) show(false);
      }, 4000);
    };
    const change = () => resize(innerWidth);
    move();
    window.addEventListener("resize", change);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", move);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", change);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
    };
  }, []);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey) return;
      switch (e.key.toLowerCase()) {
        case "arrowright":
          step(1);
          break;
        case "arrowleft":
          step(-1);
          break;
        case "+":
        case "=":
          bigger(0.15);
          break;
        case "-":
          bigger(-0.15);
          break;
        case "0":
          adjust(1);
          break;
        case "i":
          choose("");
          break;
        case "g":
          choose(null);
          break;
        case "f":
          full();
          break;
        case "tab":
          show(true);
          return;
        case "h":
          show((v) => !v);
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  return (
    <main
      className="min-h-screen bg-black text-white grid items-center overflow-auto pb-16"
      data-testid="presentation"
    >
      {item ? (
        <div
          key={current}
          className={"mx-auto " + (motion ? "ss-arrival" : "")}
          style={{
            width: size,
            zoom: Math.min(1.35, (width - 16) / size) * zoom,
          }}
        >
          {item.type === "sheet" ? (
            <SheetRenderer
              branding={item.branding}
              settings={item.settings}
              blocks={item.blocks}
            />
          ) : item.type === "emailThread" ? (
            <EmailThreadRenderer thread={item} />
          ) : (
            <TextThreadRenderer thread={item} />
          )}
        </div>
      ) : (
        <div className="text-center max-w-full p-8">
          <h1 className="text-3xl font-semibold">
            {board.error
              ? "Archive unavailable"
              : doc.error && current
                ? "Handout unavailable"
                : doc.isFetching && current
                  ? "Opening handout…"
                  : "Stand by"}
          </h1>
          <p className="text-neutral-300 mt-3" role="status">
            {message ||
              (!archive && !board.error
                ? "Connecting…"
                : local === null
                  ? "Waiting for the GM"
                  : "Local control · G to follow the GM")}
          </p>
        </div>
      )}
      <nav
        aria-label="Presentation controls"
        onFocus={() => show(true)}
        className={
          "fixed z-50 bottom-0 inset-x-0 flex flex-wrap justify-center items-center gap-2 p-3 bg-background text-foreground " +
          (!tools
            ? "opacity-0 pointer-events-none focus-within:opacity-100"
            : "")
        }
      >
        <Button
          size="icon"
          variant="outline"
          onClick={() => step(-1)}
          disabled={!links.length}
          aria-label="Previous handout"
        >
          <ArrowLeft size={16} />
        </Button>
        <Button
          size="icon"
          variant="outline"
          onClick={() => step(1)}
          disabled={!links.length}
          aria-label="Next handout"
        >
          <ArrowRight size={16} />
        </Button>
        <Button
          size="sm"
          variant={local === null ? "default" : "outline"}
          aria-pressed={local === null}
          onClick={() => choose(null)}
        >
          Follow GM (G)
        </Button>
        <Button size="sm" variant="outline" onClick={() => choose("")}>
          Idle (I)
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Zoom out"
          onClick={() => bigger(-0.15)}
        >
          <Minus size={16} />
        </Button>
        <button onClick={() => adjust(1)} aria-label="Reset zoom">
          {Math.round(zoom * 100)}%
        </button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Zoom in"
          onClick={() => bigger(0.15)}
        >
          <Plus size={16} />
        </Button>
        {document.fullscreenEnabled && (
          <Button
            size="icon"
            variant="outline"
            aria-label="Toggle fullscreen"
            onClick={full}
          >
            <Maximize size={16} />
          </Button>
        )}
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={motion}
            onChange={(e) => animate(e.target.checked)}
          />
          Transitions
        </label>
        <Button variant="ghost" size="sm" onClick={() => show(false)}>
          Hide (H)
        </Button>
      </nav>
    </main>
  );
}
