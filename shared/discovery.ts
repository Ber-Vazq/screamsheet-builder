import type { Artifact } from "./artifact.js";

// Public routes only. Never turn a saved template name, URL or share ID into a link.
export const guides = [
  { id: "text", slug: "rpg-text-message-generator", label: "Text messages", route: "text/text-cyber" },
  { id: "newspaper", slug: "rpg-newspaper-generator", label: "Newspapers", route: "nct-tech" },
  { id: "email", slug: "rpg-email-generator", label: "Emails", route: "email/email-fixer-intel" },
  { id: "fantasy", slug: "fantasy-newspaper-generator", label: "Fantasy gazettes", route: "saltmere-v1" },
  { id: "handout", slug: "gm-handout-generator", label: "GM handouts", route: "relay-nine-v1" },
  { id: "session", slug: "session-reveals", label: "Session reveals", route: "night-mail-v1" },
] as const;

export type Guide = (typeof guides)[number];

export function exampleLink(id: Guide["id"] | "proclamation", source: "player" | "guide") {
  const route = id === "proclamation" ? "lantern-port-v1" : guides.find(g => g.id === id)!.route;
  return "/?src=" + source + "#/build/" + route;
}

export function playerExample(a: Artifact) {
  if (a.type === "textThread") return [exampleLink("text", "player"), "Make a conversation like this"];
  if (a.type === "emailThread") return [exampleLink("email", "player"), "Create your own classified email"];
  switch (a.template) {
    case "lantern-port-v1": return [exampleLink("proclamation", "player"), "Create your own proclamation"];
    case "saltmere-v1": return [exampleLink("fantasy", "player"), "Create your own fantasy newspaper"];
    case "relay-nine-v1": return [exampleLink("handout", "player"), "Create your own station bulletin"];
    case "session-index":
    case "night-mail-v1": return [exampleLink("session", "player"), "Make a clue to reveal"];
    default: return [exampleLink("newspaper", "player"), "Create your own newspaper"];
  }
}
