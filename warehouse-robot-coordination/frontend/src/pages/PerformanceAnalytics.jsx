import React, { useEffect, useState } from "react"
import {
  Card,
  Button,
  Select,
  Divider,
  message,
  Row,
  Col,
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
  const { metrics, setMetrics } = useStore()

  const [chartType, setChartType] = useState("line")
  const [exporting, setExporting] = useState(false)
  const [throughput, setThroughput] = useState(0)
  const [deadlockRate, setDeadlockRate] = useState(0)
  const [waitingTime, setWaitingTime] = useState(0)
  const [utilization, setUtilization] = useState(0)
  const [chartData, setChartData] = useState([])
  const [batteryData, setBatteryData] = useState([
    { name: "0-20%", value: 0 },
    { name: "20-40%", value: 0 },
    { name: "40-60%", value: 0 },
    { name: "60-80%", value: 0 },
    { name: "80-100%", value: 5 },
  ])
  const [recentExperiments, setRecentExperiments] = useState([])

  const fetchAnalytics = async () => {
    try {
      const [metricsResp, expResp] = await Promise.all([
        axios.get("/api/analytics/metrics"),
        axios.get("/api/experiments/list"),
      ])
      const data = metricsResp.data

      const completed = data.completed_tasks || 0
      const deadlocks = data.metrics?.deadlocks_detected || 0

      setThroughput(data.throughput_per_min ?? 0)
      setDeadlockRate(
        completed > 0 ? Math.round((deadlocks / completed) * 1000) / 10 : 0
      )
      setWaitingTime(data.avg_waiting_time ?? 0)
      setUtilization(data.utilization_pct ?? 0)

      if (Array.isArray(data.history) && data.history.length > 0) {
        setChartData(data.history.slice(-20))
      }

      if (Array.isArray(data.battery_distribution)) {
        setBatteryData(data.battery_distribution)
      }

      setMetrics((prev) => ({
        ...prev,
        totalTasks: data.total_tasks ?? prev.totalTasks,
        completedTasks: completed,
      }))

      setRecentExperiments((expResp.data?.experiments || []).slice(0, 5))
    } catch (error) {
      // Keep most recent analytics
    }
  }

  useEffect(() => {
    fetchAnalytics()
    const interval = setInterval(fetchAnalytics, 2500)
    return () => clearInterval(interval)
  }, [])

  const handleExport = async () => {
    setExporting(true)

    try {
      const response = await axios.get("/api/analytics/export-csv", {
        responseType: "text",
      })

      const blob = new Blob([response.data], {
        type: "text/csv;charset=utf-8;",
      })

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
          <Bar dataKey="throughput" name="Throughput" fill={lineColor} />
          <Bar dataKey="deadlocks" name="Deadlocks" fill={dangerColor} />
          <Bar dataKey="conflicts" name="Conflicts" fill={warningColor} />
        </BarChart>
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
          strokeWidth={1.5}
        />
        <Line
          type="monotone"
          dataKey="conflicts"
          name="Conflicts"
          stroke={warningColor}
          strokeWidth={1.5}
        />
      </LineChart>
    )
  }

  const nonZeroBattery = batteryData.filter((d) => d.value > 0)
  const pieData = nonZeroBattery.length > 0 ? nonZeroBattery : batteryData

  return (
    <div className="p-4">
      <Card variant="borderless" title="Performance Analytics" className="card-hover">
        <div className="mb-4">
          <Row gutter={[12, 12]} align="middle">
            <Col>
              <Button
                type="primary"
                icon={exporting ? <LoadingOutlined /> : <DownloadOutlined />}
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
              <Button icon={<SyncOutlined />} onClick={fetchAnalytics}>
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
              <div className="text-sm text-muted">ticks</div>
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
                  <Bar dataKey="conflicts" name="Conflicts Avoided" fill="#F59E0B" />
                  <Bar dataKey="deadlocks" name="Deadlocks" fill="#DC2626" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title="Battery Distribution" variant="borderless" className="card-hover">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    label
                  >
                    {pieData.map((entry, index) => (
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
                                  : "#2563EB"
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
                        ((metrics.completedTasks || 0) / metrics.totalTasks) * 100
                      )
                    : 0}
                  %
                </div>
                <div className="text-sm text-muted">
                  of tasks completed ({metrics.completedTasks || 0} / {metrics.totalTasks || 0})
                </div>
              </div>
            </Card>
          </Col>
        </Row>

        {/* Experiment Results */}
        <div className="mt-6 p-3 bg-white rounded border border-border card-hover">
          <h3 className="mb-3 font-semibold">Recent Experiment Results</h3>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 px-3">Experiment</th>
                  <th className="py-2 px-3">Strategy</th>
                  <th className="py-2 px-3">Robots</th>
                  <th className="py-2 px-3">Tasks</th>
                  <th className="py-2 px-3">Completed</th>
                  <th className="py-2 px-3">Time (s)</th>
                  <th className="py-2 px-3">Deadlocks</th>
                </tr>
              </thead>

              <tbody>
                {recentExperiments.length > 0 ? (
                  recentExperiments.map((exp) => {
                    const pm = exp.performance_metrics || {}
                    return (
                      <tr key={exp.experiment_id} className="border-b border-border">
                        <td className="py-2 px-3">#{exp.experiment_id}</td>
                        <td className="py-2 px-3">{exp.strategy}</td>
                        <td className="py-2 px-3">{exp.robot_count}</td>
                        <td className="py-2 px-3">{exp.task_count}</td>
                        <td className="py-2 px-3">{pm.tasks_completed ?? pm.completedTasks ?? 0}</td>
                        <td className="py-2 px-3">{exp.simulation_duration}</td>
                        <td className="py-2 px-3">{pm.deadlocks_detected ?? 0}</td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-muted">
                      No saved experiments yet — run one in Experiment History
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  )
}

export default PerformanceAnalytics
