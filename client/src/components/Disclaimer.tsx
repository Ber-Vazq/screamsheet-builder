import { DISCLAIMER_FULL, DISCLAIMER_SHORT, ATTRIBUTION_TEXT } from "@shared/legalCopy";
import type { Artifact } from "@shared/artifact";
import { playerExample } from "@shared/discovery";
import { ArrowRight, Info } from "lucide-react";

/** Phase 7: fictional/parody notice. `compact` is the one-liner used near export buttons. */
export function ParodyDisclaimer({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <p
      className={`text-[11px] leading-snug text-muted-foreground flex items-start gap-1.5 ${className}`}
      data-testid={compact ? "disclaimer-compact" : "disclaimer"}
    >
      <Info className="w-3 h-3 mt-[2px] shrink-0" aria-hidden />
      <span>{compact ? `${DISCLAIMER_SHORT} Share responsibly.` : DISCLAIMER_FULL}</span>
    </p>
  );
}

/** Outside the player copy and all downloads. Legacy handouts have no preference. */
export function MadeWithLink({ artifact }: { artifact: Artifact }) {
  const credit = artifact.type === "sheet" ? artifact.settings.showAttribution : artifact.showAttribution;
  if (credit === false) return null;
  const [href, label] = playerExample(artifact);
  return (
    <a href={href} referrerPolicy="no-referrer" data-testid="link-made-with"
      className="group inline-flex min-h-11 flex-col items-center justify-center rounded px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <span className="text-sm text-muted-foreground">{ATTRIBUTION_TEXT}</span>
      <span className="inline-flex items-center gap-2 font-semibold text-primary underline-offset-4 group-hover:underline">
        {label} <ArrowRight className="size-4 shrink-0" aria-hidden />
      </span>
    </a>
  );
}
