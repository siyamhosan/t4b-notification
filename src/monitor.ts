import { TextChannel, Client } from "discord.js"
import Database from "better-sqlite3"
import type { SystemMetrics, AlertState } from "./types.js"

const ALERT_INTERVAL_MS = 60_000

export class Monitor {
  private db: Database.Database
  private client: Client
  private channelId: string
  private threshold: number
  private alertState: AlertState = { active: false, startTime: 0, lastMessageId: null }
  private lastAlertMsgSentAt = 0
  private wasSuspendedLastTick = false
  private waitingForClear = false
  private sendingAlert = false

  constructor(db: Database.Database, client: Client, channelId: string, threshold: number) {
    this.db = db
    this.client = client
    this.channelId = channelId
    this.threshold = threshold

    const row = db.prepare("SELECT incident_start_ms, last_message_id FROM alert WHERE rowid = 1").get() as
      | { incident_start_ms: number; last_message_id: string | null }
      | undefined
    if (row) {
      this.alertState = {
        active: true,
        startTime: row.incident_start_ms,
        lastMessageId: row.last_message_id,
      }
    }
  }

  isSuspended(): boolean {
    const row = this.db
      .prepare("SELECT until_ms FROM suspend ORDER BY rowid DESC LIMIT 1")
      .get() as { until_ms: number } | undefined
    if (!row) return false
    if (Date.now() >= row.until_ms) {
      this.db.exec("DELETE FROM suspend")
      return false
    }
    return true
  }

  getSuspendUntil(): number | null {
    const row = this.db
      .prepare("SELECT until_ms FROM suspend ORDER BY rowid DESC LIMIT 1")
      .get() as { until_ms: number } | undefined
    if (!row) return null
    if (Date.now() >= row.until_ms) {
      this.db.exec("DELETE FROM suspend")
      return null
    }
    return row.until_ms
  }

  suspend(untilMs: number, reason: string) {
    this.db.prepare("DELETE FROM suspend").run()
    this.db.prepare("INSERT INTO suspend (reason, until_ms) VALUES (?, ?)").run(reason, untilMs)
  }

  unsuspend() {
    this.db.exec("DELETE FROM suspend")
  }

  handleMetrics(metrics: SystemMetrics) {
    const over = metrics.totalActiveOrders > this.threshold

    if (this.isSuspended()) {
      this.wasSuspendedLastTick = true
      if (this.alertState.active) {
        this.clearAlert()
      }
      return
    }

    if (this.wasSuspendedLastTick) {
      this.wasSuspendedLastTick = false
      if (over) {
        this.waitingForClear = true
      }
    }

    if (this.waitingForClear) {
      if (!over) {
        this.waitingForClear = false
      }
      return
    }

    if (over) {
      if (!this.alertState.active) {
        this.startAlert(metrics.totalActiveOrders)
      } else {
        const sinceLast = Date.now() - this.lastAlertMsgSentAt
        if (sinceLast >= ALERT_INTERVAL_MS) {
          this.sendUpdateAlert(metrics)
        }
      }
    } else {
      if (this.alertState.active) {
        this.clearAlert()
      }
    }
  }

  private async startAlert(activeOrders: number) {
    if (this.sendingAlert) return
    this.sendingAlert = true

    const now = Date.now()

    try {
      const content = this.formatAlert(activeOrders, now)
      const channel = await this.client.channels.fetch(this.channelId) as TextChannel
      const alertMsg = await channel.send(content)

      this.alertState = { active: true, startTime: now, lastMessageId: alertMsg.id }
      this.lastAlertMsgSentAt = now
      this.saveAlert()
    } catch (err) {
      console.error("[monitor] failed to send alert:", err)
    } finally {
      this.sendingAlert = false
    }
  }

  private async sendUpdateAlert(metrics: SystemMetrics) {
    if (!this.alertState.lastMessageId || this.sendingAlert) return
    this.sendingAlert = true

    try {
      const channel = await this.client.channels.fetch(this.channelId) as TextChannel
      const msg = await channel.messages.fetch(this.alertState.lastMessageId)
      const content = this.formatAlert(metrics.totalActiveOrders, this.alertState.startTime)
      await msg.edit(content)
      this.lastAlertMsgSentAt = Date.now()
    } catch (editErr) {
      console.error("[monitor] failed to edit alert:", editErr)
      try {
        const channel = await this.client.channels.fetch(this.channelId) as TextChannel
        const content = this.formatAlert(metrics.totalActiveOrders, this.alertState.startTime)
        const msg = await channel.send(content)
        this.alertState.lastMessageId = msg.id
        this.lastAlertMsgSentAt = Date.now()
        this.saveAlert()
      } catch (err) {
        console.error("[monitor] failed to send update alert:", err)
      }
    } finally {
      this.sendingAlert = false
    }
  }

  private clearAlert() {
    this.alertState = { active: false, startTime: 0, lastMessageId: null }
    this.db.exec("DELETE FROM alert")
  }

  private formatAlert(activeOrders: number, startTime: number): string {
    const elapsed = Math.floor((Date.now() - startTime) / 1000)
    const mins = Math.floor(elapsed / 60)
    const secs = elapsed % 60

    return `@everyone Order Pending ${activeOrders} since <t:${Math.floor(startTime / 1000)}:T> for ${mins}m ${secs}s`
  }

  private saveAlert() {
    this.db
      .prepare(
        "INSERT OR REPLACE INTO alert (rowid, incident_start_ms, last_message_id) VALUES (1, ?, ?)"
      )
      .run(this.alertState.startTime, this.alertState.lastMessageId)
  }
}
