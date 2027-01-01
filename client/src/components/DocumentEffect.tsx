import type { CSSProperties } from "react";
import type { SheetSettings } from "@shared/schema";

export const effects = {
  Cyberpunk: {
    glitch: "Glitch",
    corrupt: "Digital corruption",
    error: "Transmission errors",
    stamp: "Corporate stamp",
    security: "Security overlay",
  },
  Fantasy: {
    seal: "Wax seal",
    crest: "Royal insignia",
    ink: "Ink splatters",
    script: "Handwritten note",
    burn: "Burned parchment",
  },
  Horror: {
    coffee: "Coffee stains",
    torn: "Torn edges",
    noise: "Photocopy noise",
    blood: "Bloodstains",
  },
  "Science fiction": {
    holo: "Holographic grid",
    interference: "Signal interference",
    diagnostic: "Diagnostic marks",
    warning: "Warning overlay",
    data: "Data corruption",
  },
};
const scan =
  "repeating-linear-gradient(transparent 0 3px,rgba(0,20,32,.22) 3px 4px)";
const pixel = (n: number) => Array.from({ length: n }, (_, i) => i);
function Splatter({ color }: { color: string }) {
  return (
    <svg
      width="240"
      height="245"
      style={{ position: "absolute", bottom: 0, right: 0 }}
      viewBox="0 0 240 245"
      fill={color}
    >
      {pixel(41).map((i) => (
        <ellipse
          key={i}
          cx={188 + Math.cos(i * 5) * i * 3.9}
          cy={185 + Math.sin(i * 3.2) * i * 4.5}
          rx={i % 13 ? (i % 4) + 0.5 : 17}
          ry={i % 13 ? (i % 5) + 1 : 12}
          transform={"rotate(" + i * 15 + " 188 185)"}
        />
      ))}
    </svg>
  );
}
export function DocumentEffect({ settings: s }: { settings: SheetSettings }) {
  if (!s.effect) return null;
  const k = s.effect,
    label = s.effectText?.trim();
  const fill: CSSProperties = {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
  };
  const font: CSSProperties = {
    fontFamily: "'Share Tech Mono',monospace",
    fontSize: 14,
  };
  const stamp: CSSProperties = {
    position: "absolute",
    right: 43,
    bottom: 92,
    transform: "rotate(-12deg)",
    maxWidth: "55%",
    overflowWrap: "anywhere",
  };
  const signal = k === "corrupt" || k === "data" || k === "glitch";
  return (
    <div
      aria-hidden
      style={{
        ...fill,
        overflow: "hidden",
        opacity: (s.intensity ?? 45) / 100,
        color: "#701a26",
        zIndex: 2,
      }}
    >
      {signal &&
        pixel(k === "glitch" ? 14 : 44).map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              background:
                i % 3 === 0 ? "#d62762" : k === "data" ? "#265470" : "#18afc9",
              height: 1 + (i % 5),
              width: (k === "glitch" ? 100 : 7) + ((i * 17) % 107),
              left: ((i * 17) % 97) + "%",
              top: ((i * 37) % 100) + "%",
              opacity: k === "glitch" ? 0.65 : 0.45,
              boxShadow: k === "glitch" ? "14px 4px #46297f" : undefined,
            }}
          />
        ))}
      {(k === "error" || k === "security" || k === "interference") && (
        <div style={{ ...fill, backgroundImage: scan }} />
      )}
      {k === "error" && (
        <div
          style={{
            ...font,
            position: "absolute",
            right: 26,
            bottom: 42,
            color: "#89ffea",
            background: "#1e2838",
            padding: "5px 12px",
          }}
        >
          {label || "ERR 07 / PACKET LOST"}
        </div>
      )}
      {k === "interference" && (
        <div
          style={{
            ...fill,
            background:
              "repeating-linear-gradient(176deg,transparent 0 105px,#73879f 117px,transparent 128px)",
          }}
        />
      )}
      {k === "security" && (
        <div
          style={{
            ...fill,
            inset: 16,
            border: "3px double #7c1829",
            ...font,
            padding: 8,
            display: "flex",
            alignItems: "end",
          }}
        >
          {label || "RESTRICTED / INTERNAL COPY"}
        </div>
      )}
      {k === "stamp" && (
        <div
          style={{
            ...stamp,
            fontSize: 44,
            letterSpacing: 3,
            fontWeight: 700,
            border: "7px double",
            padding: "0 15px",
            lineHeight: 1.5,
          }}
        >
          {label || "CLASSIFIED"}
        </div>
      )}
      {(k === "seal" || k === "crest") && (
        <div
          style={{
            ...stamp,
            borderRadius: "50%",
            width: 108,
            height: 108,
            background: k === "seal" ? "#861f27" : "transparent",
            color: k === "seal" ? "#ffc581" : "#87561b",
            border: "8px double",
            textAlign: "center",
            fontSize: 68,
            fontFamily: "Georgia,serif",
            lineHeight: "88px",
          }}
        >
          {label?.slice(0, 2) || "R"}
        </div>
      )}
      {k === "ink" && <Splatter color="#182839" />}
      {k === "blood" && <Splatter color="#78091c" />}
      {k === "script" && (
        <div
          style={{
            ...stamp,
            fontFamily: "'Special Elite',cursive",
            fontSize: 30,
            color: "#1c3664",
            textDecoration: "underline",
          }}
        >
          {label || "Meet at dusk."}
        </div>
      )}
      {k === "burn" && (
        <div
          style={{
            ...fill,
            boxShadow: "inset 0 0 65px 15px #481d01",
            background:
              "radial-gradient(ellipse at bottom left,#471f09 0%,#ae7324 6%,transparent 20%)",
          }}
        />
      )}
      {k === "coffee" && (
        <div
          style={{
            ...stamp,
            borderRadius: "50%",
            width: 216,
            height: 195,
            border: "7px solid #885021",
            boxShadow: "0 1px 9px #824315, inset 0 0 12px #6f4126",
            background:
              "radial-gradient(ellipse at bottom,rgba(125,63,12,.23),transparent)",
          }}
        />
      )}
      {k === "torn" && (
        <svg
          width="100%"
          height="100%"
          style={fill}
          preserveAspectRatio="none"
          viewBox="0 0 816 1056"
          fill="#383431"
        >
          <polygon
            points={
              "0,0 0,1056 " +
              pixel(89)
                .map(
                  (i) =>
                    Math.abs(Math.cos(i * 33)) * 13 + "," + (1056 - i * 12),
                )
                .join(" ")
            }
          />
          <polygon
            points={
              "816,0 816,1056 " +
              pixel(89)
                .map(
                  (i) =>
                    816 -
                    Math.abs(Math.sin(i * 19)) * 17 +
                    "," +
                    (1056 - i * 12),
                )
                .join(" ")
            }
          />
        </svg>
      )}
      {k === "noise" && (
        <svg width="100%" height="100%" style={fill}>
          <filter id="copy-grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".9"
              numOctaves={3}
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect
            width="100%"
            height="100%"
            filter="url(#copy-grain)"
            opacity=".6"
          />
        </svg>
      )}
      {k === "holo" && (
        <div
          style={{
            ...fill,
            backgroundImage:
              "linear-gradient(#25aaba77 1px,transparent 1px),linear-gradient(90deg,#25aaba77 1px,transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
      )}
      {k === "diagnostic" &&
        pixel(11).map((i) => (
          <div
            key={i}
            style={{
              ...font,
              position: "absolute",
              left: 3,
              top: i * 9 + 1 + "%",
              borderTop: "2px solid #145d71",
              color: "#145d71",
            }}
          >
            {String(i * 10).padStart(2, "0")}
          </div>
        ))}
      {k === "warning" && (
        <div
          style={{
            position: "absolute",
            inset: "auto 0 0",
            height: 24,
            background:
              "repeating-linear-gradient(-45deg,#ffb300 0 15px,#161611 15px 30px)",
          }}
        />
      )}
    </div>
  );
}
