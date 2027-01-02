import { channel, type Metric } from "@shared/traffic";

const prefix = "screamsheet:reach:";
const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);
const flag = import.meta.env.VITE_HANDOUT_METRICS;
export const respectPrivacy = navigator.doNotTrack === "1" ||
  (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
const enabled = !respectPrivacy && (flag === "true" || (loopback && flag === undefined));

function referral() {
  const query = new URLSearchParams(location.search);
  const tag = channel(query.get("src")) ?? channel(query.get("utm_source"));
  if (tag) return tag;
  if (!document.referrer) return;
  const host = new URL(document.referrer).hostname.replace(/^www\./, "");
  if (["google.com", "bing.com", "duckduckgo.com", "search.brave.com"].includes(host)) return "search";
  if (host === "discord.com" || host === "discord.gg") return "discord";
}

/** First touch for this page, never a raw referrer. A tag takes precedence on a new entry. */
export function arrive() {
  if (!enabled) return;
  try {
    const source = referral();
    if (source) sessionStorage.setItem(prefix + "source", source);
    return source ?? channel(sessionStorage.getItem(prefix + "source"));
  } catch { /* Protected browsing: omit measurement. */ }
}

/** No identifiers, cookies, offline queue, URLs or user-provided fields. No retries. */
export function count(action: Metric["action"], place: Metric["place"]) {
  if (!enabled || !navigator.onLine || (action === "open" && place === "workspace")) return;
  try {
    const slot = prefix + place + ":";
    const key = slot + action;
    if (sessionStorage.getItem(key)) return;
    const source = channel(sessionStorage.getItem(slot + "open"))
      ?? channel(sessionStorage.getItem(prefix + "source"))
      ?? (action === "guide" ? "guide" : "unknown");
    let milestone: Metric["milestone"] = "none";
    if (action === "export" || action === "copy") {
      if (!sessionStorage.getItem(prefix + "done")) milestone = "tab";
      else if (!sessionStorage.getItem(slot + "export") && !sessionStorage.getItem(slot + "copy")) milestone = "place";
      sessionStorage.setItem(prefix + "done", "1");
    }
    sessionStorage.setItem(key, source);
    const message: Metric = { action, source, place, milestone };
    void fetch("/api/reach", {
      method: "POST", mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(message), keepalive: true,
    }).catch(() => {});
  } catch { /* Storage and measurement are optional, never interrupt an export or a copy. */ }
}
