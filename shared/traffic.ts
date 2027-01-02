import { guides, type Guide } from "./discovery.js";

export const channels = ["discord", "downlink", "nexus", "directory", "player", "search", "guide", "unknown"] as const;
type Channel = (typeof channels)[number];
export type Placement = Guide["id"] | "proclamation" | "workspace";
export type Metric = {
  action: "guide" | "open" | "export" | "copy";
  source: Channel;
  place: Placement;
  // A tab's first success is also the first at this placement.
  milestone: "none" | "place" | "tab";
};

export function channel(value: unknown): Channel | undefined {
  return channels.find(label => label === value);
}

export function examplePlacement(hash: string): Placement {
  if (hash === "#/build/lantern-port-v1") return "proclamation";
  return guides.find(g => hash === "#/build/" + g.route)?.id ?? "workspace";
}

/** Only a same-origin, fixed-size JSON message. Reject extras instead of redacting them. */
export function readMetric(headers: Record<string, string | string[] | undefined>, body: unknown): Metric | null {
  if (headers["sec-fetch-site"] !== "same-origin" ||
      ["authorization", "cookie", "referer", "x-gm-key"].some(key => headers[key] !== undefined) ||
      !/^application\/json(?:\s*;|$)/i.test(String(headers["content-type"])) ||
      Number(headers["content-length"] ?? 0) > 256) return null;
  if (!body || typeof body !== "object" || Object.keys(body).sort().join() !== "action,milestone,place,source") return null;
  const { action, source, place, milestone } = body as Metric;
  const guide = guides.some(g => g.id === place);
  if (!channel(source) || (!guide && place !== "proclamation" && place !== "workspace")) return null;
  if (action === "guide" || action === "open") {
    if (milestone !== "none" || place === "workspace" || (action === "guide" && !guide)) return null;
  } else if ((action !== "copy" && action !== "export") || !["none", "place", "tab"].includes(milestone)) {
    return null;
  }
  return { action, source, place, milestone };
}
