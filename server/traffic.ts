import type Database from "better-sqlite3";
import type { Metric } from "../shared/traffic";

export function createCounter(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS handout_reach (
    day TEXT NOT NULL, action TEXT NOT NULL, source TEXT NOT NULL, place TEXT NOT NULL,
    hits INTEGER NOT NULL, finishes INTEGER NOT NULL, firsts INTEGER NOT NULL,
    PRIMARY KEY (day, action, source, place)
  )`);
  const add = db.prepare(`INSERT INTO handout_reach
    (day, action, source, place, hits, finishes, firsts)
    VALUES (date('now'), ?, ?, ?, 1, ?, ?)
    ON CONFLICT(day, action, source, place) DO UPDATE SET
      hits = hits + 1, finishes = finishes + excluded.finishes, firsts = firsts + excluded.firsts`);
  return (m: Metric) => add.run(m.action, m.source, m.place, Number(m.milestone !== "none"), Number(m.milestone === "tab"));
}
