import { io, Socket } from "socket.io-client"
import type { SystemMetrics } from "./types.js"

export interface MetricCallback {
  (metrics: SystemMetrics): void
}

let socket: Socket | null = null

export function connectSocket(url: string, token: string, onMetrics: MetricCallback): Socket {
  if (socket?.connected) return socket

  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
  }

  socket = io(url, {
    auth: { token },
    reconnection: true,
    reconnectionAttempts: 20,
    reconnectionDelay: 1000,
    transports: ["websocket"],
  })

  socket.on("connect", () => console.log("[socket] connected"))
  socket.on("disconnect", (reason) => console.log(`[socket] disconnected — ${reason}`))
  socket.on("connect_error", (err) => console.error(`[socket] connect error:`, err.message))

  socket.on("system.metrics", (payload: SystemMetrics) => {
    onMetrics(payload)
  })

  return socket
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
    socket = null
  }
}
