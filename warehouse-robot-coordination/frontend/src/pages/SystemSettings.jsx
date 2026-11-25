
import React, { useEffect, useState } from "react"
import {
  Card,
  Form,
  Input,
  Select,
  Switch,
  Radio,
  Button,
  message,
  Row,
  Col,
  Typography,
  Divider,
} from "antd"
import { SaveOutlined, ReloadOutlined } from "@ant-design/icons"
import { useStore } from "../hooks/useStore"
import axios from "axios"

const { Title, Text } = Typography

const SystemSettings = () => {
  const {
    simulation,
    metrics,
    connected,
    setSimulation,
    setMetrics,
    onEvent,
  } = useStore()

  const [form] = Form.useForm()

  const [warehouseWidth, setWarehouseWidth] = useState(30)
  const [warehouseHeight, setWarehouseHeight] = useState(20)
  const [taskCount, setTaskCount] = useState(10)
  const [simulationSpeed, setSimulationSpeed] = useState(1)
  const [batteryDepletion, setBatteryDepletion] = useState(1)
  const [batteryCharge, setBatteryCharge] = useState(2)
  const [communicationLatency, setCommunicationLatency] = useState(0)
  const [packetLoss, setPacketLoss] = useState(0)
  const [deadlockDetection, setDeadlockDetection] = useState(true)
  const [strategy, setStrategy] = useState("balanced")
  const [saving, setSaving] = useState(false)

  const initialValues = {
    warehouse_width: 30,
    warehouse_height: 20,
    robot_count: 5,
    task_count: 10,
    simulation_speed: 1,
    battery_depletion_rate: 1,
    battery_charge_rate: 2,
    communication_latency: 0,
    packet_loss_percentage: 0,
    deadlock_detection: true,
    strategy: "balanced",
  }

  useEffect(() => {
    form.setFieldsValue(initialValues)
  }, [form])

  useEffect(() => {
    if (typeof onEvent !== "function") return

    const unsubscribe = onEvent((event) => {
      if (event?.type === "settings_updated") {
        message.success("Simulation settings updated")
      }
    })

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe()
      }
    }
  }, [onEvent])

  const onFinish = async (values) => {
    setSaving(true)

    try {
      const settings = {
        warehouse_width: Number(values.warehouse_width),
        warehouse_height: Number(values.warehouse_height),
        robot_count: 5,
        task_count: Number(values.task_count),
        simulation_speed: Number(values.simulation_speed),
        battery_depletion_rate: Number(values.battery_depletion_rate),
        battery_charge_rate: Number(values.battery_charge_rate),
        communication_latency: Number(values.communication_latency),
        packet_loss_percentage: Number(values.packet_loss_percentage),
        deadlock_detection: Boolean(values.deadlock_detection),
        strategy: values.strategy,
      }

      setWarehouseWidth(settings.warehouse_width)
      setWarehouseHeight(settings.warehouse_height)
      setTaskCount(settings.task_count)
      setSimulationSpeed(settings.simulation_speed)
      setBatteryDepletion(settings.battery_depletion_rate)
      setBatteryCharge(settings.battery_charge_rate)
      setCommunicationLatency(settings.communication_latency)
      setPacketLoss(settings.packet_loss_percentage)
      setDeadlockDetection(settings.deadlock_detection)
      setStrategy(settings.strategy)

      if (typeof setSimulation === "function") {
        setSimulation((previous) => ({
          ...(previous || {}),
          settings: {
            ...(previous?.settings || {}),
            ...settings,
          },
        }))
      }

      if (typeof setMetrics === "function") {
        setMetrics((previous) => ({
          ...(previous || {}),
          communication_latency: settings.communication_latency,
          packet_loss_percentage: settings.packet_loss_percentage,
        }))
      }

      // Push communication settings to the backend
      try {
        await axios.post("/api/simulation/set-speed", null, {
          params: { speed: settings.simulation_speed },
        })
      } catch (error) {
        console.warn("Failed to set simulation speed on backend:", error)
      }

      try {
        await axios.post("/api/communication/set-latency", null, {
          params: { latency: settings.communication_latency },
        })
      } catch (error) {
        console.warn("Failed to set latency on backend:", error)
      }

      try {
        await axios.post("/api/communication/set-packet-loss", null, {
          params: { pct: settings.packet_loss_percentage },
        })
      } catch (error) {
        console.warn("Failed to set packet loss on backend:", error)
      }

      message.success("Settings saved locally and applied to backend.")
    } catch (error) {
      console.error("Settings update failed:", error)
      message.error("Unable to update settings")
    } finally {
      setSaving(false)
    }
  }

  const resetSettings = () => {
    form.resetFields()
    form.setFieldsValue(initialValues)

    setWarehouseWidth(30)
    setWarehouseHeight(20)
    setTaskCount(10)
    setSimulationSpeed(1)
    setBatteryDepletion(1)
    setBatteryCharge(2)
    setCommunicationLatency(0)
    setPacketLoss(0)
    setDeadlockDetection(true)
    setStrategy("balanced")

    message.info("Settings restored to defaults")
  }

  return (
    <div className="p-4">
      <div className="mb-4">
        <Title level={3}>System Settings</Title>
        <Text type="secondary">
          Configure warehouse simulation, robot behavior and communication parameters.
        </Text>
      </div>

      <Card variant="borderless" className="card-hover">
        <div className="mb-4">
          <Text strong>Connection status: </Text>
          <Text type={connected ? "success" : "danger"}>
            {connected ? "Connected" : "Disconnected"}
          </Text>
        </div>

        <Form
          form={form}
          layout="vertical"
          initialValues={initialValues}
          onFinish={onFinish}
        >
          <Title level={5}>Warehouse Configuration</Title>

          <Row gutter={[16, 8]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="warehouse_width"
                label="Warehouse Width"
                rules={[{ required: true, message: "Select warehouse width" }]}
              >
                <Select
                  options={[20, 30, 40, 50].map((value) => ({
                    value,
                    label: `${value} units`,
                  }))}
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="warehouse_height"
                label="Warehouse Height"
                rules={[{ required: true, message: "Select warehouse height" }]}
              >
                <Select
                  options={[10, 20, 30, 40].map((value) => ({
                    value,
                    label: `${value} units`,
                  }))}
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="robot_count"
                label="Robot Fleet Size"
              >
                <Input value="5 robots (R1–R5)" disabled />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="task_count"
                label="Default Task Count"
                rules={[{ required: true, message: "Select task count" }]}
              >
                <Select
                  options={[5, 10, 15, 20].map((value) => ({
                    value,
                    label: `${value} tasks`,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider />

          <Title level={5}>Simulation Configuration</Title>

          <Row gutter={[16, 8]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="simulation_speed"
                label="Simulation Speed"
              >
                <Select
                  options={[
                    { value: 0.5, label: "0.5x" },
                    { value: 1, label: "1x" },
                    { value: 2, label: "2x" },
                    { value: 3, label: "3x" },
                  ]}
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="battery_depletion_rate"
                label="Battery Depletion Rate"
                rules={[{ required: true, message: "Enter depletion rate" }]}
              >
                <Input type="number" min={0} step={0.1} />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="battery_charge_rate"
                label="Battery Charge Rate"
                rules={[{ required: true, message: "Enter charge rate" }]}
              >
                <Input type="number" min={0} step={0.1} />
              </Form.Item>
            </Col>
          </Row>

          <Divider />

          <Title level={5}>Communication Configuration</Title>

          <Row gutter={[16, 8]}>
            <Col xs={24} md={8}>
              <Form.Item
                name="communication_latency"
                label="Communication Latency (ms)"
                rules={[{ required: true, message: "Enter latency" }]}
              >
                <Input type="number" min={0} max={10000} />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="packet_loss_percentage"
                label="Packet Loss (%)"
                rules={[
                  { required: true, message: "Enter packet loss" },
                  {
                    type: "number",
                    min: 0,
                    max: 100,
                    message: "Enter a value between 0 and 100",
                  },
                ]}
              >
                <Input type="number" min={0} max={100} />
              </Form.Item>
            </Col>
          </Row>

          <Divider />

          <Title level={5}>Coordination Configuration</Title>

          <Row gutter={[16, 8]}>
            <Col xs={24} md={12}>
              <Form.Item
                name="strategy"
                label="Coordination Strategy"
              >
                <Radio.Group
                  options={[
                    { label: "Balanced", value: "balanced" },
                    { label: "Efficiency", value: "efficiency" },
                    { label: "Safety", value: "safety" },
                    { label: "Speed", value: "speed" },
                  ]}
                  onChange={(event) => setStrategy(event.target.value)}
                />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                name="deadlock_detection"
                label="Enable Deadlock Detection"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>

          <Divider />

          <Row gutter={12}>
            <Col>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={saving}
              >
                Save Settings
              </Button>
            </Col>

            <Col>
              <Button
                icon={<ReloadOutlined />}
                onClick={resetSettings}
              >
                Reset Defaults
              </Button>
            </Col>
          </Row>
        </Form>
      </Card>
    </div>
  )
}

export default SystemSettings
