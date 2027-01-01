import { useMemo, useState } from "react";
import { publicHandout } from "@shared/publicHandout";
import { useParams, useSearch } from "wouter";
import AppShell from "@/components/AppShell";
import { useEditorNavigation } from "@/hooks/useEditorNavigation";
import FitWidth from "@/components/builder/FitWidth";
import { MAX_MESSAGES } from "@shared/threadCodec";
import { getEmailTemplate } from "@/lib/emailTemplates";
import { useEmailThreadState } from "@/hooks/useEmailThreadState";
import { useArtifactPersistence, readSourceParams, type PersistenceAdapter } from "@/hooks/useArtifactPersistence";
import { useSheetExport } from "@/hooks/useSheetExport";
import { emailThreadContentHash } from "@/lib/sheetSnapshot";
import type { EmailThreadArtifact } from "@shared/artifact";
import BuilderToolbar from "@/components/builder/BuilderToolbar";
import EditTools from "@/components/builder/EditTools";
import { EditingBanner, ShareLinkPanel, SaveStatusBar, DraftRestoreBanner } from "@/components/builder/SaveStatus";
import EmailComposerPanel from "@/components/email/EmailComposerPanel";
import QuotedThreadEditor from "@/components/email/QuotedThreadEditor";
import EmailThreadRenderer, { EMAIL_WIDTH } from "@/components/email/EmailThreadRenderer";
import { ConfirmFlash, useConfirmFlash } from "@/components/ConfirmFlash";
import { ParodyDisclaimer } from "@/components/Disclaimer";
import { Pencil, Eye } from "lucide-react";

type MobileTab = "edit" | "preview";

/**
 * Phase 9: builder for fake email threads. Same layout and save behavior as
 * the sheet and text builders (status bar, autosave, drafts, share link).
 */
export default function EmailBuilder() {
  const params = useParams();
  const search = useSearch();
  const tpl = getEmailTemplate(params.template?.split("?")[0]);
  const { editId, loadId } = readSourceParams(search);

  const state = useEmailThreadState(tpl);
  const { thread } = state;
  const { flash, show } = useConfirmFlash();
  const adapter: PersistenceAdapter<EmailThreadArtifact> = {
    templateId: tpl.id,
    expectedType: "emailThread",
    noun: "thread",
    current: thread,
    load: state.loadArtifact,
    apply:state.history.apply,
    reset: () => state.resetToTemplate(tpl),
    hash: emailThreadContentHash,
  };
  const persistence = useArtifactPersistence({
    adapter, editId, loadId,
    onSaved: (mode) => show(mode === "create" ? "Link ready" : "Changes saved", mode === "create" ? "Share it with your players" : "Same link, new content"),
  });
  const player=useMemo(()=>publicHandout(thread),[thread]);
  const exporter = useSheetExport(player.title, (kind) => show(kind === "png" ? "PNG exported" : "PDF exported", "Check your downloads"));
  const [tab, setTab] = useState<MobileTab>("edit");
  const nav=useEditorNavigation(thread,tab,setTab);

  const tabBtn = (t: MobileTab, label: string, Icon: typeof Pencil) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => setTab(t)}
      data-testid={`tab-${t}`}
      className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs uppercase tracking-widest font-semibold border transition-colors ${
        tab === t ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-card-border"
      }`}
    >
      <Icon className="w-3.5 h-3.5" /> {label}
    </button>
  );

  return (
    <AppShell
      actions={
        <BuilderToolbar
          exporting={exporter.exporting}
          onExport={exporter.doExport}
          isSaving={persistence.isSaving}
          isEditing={!!persistence.editingId}
          held={persistence.held}
          onSave={persistence.save}
        />
      }
    >
      <ConfirmFlash flash={flash} />
      <div className="space-y-3 mb-4" data-testid="email-builder">
        <EditTools persistence={persistence} item={thread} history={state.history} pages={()=>{if(!exporter.exporting)exporter.doExport("pages")}}
          navigation={nav} preview={nav.showPreview}
          duplicate={nav.selected&&thread.messages.length<MAX_MESSAGES?()=>state.duplicateMessage(nav.selected):undefined}
          extras={[{label:"Add blank email",run:()=>state.addMessage("blank"),disabled:thread.messages.length>=MAX_MESSAGES}]}
          save={()=>{if(!persistence.isSaving)persistence.save(persistence.editingId?"update":"create")}}
        />
        <SaveStatusBar
          status={persistence.status}
          autosaveEnabled={persistence.autosaveEnabled}
          isEditing={!!persistence.editingId}
          held={persistence.held}
          hasGmKey={persistence.hasGmKey}
          draftNote={persistence.draftNote}
          onRetry={persistence.retry}
        />
        <DraftRestoreBanner draft={persistence.draftOffer} onRestore={persistence.restoreDraft} onDiscard={persistence.discardDraft} />
        <div className="flex lg:hidden" role="tablist" aria-label="Builder view" data-testid="mobile-tabs">
          {tabBtn("edit", "Edit", Pencil)}
          {tabBtn("preview", "Preview", Eye)}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6">
        <div {...nav.editor} className={`min-w-0 space-y-5 ${tab === "edit" ? "" : "hidden lg:block"}`} data-testid="pane-edit">
          <EditingBanner editingId={persistence.editingId} noun="thread" />
          <EmailComposerPanel state={state} />
          <QuotedThreadEditor state={state} />
          <ShareLinkPanel shareUrl={persistence.shareUrl} held={persistence.held} onCopy={persistence.copyLink} />
        </div>
        <div
          data-testid="pane-preview"
          {...nav.preview}
          className={"min-w-0 lg:sticky lg:top-20 lg:self-start "+(tab === "preview" ? "" : "max-lg:fixed max-lg:top-0 max-lg:-left-[10000px] max-lg:w-[390px] max-lg:pointer-events-none")}
        >
          <div className="lg:sticky lg:top-4">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Player preview</div>
            <div data-preview-scroll className="overflow-auto max-h-[78vh]">
            <FitWidth width={EMAIL_WIDTH}>
              <div className="shadow-[0_0_0_1px_hsl(var(--border)),0_18px_48px_rgba(0,0,0,0.45)]">
                <EmailThreadRenderer thread={player} ref={exporter.sheetRef} />
              </div>
            </FitWidth>
            </div>
            <ParodyDisclaimer compact className="mt-3" />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
