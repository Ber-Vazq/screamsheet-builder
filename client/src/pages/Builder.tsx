import { useState,useEffect,useMemo } from "react";
import { useParams, useSearch } from "wouter";
import { getTemplate,newBlock } from "@/lib/templates";
import { sections,editPage,moveToPage,type PageAction } from "@shared/documentPages";
import type { Block } from "@shared/schema";
import PageTools from "@/components/builder/PageTools";
import { publicHandout } from "@shared/publicHandout";
import { readImage } from "@/lib/campaigns";
import { problem } from "@/lib/workspace";
import AppShell from "@/components/AppShell";
import { useSheetState } from "@/hooks/useSheetState";
import { useSheetPersistence, readSourceParams } from "@/hooks/useSheetPersistence";
import { useSheetExport } from "@/hooks/useSheetExport";
import BuilderToolbar from "@/components/builder/BuilderToolbar";
import EditTools from "@/components/builder/EditTools";
import SheetFormPanel from "@/components/builder/SheetFormPanel";
import BlockListEditor from "@/components/builder/BlockListEditor";
import PreviewPane from "@/components/builder/PreviewPane";
import { EditingBanner, ShareLinkPanel, SaveStatusBar, DraftRestoreBanner } from "@/components/builder/SaveStatus";
import { Pencil, Eye } from "lucide-react";
import { ConfirmFlash, useConfirmFlash } from "@/components/ConfirmFlash";
import { ParodyDisclaimer } from "@/components/Disclaimer";

type MobileTab = "edit" | "preview";

/**
 * Orchestration only: wires the three hooks to the builder components.
 *   useSheetState       -> the SheetArtifact being edited (no I/O)
 *   useSheetPersistence -> load, save, autosave, local drafts
 *   useSheetExport      -> PNG / PDF from the rendered sheet
 * Below `lg`, an Edit / Preview toggle shows one column at a time. The preview
 * stays mounted (moved off-screen) so PNG/PDF export works from either tab.
 */
export default function Builder() {
  const params = useParams();
  const search = useSearch();
  const tpl = getTemplate(params.template?.split("?")[0] ?? "nct-tech");
  const { editId, loadId } = readSourceParams(search);

  const state = useSheetState(tpl);
  const { sheet } = state;
  const { flash, show } = useConfirmFlash();
  const persistence = useSheetPersistence({
    tpl, editId, loadId, state,
    onSaved: (mode) => show(mode === "create" ? "Link ready" : "Changes saved", mode === "create" ? "Share it with your players" : "Same link, new content"),
  });
  const player=useMemo(()=>publicHandout(sheet),[sheet]);
  const exporter = useSheetExport(player.title, (kind) => show(kind === "png" ? "PNG exported" : "PDF exported", "Check your downloads"));
  const [tab, setTab] = useState<MobileTab>("edit");
  const [selected,select] = useState("");
  const [current,pick]=useState("");
  const [guides,guide]=useState(false);
  const parts=useMemo(()=>sections(sheet),[sheet]);
  const index=Math.max(0,parts.findIndex(s=>s.page.id===current));
  const active=parts[index];
  const offset=parts.slice(0,index).reduce((sum,s)=>sum+s.blocks.length,0);
  function add(type:Block["type"],i?:number,clone?:Block){
    const source=clone??newBlock(type,tpl);
    return state.addBlock(type,offset+(i??active.blocks.length),sheet.settings.pages?{...source,page:active.page.id}:source);
  }
  function choosePage(page:string){
    pick(page);select("");
    requestAnimationFrame(()=>{
      const node=document.querySelector<HTMLElement>('[data-print-page="'+CSS.escape(page)+'"]');
      const pane=node?.closest<HTMLElement>('[data-testid="preview-box"]');
      if(pane&&node)pane.scrollTop+=node.getBoundingClientRect().top-pane.getBoundingClientRect().top-16;
    });
  }
  function changePage(action:PageAction,block?:string){
    const next=editPage(sheet,active.page.id,action,block);
    state.history.apply(next.item);choosePage(next.id);
  }
  useEffect(()=>{
    const onPaste=async(e:ClipboardEvent)=>{
      const file=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith("image/"));
      if(!file||document.querySelector('[role="dialog"]'))return;
      e.preventDefault();
      try{
        const src=await readImage(file);
        const target=active.blocks.find(b=>b.id===selected&&b.type==="image");
        if(target)state.updateBlock(target.id,{src});
        else focusBlock(add("image",undefined,{id:"",type:"image",src,caption:""}));
      }catch(error){problem(error)}
    };
    window.addEventListener("paste",onPaste);
    return ()=>window.removeEventListener("paste",onPaste);
  });
  const focusBlock = (id:string) => {
    select(id);
    if (!id) return;
    const target=parts.find(s=>s.blocks.some(b=>b.id===id));
    if(target)pick(target.page.id);
    setTab("edit");
    requestAnimationFrame(()=>{
      const row = document.querySelector<HTMLElement>('[data-block-id="'+CSS.escape(id)+'"]');
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
        row?.animate([{outline:"2px solid currentColor"},{outline:"2px solid transparent"}],{duration:1000});
      row?.scrollIntoView({block:"center"});
      row?.querySelector<HTMLElement>("input,textarea,button[aria-expanded] + input")?.focus({preventScroll:true});
    });
  };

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
          onSave={persistence.save}
        />
      }
    >
      <ConfirmFlash flash={flash} />
      {tpl.unavailable && <p role="status" className="mb-4">Preset unavailable. Saved content keeps its layout; new blocks use neutral defaults.</p>}
      <div className="space-y-3 mb-4">
        <EditTools persistence={persistence} item={sheet} history={state.history} pages={()=>{if(!exporter.exporting)exporter.doExport("pages")}}
          preview={()=>{setTab("preview");requestAnimationFrame(()=>document.querySelector('[data-testid="pane-preview"]')?.scrollIntoView({block:"center"}))}}
          save={()=>{if(!persistence.isSaving)persistence.save(persistence.editingId?"update":"create")}}
          duplicate={selected?()=>{const i=sheet.blocks.findIndex(b=>b.id===selected);if(i>=0)focusBlock(state.addBlock(sheet.blocks[i].type,i+1,sheet.blocks[i]));}:undefined}
        />
        <SaveStatusBar
          status={persistence.status}
          autosaveEnabled={persistence.autosaveEnabled}
          isEditing={!!persistence.editingId}
          hasGmKey={persistence.hasGmKey}
          draftNote={persistence.draftNote}
          onRetry={persistence.retry}
        />
        <DraftRestoreBanner
          draft={persistence.draftOffer}
          onRestore={persistence.restoreDraft}
          onDiscard={persistence.discardDraft}
        />
        <div className="flex lg:hidden" role="tablist" aria-label="Builder view" data-testid="mobile-tabs">
          {tabBtn("edit", "Edit", Pencil)}
          {tabBtn("preview", "Preview", Eye)}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6">
        <div className={`min-w-0 space-y-5 ${tab === "edit" ? "" : "hidden lg:block"}`} data-testid="pane-edit">
          <EditingBanner editingId={persistence.editingId} />
          <SheetFormPanel
            title={sheet.title}
            setTitle={state.setTitle}
            branding={sheet.branding}
            setBranding={state.setBranding}
            settings={sheet.settings}
            setSettings={state.setSettings}
            categoryRaw={state.categoryRaw}
            setCategoryRaw={state.setCategoryRaw}
            commitCategories={state.commitCategories}
            isCustom={sheet.branding.logoStyle === "text" || sheet.branding.logoStyle === "custom-image"}
          />
          <PageTools sheet={sheet} parts={parts} index={index} pick={choosePage} action={changePage} apply={state.history.apply} guides={guides} guide={guide}/>
          <BlockListEditor
            pageIds={parts.map(p=>p.page.id)}
            onPage={(id,page)=>{
              if(!page)return changePage("break",id);
              state.history.apply(moveToPage(sheet,id,page));choosePage(page);
            }}
            selected={selected} onSelect={focusBlock}
            blocks={active.blocks}
            onUpdate={state.updateBlock}
            onAdd={add}
            onRemove={state.removeBlock}
            onMove={state.moveBlock}
            onReorder={state.reorderBlock}
            onImage={state.setBlockImage}
          />
          <ShareLinkPanel shareUrl={persistence.shareUrl} onCopy={persistence.copyLink} />
        </div>
        <div
          data-testid="pane-preview"
          onClick={e=>{
            const id=(e.target as Element).closest<HTMLElement>("[data-preview-id]")?.dataset.previewId;
            if(id)focusBlock(id);
          }}
          className={"[&_.ss-body>*]:cursor-pointer "+(tab === "preview" ? "" : "max-lg:fixed max-lg:top-0 max-lg:-left-[10000px] max-lg:w-[390px] max-lg:pointer-events-none")}
        >
          <PreviewPane sheet={player} sheetRef={exporter.sheetRef} guides={guides} selected={selected}/>
          <ParodyDisclaimer compact className="mt-3" />
        </div>
      </div>
    </AppShell>
  );
}
