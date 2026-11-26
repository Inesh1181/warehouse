import React, { useEffect, useState } from "react"
import {
  Card,
  Row,
  Col,
  Alert,
  Progress,
  Statistic,
  Tag,
  Empty,
} from "antd"
import {
  BellOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  RobotOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  WarningOutlined,
  WifiOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const OverviewDashboard = () => {
  const {
    metrics = {},
    connected,
    setMetrics,
    setConnected,
  } = useStore()

  const [events, setEvents] = useState([])
  const [alerts, setAlerts] = useState([])
  const [fleetRobots, setFleetRobots] = useState([])

  const totalRobots = metrics.totalRobots ?? 5
  const activeRobots = metrics.activeRobots ?? 0
  const idleRobots = metrics.idleRobots ?? 0
  const chargingRobots = metrics.chargingRobots ?? 0
  const totalTasks = metrics.totalTasks ?? 0
  const completedTasks = metrics.completedTasks ?? 0
  const pendingTasks = metrics.pendingTasks ?? 0
  const activeTasks = metrics.activeTasks ?? 0
  const collisionEvents = metrics.collisionEvents ?? 0
  const deadlocksDetected = metrics.deadlocksDetected ?? 0
  const congestionLevel = metrics.congestionLevel ?? 0

  useEffect(() => {
    let mounted = true

    const pollDashboard = async () => {
      try {
        const [metricsResp, msgResp] = await Promise.all([
          axios.get("/api/analytics/metrics"),
          axios.get("/api/coordination/messages", { params: { limit: 12 } }),
        ])
        const data = metricsResp.data

        if (!mounted) return

        setConnected(true)

        setMetrics((previous) => ({
          ...previous,
          totalRobots: data.total_robots ?? previous.totalRobots,
          activeRobots: data.active_robots ?? 0,
          idleRobots: data.idle_robots ?? 0,
          chargingRobots: data.charging_robots ?? 0,
          completedTasks: data.completed_tasks ?? 0,
          totalTasks: data.total_tasks ?? 0,
          pendingTasks: data.pending_tasks ?? 0,
          activeTasks: data.active_tasks ?? 0,
          congestionLevel: data.congestion_level ?? 0,
          deadlocksDetected: data.metrics?.deadlocks_detected ?? 0,
          deadlocksRecovered: data.metrics?.deadlocks_recovered ?? 0,
          collisionEvents: data.metrics?.collisions_avoided ?? 0,
          messagesSent: data.metrics?.messages_sent ?? 0,
        }))

        if (data.robots) {
          const robotList = Object.values(data.robots)
          setFleetRobots(robotList)
        }

        const rawMessages = msgResp.data?.messages || []
        const mappedEvents = rawMessages.map((m) => ({
          type: m.message_type || m.type,
          message: `[${m.sender_id}] ${m.message_type}: ${JSON.stringify(m.content || {})}`,
          time: m.timestamp
            ? new Date(m.timestamp * 1000).toLocaleTimeString()
            : `Tick ${m.tick ?? 0}`,
        }))
        setEvents(mappedEvents)
      } catch (error) {
        if (!mounted) return
        setConnected(false)
      }
    }

    pollDashboard()
    const interval = setInterval(pollDashboard, 1500)

    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [setMetrics, setConnected])

  useEffect(() => {
    const newAlerts = []

    if (collisionEvents > 0) {
      newAlerts.push({
        type: "warning",
        message: `${collisionEvents} conflict(s) negotiated & avoided (0 collisions)`,
        time: new Date().toLocaleTimeString(),
      })
    }

    if (deadlocksDetected > 0) {
      newAlerts.push({
        type: "error",
        message: `${deadlocksDetected} deadlock cycle(s) detected and recovered`,
        time: new Date().toLocaleTimeString(),
      })
    }

    if (pendingTasks > 0) {
      newAlerts.push({
        type: "info",
        message: `${pendingTasks} pending task(s) awaiting robot auction`,
        time: new Date().toLocaleTimeString(),
      })
    }

    if (chargingRobots > 0 && activeRobots > 0) {
      newAlerts.push({
        type: "info",
        message: `${chargingRobots} robot(s) charging while ${activeRobots} robot(s) are active`,
        time: new Date().toLocaleTimeString(),
      })
    }

    setAlerts(newAlerts)
  }, [
    collisionEvents,
    deadlocksDetected,
    pendingTasks,
    chargingRobots,
    activeRobots,
  ])

  const kpiCards = [
    {
      title: "Total Robots",
      value: totalRobots,
      description: "Robots in the warehouse fleet",
      icon: <RobotOutlined />,
      color: "var(--primary)",
    },
    {
      title: "Active Robots",
      value: activeRobots,
      description: "Currently moving robots",
      icon: <ThunderboltOutlined />,
      color: "var(--success)",
    },
    {
      title: "Idle Robots",
      value: idleRobots,
      description: "Robots waiting for tasks",
      icon: <ClockCircleOutlined />,
      color: "var(--muted)",
    },
    {
      title: "Charging Robots",
      value: chargingRobots,
      description: "Robots currently charging",
      icon: <ThunderboltOutlined />,
      color: "var(--secondary)",
    },
    {
      title: "Total Tasks",
      value: totalTasks,
      description: "Tasks in the system",
      icon: <FileTextOutlined />,
      color: "var(--primary)",
    },
    {
      title: "Completed Tasks",
      value: completedTasks,
      description: "Successfully completed tasks",
      icon: <CheckCircleOutlined />,
      color: "var(--success)",
    },
    {
      title: "Pending Tasks",
      value: pendingTasks,
      description: "Tasks waiting for assignment",
      icon: <ClockCircleOutlined />,
      color: "var(--warning)",
    },
    {
      title: "Active Alerts",
      value: alerts.length,
      description: "Current system alerts",
      icon: <BellOutlined />,
      color: "var(--danger)",
    },
  ]

  const batteryEntries =
    fleetRobots.length > 0
      ? fleetRobots.slice(0, 5).map((r, i) => ({
          label: r.robot_id || r.id || `R${i + 1}`,
          level: Math.max(0, Math.min(100, Math.round(Number(r.battery ?? 0)))),
        }))
      : [1, 2, 3, 4, 5].map((n) => ({ label: `R${n}`, level: 100 }))

  return (
    <div className="p-4 bg-card min-h-screen">
      <Row gutter={[16, 16]} className="mb-6">
        {kpiCards.map((card) => (
          <Col xs={24} sm={12} lg={6} key={card.title}>
            <Card variant="borderless" className="card-hover">
              <div className="fade-in">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm text-muted">
                    {card.title}
                  </span>
                  <span style={{ color: card.color, fontSize: 22 }}>
                    {card.icon}
                  </span>
                </div>
                <Statistic
                  value={card.value}
                  valueStyle={{
                    color: card.color,
                    fontSize: 28,
                    fontWeight: 700,
                  }}
                />

                <div className="text-sm text-muted mt-2">
                  {card.description}
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]} className="mb-6">
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            className="card-hover"
            title="Current Warehouse Activity"
          >
            <div className="mb-5">
              <div className="flex justify-between mb-2">
                <span>Current Congestion Level</span>
                <Tag
                  color={
                    congestionLevel > 7
                      ? "red"
                      : congestionLevel > 3
                        ? "orange"
                        : "green"
                  }
                >
                  {congestionLevel}/10
                </Tag>
              </div>

              <Progress
                percent={Math.min(100, Math.max(0, congestionLevel * 10))}
                status={congestionLevel > 7 ? "exception" : "normal"}
                showInfo={false}
                className="transition-md"
              />
            </div>

            <div className="mb-5">
              <div className="flex justify-between mb-2">
                <span>Communication Status</span>
                <Tag color={connected ? "success" : "error"}>
                  <WifiOutlined /> {connected ? "Online" : "Offline"}
                </Tag>
              </div>

              <Progress
                percent={connected ? 100 : 0}
                status={connected ? "success" : "exception"}
                showInfo={false}
                className="transition-md"
              />
            </div>

            <div className="mb-5">
              <div className="flex justify-between mb-2">
                <span>Active Delivery Tasks</span>
                <strong>{activeTasks}</strong>
              </div>

              <Progress
                percent={
                  totalTasks > 0
                    ? Math.min(100, Math.round((activeTasks / totalTasks) * 100))
                    : 0
                }
                showInfo={false}
                className="transition-md"
              />
            </div>

            <div className="flex justify-between items-center">
              <span>Recent System Events</span>
              <Tag color="blue">{events.length} events</Tag>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="System Alerts" variant="borderless" className="card-hover">
            <div className="space-y-3">
              {alerts.length > 0 ? (
                alerts.map((alert, index) => (
                  <Alert
                    key={`${alert.message}-${index}`}
                    type={alert.type}
                    showIcon
                    message={alert.message}
                    description={alert.time}
                  />
                ))
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No active alerts"
                />
              )}
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card title="Tasks Completed" variant="borderless" className="card-hover">
            <div className="text-center py-4">
              <CheckCircleOutlined style={{ fontSize: 34, color: "#16a34a" }} />
              <Statistic value={completedTasks} />
              <span className="text-muted text-sm">Completed tasks</span>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card title="Robot Utilization" variant="borderless" className="card-hover">
            <div className="fade-in">
              <div className="text-center py-4">
                <Progress
                  type="dashboard"
                  percent={
                    totalRobots > 0
                      ? Math.round((activeRobots / totalRobots) * 100)
                      : 0
                  }
                />
                <div className="text-muted text-sm">Active robot percentage</div>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card title="Fleet Battery" variant="borderless" className="card-hover">
            <div className="space-y-3 py-2">
              {batteryEntries.map((entry) => (
                <div key={entry.label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Robot {entry.label}</span>
                    <span>{entry.level}%</span>
                  </div>
                  <Progress
                    percent={entry.level}
                    size="small"
                    status={entry.level < 20 ? "exception" : "normal"}
                    className="transition-sm"
                  />
                </div>
              ))}
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card title="Conflict Monitoring" variant="borderless" className="card-hover">
            <div className="text-center py-4">
              <WarningOutlined style={{ fontSize: 34, color: "#d97706" }} />
              <Statistic value={collisionEvents + deadlocksDetected} />
              <span className="text-muted text-sm">
                Conflicts avoided & deadlocks handled
              </span>
            </div>
          </Card>
        </Col>
      </Row>

      <Card
        title="Recent System Events"
        variant="borderless"
        className="card-hover mt-6"
      >
        {events.length > 0 ? (
          <div className="space-y-3">
            {[...events].reverse().slice(0, 10).map((event, index) => (
              <div
                key={index}
                className="flex items-start gap-3 border-b border-border pb-3"
              >
                <ClockCircleOutlined className="mt-1 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium break-all text-sm">
                    {event.message || event.type || "System event"}
                  </div>
                  <div className="text-xs text-muted">
                    {event.time}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No recent events — start the simulation to view live P2P messages"
          />
        )}
      </Card>
    </div>
  )
}

export default OverviewDashboard
