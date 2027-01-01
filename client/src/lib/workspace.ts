import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createStore, get, set, del, keys, update } from "idb-keyval";
import { nanoid } from "nanoid";
import type { Artifact } from "@shared/artifact";
import type { Summary, LibraryPage } from "@shared/library";
import {
  emptyWorkspace,
  type Desk,
  type Workspace,
  type StudioCommand,
} from "@shared/studio";
import { getGmKey } from "./gmKey";
import { queryClient, apiRequest } from "./queryClient";
import { toast } from "@/hooks/use-toast";

export const library = "/api/screamsheets";
const store = createStore("handout-device-v2", "workspace");
const query = (key: string) => ["studio", key];
export const gmHeaders = (owner: string) => ({
  "X-GM-Key": encodeURIComponent(owner),
});
export function errorText(e: unknown) {
  return e instanceof Error ? e.message.slice(0, 180) : "Please try again.";
}
export function problem(e: unknown) {
  toast({
    title: "Could not finish that action",
    description: errorText(e),
    variant: "destructive",
  });
}
export async function studio<T = unknown>(
  action: StudioCommand,
  key = getGmKey(),
): Promise<T> {
  if (!key) throw Error("Unlock a GM library first.");
  const res = await fetch("/api/studio", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...gmHeaders(key) },
    body: JSON.stringify(action),
    cache: "no-store",
  });
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => ({}))).error ||
        "Studio unavailable. Retry when connected.",
    );
  return res.json();
}
// Partition device data by GM without writing raw keys into exported files or database keys.
async function prefix(key: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return (
    Array.from(new Uint8Array(hash), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("") + ":"
  );
}
async function local<T>(key: string, slot: string) {
  return get<T>((await prefix(key)) + slot, store);
}
export async function remember(key: string, slot: string, value: unknown) {
  return set((await prefix(key)) + slot, value, store);
}
export async function clearPack(key: string) {
  const dir = await prefix(key);
  const names = (await keys<string>(store)).filter((k) => k.startsWith(dir));
  if (names.some((k) => k.startsWith(dir + "pending:")))
    throw Error("Sync outstanding edits before removing this offline copy.");
  await Promise.all(names.map((k) => del(k, store)));
  if (
    !(await keys<string>(store)).some((k) => k.endsWith(":packed")) &&
    "caches" in window
  ) {
    await caches.delete("screamsheet-static-v1");
    const worker = await navigator.serviceWorker?.getRegistration("/");
    if (worker?.active?.scriptURL === location.origin + "/offline.js")
      await worker.unregister();
  }
}
export async function preparePack(
  owner: string,
  report: (message: string) => void,
) {
  if (!navigator.onLine || !owner)
    throw Error("Connect to prepare your offline copy.");
  if (!("serviceWorker" in navigator && "caches" in window))
    throw Error("Use a secure browser window with offline storage enabled.");
  if ((await outbox(owner)).length)
    throw Error("Resolve unsynced handouts first.");
  report("Saving editor, fonts and templates…");
  const files: string[] = await (
    await fetch("/offline-files.json", { cache: "no-store" })
  ).json();
  if (!files.length || !files.every((x) => /^(assets|fonts)\//.test(x)))
    throw Error("Offline editor unavailable in this build.");
  const cache = await caches.open("screamsheet-static-v1");
  const urls = ["/", ...files.map((x) => "/" + x)];
  await cache.addAll(urls.map((url) => new Request(url, { cache: "reload" })));
  await navigator.serviceWorker.register("/offline.js");
  await navigator.serviceWorker.ready;
  const w = await loadDesk(owner);
  const titles = await libraryItems(owner);
  let i = 0;
  const total = titles.length + w.resources.length;
  const write = async (slot: string, value: unknown) => {
    if (owner !== getGmKey() || !navigator.onLine)
      throw Error("Interrupted. Reopen your library and retry.");
    await remember(owner, slot, value);
    report("Saved " + ++i + " of " + total + " files…");
  };
  for (const item of titles)
    await write("doc:" + item.id, await ownerRead(item.id, owner));
  for (const entry of w.resources)
    await write(entry.slot, await resource(entry.slot, owner));
  const dir = await prefix(owner);
  const keep = new Set([
    ...titles.map((i) => "doc:" + i.id),
    ...w.resources.map((r) => r.slot),
  ]);
  for (const k of await keys<string>(store)) {
    if (!k.startsWith(dir)) continue;
    const slot = k.slice(dir.length);
    if (/^(doc:|asset_|template_)/.test(slot) && !keep.has(slot))
      await del(k, store);
  }
  await remember(owner, "workspace", w);
  await remember(owner, "titles", titles);
  await remember(owner, "packed", Date.now());
}
export async function cacheHandout(owner: string, item: Artifact) {
  if (!(await isPacked(owner))) return;
  const { id, title, type, template, createdAt } = item;
  await remember(owner, "doc:" + id, item);
  await update<Summary[]>(
    (await prefix(owner)) + "titles",
    (prev) => [
      { id, title, type, template, createdAt },
      ...(prev || []).filter((x) => x.id !== id),
    ],
    store,
  );
}
export async function forgetHandout(owner: string, id: string) {
  if (!(await isPacked(owner))) return;
  const dir = await prefix(owner);
  await del(dir + "doc:" + id, store);
  await update<Summary[]>(
    dir + "titles",
    (prev) => (prev || []).filter((x) => x.id !== id),
    store,
  );
}
export async function isPacked(key: string) {
  if (!key) return false;
  return !!(await local(key, "packed").catch(() => false));
}
export async function libraryItems(owner: string, signal?: AbortSignal) {
  if (!navigator.onLine) return (await local<Summary[]>(owner, "titles")) || [];
  const items: Summary[] = [];
  for (let page = 0; !signal?.aborted; page++) {
    const params = new URLSearchParams({
      summary: "1",
      page: String(page),
    });
    const result: LibraryPage = await (
      await apiRequest(
        "GET",
        library + "?" + params,
        undefined,
        gmHeaders(owner),
      )
    ).json();
    items.push(...result.items);
    if (!result.more) break;
  }
  return Array.from(new Map(items.map((a) => [a.id, a])).values());
}
async function loadDesk(owner: string) {
  if (!navigator.onLine) {
    const w = await local<Workspace>(owner, "workspace");
    if (!w) throw Error("No offline pack. Connect to load this library.");
    return w;
  }
  const w = await studio<Workspace>({ action: "open" }, owner);
  if (await isPacked(owner))
    await remember(owner, "workspace", w).catch(problem);
  return w;
}
export function useWorkspace() {
  const [, sync] = useState(0);
  useEffect(() => {
    const check = () => sync((x) => x + 1);
    window.addEventListener("gm-key-changed", check);
    return () => window.removeEventListener("gm-key-changed", check);
  }, []);
  const owner = getGmKey();
  const q = useQuery({
    queryKey: query(owner),
    enabled: !!owner,
    networkMode: "always",
    queryFn: () => loadDesk(owner),
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });
  const w = q.data ?? emptyWorkspace();
  return {
    ...w,
    owner,
    campaign: w.desk.profiles.find((c) => c.id === w.desk.active),
    loading: q.isLoading,
    error: q.error,
    reload: q.refetch,
  };
}
export function invalidate(owner = getGmKey()) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: query(owner) }),
    queryClient.invalidateQueries({ queryKey: [library] }),
  ]);
}
// Apply edits sequentially and rebase field-level edits on the latest snapshot.
// A stale tab gets a conflict rather than overwriting a second device.
let writing = Promise.resolve();
export function modifyDesk(change: (d: Desk) => Desk, owner = getGmKey()) {
  const operation = writing.then(async () => {
    if (!owner || owner !== getGmKey())
      throw Error("Unlock the original GM library.");
    if (!navigator.onLine)
      throw Error(
        "Reconnect to change the organizer. Offline handout edits still work.",
      );
    const key = query(owner);
    const before =
      queryClient.getQueryData<Workspace>(key) || (await loadDesk(owner));
    const desk = change(before.desk);
    const { version } = await studio<{ version: number }>(
      { action: "desk", payload: desk, version: before.version },
      owner,
    );
    const next = {
      ...(queryClient.getQueryData<Workspace>(key) || before),
      desk,
      version,
    };
    queryClient.setQueryData(key, next);
    if (await isPacked(owner))
      await remember(owner, "workspace", next).catch(problem);
  });
  writing = operation.catch(() => {
    queryClient.invalidateQueries({ queryKey: query(owner) });
  });
  return operation;
}
export async function resource<T>(
  slot: string,
  owner = getGmKey(),
): Promise<T> {
  if (!navigator.onLine) {
    const payload = await local<T>(owner, slot);
    if (!payload) throw Error("This file was not packed for offline use.");
    return payload;
  }
  return (await studio<{ payload: T }>({ action: "read", slot }, owner))
    .payload;
}
export async function putResource(label: string, payload: Artifact | string) {
  const owner = getGmKey();
  const slot =
    (typeof payload === "string" ? "asset_" : "template_") + nanoid();
  await studio({
    action: "resource",
    slot,
    label,
    payload: typeof payload === "string" ? payload : { ...payload },
  });
  if (await isPacked(owner))
    await remember(owner, slot, payload).catch(problem);
  await queryClient.invalidateQueries({ queryKey: query(owner) });
  return slot;
}
export function getWorkspace(owner = getGmKey()) {
  return queryClient.getQueryData<Workspace>(query(owner));
}
export function useLibrary(enabled = true) {
  const owner = getGmKey();
  return useQuery({
    queryKey: [library, "organizer", owner],
    enabled: enabled && !!owner,
    networkMode: "always",
    queryFn: ({ signal }) => libraryItems(owner, signal),
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });
}
export function useAsset(slot?: string) {
  const owner = getGmKey();
  return useQuery({
    queryKey: ["studio-file", owner, slot],
    enabled: !!owner && !!slot?.startsWith("asset_"),
    networkMode: "always",
    queryFn: () => resource<string>(slot!, owner),
  });
}
export async function ownerRead(
  id: string,
  owner = getGmKey(),
): Promise<Artifact> {
  if (!navigator.onLine && owner) {
    const draft = await local<Pending>(owner, "pending:" + id);
    const item = draft?.item ?? (await local<Artifact>(owner, "doc:" + id));
    if (!item) throw Error("This handout was not saved offline.");
    return item;
  }
  const res = await fetch(library + "/" + encodeURIComponent(id), {
    headers: gmHeaders(owner),
    cache: "no-store",
  });
  if (!res.ok) throw Error("Could not open the handout with this GM key.");
  return res.json();
}

export type Pending = {
  item: Artifact;
  body: Record<string, unknown>;
  token: string;
  create: boolean;
  profile?: string;
};
export async function queueEdit(key: string, p: Pending) {
  const dir = await prefix(key);
  await set(dir + "pending:" + p.item.id, p, store);
  await update<Summary[]>(
    dir + "titles",
    (prev) => {
      const { id, title, template, createdAt, type } = p.item;
      return [
        { id, title, template, createdAt, type },
        ...(prev || []).filter((x) => x.id !== id),
      ];
    },
    store,
  );
}
export async function outbox(key: string) {
  const dir = (await prefix(key)) + "pending:";
  return Promise.all(
    (await keys<string>(store))
      .filter((k) => k.startsWith(dir))
      .map(async (k) => (await get<Pending>(k, store))!),
  );
}
export async function discardPending(key: string, id: string) {
  await del((await prefix(key)) + "pending:" + id, store);
  if (id.startsWith("local_")) await forgetHandout(key, id);
  else if (navigator.onLine) {
    try {
      await cacheHandout(key, await ownerRead(id, key));
    } catch {
      await forgetHandout(key, id);
    }
  }
  window.dispatchEvent(new Event("outbox-changed"));
}
export async function assignProfile(key: string, id: string, profile?: string) {
  const w = getWorkspace(key) ?? (profile ? await loadDesk(key) : undefined);
  const current = w?.desk.profiles.find(
    (p) => p.id === (profile ?? w.desk.active),
  );
  if (!current) return;
  await modifyDesk(
    (d) => ({
      ...d,
      tags: {
        ...d.tags,
        [id]: {
          campaign: current.name,
          profile: current.id,
          session: current.session,
        },
      },
    }),
    key,
  );
}
let syncing: Promise<void> | undefined;
export function syncOutbox(key = getGmKey()) {
  if (!key || !navigator.onLine) return Promise.resolve();
  if (syncing) return syncing;
  const sync = async () => {
    const dir = await prefix(key);
    let changed = false,
      failed = false;
    for (const p of await outbox(key)) {
      if (!p || key !== getGmKey()) break;
      const id = p.item.id;
      try {
        const res = await apiRequest(
          p.create ? "POST" : "PUT",
          p.create ? library : library + "/" + encodeURIComponent(id),
          { ...p.body, ownerKey: key },
          gmHeaders(key),
        );
        const saved: Artifact = await res.json();
        if (
          (await get<Pending>(dir + "pending:" + id, store))?.token !== p.token
        )
          continue;
        await set(dir + "doc:" + saved.id, saved, store);
        await del(dir + "pending:" + id, store);
        if (p.create)
          await assignProfile(key, saved.id, p.profile).catch(problem);
        window.dispatchEvent(
          new CustomEvent("handout-synced", { detail: { id, saved } }),
        );
        changed = true;
      } catch {
        failed = true;
      }
    }
    if (changed) {
      await invalidate(key);
      await remember(key, "titles", await libraryItems(key));
      toast({ title: "Offline edits synced" });
    }
    if (failed)
      toast({
        title: "Some edits need review",
        description:
          "Check offline files on the home page. No newer server edit was overwritten.",
        variant: "destructive",
      });
    window.dispatchEvent(new Event("outbox-changed"));
  };
  syncing = (
    navigator.locks
      ? navigator.locks.request("screamsheet-outbox", sync)
      : sync()
  ).finally(() => {
    syncing = undefined;
  });
  return syncing;
}
export function observeConnection() {
  const resume = () => {
    if (
      location.hash.startsWith("#/s/") ||
      location.hash.startsWith("#/present/")
    )
      return;
    if (getGmKey()) syncOutbox().catch(() => {});
  };
  window.addEventListener("online", resume);
  window.addEventListener("offline", () => {
    if (getGmKey()) invalidate();
  });
  window.addEventListener("gm-key-changed", resume);
  resume();
}
