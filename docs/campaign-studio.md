# Campaign studio

Prepare one campaign, build handouts in several formats, and share only the evidence the players have earned. The GM controls and the player archive are separate views. For a group using a projector, put **Present** on the second screen, not the GM's desktop.

If you host the app, read the [database and rollout guide](../SUPABASE_VERCEL_GUIDE.md) first. The hosted version needs the studio migration; local Express installs the SQLite additions at startup.

## Try a session in five minutes

1. **Unlock the library.** Enter a long, unique GM key and save it somewhere safe. Choose **New campaign**, name it The Lantern Guild, set the city to East Quay and add an NPC called Vera Pike with the alias `scout`.
2. **Make a clue.** Open **New handout**, pick Email, choose Vera from the directory and enter a subject. Write `{{scout}} left a map in {{city}}. The lock opens at [[midnight]].` Use **Tools → Fill campaign fields**. The player preview shows the names, but not the time.
3. **Save privately.** Select **GM only until revealed** before the first save. Choose **Save privately**, then open **Run session**. Queue the email and choose **New session link**.
4. **Test the player view.** Open the archive link or QR code in another browser. Set a public title such as Courier instructions, then choose **Reveal**. The email appears in the archive; the passage still reads `[REDACTED]`.
5. **Reveal the time.** On the GM screen, preview the email, turn off **Player copy** if needed and reveal the passage. Confirm the save. Leave the player view open for its next update.

## Campaigns and the dashboard

The same key opens the same server library on another device. The dashboard offers **Resume**, recent previews, campaigns, favorites, **New handout**, **Run session** and the full library. It requests at most six recent summaries, not six full image-heavy documents.

- **Profiles:** Choose the setting, city, date, current session, outlet, tagline, accent, logo and newspaper columns. Start blank lets you override these or turn off campaign defaults. The format and setting are independent: a fantasy letter and a fantasy newspaper need not look alike.
- **Directory:** Store NPCs, organizations and brands with an alias, contact, affiliation, color, portrait or logo, and private notes. Choose an entry for a new handout or apply it in Tools to change the outlet, first sender or contact. Applied names, addresses and images become document content. Private notes are not inserted.
- **Placeholders:** Use `{{campaign.name}}`, `{{city}}`, `{{campaign.date}}`, `{{session}}`, `{{outlet}}`, custom variables or an alias such as `{{scout}}`, `{{scout.contact}}` or `{{scout.faction}}`. Fill campaign fields replaces known, nonempty values in prose. Unknown fields stay in place. Filling a copy does not create a live reference to the profile.
- **Templates and images:** With a key, **Tools → Save as template** saves to the GM library unless you select device-only storage. Use **My templates & editable backups** to fill a copy or copy an old device template into the library. Reusable files are shared across campaigns on that key. Removing one does not change existing handouts.
- **Organization:** Assign a campaign and session, star favorites, search by title or folder, and filter to the active campaign. If prompted, **Import device organizer** copies old local labels and stars. It also closes the player links of previously local queued items. Review the prompt before importing.

## Access and redactions

The GM key controls the library, not the distribution of every saved handout. **Save & share** creates a link anyone with the URL can open. For a secret, use **GM only until revealed** before saving. A handout saved without a key is not in a recoverable GM library.

| Control | What players can see |
| --- | --- |
| Anyone with link | The player copy at the direct URL. This alone does not list it in an archive. |
| Queued | No direct access. The GM can order and release it later. |
| GM only | No direct access and no place in the reveal queue. |
| Redacted block or message | A placeholder instead of the row content. |
| GM-only block or message | No row at all. Folding the editor alone has no effect on visibility. |
| `[[protected passage]]` | A marker instead of the enclosed words, until that passage is revealed. |

Use **Redactions** to examine hidden rows and passages. Close each pair of brackets in the same field; an unfinished opening pair masks the rest of that field. Do not nest markers. Revealing a passage inside a hidden row does not make the row visible. Check other copies in quoted replies, subject lines, recipients, captions and photos.

The API removes private titles and obscured content before returning player JSON or producing link previews. The builder preview, PNG and PDF use the player copy. **Editable JSON, local drafts and templates include private content.** Cropping, visual effects and colored overlays do not hide the original image data. Remove secrets from an image before uploading it.

## Live session and projector

Open **Run session** (`#/session`) and choose an archive or create one. Reuse the same archive for campaign history and set a public section for each session. Share the player link, not a builder or GM URL. The optional public title applies to the next release; otherwise entries use a numbered label or their previous public title.

- **Order and release:** Drag the queue handles or use the move buttons. **Reveal next** releases the first item; **Reveal** can skip ahead. The server opens the link, records the release and cues the screen together. **Revealed** shows the timestamps. Use **Preview** to check the GM and player versions before publishing.
- **Project:** Open **Present** (`#/present/:archiveId`) on a second screen. **Show on screen** and **Idle screen** control a display following the GM. Local navigation is limited to public archive items. Use **G** to resume following after a local override.
- **Withdraw:** Queue the handout again or change **Access** to **GM only**. The server blocks future public reads, including metadata and update checks, and hides its entries from linked archives. A foreground reader or projector clears it on its next successful check. This cannot retract screenshots, downloads, third-party previews or copies people have already seen.
- **Archive lifetime:** Deleting an archive disables its link, not the individual handout links. A restored or imported archive must be reopened explicitly. Imported entries remain hidden even after reopening the archive until their individual handouts are revealed again.

| Projector shortcut | Action |
| --- | --- |
| Left / Right | Browse released handouts locally |
| + / - / 0 | Zoom in, zoom out, reset |
| I / G | Idle locally, follow the GM |
| H / F | Hide or show controls, toggle fullscreen where supported |

Players can search the archive by title or section, filter by format, open a clue and bookmark it on their device. Delivery notices are in-app, not emails or push messages. Open, foreground readers normally check a small update stamp every eight seconds. The projector checks its archive every 3.5 seconds and the selected item every seven seconds. If a link was closed when first opened, refresh after the reveal.

In **Read** mode, **Reading preferences** adjusts typeface, size, spacing and contrast without changing the print design. Animated deliveries are optional and respect reduced motion. The projector has its own transitions control.

## Editing, images and printing

Select a field to highlight its visible counterpart, or select a preview item to return to the editor. On a phone, switch between **Edit** and **Preview**. Hidden rows have no player-side target. The Tools search box can find a command or jump to a block or message.

| Editor shortcut | Action |
| --- | --- |
| Ctrl / Cmd + K | Search commands or content |
| Ctrl / Cmd + S | Save changes or make the first save |
| Ctrl / Cmd + Enter | Focus the player preview |
| Enter or Esc on the preview | Return to the selected item |
| Alt + Up / Down | Move to the previous or next item |
| Ctrl / Cmd + Z, Shift + Z or Y | Undo or redo outside text input; text fields keep native undo |
| Ctrl / Cmd + D | Duplicate the selection when available, outside text input |

- **Pages & layout:** Use the thumbnail strip to select, add, duplicate, move or delete pages. Break before a block or move it to another page. Set columns and margins by page, and choose repeating headers, a footer and automatic page numbers for the document. The editor supports up to 40 pages. Guides and selection highlights do not print.
- **Images:** Paste into a selected image block or choose an image from the library. Open **Frame and filter** to pan, crop with the handles, rotate, zoom or adjust brightness and contrast. Try halftone, photocopier or surveillance, or reset the frame. Save embedded images to the library to reuse them.
- **Document effects:** Choose one optional effect, adjust its strength and edit its inscription where available. Examples include glitch, a wax seal, torn edges and a holographic grid. **No effect** removes it without changing the underlying blocks.
- **Exports:** The standard PDF fits each authored page to a US Letter page. **Full-width PDF** can split an unusually tall page across additional sheets at quiet rows. Check breaks before printing; this is raster output, not text reflow. PNG captures the design as a single image. For very long documents prefer PDF.

## Recovery and transfer

**Undo** and **Redo** cover up to 50 grouped editor changes. For longer-term recovery, save a handout under a GM key. Further edits autosave after a pause. On a shared handout, autosave updates the same player link. Switch to GM only first if you want to rehearse changes privately.

- **Versions:** The server keeps up to 20 prior content changes per owned handout plus named checkpoints. Session indexes do not get automatic content history. Wait for saving to finish, name a checkpoint, then compare a version with the editor or another revision. Restore applies the selected content to the current editor and follows autosave. It does not change the link or its access setting.
- **Trash:** Deleting a library item closes its link and moves it to **Backups & recovery → Trash**. Restore keeps the ID and earlier versions but starts GM only. **Delete forever** removes the trashed document and its revisions and cannot be undone.
- **Single handout:** **Tools → Download editable backup** saves a private JSON copy. Use **Import a trusted handout backup** under My templates to open it as a new draft. Maximum import size: 12 MB. A large draft may need smaller images before a server save.
- **Campaign:** Select a profile, then open **Backups & recovery → Export campaign**. The file includes that profile, directory, linked portraits and logo, assigned handouts, campaign archives and queue information. Optionally include all library templates and images, including those used by other campaigns. It does not include the GM key, trash, revision history, unsynced edits or local-only templates. Sync before exporting.
- **Import:** Choose a trusted campaign JSON file under the destination GM key. The importer validates it, creates a new profile with fresh document and file IDs, and remaps archive links. Existing links are not overwritten. New copies start private or queued. The limit is 125 MB per campaign and 4 MB per imported handout or library file. An interrupted import may leave private copies; review the reported counts before retrying.

## Offline editing

1. **Prepare online.** On a trusted device, open **Backups & recovery → Prepare offline access** in a production build on HTTPS or localhost. Wait for the ready message. Refresh the pack after a new app release or changes on another device.
2. **Work offline.** Open the app home page, create or edit a packed handout and save it. Export works with embedded images. New handouts do not receive server URLs until they sync. Remote images, profile and organizer changes, checkpoints and live sessions need connectivity.
3. **Reconnect.** Open the GM workspace with the same key. Pending saves retry automatically. If another device saved first, the server rejects the stale write. Use **Retry sync**, **Download edit**, **Keep both** (a new GM-only copy), or **Discard edit** (keep the server copy).
4. **Remove the pack.** Sync or resolve all pending edits before choosing **Remove offline files**. This removes the device copy, not the server library.

The offline worker caches the app shell, fonts and built assets, never API responses or direct share pages. IndexedDB holds the private pack and pending edits separately for each GM key. **Device storage is not encrypted by the app.** Locking the library is not a device wipe. A saved key, local drafts, templates, bookmarks, offline packs and browser storage are not a substitute for a private backup. Clearing site data can erase unsynced work.

## Local verification

Use the [repository test commands](../README.md#verification). The browser runner starts a built server on an available port with a new temporary SQLite database for each suite. To rerun only the studio flows after building:

```bash
bash script/run-browser.sh campaign presentation offline
```

The PostgreSQL tests use an in-memory PGlite instance. Vercel handlers run against a stubbed Supabase client. Neither test validates an actual hosted deployment. Verify the migrated staging environment separately before production.

### Player page benchmark

After building, run `bash script/run-browser.sh benchmark`. This starts a temporary server, creates a disposable database and runs [the benchmark](../script/benchmark.py) in five fresh Chromium contexts at 390 × 844 with 4× CPU throttling and no network throttling. The check fails if the legacy viewer scrolls horizontally, loads the PDF library at startup or requests more than 128 KiB of same-origin JavaScript recompressed at gzip level 6.

| Local production builds, run consecutively | Base (`f6710a8`) | Campaign studio |
| --- | ---: | ---: |
| Compressed JavaScript per visit | 143,274 B | 119,189 B |
| Headline visible, median | 460 ms | 471 ms |
| Headline visible, slowest | 576 ms | 546 ms |

The viewer requested **16.8% less compressed JavaScript**. The confirmation stamp now uses CSS instead of loading an animation library. Base samples were 576, 546, 431, 460 and 403 ms; studio samples were 546, 448, 430, 471 and 545 ms. A repeat studio run measured the same bytes and a 485 ms median. These local DOM timings vary and do not establish a speedup, measure LCP or predict performance on the hosted site.
