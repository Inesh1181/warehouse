import React, { useEffect, useState } from "react"
import {
  Card,
  Table,
  Select,
  Input,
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
  const {
    simulation,
    metrics,
    setMetrics,
    onEvent,
  } = useStore()

  const [experiments, setExperiments] = useState([])
  const [runVisible, setRunVisible] = useState(false)

  const deleteExperiment = async (expId) => {
    try {
      await axios.delete(`/api/experiments/${expId}`)
      setExperiments(prev => prev.filter(e => e.experiment_id !== expId))
      message.info("Experiment deleted")
    } catch (error) {
      message.error("Failed to delete experiment")
    }
  }
  const [deleteId, setDeleteId] = useState(null)

  const [editingExperiment, setEditingExperiment] = useState(null)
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

  const loadExperiments = async () => {
    try {
      const response = await axios.get("/api/experiments/list")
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
          ...(data.completed_tasks !== undefined && {
            completedTasks: data.completed_tasks,
          }),
          ...(data.pending_tasks !== undefined && {
            pendingTasks: data.pending_tasks,
          }),
          ...(data.total_robots !== undefined && {
            totalRobots: data.total_robots,
          }),
        }))
      } catch (error) {
        // Continue using locally available metrics.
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
        previous.filter(
          (experiment) =>
            experiment.experiment_id !== experimentId
        )
      )

      message.success("Experiment deleted successfully")
    } catch (error) {
      message.error("Failed to delete experiment")
    } finally {
      setDeleteId(null)
    }
  }

  const runExperiment = () => {
    if (!simulation) {
      message.warning("Simulation is not connected")
      return
    }

    if (running) return

    const {
      strategy,
      robotCount,
      taskCount,
      simulationDuration,
      scenarioSeed,
      networkConditions,
    } = form

    if (
      typeof simulation.generate_random_tasks !== "function" ||
      typeof simulation.get_metrics !== "function"
    ) {
      message.error("Simulation does not support experiment execution")
      return
    }

    if (robotCount !== 5) {
      message.error("This system is configured for exactly five robots")
      return
    }

    setRunning(true)

    try {
      simulation.simulation_tick = 0
      simulation.latency = networkConditions.latency
      simulation.packet_loss = networkConditions.packetLoss

      simulation.generate_random_tasks(taskCount)

      const runSimulation = async () => {
        if (simulation.simulation_tick >= simulationDuration) {
          try {
            const resultMetrics = simulation.get_metrics()

            const response = await axios.post("/api/experiments/run", {
              strategy,
              robot_count: robotCount,
              task_count: taskCount,
              simulation_duration: simulationDuration / 10,
              scenario_seed: scenarioSeed,
              network_conditions: networkConditions,
              performance_metrics: resultMetrics,
            })

            const experiment = response.data

            setExperiments((previous) => [
              experiment,
              ...previous,
            ].slice(0, 10))

            message.success(
              `Experiment #${experiment.experiment_id} saved`
            )
          } catch (error) {
            message.error("Unable to save experiment")
          } finally {
            setRunning(false)
            setRunVisible(false)
          }

          return
        }

        try {
          simulation.simulation_tick++

          simulation.update_batteries?.(0.1)
          simulation.process_messages?.()

          const deadlockCycle = simulation.detect_deadlock?.()

          if (deadlockCycle) {
            simulation.recover_from_deadlock?.(deadlockCycle)

            if (onEvent) {
              onEvent({
                type: "deadlock",
                message: "Deadlock detected during experiment",
                metrics: {
                  deadlocksDetected:
                    (metrics.deadlocksDetected || 0) + 1,
                },
              })
            }
          }

          setMetrics(simulation.get_metrics())
          requestAnimationFrame(runSimulation)
        } catch (error) {
          setRunning(false)
          message.error("Experiment simulation failed")
        }
      }

      requestAnimationFrame(runSimulation)
    } catch (error) {
      setRunning(false)
      message.error(error.message || "Unable to start experiment")
    }
  }

  const editExperiment = (experiment) => {
    setEditingExperiment(experiment)

    setForm((previous) => ({
      ...previous,
      strategy: experiment.strategy || "decentralized",
      robotCount: experiment.robot_count || 5,
      taskCount: experiment.task_count || 10,
    }))

    message.info(
      "Experiment settings loaded. You can use them for a new run."
    )
  }

  // Strategy tag colors using CSS variables
  const strategyTagColors = {
    centralized: "var(--primary)",
    decentralized: "var(--success)",
    naive: "var(--muted)",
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

        return Number.isNaN(date.getTime())
          ? value
          : date.toLocaleString()
      },
    },
    {
      title: "Strategy",
      dataIndex: "strategy",
      key: "strategy",
      render: (value) => (
        <Tag color={strategyTagColors[value] || "var(--muted)"}>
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
          const result =
            typeof value === "string"
              ? JSON.parse(value)
              : value || {}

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
              style={{ width: 160 }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  strategy: value,
                }))
              }
              options={[
                { value: "centralized", label: "Centralized" },
                { value: "naive", label: "Naive" },
                { value: "decentralized", label: "Decentralised" },
              ]}
            />

            <Tag color="var(--primary)">Fleet: 5 Robots</Tag>

            <Button
              icon={<SyncOutlined />}
              onClick={loadExperiments}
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
          locale={{ emptyText: "No experiments yet. Run your first experiment." }}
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
                setForm((previous) => ({
                  ...previous,
                  strategy: value,
                }))
              }
              options={[
                { value: "centralized", label: "Centralized" },
                { value: "naive", label: "Naive" },
                { value: "decentralized", label: "Decentralised" },
              ]}
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Robot Count</div>
            <InputNumber
              value={5}
              disabled
              min={5}
              max={5}
              style={{ width: "100%" }}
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
                setForm((previous) => ({
                  ...previous,
                  taskCount: value || 1,
                }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">
              Simulation Duration (ticks)
            </div>
            <InputNumber
              min={10}
              max={5000}
              value={form.simulationDuration}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  simulationDuration: value || 10,
                }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">Scenario Seed</div>
            <InputNumber
              value={form.scenarioSeed}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  scenarioSeed: value || 0,
                }))
              }
            />
          </div>

          <div>
            <div className="mb-2 font-medium">
              Network Latency (ms)
            </div>
            <InputNumber
              min={0}
              value={form.networkConditions.latency}
              style={{ width: "100%" }}
              onChange={(value) =>
                setForm((previous) => ({
                  ...previous,
                  networkConditions: {
                    ...previous.networkConditions,
                    latency: value || 0,
                  },
                }))
              }
            />

            <div>
              <div className="mb-2 font-medium">
                Packet Loss (%)
              </div>
              <InputNumber
                min={0}
                max={100}
                value={form.networkConditions.packetLoss}
                style={{ width: "100%" }}
                onChange={(value) =>
                  setForm((previous) => ({
                    ...previous,
                    networkConditions: {
                      ...previous.networkConditions,
                      packetLoss: value || 0,
                    },
                  }))
                }
              />
            </div>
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