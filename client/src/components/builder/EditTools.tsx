import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Undo2, Redo2 } from "lucide-react";
import { saveSnapshot, downloadBackup } from "@/lib/studio";
import type { Artifact } from "@shared/artifact";
import { useToast } from "@/hooks/use-toast";

export default function EditTools({
  item,
  history,
  preview,
  save,
  duplicate,
  pages,
}: {
  pages: () => void;
  item: Artifact;
  history: {
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
  };
  preview: () => void;
  save: () => void;
  duplicate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { toast } = useToast();
  function launch() {
    setName(item.title);
    setOpen(true);
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        open ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        document.querySelector('[role="dialog"]')
      )
        return;
      const typing = (e.target as HTMLElement)?.closest(
        "input, textarea, [contenteditable=true],select",
      );
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        save();
      }
      if (key === "k") {
        e.preventDefault();
        launch();
      }
      if (key === "enter") {
        e.preventDefault();
        preview();
      }
      if (typing) return;
      if (key === "z" || key === "y") {
        e.preventDefault();
        if (e.shiftKey || key === "y") history.redo();
        else history.undo();
      }
      if (key === "d" && duplicate) {
        e.preventDefault();
        duplicate();
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  async function store() {
    try {
      await saveSnapshot(item, name.trim() || item.title);
      setOpen(false);
      toast({
        title: "Template saved on this device",
        description: "Open it under My templates on the home page.",
      });
    } catch {
      toast({
        title: "Storage unavailable. Download a backup instead.",
        variant: "destructive",
      });
    }
  }
  return (
    <div className="flex items-center flex-wrap gap-2 mb-3">
      <Button
        size="sm"
        variant="outline"
        onClick={history.undo}
        disabled={!history.canUndo}
      >
        <Undo2 className="w-4 h-4 mr-1" />
        Undo
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={history.redo}
        disabled={!history.canRedo}
      >
        <Redo2 className="w-4 h-4 mr-1" />
        Redo
      </Button>
      <Button size="sm" variant="ghost" onClick={launch}>
        Tools <kbd className="hidden sm:inline ml-2 text-xs">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-auto">
          <DialogTitle>Handout tools</DialogTitle>
          <DialogDescription>
            Save a version or reuse the layout and content. A template is a
            separate copy on this device.
          </DialogDescription>
          <Input
            aria-label="Template name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button onClick={store}>Save as template</Button>
          <Button variant="outline" onClick={() => downloadBackup(item)}>
            Download editable backup
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              pages();
            }}
          >
            Full-width PDF (multiple pages if needed)
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
              preview();
            }}
          >
            Open preview
          </Button>
          <p className="text-sm text-muted-foreground">
            Ctrl or ⌘ with S saves, Enter previews, Z undoes and Shift Z redoes.
            Text fields keep their own undo history.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
