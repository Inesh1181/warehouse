import React, { useEffect, useState } from "react"
import {
  Card,
  Button,
  Select,
  Divider,
  message,
  Row,
  Col,
  Spin,
} from "antd"
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts"
import {
  SyncOutlined,
  LoadingOutlined,
  DownloadOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const PerformanceAnalytics = () => {
  const {
    metrics,
    onEvent,
  } = useStore()

  const [chartType, setChartType] = useState("line")
  const [exporting, setExporting] = useState(false)
  const [throughput, setThroughput] = useState(0)
  const [deadlockRate, setDeadlockRate] = useState(0)
  const [waitingTime, setWaitingTime] = useState(0)
  const [utilization, setUtilization] = useState(0)

  const [chartData, setChartData] = useState([
    { tick: "1", throughput: 10, deadlocks: 1, conflicts: 2 },
    { tick: "2", throughput: 20, deadlocks: 0, conflicts: 1 },
    { tick: "3", throughput: 15, deadlocks: 0, conflicts: 3 },
    { tick: "4", throughput: 25, deadlocks: 2, conflicts: 1 },
    { tick: "5", throughput: 30, deadlocks: 0, conflicts: 2 },
    { tick: "6", throughput: 28, deadlocks: 1, conflicts: 1 },
    { tick: "7", throughput: 22, deadlocks: 0, conflicts: 2 },
    { tick: "8", throughput: 35, deadlocks: 0, conflicts: 1 },
    { tick: "9", throughput: 32, deadlocks: 3, conflicts: 2 },
    { tick: "10", throughput: 40, deadlocks: 0, conflicts: 1 },
  ])

  // Counter animation state
  const [lastThroughput, setLastThroughput] = useState(0)
  const [lastDeadlockRate, setLastDeadlockRate] = useState(0)
  const [lastWaitingTime, setLastWaitingTime] = useState(0)
  const [lastUtilization, setLastUtilization] = useState(0)

  const batteryData = [
    { name: "0-20%", value: 30 },
    { name: "20-40%", value: 25 },
    { name: "40-60%", value: 20 },
    { name: "60-80%", value: 15 },
    { name: "80-100%", value: 10 },
  ]

  useEffect(() => {
    if (!onEvent) return undefined

    const unsubscribe = onEvent((event) => {
      if (
        event.type === "task_completed" ||
        event.type === "deadlock"
      ) {
        // Backend metrics are refreshed separately.
      }
    })

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe()
      }
    }
  }, [onEvent])

  useEffect(() => {
    let mounted = true

    const pollMetrics = async () => {
      try {
        const response = await axios.get("/api/analytics/metrics")
        const data = response.data

        if (!mounted) return

        const completed = data.completed_tasks || 0
        const deadlocks = data.metrics?.deadlocks_detected || 0
        const active = data.active_robots || 0
        const total = data.total_robots || 5

        const newThroughput = Math.round(
          (completed / Math.max(1, ticks)) * 600
        ) / 10

        const newDeadlockRate = completed > 0
          ? Math.round((deadlocks / completed) * 1000) / 10
          : 0

        const newWaitingTime = 0

        const newUtilization = total > 0
          ? Math.round((active / total) * 1000) / 10
          : 0

        setThroughput(newThroughput)
        setLastThroughput(prev => Math.max(prev, newThroughput))

        setDeadlockRate(newDeadlockRate)
        setLastDeadlockRate(prev => Math.max(prev, newDeadlockRate))

        setWaitingTime(newWaitingTime)
        setLastWaitingTime(prev => Math.max(prev, newWaitingTime))

        setUtilization(newUtilization)
        setLastUtilization(prev => Math.max(prev, newUtilization))

        // Build chart data from current metrics snapshot
        setChartData((prev) => [
          ...prev.slice(-9),
          {
            tick: String(prev.length + 1),
            throughput: Math.round(
              (completed / Math.max(1, 1)) * 600
            ) / 10,
            deadlocks,
            conflicts: data.metrics?.collisions_avoided || 0,
          },
        ])
      } catch (error) {
        // Retain the most recent metrics when the API is unavailable.
      }
    }

    pollMetrics()
    const interval = setInterval(pollMetrics, 3000)

    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [])

  const handleExport = async () => {
    setExporting(true)

    try {
      const response = await axios.get(
        "/api/analytics/export-csv",
        {
          responseType: "text",
        }
      )

      const blob = new Blob(
        [response.data],
        { type: "text/csv;charset=utf-8;" }
      )

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement("a")

      link.href = url
      link.download = `warehouse_metrics_${Date.now()}.csv`

      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      window.URL.revokeObjectURL(url)

      message.success("Data exported successfully")
    } catch (error) {
      message.error("Failed to export data. Check the backend API.")
    } finally {
      setExporting(false)
    }
  }

  const renderThroughputChart = () => {
    const lineColor = "#2563EB"
    const warningColor = "#F59E0B"
    const dangerColor = "#DC2626"

    if (chartType === "bar") {
      return (
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="tick" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar
            dataKey="throughput"
            name="Throughput"
            fill={lineColor}
          />
          <Bar
            dataKey="deadlocks"
            name="Deadlocks"
            fill={dangerColor}
          />
          <Bar
            dataKey="conflicts"
            name="Conflicts"
            fill={warningColor}
          />
        </BarChart>
      )
    }

    if (chartType === "area") {
      return (
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="tick" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="throughput"
            name="Throughput"
            stroke={lineColor}
            strokeWidth={2}
            fill={lineColor}
          />
          <Line
            type="monotone"
            dataKey="deadlocks"
            name="Deadlocks"
            stroke={dangerColor}
            strokeWidth={1}
            fill={dangerColor}
          />
          <Line
            type="monotone"
            dataKey="conflicts"
            name="Conflicts"
            stroke={warningColor}
            strokeWidth={1}
            fill={warningColor}
          />
        </LineChart>
      )
    }

    return (
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="tick" />
        <YAxis />
        <Tooltip />
        <Legend />
        <Line
          type="monotone"
          dataKey="throughput"
          name="Throughput"
          stroke={lineColor}
          strokeWidth={2}
          activeDot={{ r: 6 }}
        />
        <Line
          type="monotone"
          dataKey="deadlocks"
          name="Deadlocks"
          stroke={dangerColor}
          strokeWidth={1}
        />
        <Line
          type="monotone"
          dataKey="conflicts"
          name="Conflicts"
          stroke={warningColor}
          strokeWidth={1}
        />
      </LineChart>
    )
  }

  return (
    <div className="p-4">
      <Card variant="borderless" title="Performance Analytics" className="card-hover">
        <div className="mb-4">
          <Row gutter={[12, 12]} align="middle">
            <Col>
              <Button
                type="primary"
                icon={
                  exporting
                    ? <LoadingOutlined />
                    : <DownloadOutlined />
                }
                onClick={handleExport}
                disabled={exporting}
              >
                {exporting ? "Exporting..." : "Export CSV"}
              </Button>
            </Col>

            <Col>
              <Select
                value={chartType}
                onChange={setChartType}
                style={{ width: 160 }}
                options={[
                  { value: "line", label: "Line Chart" },
                  { value: "bar", label: "Bar Chart" },
                  { value: "area", label: "Area Chart" },
                ]}
              />
            </Col>

            <Col>
              <Button
                icon={<SyncOutlined />}
                onClick={() => window.location.reload()}
              >
                Refresh
              </Button>
            </Col>
          </Row>

          <Divider />
        </div>

        {/* Key Metrics */}
        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} sm={12} lg={6}>
            <Card title="Throughput" variant="borderless" className="card-hover">
              <div className="fade-in text-3xl font-bold" style={{ color: "var(--primary)" }}>
                {throughput}
              </div>
              <div className="text-sm text-muted">tasks/min</div>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card title="Deadlock Rate" variant="borderless" className="card-hover">
              <div className="fade-in text-3xl font-bold" style={{ color: "var(--danger)" }}>
                {deadlockRate}
              </div>
              <div className="text-sm text-muted">%</div>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card title="Average Waiting Time" variant="borderless" className="card-hover">
              <div className="fade-in text-3xl font-bold" style={{ color: "var(--warning)" }}>
                {waitingTime}
              </div>
              <div className="text-sm text-muted">seconds</div>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card title="Robot Utilization" variant="borderless" className="card-hover">
              <div className="fade-in text-3xl font-bold" style={{ color: "var(--primary)" }}>
                {utilization}
              </div>
              <div className="text-sm text-muted">%</div>
            </Card>
          </Col>
        </Row>

        {/* Performance Charts */}
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}>
            <Card title="Throughput Over Time" variant="borderless" className="card-hover">
              <ResponsiveContainer width="100%" height={250}>
                {renderThroughputChart()}
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title="Conflict and Deadlock History" variant="borderless" className="card-hover">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="tick" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title="Battery Distribution" variant="borderless" className="card-hover">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={batteryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    label
                  >
                    {batteryData.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={
                          index === 0
                            ? "#DC2626"
                            : index === 1
                              ? "#F59E0B"
                              : index === 2
                                ? "#16A34A"
                                : index === 3
                                  ? "#0891B2"
                                  : "#64748B"
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title="Task Completion" variant="borderless" className="card-hover">
              <div className="py-5 text-center">
                <div className="text-3xl font-bold text-success">
                  {metrics.totalTasks > 0
                    ? Math.round(
                        ((metrics.completedTasks || 0) /
                          metrics.totalTasks) *
                        100
                      )
                    : 0}
                  %
                </div>
                <div className="text-sm text-muted">
                  of tasks completed
                </div>
              </div>
            </Card>
          </Col>
        </Row>

        {/* Experiment Results */}
        <div className="mt-6 p-3 bg-white rounded border border-border card-hover">
          <h3 className="mb-3 font-semibold">Recent Experiment Results</h3>

          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Experiment</th>
                  <th>Strategy</th>
                  <th>Robots</th>
                  <th>Tasks</th>
                  <th>Completed</th>
                  <th>Time (s)</th>
                  <th>Deadlocks</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>#20261112-001</td>
                  <td>Decentralised</td>
                  <td>5</td>
                  <td>50</td>
                  <td>42</td>
                  <td>125.3</td>
                  <td>2</td>
                </tr>

                <tr>
                  <td>#20261112-002</td>
                  <td>Centralised</td>
                  <td>5</td>
                  <td>50</td>
                  <td>48</td>
                  <td>118.7</td>
                  <td>0</td>
                </tr>

                <tr>
                  <td>#20261112-003</td>
                  <td>Naive</td>
                  <td>5</td>
                  <td>50</td>
                  <td>35</td>
                  <td>132.1</td>
                  <td>8</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  )
}

export default PerformanceAnalytics