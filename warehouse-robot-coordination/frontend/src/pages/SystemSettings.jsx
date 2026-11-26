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
  const { connected, setConnected } = useStore()

  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const initialValues = {
    warehouse_width: 30,
    warehouse_height: 20,
    robot_count: 5,
    task_count: 6,
    simulation_speed: 1,
    battery_depletion_rate: 0.25,
    battery_charge_rate: 2,
    communication_latency: 0,
    packet_loss_percentage: 0,
    deadlock_detection: true,
    strategy: "decentralized",
  }

  useEffect(() => {
    form.setFieldsValue(initialValues)

    const loadSettings = async () => {
      try {
        const resp = await axios.get("/api/status")
        const s = resp.data
        setConnected(true)
        form.setFieldsValue({
          warehouse_width: s.warehouse_width ?? 30,
          warehouse_height: s.warehouse_height ?? 20,
          robot_count: s.num_robots ?? 5,
          task_count: s.default_task_count ?? 6,
          simulation_speed: s.speed ?? 1,
          battery_depletion_rate: s.battery_depletion_rate ?? 0.25,
          battery_charge_rate: s.battery_charge_rate ?? 2,
          communication_latency: s.latency ?? 0,
          packet_loss_percentage: s.packet_loss ?? 0,
          deadlock_detection: s.deadlock_detection ?? true,
          strategy: s.strategy ?? "decentralized",
        })
      } catch (error) {
        setConnected(false)
      }
    }

    loadSettings()
  }, [form, setConnected])

  const onFinish = async (values) => {
    setSaving(true)

    try {
      await axios.post("/api/settings/update", {
        warehouse_width: Number(values.warehouse_width),
        warehouse_height: Number(values.warehouse_height),
        task_count: Number(values.task_count),
        simulation_speed: Number(values.simulation_speed),
        battery_depletion_rate: Number(values.battery_depletion_rate),
        battery_charge_rate: Number(values.battery_charge_rate),
        communication_latency: Number(values.communication_latency),
        packet_loss_percentage: Number(values.packet_loss_percentage),
        deadlock_detection: Boolean(values.deadlock_detection),
        strategy: values.strategy,
      })

      message.success("Settings saved and applied to simulation engine.")
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to update settings")
    } finally {
      setSaving(false)
    }
  }

  const resetSettings = async () => {
    form.setFieldsValue(initialValues)
    try {
      await axios.post("/api/settings/update", initialValues)
    } catch (error) {
      // Ignore if backend offline
    }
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
                  options={[5, 6, 10, 15, 20].map((value) => ({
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
                <Input type="number" min={0} step={0.05} />
              </Form.Item>
            </Col>

            <Col xs={24} md={8}>
              <Form.Item
                name="battery_charge_rate"
                label="Battery Charge Rate"
                rules={[{ required: true, message: "Enter charge rate" }]}
              >
                <Input type="number" min={0} step={0.5} />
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
                rules={[{ required: true, message: "Enter packet loss" }]}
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
                    { label: "Decentralised", value: "decentralized" },
                    { label: "Stop-and-Wait", value: "stop_and_wait" },
                    { label: "Centralised", value: "centralized" },
                  ]}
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
