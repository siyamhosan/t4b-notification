import "dotenv/config"
import { Client, GatewayIntentBits, Events } from "discord.js"
import { getDb, closeDb } from "./db.js"
import { connectSocket, disconnectSocket } from "./socket.js"
import { Monitor } from "./monitor.js"
import { registerCommands } from "./commands.js"
import type { SystemMetrics } from "./types.js"

const TOKEN = process.env.DISCORD_BOT_TOKEN
const CHANNEL_ID = process.env.DISCORD_ALERT_CHANNEL_ID
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "https://api.t4b.top"
const API_TOKEN = process.env.EXTERNAL_API_TOKEN
const THRESHOLD = Number(process.env.ALERT_THRESHOLD ?? "100")

if (!TOKEN) {
  console.error("Missing DISCORD_BOT_TOKEN in .env")
  process.exit(1)
}
if (!CHANNEL_ID) {
  console.error("Missing DISCORD_ALERT_CHANNEL_ID in .env")
  process.exit(1)
}
if (!API_TOKEN) {
  console.error("Missing EXTERNAL_API_TOKEN in .env")
  process.exit(1)
}

const db = getDb()
const client = new Client({ intents: [GatewayIntentBits.Guilds] })
const monitor = new Monitor(db, client, CHANNEL_ID, THRESHOLD)
const commands = registerCommands(monitor)

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Bot logged in as ${readyClient.user.tag}`)

  await readyClient.application.commands.set([commands.suspend, commands.unsuspend])

  const onMetrics = (metrics: SystemMetrics) => {
    monitor.handleMetrics(metrics)
  }

  connectSocket(WS_URL, API_TOKEN, onMetrics)
})

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return
  try {
    const handled = await commands.handle(interaction)
    if (!handled) {
      await interaction.reply({ content: "Unknown command.", ephemeral: true })
    }
  } catch (err) {
    console.error("Command error:", err)
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "Command failed.", ephemeral: true })
    }
  }
})

process.on("SIGINT", () => {
  console.log("Shutting down...")
  disconnectSocket()
  closeDb()
  client.destroy()
  process.exit(0)
})

process.on("SIGTERM", () => {
  console.log("Shutting down...")
  disconnectSocket()
  closeDb()
  client.destroy()
  process.exit(0)
})

client.login(TOKEN)
