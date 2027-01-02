import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { assignProfile, getWorkspace, isPacked, ownerRead, queueEdit, cacheHandout, gmHeaders, problem, outbox, syncOutbox, useWorkspace } from "@/lib/workspace";
import type { Workspace } from "@shared/studio";
import { nanoid } from "nanoid";
import { getGmKey } from "@/lib/gmKey";
import { localStart, releaseStart } from "@/lib/blank";
import { useToast } from "@/hooks/use-toast";
import type { Artifact } from "@shared/artifact";
import {
  deserializeStoredRecord,
  ArtifactDecodeError,
  type StoredRecord,
} from "@shared/artifactCodec";
import { buildWritePayload, chooseWriteTarget } from "@shared/writeMetadata";
import { UPGRADE_ON_SAVE } from "@/lib/featureFlags";
import { examplePlacement } from "@shared/traffic";
import { count } from "@/lib/traffic";
import {
  clearDraft,
  draftKey,
  readDraft,
  shouldOfferDraft,
  writeDraft,
  type Draft,
  type DraftWriteResult,
} from "@/lib/drafts";

export type SaveMode = "update" | "create";

/** Wait this long after the last edit before autosaving. */
export const AUTOSAVE_DELAY_MS = 2000;
/** Wait this long after the last edit before writing a local draft. */
const DRAFT_DELAY_MS = 700;

export type SaveStatusState =
  | { kind: "new" } // never saved, no edits
  | { kind: "unsaved" } // edits not saved to the server
  | { kind: "saving"; auto: boolean }
  | { kind: "saved"; at: number | null }
  | { kind: "queued" }
  | { kind: "error"; message: string };

/**
 * Phase 7: share links use the path /s/:id. That path serves link-preview tags
 * (title, description, image) for Discord/iMessage, then redirects to /#/s/:id.
 * Old /#/s/:id links keep working unchanged.
 */
export function shareUrlFor(id: string, origin = window.location.origin): string {
  return `${origin}/s/${encodeURIComponent(id)}`;
}

/**
 * Reads ?edit= / ?load= from the URL. This app uses hash routing, so the query
 * may live in the real search string OR inside the hash (#/build/x?edit=ID).
 */
export function readSourceParams(search: string) {
  const hashQuery = typeof window !== "undefined" ? window.location.hash.split("?")[1] ?? "" : "";
  const sp = new URLSearchParams(hashQuery || search);
  return { editId: sp.get("edit"), loadId: sp.get("load") };
}

/** What the persistence hook needs from a builder's in-memory data. */
export interface PersistenceAdapter<A extends Artifact> {
  /** Template id from the URL; it wins on save and is part of the hash. */
  templateId: string;
  /** The only artifact type this builder can open. */
  expectedType: A["type"];
  /** Word used in messages: "sheet" or "thread". */
  noun: string;
  current: A;
  apply:(item:A)=>void;
  /** Replace the in-memory artifact; asCopy = the ?load= flow. Returns what was set. */
  load: (a: A, asCopy: boolean) => A;
  /** Reset to the template's starting content. Returns what was set. */
  reset: () => A;
  /** Fingerprint of exactly what a save would persist. */
  hash: (a: A, templateId: string) => string;
}

/**
 * All network I/O for a builder (sheet or text thread):
 *  - loads an existing artifact (edit in place or copy) through the artifact codec
 *  - saves via POST (create / save as copy) or PUT (overwrite, same share link)
 *  - Phase 6: dirty tracking, debounced autosave, local draft recovery
 */
export function useArtifactPersistence<A extends Artifact>(opts: {
  adapter: PersistenceAdapter<A>;
  editId: string | null;
  loadId: string | null;
  /** Phase 7: called after a successful manual save (not autosave). */
  onSaved?: (mode: SaveMode) => void;
}) {
  const { adapter, editId, loadId } = opts;
  const { templateId, noun } = adapter;
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;
  const current = adapter.current;
  const onSavedRef = useRef(opts.onSaved);
  onSavedRef.current = opts.onSaved;
  const { toast } = useToast();
  // When set, Save overwrites this record instead of creating a new one.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  // Phase 5: schema version of the row being edited (0 = legacy, 1 = v1).
  const [storedVersion, setStoredVersion] = useState<number | null>(null);

  // --- Phase 6: dirty / saved tracking ---
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const currentHash = useMemo(() => adapter.hash(current, templateId), [current, templateId]);
  const currentHashRef = useRef(currentHash);
  currentHashRef.current = currentHash;
  /** Hash of the content last loaded or saved. null = still loading. dirty = currentHash !== baseHash. */
  const [baseHash, setBaseHash] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [privateChoice,setPrivateStart]=useState<boolean>();
  const [queued,setQueued]=useState(false);
  const revision=useRef<number|null>(null);
  const failedHashRef = useRef<string | null>(null);
  const [draftOffer, setDraftOffer] = useState<Draft | null>(null);
  const [draftNote, setDraftNote] = useState<DraftWriteResult | null>(null);

  const key = draftKey({ editId: editingId, loadId: editingId ? null : loadId, template: templateId });
  const keyRef = useRef(key);
  keyRef.current = key;

  const dirty = baseHash !== null && currentHash !== baseHash;
  const {owner,stages}=useWorkspace();
  const hasKey=!!owner;
  const privateStart = privateChoice ?? (!!loadId && stages[loadId] != null);
  const held = editingId && !editingId.startsWith("local_")
    ? stages[editingId] != null
    : privateStart;
  const autosaveEnabled = Boolean(editingId) && hasKey;

  const sourceId = editId ?? loadId;
  useEffect(()=>{
    const synced=(e:Event)=>{
      const {id,saved}=(e as CustomEvent<{id:string;saved:Artifact}>).detail;
      if(id!==editingId)return;
      revision.current=saved.updatedAt??saved.createdAt;
      setQueued(false);setEditingId(saved.id);setShareUrl(shareUrlFor(saved.id));setLastSavedAt(revision.current);
      if(id!==saved.id&&location.hash.includes("?edit="+id))
        window.history.replaceState(null,"",location.hash.replace("?edit="+id,"?edit="+saved.id));
    };
    window.addEventListener("handout-synced",synced);
    return ()=>window.removeEventListener("handout-synced",synced);
  },[editingId]);

  /** Record what was just loaded as "saved", and offer a newer local draft if one exists. */
  const startBaseline = (loaded: A, serverChangedAt: number | null, k: string) => {
    const h = adapterRef.current.hash(loaded, templateId);
    setBaseHash(h);
    const draft = readDraft(k);
    setDraftOffer(shouldOfferDraft(draft, h, serverChangedAt) ? draft : null);
  };

  // --- load ---
  useEffect(() => {
    let cancelled = false;
    setBaseHash(null);
    setDraftOffer(null);
    setSaveError(null);
    failedHashRef.current = null;
    setQueued(false);
    setPrivateStart(undefined);
    revision.current=null;
    if (sourceId) {
      ownerRead(sourceId)
        .then((raw) => {
          if (cancelled || !raw) return;
          const artifact = deserializeStoredRecord(raw as unknown as StoredRecord);
          if (artifact.type !== adapterRef.current.expectedType) {
            throw new ArtifactDecodeError(`This builder cannot edit a ${artifact.type}`, artifact.id);
          }
          const loaded = adapterRef.current.load(artifact as A, !editId);
          setEditingId(editId ? sourceId : null);
          setStoredVersion(editId ? artifact.version : null);
          const changedAt = editId ? artifact.updatedAt ?? artifact.createdAt ?? null : null;
          revision.current=changedAt;
          if(editId&&!navigator.onLine&&getGmKey())outbox(getGmKey()).then(list=>{
            if(cancelled)return;
            const pending=list.find(p=>p.item.id===sourceId);
            setQueued(!!pending);
            if(pending?.create)setPrivateStart(pending.body.held===true);
          }).catch(()=>{});
          setLastSavedAt(changedAt);
          startBaseline(loaded, changedAt, draftKey({ editId, loadId: editId ? null : loadId, template: templateId }));
        })
        .catch((err) => {
          if (cancelled) return;
          console.error(`[builder] failed to load ${noun}`, sourceId, err);
          toast({
            title: `Could not load ${noun}`,
            description: err instanceof ArtifactDecodeError ? err.message : `The ${noun} could not be opened.`,
            variant: "destructive",
          });
        });
    } else {
      const seed = localStart(templateId, adapterRef.current.expectedType);
      if (seed) {
        adapterRef.current.load(seed as A, false);
        setBaseHash("local-only");
        setDraftNote(writeDraft(draftKey({editId:null,loadId:null,template:templateId}),seed,adapterRef.current.hash(seed as A,templateId)));
        releaseStart(templateId);
      } else {
        const fresh = adapterRef.current.reset();
        startBaseline(fresh, null, draftKey({ editId: null, loadId: null, template: templateId }));
        count("open", examplePlacement(location.hash));
      }
      setEditingId(null);
      setStoredVersion(null);
      setLastSavedAt(null);
    }
    setShareUrl(editId&&!editId.startsWith("local_") ? shareUrlFor(editId) : null);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, editId, loadId]);

  // --- local draft: write while dirty, clear when clean ---
  useEffect(() => {
    if (baseHash === null || draftOffer || (!sourceId && current.template !== templateId)) return;
    if (!dirty) {
      clearDraft(key);
      setDraftNote(null);
      return;
    }
    const snapshot = adapterRef.current.current;
    const flush = () => writeDraft(key, snapshot, currentHash);
    setDraftNote(null);
    const t = setTimeout(() => setDraftNote(flush()), DRAFT_DELAY_MS);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pagehide", flush);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHash, dirty, key, draftOffer, baseHash]);

  // --- save ---
  const save = useMutation({
    networkMode:"always",
    mutationFn: async ({ mode }: { mode: SaveMode; auto: boolean }) => {
      const ownerKey = getGmKey();
      const isUpdate = mode === "update" && Boolean(editingId);
      // Phase 5: creates/copies write v1. Updates keep a legacy row legacy
      // unless UPGRADE_ON_SAVE (Release B) is on. The URL template wins,
      // matching pre-refactor behavior.
      const a = adapterRef.current.current;
      const target = chooseWriteTarget(isUpdate ? "update" : "create", storedVersion, UPGRADE_ON_SAVE, a.type);
      const isLocal=!!(isUpdate&&editingId?.startsWith("local_"));
      const body={ ...buildWritePayload(a,target),template:templateId,
        ...(isUpdate&&!isLocal?{expectedAt:revision.current}:{held}) };
      const payload = {...body, ownerKey };
      const sentHash = currentHashRef.current;
      const draftKeyAtSend = keyRef.current;
      if(!navigator.onLine||isLocal){
        if(!ownerKey||!await isPacked(ownerKey))throw Error("Reconnect to save, or prepare offline access from your library first.");
        const id=isUpdate?editingId!:"local_"+nanoid();
        const item={...a,id,template:templateId,updatedAt:revision.current,gmKeyScoped:true};
        await queueEdit(ownerKey,{item,body,create:!isUpdate||isLocal,token:nanoid(),profile:getWorkspace(ownerKey)?.desk.active});
        return {raw:item as unknown as StoredRecord,mode:isUpdate?"update" as const:"create" as const,sentHash,draftKeyAtSend,offline:true,ownerKey,held};
      }
      const res = isUpdate
        ? await apiRequest("PUT", `/api/screamsheets/${encodeURIComponent(editingId!)}`, payload,gmHeaders(ownerKey))
        : await apiRequest("POST", "/api/screamsheets", payload);
      return { raw: (await res.json()) as StoredRecord, mode: isUpdate ? ("update" as const) : ("create" as const), sentHash, draftKeyAtSend,offline:false,ownerKey,held };
    },
    onSuccess: ({ raw, mode, sentHash, draftKeyAtSend,offline,ownerKey,held }, { auto }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/screamsheets"] });
      const id = String(raw.id);
      // The response is the saved artifact; remember its version for the next save.
      if (typeof raw.version === "number") setStoredVersion(raw.version);
      setBaseHash(sentHash);
      if(!offline)revision.current=Number(raw.updatedAt??raw.createdAt);
      setLastSavedAt(revision.current);
      setQueued(offline);
      setSaveError(null);
      failedHashRef.current = null;
      // Only drop the draft if nothing changed while the request was in flight.
      if (currentHashRef.current === sentHash) clearDraft(draftKeyAtSend);
      else if (mode === "create") {
        const nextKey = draftKey({ editId: id, loadId: null, template: templateId });
        const result = writeDraft(nextKey, adapterRef.current.current, currentHashRef.current);
        if (result === "saved") clearDraft(draftKeyAtSend);
        setDraftNote(result);
      }
      setShareUrl(id.startsWith("local_")?null:shareUrlFor(id));
      // After a create, switch into edit mode so later saves overwrite it.
      if (mode === "create") {
        setEditingId(id);
        setPrivateStart(held);
        if(held&&!offline)queryClient.setQueryData<Workspace>(["studio",ownerKey],w=>
          w && {...w,stages:{...w.stages,[id]:0}});
      }
      setDraftOffer(null);
      if(offline){
        if(navigator.onLine)syncOutbox(ownerKey).catch(problem);
        return;
      }
      if(ownerKey){
        cacheHandout(ownerKey,raw as unknown as Artifact).catch(problem);
        if(mode==="create")assignProfile(ownerKey,id).catch(problem);
        queryClient.invalidateQueries({queryKey:["studio",ownerKey]});
      }
      if (auto) return; // autosave: inline status only, no toast
      if(held){
        toast({title:"Saved for the GM only",description:"Player access is paused until you reveal this handout."});
        return;
      }
      onSavedRef.current?.(mode);
      const updated = mode === "update";
      const filed = getGmKey()
        ? updated
          ? "Changes saved. The same shareable link now shows your updates."
          : "Saved under your GM key. Shareable link is ready below. Further edits save automatically."
        : "Saved. Tip: set a GM key on the home page first so this shows up in your private library. Shareable link is ready below.";
      toast({ title: updated ? "Updated" : "Saved", description: filed });
    },
    onError: (err, { auto }) => {
      const fallback = noun === "sheet" ? "Could not save the screamsheet." : `Could not save the ${noun}.`;
      const msg = err instanceof Error ? err.message.replace(/^\d+:\s*/, "") : fallback;
      setSaveError(msg || fallback);
      failedHashRef.current = currentHashRef.current;
      if (!auto) {
        toast({ title: "Save failed", description: `${fallback} Keep this tab open and retry.`, variant: "destructive" });
      }
    },
  });
  const savingRef = useRef(false);
  savingRef.current = save.isPending;

  // --- autosave: saved sheet + GM key + dirty, 2 s after the last edit ---
  useEffect(() => {
    if (!autosaveEnabled || !dirty || draftOffer || save.isPending) return;
    if (failedHashRef.current === currentHash) return; // don't hammer a failing save; retry on next edit or button
    const t = setTimeout(() => {
      if (!savingRef.current) save.mutate({ mode: "update", auto: true });
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHash, autosaveEnabled, dirty, draftOffer, save.isPending]);

  // --- warn before leaving with unsaved edits ---
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const restoreDraft = useCallback(() => {
    if (!draftOffer) return;
    const cur = adapterRef.current.current;
    if (draftOffer.sheet.type !== cur.type) {
      setDraftOffer(null);
      return;
    }
    adapterRef.current.load({ ...cur, ...(draftOffer.sheet as A), id: cur.id, shareSlug: cur.shareSlug }, false);
    setDraftOffer(null); // baseHash unchanged -> restored edits show as unsaved (and autosave if enabled)
  }, [draftOffer]);

  const discardDraft = useCallback(() => {
    clearDraft(keyRef.current);
    setDraftOffer(null);
  }, []);

  const copyLink = async () => {
    if (shareUrl) {
      const place = examplePlacement(location.hash);
      try {
        await navigator.clipboard.writeText(shareUrl);
      } catch {
        toast({ title: "Select the link and copy it manually", variant: "destructive" });
        return;
      }
      count("copy", place);
      toast({ title: "Copied", description: "Share link copied to clipboard." });
    }
  };

  const status: SaveStatusState = save.isPending
    ? { kind: "saving", auto: Boolean(save.variables?.auto) }
    : saveError && dirty
      ? { kind: "error", message: saveError }
      : dirty
        ? { kind: "unsaved" }
        : queued ? {kind:"queued"}
        : editingId
          ? { kind: "saved", at: lastSavedAt }
          : { kind: "new" };

  return {
    privateStart,setPrivateStart,held,queued,
    applyContent:(item:Artifact)=>{
      const cur=adapterRef.current.current;
      if(item.type===cur.type)adapterRef.current.apply({...item,id:cur.id,shareSlug:cur.shareSlug,template:cur.template} as A);
    },
    editingId,
    shareUrl,
    isSaving: save.isPending,
    save: (mode: SaveMode) => save.mutate({ mode, auto: false }),
    retry: () => save.mutate({ mode: editingId ? "update" : "create", auto: false }),
    copyLink,
    status,
    dirty,
    autosaveEnabled,
    hasGmKey: hasKey,
    draftOffer,
    draftNote,
    restoreDraft,
    discardDraft,
  };
}
