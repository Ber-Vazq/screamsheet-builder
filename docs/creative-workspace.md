# Creative workspace

## Start blank

Choose a format independently of the setting. A fantasy newspaper and a fantasy letter can share an outlet but start with different block layouts. A text starts with two participants and an empty message. An email starts with a sender, optional recipient and subject. The preview's placeholder copy is not inserted.

Change the name under Masthead or change the people in the thread editor. The opaque new-draft route identifies a local draft, not a share link. Save first and use the player URL or its QR code.

## Edit and reuse

- Click a block in the sheet preview to return to its editor. Use the block title to fold it, or use Insert and Duplicate below it.
- Use Undo and Redo for up to 50 grouped changes. Opening a different document resets that history. Fields keep native text undo.
- Ctrl or Command with S saves, Enter previews, K opens Tools. Outside text fields, Z undoes, Shift Z redoes and D duplicates a selected print block.
- Save as template takes a device-local snapshot. Put placeholders such as {{city}} in the copy and fill them under My templates. Copies do not track later template edits.
- Tools also downloads a JSON backup. Import trusted files smaller than 12 MB under My templates. Keep backups private: they contain the written content and embedded images. They do not transfer library ownership or restore an existing player URL.
- Image framing and filters are visual effects, not redaction. Read mode and image enlargement show the original. Never include secret information in cropped areas.
- The regular PDF fits one US Letter page. Tools offers full-width printing for long layouts. It divides a rendered image near quiet rows, not semantic paragraphs. Check page boundaries before printing.

## Run a session

1. Unlock a GM library. Expand Campaigns, search & run session to load title summaries across library pages. Use the campaign and session fields to create folders. Star recurring handouts.
2. Queue saved handouts in reveal order. Remove and requeue to move a handout to the end.
3. Create a session link or select an existing archive. Share the archive URL or QR code, not the builder URL.
4. Press Reveal next. An open, foreground archive checks for changes every eight seconds. Players can return to the archive with Back and bookmark it locally.

The archive is an ordinary owner-scoped sheet with the reserved template session-index. Its brief blocks contain generic numbered labels and already revealed IDs. No migration is needed. Use one controlling GM tab: simultaneous updates are not merged. Deleting the archive does not revoke direct handout links. Existing player URLs are accessible to anyone who has them. The queue controls discovery, not access to those URLs.

## Storage boundaries

The GM library and revealed archive persist on the server. Templates, campaign labels, session folders, stars, the pending queue, bookmarks, reader size and drafts are browser-local. Locking the library does not erase local templates or bookmarks. Avoid shared browser profiles for sensitive content. Clearing site data removes local work. Save or back up important drafts first.

## Local verification

Run npm run check, npm test and npm run build. Start the production server on localhost:5000 with a disposable SQLite database. Run python script/e2e-studio.py with Playwright Chromium and pdfinfo installed. Never point the script at production. It creates handouts and an archive, verifies a downloaded PDF and JSON import, and checks a separate player context before and after reveal.
