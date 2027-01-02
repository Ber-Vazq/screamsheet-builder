import { Switch, Route, Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Analytics } from "@vercel/analytics/react";
import { respectPrivacy } from "./lib/traffic";
import NotFound from "@/pages/not-found";
import { lazy, Suspense } from "react";
const Home = lazy(() => import("@/pages/Home"));
const NewHandout = lazy(() => import("@/pages/NewHandout"));
const Builder = lazy(() => import("@/pages/Builder"));
import ViewSheet from "@/pages/ViewSheet";
const TextBuilder = lazy(() => import("@/pages/TextBuilder"));
const EmailBuilder = lazy(() => import("@/pages/EmailBuilder"));
const Session=lazy(()=>import("@/pages/Session"));
const Present=lazy(()=>import("@/pages/Present"));

function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/new" component={NewHandout} />
      <Route path="/session" component={Session} />
      <Route path="/present/:id" component={Present} />
      <Route path="/build" component={Builder} />
      {/* Phase 8: text threads. Must come before /build/:template. */}
      <Route path="/build/text" component={TextBuilder} />
      <Route path="/build/text/:template" component={TextBuilder} />
      {/* Phase 9: email threads. Same rule. */}
      <Route path="/build/email" component={EmailBuilder} />
      <Route path="/build/email/:template" component={EmailBuilder} />
      <Route path="/build/:template" component={Builder} />
      <Route path="/s/:id" component={ViewSheet} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router
          hook={useHashLocation}
          aroundNav={(navigate, to, options) => {
            // The default hash navigator moves ?edit= into location.search
            // and retains it on subsequent routes. Keep document IDs local
            // to their hash, including when starting a new handout offline.
            if (/\?(edit|load)=/.test(to)) {
              if (options?.replace) location.replace("#" + to);
              else location.hash = to;
            } else navigate(to, options);
          }}
        >
          <Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}><AppRouter /></Suspense>
        </Router>
        {!respectPrivacy && <Analytics beforeSend={event =>
          /^#\/(s|present)\//.test(location.hash) || /[?&](edit|load)=/.test(location.hash)
            ? null : { ...event, url: location.origin + "/" }
        } />}
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
