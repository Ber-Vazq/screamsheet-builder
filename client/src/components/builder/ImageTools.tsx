import { useRef, useState, type PointerEvent } from "react";
import type { Block } from "@shared/schema";
import FramedImage, { type Photo } from "../FramedImage";
import { Button } from "../ui/button";
import { useWorkspace, resource, putResource, problem } from "@/lib/workspace";
import { toast } from "@/hooks/use-toast";

const bounds = (x: number, lo: number, hi: number) =>
  Math.round(Math.max(lo, Math.min(hi, x)));
const ranges = [
  ["zoom", "Zoom", 100, 300, 100],
  ["focusX", "Horizontal focus", 0, 100, 50],
  ["crop", "Vertical focus", 0, 100, 50],
  ["frame", "Crop height", 25, 160, 75],
  ["rotate", "Rotation", -180, 180, 0],
  ["brightness", "Brightness", 0, 200, 100],
  ["contrast", "Contrast", 0, 220, 100],
] as const;
type Props = { block: Photo; onChange: (patch: Partial<Block>) => void };
function Cropper({ block, onChange }: Props) {
  const [temp, preview] = useState<Photo>();
  const start = useRef<{
    x: number;
    y: number;
    width: number;
    base: Photo;
    edge: string;
  } | null>(null);
  const b = temp || block;
  const [ratio, measure] = useState(75);
  function down(e: PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = {
      x: e.clientX,
      y: e.clientY,
      width: box.width,
      base: block,
      edge: (e.target as HTMLElement).dataset.handle || "",
    };
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const { base, edge, x, y, width } = start.current;
    const dx = ((e.clientX - x) * 100) / width,
      dy = ((e.clientY - y) * 100) / width;
    if (edge) {
      preview({
        ...base,
        frame: bounds(
          (base.frame ?? ratio) + dy * (edge.includes("t") ? -1 : 1),
          25,
          160,
        ),
        zoom: bounds(
          (base.zoom ?? 100) + dx * (edge.includes("l") ? 1 : -1) * 2,
          100,
          300,
        ),
      });
    } else {
      preview({
        ...base,
        zoom: Math.max(115, base.zoom ?? 100),
        focusX: bounds((base.focusX ?? 50) - dx * 1.6, 0, 100),
        crop: bounds((base.crop ?? 50) - dy * 1.6, 0, 100),
      });
    }
  }
  function end(save: boolean) {
    if (save && temp) onChange(temp);
    start.current = null;
    preview(undefined);
  }
  return (
    <div className="my-3 space-y-2">
      <p className="text-sm text-muted-foreground">
        Drag to pan. Drag a corner to crop or use the sliders. The full source
        image remains available to readers.
      </p>
      <div
        className="relative touch-none cursor-grab active:cursor-grabbing max-w-sm mx-auto select-none"
        data-testid="image-cropper"
        onPointerDown={down}
        onPointerMove={drag}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onLoadCapture={(e) => {
          const img = e.target as HTMLImageElement;
          if (img.naturalWidth)
            measure(
              bounds((100 * img.naturalHeight) / img.naturalWidth, 25, 160),
            );
        }}
      >
        <FramedImage photo={b} />
        {["tl", "tr", "bl", "br"].map((h) => (
          <span
            key={h}
            data-handle={h}
            aria-hidden
            className="absolute w-5 h-5 bg-white border-2 border-black"
            style={{
              [h[0] === "t" ? "top" : "bottom"]: 0,
              [h[1] === "l" ? "left" : "right"]: 0,
              cursor: h === "tl" || h === "br" ? "nwse-resize" : "nesw-resize",
            }}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {ranges.map(([k, label, min, max, def]) => (
          <label className="text-sm" key={k}>
            {label} · {b[k] ?? (k === "frame" ? "Auto" : def)}
            <input
              type="range"
              aria-label={label}
              className="block w-full"
              min={min}
              max={max}
              value={b[k] ?? (k === "frame" ? ratio : def)}
              onChange={(e) => onChange({ [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <select
        aria-label="Image tone"
        className="bg-card border rounded-md p-2 max-w-full text-sm"
        value={b.tone || "color"}
        onChange={(e) => onChange({ tone: e.target.value })}
      >
        <option value="color">Original color</option>
        <option value="mono">Monochrome</option>
        <option value="sepia">Sepia</option>
        <option value="halftone">Newsprint halftone</option>
        <option value="copy">Photocopier</option>
        <option value="camera">Surveillance</option>
      </select>
      <Button
        variant="ghost"
        onClick={() =>
          onChange({
            crop: undefined,
            focusX: undefined,
            zoom: undefined,
            rotate: undefined,
            tone: undefined,
            contrast: undefined,
            brightness: undefined,
            frame: undefined,
          })
        }
      >
        Reset frame
      </Button>
    </div>
  );
}
export default function ImageTools({ block, onChange }: Props) {
  const { owner, resources } = useWorkspace();
  const [open, set] = useState(false);
  const assets = resources.filter((x) => x.slot.startsWith("asset_"));
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Paste an image while this block is selected.
      </p>
      {owner && (
        <div className="flex gap-2 flex-wrap">
          {!!assets.length && (
            <select
              aria-label="Use library image"
              className="bg-card p-2 border rounded-md text-sm max-w-full"
              value=""
              onChange={async (e) => {
                const slot = e.target.value;
                if (!slot) return;
                try {
                  onChange({ src: await resource<string>(slot) });
                } catch (err) {
                  problem(err);
                }
              }}
            >
              <option value="">Use library image</option>
              {assets.map((x) => (
                <option key={x.slot} value={x.slot}>
                  {x.label}
                </option>
              ))}
            </select>
          )}
          {block.src.startsWith("data:image/") && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const label = prompt(
                  "Image name",
                  block.caption || "Campaign image",
                )?.trim();
                if (!label) return;
                try {
                  await putResource(label.slice(0, 180), block.src);
                  toast({ title: "Added to library images" });
                } catch (err) {
                  problem(err);
                }
              }}
            >
              Save to images
            </Button>
          )}
        </div>
      )}
      {block.src && (
        <details onToggle={(e) => set(e.currentTarget.open)}>
          <summary className="text-sm font-medium cursor-pointer">
            Frame and filter
          </summary>
          {open && <Cropper block={block} onChange={onChange} />}
        </details>
      )}
    </div>
  );
}
