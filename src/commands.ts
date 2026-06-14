import { SlashCommandBuilder, ChatInputCommandInteraction } from "discord.js"
import type { Monitor } from "./monitor.js"

const SUSPEND_MAX_MS = 7 * 24 * 60 * 60 * 1000

function parseDuration(input: string): number | null {
  const match = input.match(/^(\d+(?:\.\d+)?)\s*(h(?:ours?)?|m(?:in(?:utes?)?)?|d(?:ays?)?)$/i)
  if (!match) return null
  const value = parseFloat(match[1])
  const unit = match[2][0].toLowerCase()
  switch (unit) {
    case "h":
      return Math.floor(value * 3600 * 1000)
    case "m":
      return Math.floor(value * 60 * 1000)
    case "d":
      return Math.floor(value * 86400 * 1000)
    default:
      return null
  }
}

function formatDuration(ms: number): string {
  if (ms >= 86400_000) return `${(ms / 86400_000).toFixed(1)}d`
  if (ms >= 3600_000) return `${(ms / 3600_000).toFixed(1)}h`
  return `${(ms / 60_000).toFixed(0)}m`
}

export const suspendCmd = new SlashCommandBuilder()
  .setName("suspend")
  .setDescription("Suspend alerts for a duration")
  .addStringOption((opt) =>
    opt.setName("duration").setDescription("e.g. 2h, 30m, 1d").setRequired(true)
  )
  .addStringOption((opt) =>
    opt.setName("reason").setDescription("Why alerts are suspended").setRequired(true)
  )

export async function handleSuspend(interaction: ChatInputCommandInteraction, monitor: Monitor) {
  const durInput = interaction.options.getString("duration", true)
  const reason = interaction.options.getString("reason", true)

  const ms = parseDuration(durInput)
  if (!ms) {
    await interaction.reply({ content: "Invalid duration format. Use e.g. `2h`, `30m`, `1d`.", ephemeral: true })
    return
  }
  if (ms > SUSPEND_MAX_MS) {
    await interaction.reply({ content: "Max suspension is 7 days.", ephemeral: true })
    return
  }

  const untilMs = Date.now() + ms
  try {
    monitor.suspend(untilMs, reason)
  } catch (err) {
    console.error("[commands] suspend db write failed:", err)
    await interaction.reply({ content: "Failed to suspend alerts — database error.", ephemeral: true })
    return
  }
  await interaction.reply(
    `Alerts suspended for **${formatDuration(ms)}** until <t:${Math.floor(untilMs / 1000)}:F>\nReason: ${reason}`
  )
}

export const unsuspendCmd = new SlashCommandBuilder()
  .setName("unsuspend")
  .setDescription("Resume alerts immediately")

export async function handleUnsuspend(interaction: ChatInputCommandInteraction, monitor: Monitor) {
  const until = monitor.getSuspendUntil()
  if (!until) {
    await interaction.reply({ content: "Alerts are not currently suspended.", ephemeral: true })
    return
  }
  try {
    monitor.unsuspend()
  } catch (err) {
    console.error("[commands] unsuspend db write failed:", err)
    await interaction.reply({ content: "Failed to unsuspend alerts — database error.", ephemeral: true })
    return
  }
  await interaction.reply(
    `Alerts resumed. Was suspended until <t:${Math.floor(until / 1000)}:F>.`
  )
}

export function registerCommands(monitor: Monitor) {
  return {
    suspend: suspendCmd,
    unsuspend: unsuspendCmd,
    handle: async (interaction: ChatInputCommandInteraction) => {
      if (interaction.commandName === "suspend") {
        await handleSuspend(interaction, monitor)
        return true
      }
      if (interaction.commandName === "unsuspend") {
        await handleUnsuspend(interaction, monitor)
        return true
      }
      return false
    },
  }
}
