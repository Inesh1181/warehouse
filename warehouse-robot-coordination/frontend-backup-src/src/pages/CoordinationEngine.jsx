import React, { useEffect, useState } from "react"
import {
  Card,
  Table,
  Select,
  Button,
  Tag as AntdTag,
  Progress,
  message,
  Row,
  Col,
} from "antd"
import {
  CloudSyncOutlined,
  AlertOutlined,
  SendOutlined,
  FlagOutlined,
  FilterOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const CoordinationEngine = () => {
  const {
    simulation,
    metrics,
    connected,
    setSimulation,
    setMetrics,
    onEvent,
  } = useStore()

  const [selectedStrategy, setSelectedStrategy] = useState("decentralized")
  const [robotCountComparison, setRobotCountComparison] = useState(5)
  const [runningComparison, setRunningComparison] = useState(false)
  const [comparisonResults, setComparisonResults] = useState(null)

  // Strategy selection
  const strategies = [
    { value: "centralized", label: "Centralized Planning" },
    { value: "naive", label: "Naive Collision Avoidance" },
    { value: "decentralized", label: "Decentralised Coordination" },
  ]

  // Strategy comparison colors using CSS variables
  const strategyColors = {
    centralized: "var(--primary)",
    naive: "var(--accent)",
    decentralized: "var(--secondary)",
  }

  // Simulation parameters comparison
  const runComparison = async () => {
    setRunningComparison(true)

    try {
      // Reset simulation on backend
      await axios.post("/api/simulation/reset")
    } catch (error) {
      message.error("Failed to reset simulation")
      setRunningComparison(false)
      return
    }

    const maxTicks = 500
    let tick = 0
    const results = {
      strategy: selectedStrategy,
      robotCount: robotCountComparison,
      tasksCompleted: 0,
      deadlocksDetected: 0,
      collisionsAvoided: 0,
      totalDistance: 0,
      messagesSent: 0,
      simulationTime: 0,
    }

    // Poll the backend at intervals while simulation runs
    const pollInterval = setInterval(async () => {
      if (!runningComparison || tick >= maxTicks) {
        clearInterval(pollInterval)
        setRunningComparison(false)
        // Collect and display results
        setComparisonResults((prev) => {
          if (prev) {
            return {
              ...prev,
              [selectedStrategy]: {
                ...prev[selectedStrategy],
                [robotCountComparison]: results,
              },
            }
          }
          return {
            [selectedStrategy]: {
              [robotCountComparison]: results,
            },
          }
        })
        return
      }

      try {
        // Fetch current metrics from backend
        const metricResp = await axios.get("/api/analytics/metrics")
        const statusResp = await axios.get("/api/status")

        const metrics = metricResp.data
        const coordination = statusResp.data

        // Update results
        results.tasksCompleted = metrics.completed_tasks || metrics.metrics?.tasks_completed || 0
        results.deadlocksDetected = metrics.metrics?.deadlocks_detected || 0
        results.collisionsAvoided = metrics.metrics?.collisions_avoided || 0
        results.totalDistance = metrics.metrics?.total_distance_traveled || 0
        results.messagesSent = metrics.metrics?.messages_sent || 0
        results.simulationTime = metrics.metrics?.simulation_tick || 0

        tick = metrics.ticks_performed || 0
      } catch (error) {
        // Ignore polling errors, will retry next interval
      }
    }, 100) // 100ms polling interval

    // Stop polling after maxTicks * 100ms
    const stopTimeout = setTimeout(() => {
      clearInterval(pollInterval)
      clearTimeout(stopTimeout)
      setRunningComparison(false)
      // Collect final results
      setComparisonResults((prev) => {
        if (prev) {
          return {
            ...prev,
            [selectedStrategy]: {
              ...prev[selectedStrategy],
              [robotCountComparison]: results,
            },
          }
        }
        return {
          [selectedStrategy]: {
            [robotCountComparison]: results,
          },
        }
      })
    }, maxTicks * 100)
  }

  // Reset comparison
  const resetComparison = async () => {
    setComparisonResults(null)
    try {
      await axios.post("/api/simulation/reset")
    } catch (error) {
      // Ignore reset errors
    }
    setMetrics({
      totalRobots: 0,
      activeRobots: 0,
      idleRobots: 0,
      chargingRobots: 0,
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      congestionLevel: 0,
      recentEvents: 0,
      activeTasks: 0,
      collisionsAvoided: 0,
      deadlocksDetected: 0,
    })
  }

  return (
    <Card variant="borderless" className="card-hover">
      <div className="p-4">
        {/* Strategy Selection */}
        <div className="mb-4">
          <Select
            style={{ width: "200px" }}
            onChange={(e) => setSelectedStrategy(e.target.value)}
          >
            <Select.Option value="centralized">Centralized Planning</Select.Option>
            <Select.Option value="naive">Naive Collision Avoidance</Select.Option>
            <Select.Option value="decentralized">Decentralised Coordination</Select.Option>
          </Select>
          <span className="ms-2 text-sm text-muted">
            Compare: {selectedStrategy}
          </span>
        </div>

        {/* Comparison Parameters */}
        {selectedStrategy !== "centralized" && (
          <div className="mb-4 p-3 bg-white rounded border border-border">
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Select
                  style={{ width: "100%" }}
                  onChange={(e) => setRobotCountComparison(Number(e.target.value))}
                >
                  <Select.Option value={5}>5 Robots</Select.Option>
                  <Select.Option value={10}>10 Robots</Select.Option>
                  <Select.Option value={15}>15 Robots</Select.Option>
                  <Select.Option value={20}>20 Robots</Select.Option>
                </Select>
              </Col>
              <Col xs={24} md={12}>
                <Button
                  onClick={runComparison}
                  type="primary"
                  style={{ width: "100%" }}
                >
                  <CloudSyncOutlined /> Run Comparison
                </Button>
              </Col>
            </Row>
            <Button
              onClick={resetComparison}
              style={{ width: "100%", marginTop: "10px" }}
            >
              <FlagOutlined /> Reset Comparison
            </Button>
          </div>
        )}

        {/* Results Display */}
        {comparisonResults && (
          <div className="mt-4 fade-in">
            <h4 className="mb-3">Performance Comparison</h4>
            <div className="row">
              <div className="col-md-6">
                <Card
                  title={selectedStrategy}
                  variant="borderless"
                  className="card-hover"
                >
                  <div className="p-3">
                    <dl>
                      <dt>Tasks Completed</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.tasksCompleted ?? 0}
                      </dd>
                      <dt>Deadlocks Detected</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.deadlocksDetected ?? 0}
                      </dd>
                      <dt>Collisions Avoided</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.collisionsAvoided ?? 0}
                      </dd>
                      <dt>Total Distance</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.totalDistance?.toFixed(1) ?? 0} m
                      </dd>
                      <dt>Messages Sent</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.messagesSent ?? 0}
                      </dd>
                      <dt>Simulation Time</dt>
                      <dd>
                        {comparisonResults[selectedStrategy]?.[
                          robotCountComparison
                        ]?.simulationTime ?? 0} ticks
                      </dd>
                    </dl>
                  </div>
                </Card>
              </div>
              <div className="col-md-6">
                <Card title="Metrics Summary" variant="borderless" className="card-hover">
                  <div className="p-3">
                    <dl>
                      <dt>Throughput</dt>
                      <dd>
                        {(
                          (comparisonResults[selectedStrategy]?.[robotCountComparison]?.tasksCompleted /
                            (comparisonResults[selectedStrategy]?.[robotCountComparison]?.simulationTime / 10)) *
                          60
                        ).toFixed(2)
                      } tasks/min</dd>
                      <dt>Deadlock Rate</dt>
                      <dd>
                        {(
                          (comparisonResults[selectedStrategy]?.[robotCountComparison]?.deadlocksDetected /
                            comparisonResults[selectedStrategy]?.[robotCountComparison]?.tasksCompleted) *
                          100
                        ).toFixed(2)
                      }%</dd>
                      <dt>Avg. Waiting</dt>
                      <dd>
                        {((metrics.activeRobots || 1) / 10).toFixed(1)} s
                      </dd>
                      <dt>Comm. Messages</dt>
                      <dd>{comparisonResults[selectedStrategy]?.[robotCountComparison]?.messagesSent}</dd>
                    </dl>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        )}

        {/* Live Monitoring */}
        <div className="mt-4 p-3 bg-white rounded border border-border card-hover">
          <h4 className="mb-3">Live Coordination Activity</h4>
          <div className="space-y-3">
            <div>
              <span className="text-muted">Active Robots</span>
              <span className="font-medium" style={{ color: "var(--primary)" }}>
                {metrics.activeRobots}
              </span>
            </div>
            <div>
              <span className="text-muted">Messages This Tick</span>
              <span className="font-medium" style={{ color: "var(--primary)" }}>
                {metrics.messagesSent}
              </span>
            </div>
            <div>
              <span className="text-muted">Deadlocks Detected</span>
              <span
                style={{
                  color: metrics.deadlocksDetected > 0 ? "var(--danger)" : "var(--success)",
                }}
              >
                {metrics.deadlocksDetected}
              </span>
            </div>
            <div>
              <span className="text-muted">Congestion Level</span>
              <span
                style={{
                  background:
                    metrics.congestionLevel > 7
                      ? "var(--danger)"
                      : metrics.congestionLevel > 3
                        ? "var(--warning)"
                        : "var(--success)",
                  color:
                    metrics.congestionLevel > 7
                      ? "var(--white)"
                      : metrics.congestionLevel > 3
                        ? "var(--black)"
                        : "var(--white)",
                  padding: "2px 8px",
                  borderRadius: "4px",
                  fontSize: "0.75rem",
                }}
              >
                {metrics.congestionLevel}/10
              </span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

export default CoordinationEngine