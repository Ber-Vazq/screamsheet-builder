import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// App is dark-first cyberpunk.
document.documentElement.classList.add("dark");

if (!window.location.hash) {
  window.location.hash = "#/";
}

// Normalize previously bookmarked /?edit=ID#/build/... routes once. Never
// carry an old document ID over to a different handout.
const entry = new URL(location.href);
for (const key of ["edit", "load"]) {
  const id = entry.searchParams.get(key);
  if (id && entry.hash.startsWith("#/build/") && !entry.hash.includes("?"))
    entry.hash += "?" + key + "=" + encodeURIComponent(id);
  entry.searchParams.delete(key);
}
if (entry.href !== location.href) history.replaceState(history.state, "", entry);

createRoot(document.getElementById("root")!).render(<App />);
if(!/^#\/(s|present)\//.test(location.hash)){
  void import("./lib/workspace").then(m=>m.observeConnection());
}
