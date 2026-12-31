import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

type Flash = { label: string; sub?: string; n: number; holdMs: number };

// The timeout clears the status even when animations are disabled.
export function useConfirmFlash(holdMs = 1400) {
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback(
    (label: string, sub?: string) => {
      clearTimeout(timer.current);
      setFlash((f) => ({ label, sub, n: (f?.n ?? 0) + 1, holdMs }));
      timer.current = setTimeout(() => setFlash(null), holdMs);
    },
    [holdMs],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { flash, show };
}

// Editors already announce the result with a toast. The public reader has no toast.
export function ConfirmFlash({
  flash,
  announce = false,
}: {
  flash: Flash | null;
  announce?: boolean;
}) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4"
      role={announce ? "status" : undefined}
      aria-hidden={!announce}
    >
      {flash && (
        <div
          key={flash.n}
          data-testid="confirm-flash"
          style={{ animationDuration: flash.holdMs + "ms" }}
          className="ss-confirm border-2 border-primary bg-background/90 backdrop-blur px-5 py-2 hud-panel"
        >
          <div
            className="flex items-center gap-2 text-primary font-bold uppercase tracking-[0.3em] text-sm"
            style={{ fontFamily: "'Orbitron',sans-serif" }}
          >
            <Check className="w-4 h-4" aria-hidden /> {flash.label}
          </div>
          {flash.sub && (
            <div className="text-[11px] text-muted-foreground text-center mt-0.5 tracking-wide">
              {flash.sub}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
