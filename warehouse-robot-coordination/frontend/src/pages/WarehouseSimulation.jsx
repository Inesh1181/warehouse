import React, { useCallback, useEffect, useRef, useState } from "react"
import {
  Card,
  Button,
  Slider,
  Select,
  Alert,
  message,
  Space,
  Tag,
} from "antd"
import {
  ReloadOutlined,
  PlusOutlined,
  SyncOutlined,
  StopOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const CELL_SIZE = 22

const CellType = {
  EMPTY: "EMPTY",
  SHELF: "SHELF",
  AISLE: "AISLE",
  CORRIDOR: "CORRIDOR",
  INTERSECTION: "INTERSECTION",
  PICKUP: "PICKUP",
  PACKING: "PACKING",
  CHARGING: "CHARGING",
  OBSTACLE: "OBSTACLE",
}

const STATUS_COLORS = {
  moving: "#2563EB",
  carrying: "#7C3AED",
  idle: "#16A34A",
  negotiating: "#7C3AED",
  waiting: "#F59E0B",
  charging: "#0891B2",
  error: "#DC2626",
  at_pickup: "#7C3AED",
  at_delivery: "#2563EB",
}

const CANVAS_COLORS = {
  background: "#F4F7FB",
  navy: "#111827",
  shelf: "#334155",
  blocked: "#DC2626",
  card: "#FFFFFF",
  corridor: "#F8FAFC",
  intersection: "#EEF2FF",
  pickupBg: "#DBEAFE",
  packingBg: "#DCFCE7",
  chargingBg: "#CFFAFE",
  border: "#E2E8F0",
  muted: "#64748B",
  primary: "#2563EB",
  success: "#16A34A",
  warning: "#F59E0B",
  danger: "#DC2626",
}

const WarehouseSimulation = () => {
  const {
    metrics,
    setMetrics,
    setConnected,
    onEvent,
  } = useStore()

  const [isRunning, setIsRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [taskCount, setTaskCount] = useState(5)
  const [gridSize, setGridSize] = useState({ width: 30, height: 20 })
  const [layout, setLayout] = useState([])
  const [robots, setRobots] = useState([])
  const [stateLoaded, setStateLoaded] = useState(false)
  const [selectedRobot, setSelectedRobot] = useState(null)
  const [networkCondition, setNetworkCondition] = useState("normal")
  const [blockAisleMode, setBlockAisleMode] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showCharging, setShowCharging] = useState(true)
  const [robotPathsVisible, setRobotPathsVisible] = useState(true)

  const canvasRef = useRef(null)
  const stateReqSeqRef = useRef(0)

  const fetchLayout = useCallback(async () => {
    try {
      const resp = await axios.get("/api/warehouse/layout")
      const data = resp.data
      if (data?.layout) {
        setLayout(data.layout)
        setGridSize({
          width: data.width || 30,
          height: data.height || 20,
        })
      }
    } catch (error) {
      // Layout unavailable
    }
  }, [])

  const fetchState = useCallback(async () => {
    const seq = ++stateReqSeqRef.current
    try {
      const [stateResp, metricsResp] = await Promise.all([
        axios.get("/api/coordination/state"),
        axios.get("/api/analytics/metrics"),
      ])

      if (seq !== stateReqSeqRef.current) return

      const state = stateResp.data
      const m = metricsResp.data

      setConnected(true)
      setIsRunning(Boolean(state.running && !state.paused))
      if (state.speed) setSpeed(state.speed)

      const robotList = Object.values(state.robots || {})
      setRobots(robotList)
      setStateLoaded(true)

      setMetrics((prev) => ({
        ...prev,
        totalRobots: m.total_robots ?? robotList.length,
        activeRobots: m.active_robots ?? 0,
        idleRobots: m.idle_robots ?? 0,
        chargingRobots: m.charging_robots ?? 0,
        totalTasks: m.total_tasks ?? 0,
        completedTasks: m.completed_tasks ?? 0,
        pendingTasks: m.pending_tasks ?? 0,
        activeTasks: m.active_tasks ?? 0,
        congestionLevel: m.congestion_level ?? 0,
        deadlocksDetected: m.metrics?.deadlocks_detected ?? 0,
        deadlocksRecovered: m.metrics?.deadlocks_recovered ?? 0,
        collisionEvents: m.metrics?.collisions_avoided ?? 0,
        messagesSent: m.metrics?.messages_sent ?? 0,
      }))
    } catch (error) {
      setConnected(false)
    }
  }, [setConnected, setMetrics])

  useEffect(() => {
    fetchLayout()
    fetchState()
  }, [fetchLayout, fetchState])

  useEffect(() => {
    const intervalMs = isRunning ? 700 : 2500
    const timer = setInterval(fetchState, intervalMs)
    return () => clearInterval(timer)
  }, [isRunning, fetchState])

  // Draw warehouse canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const width = gridSize.width
    const height = gridSize.height

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = CANVAS_COLORS.background
    ctx.fillRect(0, 0, width * CELL_SIZE, height * CELL_SIZE)

    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const cell = layout[r]?.[c]
        const cellType = cell?.cell_type || CellType.EMPTY
        const isBlocked = Boolean(cell?.blocked)

        let cellColor = CANVAS_COLORS.card
        if (isBlocked) {
          cellColor = CANVAS_COLORS.blocked
        } else if (cellType === CellType.OBSTACLE) {
          cellColor = CANVAS_COLORS.navy
        } else if (cellType === CellType.SHELF) {
          cellColor = CANVAS_COLORS.shelf
        } else if (cellType === CellType.PICKUP) {
          cellColor = CANVAS_COLORS.pickupBg
        } else if (cellType === CellType.PACKING) {
          cellColor = CANVAS_COLORS.packingBg
        } else if (cellType === CellType.CHARGING && showCharging) {
          cellColor = CANVAS_COLORS.chargingBg
        } else if (cellType === CellType.INTERSECTION) {
          cellColor = CANVAS_COLORS.intersection
        } else if (cellType === CellType.CORRIDOR || cellType === CellType.AISLE) {
          cellColor = CANVAS_COLORS.corridor
        }

        ctx.fillStyle = cellColor
        ctx.fillRect(c * CELL_SIZE, r * CELL_SIZE, CELL_SIZE, CELL_SIZE)

        if (showLabels) {
          let label = ""
          let labelColor = CANVAS_COLORS.muted
          if (isBlocked) {
            label = "!"
            labelColor = "#FFFFFF"
          } else if (cellType === CellType.PICKUP) {
            label = "P"
            labelColor = "#1D4ED8"
          } else if (cellType === CellType.PACKING) {
            label = "D"
            labelColor = "#15803D"
          } else if (cellType === CellType.CHARGING && showCharging) {
            label = "C"
            labelColor = "#0E7490"
          } else if (cellType === CellType.INTERSECTION) {
            label = "+"
            labelColor = "#94A3B8"
          }

          if (label) {
            ctx.fillStyle = labelColor
            ctx.font = "bold 10px Arial"
            ctx.textAlign = "center"
            ctx.fillText(label, c * CELL_SIZE + CELL_SIZE / 2, r * CELL_SIZE + CELL_SIZE / 2 + 3)
          }
        }
      }
    }

    if (showGrid) {
      ctx.strokeStyle = CANVAS_COLORS.border
      ctx.lineWidth = 0.5
      for (let c = 0; c <= width; c++) {
        ctx.beginPath()
        ctx.moveTo(c * CELL_SIZE, 0)
        ctx.lineTo(c * CELL_SIZE, height * CELL_SIZE)
        ctx.stroke()
      }
      for (let r = 0; r <= height; r++) {
        ctx.beginPath()
        ctx.moveTo(0, r * CELL_SIZE)
        ctx.lineTo(width * CELL_SIZE, r * CELL_SIZE)
        ctx.stroke()
      }
    }

    // Draw planned routes
    if (robotPathsVisible) {
      robots.forEach((robot) => {
        if (!robot.planned_route || robot.planned_route.length === 0 || !robot.position) return
        const rx = robot.position.x
        const ry = robot.position.y
        const color = STATUS_COLORS[robot.status] || CANVAS_COLORS.primary

        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.setLineDash([4, 3])
        ctx.beginPath()
        ctx.moveTo(rx * CELL_SIZE + CELL_SIZE / 2, ry * CELL_SIZE + CELL_SIZE / 2)
        robot.planned_route.forEach((pt) => {
          ctx.lineTo(pt.x * CELL_SIZE + CELL_SIZE / 2, pt.y * CELL_SIZE + CELL_SIZE / 2)
        })
        ctx.stroke()
        ctx.setLineDash([])
      })
    }

    // Draw destination markers
    robots.forEach((robot) => {
      if (!robot.destination) return
      const dx = robot.destination.x
      const dy = robot.destination.y
      if (dx == null || dy == null) return
      const color = STATUS_COLORS[robot.status] || CANVAS_COLORS.primary
      ctx.strokeStyle = color
      ctx.lineWidth = 1.5
      ctx.strokeRect(dx * CELL_SIZE + 4, dy * CELL_SIZE + 4, CELL_SIZE - 8, CELL_SIZE - 8)
    })

    // Draw robots
    robots.forEach((robot, index) => {
      if (!robot.position) return
      const x = robot.position.x
      const y = robot.position.y
      if (x == null || y == null) return

      const px = x * CELL_SIZE + CELL_SIZE / 2
      const py = y * CELL_SIZE + CELL_SIZE / 2
      const label = robot.robot_id || robot.id || `R${index + 1}`
      const battery = Number(robot.battery ?? 100)
      const status = robot.status || "idle"
      const statusColor = STATUS_COLORS[status] || CANVAS_COLORS.primary

      // Selected robot P2P communication radius ring
      if (selectedRobot && selectedRobot === label) {
        ctx.strokeStyle = "rgba(37, 99, 235, 0.25)"
        ctx.fillStyle = "rgba(37, 99, 235, 0.06)"
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(px, py, (robot.comm_radius || 10) * CELL_SIZE * 0.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // Robot circle
      ctx.fillStyle = statusColor
      ctx.beginPath()
      ctx.arc(px, py, CELL_SIZE * 0.36, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = "#FFFFFF"
      ctx.lineWidth = 1.5
      ctx.stroke()

      // Robot ID text
      ctx.fillStyle = "#FFFFFF"
      ctx.font = "bold 9px Arial"
      ctx.textAlign = "center"
      ctx.fillText(String(label), px, py + 3)

      // Battery mini bar above robot
      const barW = CELL_SIZE * 0.7
      const fillW = (Math.max(0, Math.min(100, battery)) / 100) * barW
      ctx.fillStyle = "#E2E8F0"
      ctx.fillRect(px - barW / 2, py - CELL_SIZE * 0.48, barW, 3)
      ctx.fillStyle =
        battery <= 20 ? CANVAS_COLORS.danger : battery <= 40 ? CANVAS_COLORS.warning : CANVAS_COLORS.success
      ctx.fillRect(px - barW / 2, py - CELL_SIZE * 0.48, fillW, 3)

      // Selection ring
      if (selectedRobot && selectedRobot === label) {
        ctx.strokeStyle = "#0F172A"
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(px, py, CELL_SIZE * 0.46, 0, Math.PI * 2)
        ctx.stroke()
      }
    })
  }, [layout, robots, gridSize, showGrid, showLabels, showCharging, robotPathsVisible, selectedRobot])

  const handleStartPause = async () => {
    stateReqSeqRef.current += 1
    try {
      if (isRunning) {
        setIsRunning(false)
        await axios.post("/api/simulation/pause")
      } else {
        setIsRunning(true)
        await axios.post("/api/simulation/start")
      }
      await fetchState()
    } catch (error) {
      message.error("Unable to toggle simulation state")
    }
  }

  const handleStep = async () => {
    try {
      await axios.post("/api/simulation/step")
      await fetchState()
      message.info("One simulation step executed")
    } catch (error) {
      message.error("Step execution failed")
    }
  }

  const resetWarehouse = async () => {
    try {
      await axios.post("/api/simulation/reset")
      setIsRunning(false)
      setSelectedRobot(null)
      await fetchLayout()
      await fetchState()
      onEvent?.({ type: "warehouse_reset", message: "Warehouse layout reset" })
      message.success("Warehouse reset")
    } catch (error) {
      message.error("Reset failed")
    }
  }

  const handleSpeedChange = async (value) => {
    setSpeed(value)
    try {
      await axios.post("/api/simulation/set-speed", null, { params: { speed: value } })
    } catch (error) {
      // Ignore transient error
    }
  }

  const addRobot = async () => {
    if (robots.length >= 5) {
      message.warning("The fleet is limited to 5 robots")
      return
    }
    try {
      const resp = await axios.post("/api/robots/add")
      await fetchState()
      onEvent?.({ type: "robot_added", message: `Robot ${resp.data.robot_id} added` })
      message.success(`Robot ${resp.data.robot_id} added`)
    } catch (error) {
      message.warning(error.response?.data?.detail || "Unable to add robot")
    }
  }

  const removeRobot = async () => {
    if (robots.length <= 1) {
      message.warning("At least one robot is required")
      return
    }
    try {
      const resp = await axios.post("/api/robots/remove")
      await fetchState()
      onEvent?.({ type: "robot_removed", message: `Robot ${resp.data.robot_id} removed` })
      message.info(`Robot ${resp.data.robot_id} removed`)
    } catch (error) {
      message.warning(error.response?.data?.detail || "Unable to remove robot")
    }
  }

  const generateTasks = async () => {
    try {
      await axios.post("/api/tasks/generate-random", null, { params: { count: taskCount } })
      await axios.post("/api/tasks/assign-auto")
      await fetchState()
      onEvent?.({ type: "tasks_generated", message: `${taskCount} new task(s) generated` })
      message.success(`${taskCount} task(s) generated & auctioned`)
    } catch (error) {
      message.error("Unable to generate tasks")
    }
  }

  const handleNetworkChange = async (value) => {
    setNetworkCondition(value)
    let latency = 0
    let loss = 0
    if (value === "latency") {
      latency = 200
      loss = 5
    } else if (value === "packet-loss") {
      latency = 50
      loss = 30
    } else if (value === "outage") {
      latency = 500
      loss = 90
    }
    try {
      await Promise.all([
        axios.post("/api/communication/set-latency", null, { params: { latency } }),
        axios.post("/api/communication/set-packet-loss", null, { params: { pct: loss } }),
      ])
      message.success(`Network condition: ${value}`)
    } catch (error) {
      message.error("Failed to update network condition")
    }
  }

  const handleCanvasClick = async (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = Math.floor(
      ((event.clientX - rect.left) * (event.currentTarget.width / rect.width)) / CELL_SIZE
    )
    const y = Math.floor(
      ((event.clientY - rect.top) * (event.currentTarget.height / rect.height)) / CELL_SIZE
    )

    const clickedRobot = robots.find((robot) => {
      if (!robot.position) return false
      return robot.position.x === x && robot.position.y === y
    })

    if (clickedRobot && !blockAisleMode) {
      const id = clickedRobot.robot_id || clickedRobot.id
      setSelectedRobot(id)
      message.info(`Selected robot ${id}`)
      return
    }

    if (blockAisleMode) {
      try {
        const resp = await axios.post("/api/warehouse/toggle-obstacle", null, { params: { x, y } })
        await fetchLayout()
        await fetchState()
        message.info(
          resp.data.blocked
            ? `Aisle blocked at (${x}, ${y}) — AMRs rerouting`
            : `Aisle unblocked at (${x}, ${y})`
        )
      } catch (error) {
        message.warning(error.response?.data?.detail || "Cannot modify that cell")
      }
    }
  }

  const selectedRobotData = robots.find(
    (robot) => (robot.robot_id || robot.id) === selectedRobot
  )

  return (
    <Card variant="borderless" className="fade-in">
      <div className="p-4 border-b border-border">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-bold">
              Warehouse Simulation
            </h2>
            <p className="text-sm text-muted">
              Live decentralised AMR fleet coordination & dynamic rerouting
            </p>
          </div>

          <Space wrap>
            <Button type="primary" onClick={handleStartPause}>
              {isRunning ? "Pause" : "Start"}
            </Button>

            <Button onClick={handleStep} disabled={isRunning}>
              Step
            </Button>

            <Button icon={<ReloadOutlined />} onClick={resetWarehouse}>
              Reset
            </Button>

            <Button icon={<PlusOutlined />} onClick={generateTasks}>
              Generate Tasks
            </Button>

            <Button
              onClick={async () => {
                try {
                  await axios.post("/api/dataset/load", null, {
                    params: { dataset: "real_wms_orders", count: taskCount, offset: Math.floor(Math.random() * 4900) },
                  })
                  await axios.post("/api/tasks/assign-auto")
                  await fetchState()
                  message.success(`Loaded ${taskCount} real WMS orders from df_lines.csv`)
                } catch (error) {
                  message.error("Unable to load real dataset batch")
                }
              }}
            >
              Load Real Orders
            </Button>

            <Button
              type={blockAisleMode ? "primary" : "default"}
              danger={blockAisleMode}
              icon={<StopOutlined />}
              onClick={() => setBlockAisleMode((prev) => !prev)}
            >
              {blockAisleMode ? "Blocking Aisles (Click Grid)" : "Block/Unblock Aisle"}
            </Button>
          </Space>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-4">
        <div>
          <label className="block text-sm mb-2">
            Simulation Speed: {speed}x
          </label>
          <Slider
            min={0.5}
            max={3}
            step={0.5}
            value={speed}
            onChange={handleSpeedChange}
          />
        </div>

        <div>
          <label className="block text-sm mb-2">
            Robot Fleet
          </label>
          <div className="flex items-center gap-2">
            <Button
              onClick={removeRobot}
              disabled={!stateLoaded || robots.length <= 1}
              aria-label="Remove robot"
            >
              -
            </Button>

            <span className="font-semibold">
              {robots.length} / 5 Robots
            </span>

            <Button
              onClick={addRobot}
              disabled={!stateLoaded || robots.length >= 5}
              aria-label="Add robot"
            >
              +
            </Button>
          </div>
        </div>

        <div>
          <label className="block text-sm mb-2">
            Number of Tasks
          </label>
          <Select
            className="w-full"
            value={taskCount}
            onChange={setTaskCount}
            options={[
              { value: 1, label: "1 Task" },
              { value: 3, label: "3 Tasks" },
              { value: 5, label: "5 Tasks" },
              { value: 10, label: "10 Tasks" },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white rounded border border-border">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Network Conditions</span>
          <Tag color="blue">P2P Mesh</Tag>
          <Tag color="green">Real WMS Dataset (df_lines.csv)</Tag>
        </div>

        <Select
          style={{ width: 160 }}
          value={networkCondition}
          onChange={handleNetworkChange}
          options={[
            { value: "normal", label: "Normal" },
            { value: "latency", label: "Latency" },
            { value: "packet-loss", label: "Packet Loss" },
            { value: "outage", label: "Outage" },
          ]}
        />
      </div>

      <div className="p-4">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <h3 className="font-semibold text-lg">
            Warehouse Grid
          </h3>

          <div className="text-sm text-muted">
            {gridSize.width} × {gridSize.height} Layout
          </div>
        </div>

        <div className="overflow-auto bg-white rounded border border-border p-3">
          <canvas
            ref={canvasRef}
            width={gridSize.width * CELL_SIZE}
            height={gridSize.height * CELL_SIZE}
            className="max-w-full cursor-crosshair"
            onClick={handleCanvasClick}
          />
        </div>

        {/* Toggle controls for map features */}
        <div className="flex flex-wrap gap-4 mt-3 text-sm">
          <span>
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
              className="mr-1"
            />
            Grid
          </span>
          <span>
            <input
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="mr-1"
            />
            Labels
          </span>
          <span>
            <input
              type="checkbox"
              checked={showCharging}
              onChange={(e) => setShowCharging(e.target.checked)}
              className="mr-1"
            />
            Charging
          </span>
          <span>
            <input
              type="checkbox"
              checked={robotPathsVisible}
              onChange={(e) => setRobotPathsVisible(e.target.checked)}
              className="mr-1"
            />
            Routes
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="p-4 mt-4 bg-card rounded border border-border">
        <h4 className="font-semibold text-sm mb-3">Legend</h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: CANVAS_COLORS.shelf }} />
            <div>Shelf Rack</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: CANVAS_COLORS.blocked }} />
            <div>Blocked Aisle</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: STATUS_COLORS.moving, borderRadius: "50%" }} />
            <div>Moving AMR</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: STATUS_COLORS.carrying, borderRadius: "50%" }} />
            <div>Carrying Load</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: STATUS_COLORS.idle, borderRadius: "50%" }} />
            <div>Idle AMR</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: STATUS_COLORS.waiting, borderRadius: "50%" }} />
            <div>Yielding / Waiting</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: CANVAS_COLORS.pickupBg, border: "1px solid #1D4ED8" }} />
            <div>Pickup Bay (P)</div>
          </div>
          <div className="flex items-center gap-2">
            <div style={{ width: 12, height: 12, background: CANVAS_COLORS.packingBg, border: "1px solid #15803D" }} />
            <div>Delivery Dock (D)</div>
          </div>
        </div>
      </div>

      {selectedRobot && (
        <div className="px-4 py-4">
          <Alert
            type="info"
            showIcon
            message={`Selected Robot: ${selectedRobot}`}
            description={
              selectedRobotData
                ? `Status: ${selectedRobotData.status} | Battery: ${selectedRobotData.battery}% | Task: ${selectedRobotData.current_task_id || "None"} | Peers in P2P Range: ${(selectedRobotData.neighbors_in_range || []).join(", ") || "None"} | Reroutes: ${selectedRobotData.reroutes_count || 0}`
                : "Robot information is unavailable"
            }
            closable
            onClose={() => setSelectedRobot(null)}
          />
        </div>
      )}

      <div className="p-4 border-t border-border">
        <h3 className="font-semibold text-lg mb-3">
          Task Statistics
        </h3>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-3 bg-gray-50 rounded">
            <p className="text-sm text-muted">Total Tasks</p>
            <p className="text-xl font-bold">
              {metrics?.totalTasks ?? 0}
            </p>
          </div>

          <div className="p-3 bg-gray-50 rounded">
            <p className="text-sm text-muted">Completed</p>
            <p className="text-xl font-bold text-success">
              {metrics?.completedTasks ?? 0}
            </p>
          </div>

          <div className="p-3 bg-gray-50 rounded">
            <p className="text-sm text-muted">Pending</p>
            <p className="text-xl font-bold text-warning">
              {metrics?.pendingTasks ?? 0}
            </p>
          </div>

          <div className="p-3 bg-gray-50 rounded">
            <p className="text-sm text-muted">Active</p>
            <p className="text-xl font-bold text-primary">
              {metrics?.activeTasks ?? 0}
            </p>
          </div>
        </div>
      </div>
    </Card>
  )
}

export default WarehouseSimulation
