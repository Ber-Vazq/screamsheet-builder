import { inject } from "@vercel/analytics";
import { guides } from "@shared/discovery";
import { arrive, count, respectPrivacy } from "./lib/traffic";

// Static HTML is complete without this enhancement. Preserve only a recognized
// campaign label for people opening an example in another tab.
const guide = guides.find(g => g.id === document.body.dataset.guide);
if (guide && !respectPrivacy) {
  const label = arrive();
  count("guide", guide.id);
  const link = document.querySelector<HTMLAnchorElement>("a[data-example]");
  if (link && label) link.search = "?src=" + label;
  inject({ beforeSend: event => ({ ...event, url: location.origin + "/" + guide.slug }) });
}
