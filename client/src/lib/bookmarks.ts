const key = "handout-bookmarks-v1";
type Bookmark = { id: string; label: string };
export function bookmarks(): Bookmark[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || "[]");
    return rows.filter(
      (r: Bookmark) =>
        r &&
        typeof r.label === "string" &&
        typeof r.id === "string" &&
        /^[\w-]+$/.test(r.id),
    );
  } catch {
    return [];
  }
}
export function mark(id: string, label?: string) {
  const rows = bookmarks().filter((r) => r.id !== id);
  if (label) rows.unshift({ id, label });
  try {
    localStorage.setItem(key, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}
