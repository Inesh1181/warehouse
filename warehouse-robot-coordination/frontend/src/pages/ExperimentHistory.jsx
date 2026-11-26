import React, { useEffect, useState } from "react"
import {
  Card,
  Table,
  Select,
  Button,
  Modal,
  message,
  Tag,
  Space,
  InputNumber,
} from "antd"
import {
  SyncOutlined,
  DeleteOutlined,
  EditOutlined,
  ExperimentOutlined,
} from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const ExperimentHistory = () => {
  const { setMetrics } = useStore()

  const [experiments, setExperiments] = useState([])
  const [strategyFilter, setStrategyFilter] = useState("all")
  const [runVisible, setRunVisible] = useState(false)
  const [deleteId, setDeleteId] = useState(null)
  const [running, setRunning] = useState(false)

  const [form, setForm] = useState({
    strategy: "decentralized",
    robotCount: 5,
    taskCount: 10,
    simulationDuration: 300,
    scenarioSeed: Math.floor(Math.random() * 10000),
    networkConditions: {
      latency: 0,
      packetLoss: 0,
    },
  })

  const loadExperiments = async (strategy = strategyFilter) => {
    try {
      const params = strategy && strategy !== "all" ? { strategy } : {}
      const response = await axios.get("/api/experiments/list", { params })
      setExperiments(response.data.experiments || [])
    } catch (error) {
      message.error("Unable to load experiment history")
    }
  }

  useEffect(() => {
    loadExperiments()
  }, [])

  useEffect(() => {
    let mounted = true

    const pollMetrics = async () => {
      try {
        const response = await axios.get("/api/analytics/metrics")
        const data = response.data
        if (!mounted) return
        setMetrics((previous) => ({
          ...previous,
          ...(data.completed_tasks !== undefined && { completedTasks: data.completed_tasks }),
          ...(data.pending_tasks !== undefined && { pendingTasks: data.pending_tasks }),
          ...(data.total_robots !== undefined && { totalRobots: data.total_robots }),
        }))
      } catch (error) {
        // Ignore offline errors
      }
    }

    pollMetrics()
    const interval = setInterval(pollMetrics, 3000)
    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [setMetrics])

  const handleDelete = async (experimentId) => {
    try {
      await axios.delete(`/api/experiments/${experimentId}`)
      setExperiments((previous) =>
        previous.filter((experiment) => experiment.experiment_id !== experimentId)
      )
      message.success("Experiment deleted successfully")
    } catch (error) {
      message.error("Failed to delete experiment")
    } finally {
      setDeleteId(null)
    }
  }

  const runExperiment = async () => {
    if (running) return
    setRunning(true)

    try {
      const response = await axios.post("/api/experiments/run", {
        strategy: form.strategy,
        robot_count: form.robotCount,
        task_count: form.taskCount,
        simulation_duration: form.simulationDuration,
        scenario_seed: form.scenarioSeed,
        network_conditions: form.networkConditions,
      })

      const experiment = response.data
      setExperiments((previous) => [experiment, ...previous])
      message.success(`Experiment #${experiment.experiment_id} completed & saved`)
      setRunVisible(false)
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to run experiment")
    } finally {
      setRunning(false)
    }
  }

  const editExperiment = (experiment) => {
    setForm((previous) => ({
      ...previous,
      strategy: experiment.strategy || "decentralized",
      robotCount: experiment.robot_count || 5,
      taskCount: experiment.task_count || 10,
      scenarioSeed: experiment.scenario_seed || 42,
    }))
    setRunVisible(true)
    message.info("Experiment settings loaded for a new run.")
  }

  const strategyTagColors = {
    centralized: "blue",
    decentralized: "green",
    stop_and_wait: "orange",
    naive: "orange",
  }

  const columns = [
    {
      title: "ID",
      dataIndex: "experiment_id",
      key: "experiment_id",
    },
    {
      title: "Date",
      dataIndex: "date_time",
      key: "date_time",
      render: (value) => {
        if (!value) return "--"
        const date = new Date(value)
        return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
      },
    },
    {
      title: "Strategy",
      dataIndex: "strategy",
      key: "strategy",
      render: (value) => (
        <Tag color={strategyTagColors[value] || "default"}>
          {value || "Unknown"}
        </Tag>
      ),
    },
    {
      title: "Robots",
      dataIndex: "robot_count",
      key: "robot_count",
    },
    {
      title: "Tasks",
      dataIndex: "task_count",
      key: "task_count",
    },
    {
      title: "Completed",
      dataIndex: "performance_metrics",
      key: "completed",
      render: (value) => {
        try {
          const result = typeof value === "string" ? JSON.parse(value) : value || {}
          return result.completedTasks ?? result.tasks_completed ?? 0
        } catch (error) {
          return 0
        }
      },
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => editExperiment(record)}
          >
            Reuse
          </Button>

          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => setDeleteId(record.experiment_id)}
          >
            Delete
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <Card variant="borderless" title="Experiment History" className="card-hover fade-in">
      <div className="p-4">
        <div className="mb-4">
          <Space wrap>
            <Select
              style={{ width: 170 }}
              value={strategyFilter}
              onChange={(value) => {
                setStrategyFilter(value)
                loadExperiments(value)
              }}
              options={[
                { value: "all", label: "All Strategies" },
                { value: "decentralized", label: "Decentralised" },
                { value: "stop_and_wait", label: "Stop-and-Wait" },
                { value: "centralized", label: "Centralized" },
              ]}
            />

            <Tag color="blue">Fleet: 3–20 Robots</Tag>

            <Button
              type="primary"
              icon={<ExperimentOutlined />}
              onClick={() => setRunVisible(true)}
            >
              Run New Experiment
            </Button>

            <Button
              icon={<SyncOutlined />}
              onClick={() => loadExperiments()}
            >
              Refresh History
            </Button>
          </Space>
        </div>

        <Table
          rowKey="experiment_id"
          dataSource={experiments}
          columns={columns}
          pagination={{ pageSize: 8 }}
          scroll={{ x: "100%" }}
          locale={{ emptyText: "No experiments yet. Click 'Run New Experiment' to run your first benchmark." }}
        />
      </div>

      <Modal
        title="Run New Experiment"
        open={runVisible}
        onCancel={() => {
          if (!running) setRunVisible(false)
        }}
        onOk={runExperiment}
        okText={running ? "Running..." : "Run Experiment"}
        confirmLoading={running}
        cancelButtonProps={{ disabled: running }}
      >
        <div className="space-y-4">
          <div>
            <div className="mb-2 font-medium">Strategy</div>
            <Select
              value={form.strategy}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({ ...previous, strategy: value }))
              }
              options={[
                { value: "decentralized", label: "Decentralised" },
                { value: "stop_and_wait", label: "Stop-and-Wait (Naive)" },
                { value: "centralized", label: "Centralized" },
              ]}
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Robot Count</div>
            <InputNumber
              value={form.robotCount}
              min={3}
              max={20}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({ ...previous, robotCount: value || 5 }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Task Count</div>
            <InputNumber
              min={1}
              max={100}
              value={form.taskCount}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({ ...previous, taskCount: value || 1 }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Max Simulation Ticks</div>
            <InputNumber
              min={20}
              max={1000}
              value={form.simulationDuration}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({ ...previous, simulationDuration: value || 300 }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Scenario Seed</div>
            <InputNumber
              value={form.scenarioSeed}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({ ...previous, scenarioSeed: value || 0 }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Network Latency (ms)</div>
            <InputNumber
              min={0}
              value={form.networkConditions.latency}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  networkConditions: { ...previous.networkConditions, latency: value || 0 },
                }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Packet Loss (%)</div>
            <InputNumber
              min={0}
              max={100}
              value={form.networkConditions.packetLoss}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  networkConditions: { ...previous.networkConditions, packetLoss: value || 0 },
                }))
              }
            />
          </div>
        </div>
      </Modal>

      <Modal
        title="Delete Experiment"
        open={deleteId !== null}
        onCancel={() => setDeleteId(null)}
        onOk={() => handleDelete(deleteId)}
        okText="Delete"
        okButtonProps={{ danger: true }}
      >
        <p>
          Are you sure you want to delete experiment #{deleteId}?
          This action cannot be undone.
        </p>
      </Modal>
    </Card>
  )
}

export default ExperimentHistory
