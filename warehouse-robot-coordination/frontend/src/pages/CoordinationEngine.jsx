import React, { useEffect, useState } from "react"
import {
  Card,
  Select,
  Button,
  Tag as AntdTag,
  message,
  Row,
  Col,
  Alert,
  Table,
} from "antd"
import {
  CloudSyncOutlined,
  FlagOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const CoordinationEngine = () => {
  const { metrics, setMetrics } = useStore()

  const [selectedStrategy, setSelectedStrategy] = useState("decentralized")
  const [robotCountComparison, setRobotCountComparison] = useState(5)
  const [runningComparison, setRunningComparison] = useState(false)
  const [benchmarkData, setBenchmarkData] = useState(null)
  const [liveMessages, setLiveMessages] = useState([])

  useEffect(() => {
    let mounted = true

    const pollLive = async () => {
      try {
        const [metricsResp, msgResp] = await Promise.all([
          axios.get("/api/analytics/metrics"),
          axios.get("/api/coordination/messages", { params: { limit: 15 } }),
        ])
        if (!mounted) return
        const m = metricsResp.data
        setMetrics((prev) => ({
          ...prev,
          activeRobots: m.active_robots ?? 0,
          messagesSent: m.metrics?.messages_sent ?? 0,
          deadlocksDetected: m.metrics?.deadlocks_detected ?? 0,
          congestionLevel: m.congestion_level ?? 0,
        }))
        setLiveMessages((msgResp.data?.messages || []).slice().reverse())
      } catch (error) {
        // Retain latest state
      }
    }

    pollLive()
    const interval = setInterval(pollLive, 2500)
    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [setMetrics])

  const handleStrategyChange = async (value) => {
    setSelectedStrategy(value)
    try {
      await axios.post("/api/simulation/set-strategy", null, {
        params: { strategy: value },
      })
      message.success(`Active coordination strategy set to ${value}`)
    } catch (error) {
      // Ignore if offline
    }
  }

  const runComparison = async () => {
    setRunningComparison(true)
    try {
      const response = await axios.post("/api/coordination/compare", {
        robot_count: robotCountComparison,
        task_count: Math.max(10, robotCountComparison * 2),
        max_ticks: 400,
        latency_ms: 120,
        packet_loss_pct: 5,
        seed: 42,
      })
      setBenchmarkData(response.data)
      message.success("Head-to-head strategy comparison completed")
    } catch (error) {
      message.error("Failed to run coordination comparison")
    } finally {
      setRunningComparison(false)
    }
  }

  const resetComparison = async () => {
    setBenchmarkData(null)
    try {
      await axios.post("/api/simulation/reset")
      message.info("Comparison cleared")
    } catch (error) {
      // Ignore reset errors
    }
  }

  const selectedKey = selectedStrategy === "naive" ? "stop_and_wait" : selectedStrategy
  const activeBenchmark = benchmarkData?.results?.[selectedKey]
  const sawBenchmark = benchmarkData?.results?.stop_and_wait
  const decBenchmark = benchmarkData?.results?.decentralized

  const msgColumns = [
    { title: "Tick", dataIndex: "tick", key: "tick", width: 70 },
    { title: "Sender", dataIndex: "sender_id", key: "sender_id", width: 90 },
    {
      title: "Type",
      dataIndex: "message_type",
      key: "message_type",
      width: 170,
      render: (t) => <AntdTag color="blue">{t}</AntdTag>,
    },
    {
      title: "Payload",
      dataIndex: "content",
      key: "content",
      render: (c) => <span className="text-xs font-mono">{JSON.stringify(c)}</span>,
    },
  ]

  return (
    <Card variant="borderless" className="card-hover">
      <div className="p-4">
        {/* Strategy Selection */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Select
            style={{ width: 220 }}
            placeholder="Select strategy"
            onChange={handleStrategyChange}
          >
            <Select.Option value="centralized">Centralized Planning</Select.Option>
            <Select.Option value="naive">Naive Collision Avoidance</Select.Option>
            <Select.Option value="decentralized">Decentralised Coordination</Select.Option>
          </Select>
          <span className="text-sm text-muted">
            Compare: {selectedStrategy}
          </span>
          <AntdTag color="green">Dataset: Real WMS Orders (df_lines.csv)</AntdTag>
        </div>

        {/* Comparison Parameters */}
        <div className="mb-4 p-3 bg-white rounded border border-border">
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <Select
                style={{ width: "100%" }}
                value={robotCountComparison}
                onChange={(val) => setRobotCountComparison(Number(val))}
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
                loading={runningComparison}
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

        {/* Results Display */}
        {benchmarkData && (
          <div className="mt-4 fade-in">
            <Alert
              className="mb-4"
              type={benchmarkData.summary?.meets_20pct_target ? "success" : "info"}
              showIcon
              icon={<CheckCircleOutlined />}
              message={`Decentralised vs Stop-and-Wait: ${benchmarkData.summary?.decentralized_vs_stop_and_wait_pct}% faster completion | Zero Collisions: ${benchmarkData.summary?.zero_collisions_verified ? "PASS (0)" : "FAIL"}`}
              description={`Tested ${benchmarkData.robot_count} AMRs on ${benchmarkData.task_count} overlapping tasks (120ms latency, 5% packet loss): Decentralised finished in ${decBenchmark?.completion_ticks} ticks vs Stop-and-Wait in ${sawBenchmark?.completion_ticks} ticks.`}
            />

            <h4 className="mb-3 font-semibold">Performance Comparison</h4>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Card
                  title={`Selected Strategy (${selectedStrategy})`}
                  variant="borderless"
                  className="card-hover"
                >
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Tasks Completed</span>
                      <strong>{activeBenchmark?.tasks_completed ?? 0} / {activeBenchmark?.task_count ?? 0}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Completion Time</span>
                      <strong>{activeBenchmark?.completion_ticks ?? 0} ticks ({activeBenchmark?.simulation_time_sec ?? 0}s)</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Collisions Occurred</span>
                      <AntdTag color="green">{activeBenchmark?.collisions_occurred ?? 0}</AntdTag>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Conflicts Avoided</span>
                      <strong>{activeBenchmark?.collisions_avoided ?? 0}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Deadlocks Detected / Recovered</span>
                      <strong>{activeBenchmark?.deadlocks_detected ?? 0} / {activeBenchmark?.deadlocks_recovered ?? 0}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Total Distance</span>
                      <strong>{activeBenchmark?.total_distance ?? 0} m</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">P2P Messages Sent</span>
                      <strong>{activeBenchmark?.messages_sent ?? 0}</strong>
                    </div>
                  </div>
                </Card>
              </Col>

              <Col xs={24} md={12}>
                <Card title="All Strategies Summary" variant="borderless" className="card-hover">
                  <div className="space-y-3 text-sm">
                    {Object.entries(benchmarkData.results || {}).map(([key, item]) => (
                      <div key={key} className="p-2 rounded border border-border flex justify-between items-center">
                        <div>
                          <div className="font-semibold uppercase">{key.replaceAll("_", " ")}</div>
                          <div className="text-xs text-muted">
                            {item.tasks_completed}/{item.task_count} tasks | {item.completion_ticks} ticks | {item.collisions_occurred} collisions
                          </div>
                        </div>
                        <AntdTag color={key === "decentralized" ? "green" : "orange"}>
                          {item.throughput_per_min} tasks/min
                        </AntdTag>
                      </div>
                    ))}
                  </div>
                </Card>
              </Col>
            </Row>
          </div>
        )}

        {/* Live Monitoring */}
        <div className="mt-4 p-3 bg-white rounded border border-border card-hover">
          <h4 className="mb-3 font-semibold">Live Coordination Activity</h4>
          <Row gutter={[16, 12]} className="mb-4">
            <Col xs={12} md={6}>
              <div className="text-muted text-xs">Active Robots</div>
              <div className="font-semibold text-lg" style={{ color: "var(--primary)" }}>
                {metrics.activeRobots}
              </div>
            </Col>
            <Col xs={12} md={6}>
              <div className="text-muted text-xs">Messages This Tick</div>
              <div className="font-semibold text-lg" style={{ color: "var(--primary)" }}>
                {metrics.messagesSent ?? 0}
              </div>
            </Col>
            <Col xs={12} md={6}>
              <div className="text-muted text-xs">Deadlocks Detected</div>
              <div
                className="font-semibold text-lg"
                style={{
                  color: metrics.deadlocksDetected > 0 ? "var(--danger)" : "var(--success)",
                }}
              >
                {metrics.deadlocksDetected}
              </div>
            </Col>
            <Col xs={12} md={6}>
              <div className="text-muted text-xs">Congestion Level</div>
              <span
                style={{
                  background:
                    metrics.congestionLevel > 7
                      ? "var(--danger)"
                      : metrics.congestionLevel > 3
                        ? "var(--warning)"
                        : "var(--success)",
                  color: "#FFFFFF",
                  padding: "2px 8px",
                  borderRadius: "4px",
                  fontSize: "0.75rem",
                }}
              >
                {metrics.congestionLevel}/10
              </span>
            </Col>
          </Row>

          <Table
            rowKey={(r, idx) => `${r.tick}-${r.sender_id}-${idx}`}
            size="small"
            dataSource={liveMessages}
            columns={msgColumns}
            pagination={false}
            scroll={{ x: 600 }}
            locale={{ emptyText: "No P2P messages yet — start the simulation to inspect robot negotiations" }}
          />
        </div>
      </div>
    </Card>
  )
}

export default CoordinationEngine
