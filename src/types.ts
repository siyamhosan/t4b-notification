export interface HealthMetrics {
  health: string
  score: number
  issues: string[]
}

export interface ShardMetrics {
  total: number
  active: number
  socketConnected: number
  avgLatency: number
  systemLoad: number
  totalRunning: number
  totalBlocked: number
  totalPending: number
}

export interface WorkerMetrics {
  queueLength: number
  globalTaskCount: number
  maxPerInstance: number
  utilizationRate: number
}

export interface TaskPool {
  [poolName: string]: {
    pending: number
    processing: number
    total: number
    workers: {
      [workerId: string]: {
        taskCount: number
        tasks: Array<{
          taskId: string
          idleTime: number
          deliveryCount: number
        }>
      }
    }
  }
}

export interface SystemMetrics {
  timestamp: number
  activeInstances: number
  workers: Record<string, WorkerMetrics>
  shards: ShardMetrics
  totalActiveOrders: number
  userLimitsUtilization: Record<string, number>
  systemLoad: number
  health: HealthMetrics
  taskPool: TaskPool
}

export interface AlertState {
  active: boolean
  startTime: number
  lastMessageId: string | null
}
