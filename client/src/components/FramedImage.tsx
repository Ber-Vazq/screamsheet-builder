import type { Block } from "@shared/schema";
export type Photo = Extract<Block, { type: "image" }>;
export default function FramedImage({
  photo: b,
  fit = false,
}: {
  photo: Photo;
  fit?: boolean;
}) {
  const fx = b.tone;
  const focus = (b.focusX ?? 50) + "% " + (b.crop ?? 50) + "%";
  const tone =
    fx === "sepia"
      ? "sepia(1)"
      : fx === "mono"
        ? "grayscale(1)"
        : fx === "halftone"
          ? "grayscale(1) contrast(1.65)"
          : fx === "copy"
            ? "grayscale(1) contrast(2.6) blur(.42px)"
            : fx === "camera"
              ? "grayscale(.94) sepia(.34) hue-rotate(95deg) contrast(1.23)"
              : "";
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        width: "100%",
        height: fit ? "100%" : undefined,
        aspectRatio: b.frame && !fit ? "100 / " + b.frame : undefined,
        background: "#fff",
      }}
    >
      <img
        src={b.src}
        crossOrigin="anonymous"
        alt={b.caption}
        draggable={false}
        style={{
          display: "block",
          width: "100%",
          height: b.frame || fit ? "100%" : "auto",
          objectFit: "cover",
          objectPosition: focus,
          filter:
            tone +
            " brightness(" +
            (b.brightness ?? 100) +
            "%) contrast(" +
            (b.contrast ?? 100) +
            "%)",
          transformOrigin: focus,
          transform:
            "scale(" +
            (b.zoom ?? 100) / 100 +
            ") rotate(" +
            (b.rotate ?? 0) +
            "deg)",
        }}
      />
      {["halftone", "copy", "camera"].includes(fx || "") && (
        <div
          aria-hidden
          style={{
            pointerEvents: "none",
            position: "absolute",
            inset: 0,
            background:
              fx === "halftone"
                ? "radial-gradient(#1119 1px,transparent 1.6px) 0 0/4px 4px"
                : fx === "camera"
                  ? "repeating-linear-gradient(transparent 0 3px,#142b36aa 3px 4px)"
                  : "repeating-linear-gradient(90deg, transparent 0 17%, #3030302e 17.3%, transparent 17.8%)",
          }}
        />
      )}
      {fx === "camera" && (
        <span
          style={{
            position: "absolute",
            right: 10,
            bottom: 9,
            color: "white",
            background: "#162022b0",
            padding: "2px 6px",
            font: "12px 'Share Tech Mono',monospace",
          }}
        >
          CAM 04 / REC
        </span>
      )}
    </div>
  );
}
