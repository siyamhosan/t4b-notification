import Database from "better-sqlite3"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { mkdirSync } from "node:fs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const DB_PATH = join(__dirname, "..", "data", "state.db")

let db: Database.Database | undefined

export function getDb(): Database.Database {
  if (!db) {
    mkdirSync(dirname(DB_PATH), { recursive: true })
    db = new Database(DB_PATH)
    db.pragma("journal_mode = WAL")
    db.pragma("synchronous = NORMAL")
    initSchema(db)
  }
  return db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS suspend (
      reason TEXT NOT NULL,
      until_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alert (
      incident_start_ms INTEGER NOT NULL,
      last_message_id TEXT
    );
  `)
}

export function closeDb() {
  if (!db) return
  db.close()
  db = undefined
}
