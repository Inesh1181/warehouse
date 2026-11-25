import React, { useEffect, useRef, useState } from "react"
import {
  Card,
  Button,
  Slider,
  Select,
  Alert,
  message,
  Tag,
} from "antd"
import {
  PlusCircleOutlined,
  MinusCircleOutlined,
  ReloadOutlined,
  SyncOutlined,
  LoadingOutlined,
  UndoOutlined,
  RedoOutlined,
  SearchOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const CELL_SIZE = 20

const CellType = {
  EMPTY: "EMPTY",
  SHELF: "SHELF",
  AISLE: "AISLE",
  CORRIDOR: "CORRIDOR",
  INTERSECTION: "INTERSECTION",
  PICKUP: "PICKUP",
  PACKING: "PACKING",
  CHARGING: "CHARGING",
  OBSTACLE: "OBSTACLE"
}

// Design system colors (hex values for canvas compatibility)
const STATUS_COLORS = {
  moving: "#2563EB",
  idle: "#16A34A",
  negotiating: "#7C3AED",
  waiting: "#F59E0B",
  charging: "#0891B2",
  error: "#DC2626",
  at_pickup: "#7C3AED",
  at_delivery: "#2563EB",
}

// Canvas color constants (CSS variables don't resolve in canvas context)
const CANVAS_COLORS = {
  background: "#F4F7FB",
  navy: "#111827",
  card: "#FFFFFF",
  border: "#E2E8F0",
  muted: "#64748B",
  primary: "#2563EB",
  success: "#16A34A",
  warning: "#F59E0B",
  danger: "#DC2626",
}

const WarehouseSimulation = () => {
  const {
    simulation,
    metrics,
    connected,
    setSimulation,
    setMetrics,
    onEvent,
    reset
  } = useStore()

  const [isRunning, setIsRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [robotCount, setRobotCount] = useState(5)
  const [taskCount, setTaskCount] = useState(5)
  const [gridSize, setGridSize] = useState({ width: 30, height: 20 })
  const [selectedRobot, setSelectedRobot] = useState(null)
  const [networkCondition, setNetworkCondition] = useState("normal")
  const [showGrid, setShowGrid] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showCharging, setShowCharging] = useState(true)
  const [robotPathsVisible, setRobotPathsVisible] = useState(true)

  const canvasRef = useRef(null)
  const completedTasksRef = useRef(0)

  const robots = Array.isArray(simulation?.robots)
    ? simulation.robots
    : Object.values(simulation?.robots || {})

  // Simulation loop
  useEffect(() => {
    if (!isRunning || !simulation) return

    let animationId
    let lastTick = 0

    const tick = (timestamp) => {
      if (!isRunning) return

      const interval = 1000 / speed

      if (timestamp - lastTick >= interval) {
        lastTick = timestamp

        simulation.simulation_tick =
          (simulation.simulation_tick || 0) + 1

        simulation.update_batteries?.(0.1)
        simulation.process_messages?.()

        const deadlockCycle = simulation.detect_deadlock?.()

        if (deadlockCycle) {
          simulation.recover_from_deadlock?.(deadlockCycle)

          setMetrics((prev) => ({
            ...prev,
            deadlocksDetected: (prev.deadlocksDetected || 0) + 1,
            deadlocksRecovered: (prev.deadlocksRecovered || 0) + 1
          }))

          onEvent?.({
            type: "deadlock",
            message: "Deadlock detected and recovery attempted"
          })
        }

        const active = robots.filter(
          (robot) =>
            robot.status === "moving" ||
            robot.status === "negotiating"
        ).length

        const idle = robots.filter(
          (robot) => robot.status === "idle"
        ).length

        const charging = robots.filter(
          (robot) => robot.status === "charging"
        ).length

        const tasks = simulation.tasks || []

        const pending = tasks.filter(
          (task) => task.status === "pending"
        ).length

        const activeTasks = tasks.filter(
          (task) =>
            task.status === "assigned" ||
            task.status === "moving_to_pickup"
        ).length

        setMetrics((prev) => ({
          ...prev,
          activeRobots: active,
          idleRobots: idle,
          chargingRobots: charging,
          congestionLevel: Math.min(
            10,
            Math.floor(Math.random() * 5) + 1
          ),
          pendingTasks: pending,
          activeTasks
        }))

        const completed = tasks.filter(
          (task) => task.status === "completed"
        ).length

        if (completed > completedTasksRef.current) {
          const newlyCompleted =
            completed - completedTasksRef.current

          completedTasksRef.current = completed

          setMetrics((prev) => ({
            ...prev,
            completedTasks:
              (prev.completedTasks || 0) + newlyCompleted
          }))

          onEvent?.({
            type: "task_completed",
            message: `${newlyCompleted} task(s) completed`
          })
        }
      }

      animationId = requestAnimationFrame(tick)
    }

    animationId = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(animationId)
    }
  }, [isRunning, simulation, speed, setMetrics, onEvent])

  // Poll backend metrics
  useEffect(() => {
    const pollMetrics = async () => {
      try {
        const response = await axios.get("/api/analytics/metrics")
        const data = response.data

        setMetrics((prev) => ({
          ...prev,
          congestionLevel: Math.min(
            10,
            Math.floor(
              data.congestion_level ?? Math.random() * 5 + 1
            )
          )
        }))
      } catch (error) {
        // Backend metrics are unavailable; keep existing values.
      }
    }

    pollMetrics()

    const interval = setInterval(pollMetrics, 1000)

    return () => clearInterval(interval)
  }, [setMetrics])

  // Draw warehouse
  useEffect(() => {
    if (!simulation || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")

    if (!ctx) return

    const draw = () => {
      const warehouse = simulation.warehouse

      if (!warehouse) return

      const width = warehouse.width || gridSize.width
      const height = warehouse.height || gridSize.height

      ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      )

      // Draw background
      ctx.fillStyle = CANVAS_COLORS.background
      ctx.fillRect(
        0,
        0,
        width * CELL_SIZE,
        height * CELL_SIZE
      )

      // Draw grid cells
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const cell = Array.isArray(warehouse)
            ? warehouse[r]?.[c]
            : warehouse.grid?.[r]?.[c]

          if (!cell) continue

          const cellType = cell.cell_type || CellType.EMPTY

          // Skip charging stations if toggled off
          if (
            cellType === CellType.CHARGING &&
            !showCharging
          ) {
            continue
          }

          // Determine cell color based on type
          let cellColor
          if (cellType === CellType.OBSTACLE || cellType === CellType.WALL) {
            cellColor = CANVAS_COLORS.navy
          } else if (
            cellType === CellType.PICKUP ||
            cellType === CellType.SHELF
          ) {
            cellColor = CANVAS_COLORS.card
          } else {
            cellColor = CANVAS_COLORS.card
          }

          ctx.fillStyle = cellColor
          ctx.fillRect(
            c * CELL_SIZE,
            r * CELL_SIZE,
            CELL_SIZE,
            CELL_SIZE
          )

          // Draw cell border
          ctx.strokeStyle = CANVAS_COLORS.border
          ctx.lineWidth = 0.5
          ctx.strokeRect(
            c * CELL_SIZE,
            r * CELL_SIZE,
            CELL_SIZE,
            CELL_SIZE
          )

          // Draw labels if enabled
          if (showLabels && cellType !== CellType.EMPTY) {
            ctx.fillStyle = CANVAS_COLORS.muted
            ctx.font = "bold 11px Arial"

            const label =
              cellType === CellType.PICKUP
                ? "P"
                : cellType === CellType.CHARGING
                  ? "C"
                  : cellType === CellType.SHELF
                    ? "S"
                    : cellType === CellType.INTERSECTION
                      ? "X"
                      : cellType === CellType.AISLE
                        ? "A"
                        : cellType === CellType.CORRIDOR
                          ? "."
                          : ""

            if (label) {
              ctx.fillText(
                label,
                c * CELL_SIZE + 5,
                r * CELL_SIZE + 14
              )
            }
          }
        }
      }

      // Draw grid lines if grid is shown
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

      // Draw robot paths (planned routes)
      if (robotPathsVisible) {
        robots.forEach((robot) => {
          if (
            !robot.planned_route ||
            robot.planned_route.length < 2 ||
            !robot.position
          )
            return

          const robotColor = STATUS_COLORS[robot.status] || CANVAS_COLORS.primary

          ctx.strokeStyle = robotColor
          ctx.lineWidth = 2
          ctx.beginPath()

          const route = robot.planned_route
          const first = route[0]

          // Start at first point
          ctx.moveTo(
            first[1] * CELL_SIZE + CELL_SIZE / 2,
            first[0] * CELL_SIZE + CELL_SIZE / 2
          )

          // Draw route path
          for (let i = 1; i < route.length; i++) {
            const point = route[i]

            ctx.lineTo(
              point[1] * CELL_SIZE + CELL_SIZE / 2,
              point[0] * CELL_SIZE + CELL_SIZE / 2
            )
          }

          ctx.stroke()
        })
      }

      // Draw robots
      const currentRobots = Array.isArray(simulation.robots)
        ? simulation.robots
        : Object.values(simulation.robots || {})

      currentRobots.forEach((robot, index) => {
        if (!robot.position) return

        const x = Array.isArray(robot.position)
          ? robot.position[0]
          : robot.position.x

        const y = Array.isArray(robot.position)
          ? robot.position[1]
          : robot.position.y

        if (x == null || y == null) return

        const px = x * CELL_SIZE + CELL_SIZE / 2
        const py = y * CELL_SIZE + CELL_SIZE / 2

        const robotLabel =
          robot.robot_id || robot.id || `R${index + 1}`
        const battery = Number(robot.battery ?? 0)
        const status = robot.status || "idle"
        const statusColor = STATUS_COLORS[status] || CANVAS_COLORS.primary

        // Draw robot body - rounded rectangle with status color
        ctx.fillStyle = statusColor
        ctx.beginPath()

        const radius = CELL_SIZE / 6
        ctx.moveTo(px - radius, py - CELL_SIZE / 4)
        ctx.lineTo(px + radius, py - CELL_SIZE / 4)
        ctx.quadraticCurveTo(px + CELL_SIZE / 4, py - radius, px + CELL_SIZE / 4, py)
        ctx.lineTo(px + CELL_SIZE / 4, py + CELL_SIZE / 4)
        ctx.quadraticCurveTo(px + radius, py + CELL_SIZE / 4, px + radius, py + CELL_SIZE / 4)
        ctx.lineTo(px - radius, py + CELL_SIZE / 4)
        ctx.quadraticCurveTo(px - CELL_SIZE / 4, py + radius, px - CELL_SIZE / 4, py)
        ctx.lineTo(px - CELL_SIZE / 4, py - CELL_SIZE / 4)
        ctx.quadraticCurveTo(px - CELL_SIZE / 4, py - radius, px - radius, py - CELL_SIZE / 4)
        ctx.closePath()
        ctx.fill()

        // Draw robot battery level indicator (small bar)
        const batteryWidth = (battery / 100) * (CELL_SIZE * 0.6)
        ctx.fillStyle =
      battery <= 20 ? CANVAS_COLORS.danger : battery <= 40 ? CANVAS_COLORS.warning : CANVAS_COLORS.success
        ctx.fillRect(px - CELL_SIZE / 4, py - CELL_SIZE / 4 - 3, batteryWidth, 3)

        // Draw robot border
        ctx.strokeStyle = "#FFFFFF"
        ctx.lineWidth = 2
        ctx.stroke()

        // Draw robot ID label with charging background
        ctx.fillStyle = "#FFFFFF"
        ctx.font = "bold 10px Arial"
        ctx.textAlign = "center"

        if (status === "charging") {
          // Charging robots have a different background
          ctx.fillStyle = "rgba(0, 0, 0, 0.7)"
          ctx.fillRect(px - 12, py - 18, 24, 16)
          ctx.fillStyle = statusColor
        } else {
          ctx.fillStyle = statusColor
          ctx.fillRect(px - 12, py - 18, 24, 16)
          ctx.fillStyle = "#FFFFFF"
        }

        ctx.fillText(
          String(robotLabel),
          px,
          py - 14
        )

        // Draw battery percentage below robot
        ctx.fillStyle = CANVAS_COLORS.muted
        ctx.font = "bold 10px Arial"
        ctx.textAlign = "center"
        ctx.fillText(
          `${Math.round(battery)}%`,
          px,
          py + 12
        )

        // Draw destination marker if has destination
        if (robot.destination) {
          const dx = Array.isArray(robot.destination)
            ? robot.destination[0]
            : robot.destination.x
          const dy = Array.isArray(robot.destination)
            ? robot.destination[1]
            : robot.destination.y

          if (dx != null && dy != null) {
            const dpx = dx * CELL_SIZE + CELL_SIZE / 2
            const dpy = dy * CELL_SIZE + CELL_SIZE / 2

            // Draw destination star
            ctx.fillStyle = CANVAS_COLORS.primary
            ctx.beginPath()
            const centerX = dpx
            const centerY = dpy
            const outerRadius = CELL_SIZE / 3
            const innerRadius = outerRadius / 2

            for (let i = 0; i < 5; i++) {
              const angle1 = (Math.PI / 2) + (i * (2 * Math.PI) / 5) - Math.PI / 2
              const angle2 = (Math.PI / 2) + ((i * 2 + 1) * (2 * Math.PI) / 5) - Math.PI / 2

              const x1 = centerX + Math.cos(angle1) * outerRadius
              const y1 = centerY - Math.sin(angle1) * outerRadius
              const x2 = centerX + Math.cos(angle2) * innerRadius
              const y2 = centerY - Math.sin(angle2) * innerRadius

              if (i === 0) {
                ctx.moveTo(x1, y1)
              } else {
                ctx.lineTo(x1, y1)
              }

              ctx.lineTo(x2, y2)
            }

            ctx.closePath()
            ctx.fill()
          }
        }

        // Draw current route if robot is moving
        if (
          robot.status === "moving" &&
          robot.planned_route &&
          robot.planned_route.length > 0
        ) {
          ctx.strokeStyle = statusColor
          ctx.lineWidth = 2
          ctx.beginPath()

          const route = robot.planned_route
          const first = route[0]

          ctx.moveTo(
            first[1] * CELL_SIZE + CELL_SIZE / 2,
            first[0] * CELL_SIZE + CELL_SIZE / 2
          )

          for (let i = 1; i < route.length; i++) {
            const point = route[i]

            ctx.lineTo(
              point[1] * CELL_SIZE + CELL_SIZE / 2,
              point[0] * CELL_SIZE + CELL_SIZE / 2
            )
          }

          ctx.stroke()
        }

        // Highlight if this robot is selected
        if (selectedRobot && selectedRobot === (robot.robot_id || robot.id || `R${index + 1}`)) {
          ctx.fillStyle = "rgba(43, 226, 219, 0.3)"
          ctx.beginPath()
          ctx.ellipse(px, py, CELL_SIZE / 2 + 4, CELL_SIZE / 2 + 4, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = CANVAS_COLORS.primary
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.ellipse(px, py, CELL_SIZE / 2 + 4, CELL_SIZE / 2 + 4, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
      })
    }

    draw()
  }, [simulation, gridSize, showGrid, showLabels, showCharging, robotPathsVisible, selectedRobot])

  // Select robot
  const handleRobotSelect = (robotId) => {
    setSelectedRobot(robotId)
    message.info(`Selected robot ${robotId}`)
  }

  // Generate tasks
  const generateTasks = () => {
    if (!simulation) {
      message.warning("Simulation is not initialized")
      return
    }

    try {
      simulation.generate_random_tasks?.(taskCount)

      onEvent?.({
        type: "tasks_generated",
        message: `${taskCount} new task(s) generated`
      })

      message.success(`${taskCount} tasks generated`)
    } catch (error) {
      message.error("Unable to generate tasks")
      console.error(error)
    }
  }

  // Reset warehouse
  const resetWarehouse = () => {
    setIsRunning(false)
    reset()
    completedTasksRef.current = 0
    setSelectedRobot(null)

    onEvent?.({
      type: "warehouse_reset",
      message: "Warehouse layout reset"
    })

    message.success("Warehouse reset")
  }

  // Add robot
  const addRobot = () => {
    if (!simulation) {
      message.warning("Simulation is not initialized")
      return
    }

    if (robots.length >= 5) {
      message.warning("The fleet is limited to 5 robots")
      return
    }

    try {
      const robot = simulation.add_robot?.()

      if (robot) {
        setRobotCount(robots.length + 1)

        onEvent?.({
          type: "robot_added",
          message: `Robot ${robot.robot_id || robot.id || ""} added`
        })
      }
    } catch (error) {
      message.error("Unable to add robot")
      console.error(error)
    }
  }

  // Remove robot
  const removeRobot = () => {
    if (!simulation || robots.length <= 1) {
      message.warning("At least one robot is required")
      return
    }

    try {
      const lastRobot = robots[robots.length - 1]
      const robotId = lastRobot.robot_id || lastRobot.id

      simulation.remove_robot?.(robotId)

      setRobotCount(Math.max(1, robots.length - 1))

      onEvent?.({
        type: "robot_removed",
        message: `Robot ${robotId} removed`
      })
    } catch (error) {
      message.error("Unable to remove robot")
      console.error(error)
    }
  }

  // Network settings
  const handleNetworkChange = (value) => {
    setNetworkCondition(value)

    if (!simulation) {
      message.warning("Simulation is not initialized")
      return
    }

    if (value === "normal") {
      simulation.set_latency?.(0)
      simulation.set_packet_loss?.(0)
    } else if (value === "latency") {
      simulation.set_latency?.(2.0)
      simulation.set_packet_loss?.(10)
    } else if (value === "packet-loss") {
      simulation.set_latency?.(0)
      simulation.set_packet_loss?.(30)
    } else if (value === "outage") {
      simulation.set_latency?.(5.0)
      simulation.set_packet_loss?.(100)
    }

    message.success(`Network condition: ${value}`)
  }

  const selectedRobotData = robots.find(
    (robot) =>
      (robot.robot_id || robot.id) === selectedRobot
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
              Live robot fleet coordination environment
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              type="primary"
              onClick={() => setIsRunning((prev) => !prev)}
            >
              {isRunning ? "Pause" : "Start"}
            </Button>

            <Button
              onClick={() => {
                if (!simulation) return

                simulation.simulation_tick =
                  (simulation.simulation_tick || 0) + 1

                simulation.update_batteries?.(0.1)
                simulation.process_messages?.()

                message.info("One simulation step executed")
              }}
              disabled={isRunning}
            >
              Step
            </Button>

            <Button
              icon={<ReloadOutlined />}
              onClick={resetWarehouse}
            >
              Reset
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div>
          <label className="block text-sm mb-2">
            Simulation Speed: {speed}x
          </label>
          <Slider
            min={0.5}
            max={3}
            step={0.5}
            value={speed}
            onChange={setSpeed}
          />
        </div>

        <div>
          <label className="block text-sm mb-2">
            Robot Fleet
          </label>
          <div className="flex items-center gap-2">
            <Button
              icon={<MinusCircleOutlined />}
              onClick={removeRobot}
              disabled={robots.length <= 1}
            />

            <span className="font-semibold">
              {robots.length} / 5 Robots
            </span>

            <Button
              icon={<PlusCircleOutlined />}
              onClick={addRobot}
              disabled={robots.length >= 5}
            />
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
              { value: 10, label: "10 Tasks" }
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white rounded border border-border">
        <span className="text-sm font-medium">
          Network Conditions
        </span>

        <Select
          style={{ width: 160 }}
          value={networkCondition}
          onChange={handleNetworkChange}
          options={[
            { value: "normal", label: "Normal" },
            { value: "latency", label: "Latency" },
            { value: "packet-loss", label: "Packet Loss" },
            { value: "outage", label: "Outage" }
          ]}
        />
      </div>

      <div className="p-4">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <h3 className="font-semibold text-lg">
            Warehouse Grid
          </h3>

          <span className="text-sm text-muted">
            {gridSize.width} × {gridSize.height} Grid
          </span>
        </div>

        <div className="overflow-auto bg-white rounded border border-border p-3">
          <canvas
            ref={canvasRef}
            width={gridSize.width * CELL_SIZE}
            height={gridSize.height * CELL_SIZE}
            className="max-w-full cursor-crosshair"
            onClick={(event) => {
              const rect =
                event.currentTarget.getBoundingClientRect()

              const x = Math.floor(
                (event.clientX - rect.left) *
                (event.currentTarget.width / rect.width) /
                CELL_SIZE
              )

              const y = Math.floor(
                (event.clientY - rect.top) *
                (event.currentTarget.height / rect.height) /
                CELL_SIZE
              )

              const clickedRobot = robots.find((robot) => {
                if (!robot.position) return false

                const rx = Array.isArray(robot.position)
                  ? robot.position[0]
                  : robot.position.x

                const ry = Array.isArray(robot.position)
                  ? robot.position[1]
                  : robot.position.y

                return rx === x && ry === y
              })

              if (clickedRobot) {
                handleRobotSelect(
                  clickedRobot.robot_id || clickedRobot.id
                )
              }
            }}
          />
        </div>

        {/* Toggle controls for map features */}
        <div className="flex flex-wrap gap-2 mt-3 text-sm">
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
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--card)",
                border: "1px solid var(--border)",
              }}
            />
            <span>Empty Cell</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--navy)",
                border: "1px solid var(--border)",
              }}
            />
            <span>Obstacle</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--primary)",
                borderRadius: "50%",
                border: "1px solid var(--border)",
              }}
            />
            <span>Robot Moving</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--success)",
                borderRadius: "50%",
                border: "1px solid var(--border)",
              }}
            />
            <span>Robot Idle</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--warning)",
                borderRadius: "50%",
                border: "1px solid var(--border)",
              }}
            />
            <span>Robot Charging</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--accent)",
                borderRadius: "50%",
                border: "1px solid var(--border)",
              }}
            />
            <span>At Pickup</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--secondary)",
                borderRadius: "50%",
                border: "1px solid var(--border)",
              }}
            />
            <span>At Delivery</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--card)",
                border: "2px dashed var(--border)",
              }}
            />
            <span>Pickup Station</span>
          </div>
          <div className="flex items-center gap-2">
            <div
              style={{
                width: 12,
                height: 12,
                background: "var(--card)",
                border: "2px dashed var(--border)",
              }}
            />
            <span>Charging Station</span>
          </div>
        </div>
      </div>

      {selectedRobot && (
        <div className="px-4 pb-4">
          <Alert
            type="info"
            showIcon
            message={`Selected Robot: ${selectedRobot}`}
            description={
              selectedRobotData
                ? `Status: ${selectedRobotData.status || "Unknown"} | Battery: ${selectedRobotData.battery ?? "N/A"}%`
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