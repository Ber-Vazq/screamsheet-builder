import { createRoot } from "react-dom/client";
import App from "./App";
import { arrive } from "./lib/traffic";
import "./index.css";

// App is dark-first cyberpunk.
document.documentElement.classList.add("dark");

if (!window.location.hash) {
  window.location.hash = "#/";
}

// Normalize previously bookmarked /?edit=ID#/build/... routes once. Never
// carry an old document ID over to a different handout.
const entry = new URL(location.href);
if (!/^#\/(s|present)\//.test(entry.hash)) arrive();
entry.searchParams.delete("src");
entry.searchParams.delete("utm_source");
for (const key of ["edit", "load"]) {
  const id = entry.searchParams.get(key);
  if (id && entry.hash.startsWith("#/build/") && !entry.hash.includes("?"))
    entry.hash += "?" + key + "=" + encodeURIComponent(id);
  entry.searchParams.delete(key);
}
if (entry.href !== location.href) history.replaceState(history.state, "", entry);

function updateIndexing() {
  const previous = document.querySelector('meta[name="robots"]');
  if (location.hash === "#/" || !location.hash) previous?.remove();
  else if (!previous) {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.append(meta);
  }
}
updateIndexing();
window.addEventListener("hashchange", updateIndexing);

createRoot(document.getElementById("root")!).render(<App />);
if(!/^#\/(s|present)\//.test(location.hash)){
  void import("./lib/workspace").then(m=>m.observeConnection());
}
