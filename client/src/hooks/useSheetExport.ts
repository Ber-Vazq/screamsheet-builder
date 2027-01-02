import { useRef, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { examplePlacement } from "@shared/traffic";
import { count } from "@/lib/traffic";

export type ExportKind = "png" | "pdf" | "pages";

/** Holds the ref to the rendered sheet DOM node and runs PNG/PDF export. */
export function useSheetExport(title: string, onDone?: (kind: ExportKind) => void) {
  const { toast } = useToast();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const doExport = async (kind: ExportKind) => {
    if (!sheetRef.current) return;
    const place = examplePlacement(location.hash);
    setExporting(true);
    try {
      const { exportPng, exportPdf } = await import("@/lib/exportSheet");
      if (kind === "png") await exportPng(sheetRef.current, title);
      else await exportPdf(sheetRef.current, title, kind==="pages");
      count("export", place);
      onDone?.(kind);
    } catch (e) {
      toast({ title: "Export failed", description: String(e), variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  return { sheetRef, exporting, doExport };
}
