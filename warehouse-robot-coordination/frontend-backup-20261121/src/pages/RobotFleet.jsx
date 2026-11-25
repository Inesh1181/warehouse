
import React, { useEffect, useMemo, useState } from "react"
import {
  Card,
  Table,
  Input,
  Select,
  Tag,
  Typography,
  Row,
  Col,
  Statistic,
  Empty,
  Spin,
  Skeleton,
} from "antd"
import {
  SearchOutlined,
  RobotOutlined,
  ThunderboltOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons"
import axios from "axios"
import { useStore } from "../hooks/useStore"

const { Title, Text } = Typography

const getPosition = (position) => {
  if (Array.isArray(position)) {
    return {
      x: position[0] ?? 0,
      y: position[1] ?? 0,
    }
  }

  return {
    x: position?.x ?? 0,
    y: position?.y ?? 0,
  }
}

const getRobotId = (robot, index) =>
  String(robot?.robot_id ?? robot?.id ?? `R${index + 1}`)

const RobotFleet = () => {
  const { simulation } = useStore()

  const [searchQuery, setSearchQuery] = useState("")
  const [selectedStatus, setSelectedStatus] = useState("all")
  const [sortBy, setSortBy] = useState("id-ascending")
  const [selectedRobot, setSelectedRobot] = useState(null)
  const [backendRobotData, setBackendRobotData] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    const pollRobotData = async () => {
      try {
        const response = await axios.get("/api/status")
        const robotCount = response.data?.num_robots

        if (!mounted || robotCount == null) return

        // /api/status returns counts only, not robot details.
        // Robot details come from the local simulation store.
      } catch (error) {
        // Keep the last available robot data if the backend is unavailable.
      } finally {
        if (mounted) setLoading(false)
      }
    }

    pollRobotData()
    const interval = setInterval(pollRobotData, 2000)

    return () => {
      mounted = false
      clearInterval(interval)
    }
  }, [])

  const robots = useMemo(() => {
    const localRobots = simulation?.robots
      ? Object.values(simulation.robots)
      : []

    const source =
      localRobots.length > 0 ? localRobots : backendRobotData

    return source.slice(0, 5).map((robot, index) => {
      const id = getRobotId(robot, index)
      const backendRobot = backendRobotData.find(
        (item, backendIndex) => getRobotId(item, backendIndex) === id
      )

     const merged = {
  ...backendRobot,
  ...robot
}

      const position = getPosition(merged.position)
      const destination = merged.destination
        ? getPosition(merged.destination)
        : null

      return {
        ...merged,
        robotId: id,
        position,
        destination,
        battery: Number(merged.battery ?? 0),
        status: String(merged.status ?? "idle").toLowerCase(),
        currentTask:
          merged.current_task_id ??
          merged.assigned_task_id ??
          merged.task_id ??
          null,
        distance: Number(
          merged.total_distance_traveled ??
          merged.distance_traveled ??
          0
        ),
        deliveries: Number(merged.deliveries_completed ?? 0),
        waitingTime: Number(
          merged.waiting_time_total ??
          merged.waiting_time ??
          0
        ),
      }
    })
  }, [simulation, backendRobotData])

  const filteredRobots = useMemo(() => {
    let result = robots.filter((robot) => {
      const matchesSearch = robot.robotId
        .toLowerCase()
        .includes(searchQuery.toLowerCase())

      const matchesStatus =
        selectedStatus === "all" ||
        robot.status === selectedStatus

      return matchesSearch && matchesStatus
    })

    const [sortField, sortDirection] = sortBy.split("-")

    result = [...result].sort((a, b) => {
      let first
      let second

      if (sortField === "battery") {
        first = a.battery
        second = b.battery
      } else if (sortField === "distance") {
        first = a.distance
        second = b.distance
      } else {
        first = a.robotId
        second = b.robotId
      }

      if (first < second) {
        return sortDirection === "descending" ? 1 : -1
      }

      if (first > second) {
        return sortDirection === "descending" ? -1 : 1
      }

      return 0
    })

    return result
  }, [robots, searchQuery, selectedStatus, sortBy])

  const selectedRobotData = robots.find(
    (robot) => robot.robotId === selectedRobot
  )

  const activeCount = robots.filter(
    (robot) => robot.status === "moving"
  ).length

  const idleCount = robots.filter(
    (robot) => robot.status === "idle"
  ).length

  const statusColors = {
    moving: "blue",
    idle: "default",
    negotiating: "purple",
    waiting: "orange",
    charging: "green",
    error: "red",
  }

  const columns = [
    {
      title: "Robot ID",
      dataIndex: "robotId",
      key: "robotId",
      width: 110,
      render: (value) => (
        <Text
          strong
          style={{ color: "#2563eb", cursor: "pointer" }}
          onClick={() => setSelectedRobot(value)}
        >
          <RobotOutlined /> {value}
        </Text>
      ),
    },
    {
      title: "Position",
      dataIndex: "position",
      key: "position",
      width: 120,
      render: (position) => (
        <Text>
          ({position.x}, {position.y})
        </Text>
      ),
    },
    {
      title: "Destination",
      dataIndex: "destination",
      key: "destination",
      width: 120,
      render: (destination) =>
        destination ? (
          <Text>
            ({destination.x}, {destination.y})
          </Text>
        ) : (
          <Text type="secondary">None</Text>
        ),
    },
    {
      title: "Battery",
      dataIndex: "battery",
      key: "battery",
      width: 110,
      render: (battery) => {
        const percentage = Math.max(
          0,
          Math.min(100, Math.round(battery))
        )

        const color =
          percentage <= 20
            ? "red"
            : percentage <= 40
              ? "orange"
              : "green"

        return (
          <Tag color={color} className="transition-sm">
            <ThunderboltOutlined /> {percentage}%
          </Tag>
        )
      },
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (status) => (
        <Tag color={statusColors[status] || "default"}>
          {status.toUpperCase()}
        </Tag>
      ),
    },
    {
      title: "Assigned Task",
      dataIndex: "currentTask",
      key: "currentTask",
      width: 130,
      render: (task) => task || <Text type="secondary">None</Text>,
    },
    {
      title: "Distance Travelled",
      dataIndex: "distance",
      key: "distance",
      width: 140,
      render: (distance) => `${distance.toFixed(1)} m`,
    },
    {
      title: "Deliveries",
      dataIndex: "deliveries",
      key: "deliveries",
      width: 100,
    },
    {
      title: "Waiting Time",
      dataIndex: "waitingTime",
      key: "waitingTime",
      width: 120,
      render: (time) => `${time.toFixed(1)} s`,
    },
  ]

  return (
    <div className="p-4">
      <div className="mb-4">
        <Title level={3}>Robot Fleet Management</Title>
        <Text type="secondary">
          Monitor and manage the status of all five warehouse robots.
        </Text>
      </div>

      <Row gutter={[16, 16]} className="mb-4">
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Total Robots"
              value={robots.length}
              prefix={<RobotOutlined />}
            />
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Moving Robots"
              value={activeCount}
              valueStyle={{ color: "#2563eb" }}
            />
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Idle Robots"
              value={idleCount}
              valueStyle={{ color: "#16a34a" }}
            />
          </Card>
        </Col>
      </Row>

      <Card variant="borderless">
        <Row gutter={[12, 12]} className="mb-4">
          <Col xs={24} md={8}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Search by Robot ID..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              allowClear
            />
          </Col>

          <Col xs={24} md={8}>
            <Select
              style={{ width: "100%" }}
              value={selectedStatus}
              onChange={setSelectedStatus}
              options={[
                { value: "all", label: "All Statuses" },
                { value: "moving", label: "Moving" },
                { value: "idle", label: "Idle" },
                { value: "charging", label: "Charging" },
                { value: "negotiating", label: "Negotiating" },
                { value: "waiting", label: "Waiting" },
                { value: "error", label: "Error" },
              ]}
            />
          </Col>

          <Col xs={24} md={8}>
            <Select
              style={{ width: "100%" }}
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: "id-ascending", label: "Robot ID: Ascending" },
                { value: "id-descending", label: "Robot ID: Descending" },
                { value: "battery-descending", label: "Battery: Highest First" },
                { value: "battery-ascending", label: "Battery: Lowest First" },
                { value: "distance-descending", label: "Distance: Highest First" },
                { value: "distance-ascending", label: "Distance: Lowest First" },
              ]}
            />
          </Col>
        </Row>

        <Table
          rowKey="robotId"
          dataSource={filteredRobots}
          columns={columns}
          loading={loading && robots.length === 0}
          pagination={false}
          size="middle"
          scroll={{ x: 1100 }}
          locale={{ emptyText: <Empty description="No robot data available" /> }}
          onRow={(record) => ({
            onClick: () => setSelectedRobot(record.robotId),
            style: { cursor: "pointer" },
          })}
        />
      </Card>

      {selectedRobotData && (
        <Card
          className="mt-4"
          title={`Robot Details: ${selectedRobotData.robotId}`}
          extra={
            <Text
              type="secondary"
              style={{ cursor: "pointer" }}
              onClick={() => setSelectedRobot(null)}
            >
              Close
            </Text>
          }
        >
          <Row gutter={[16, 16]}>
            <Col xs={12} md={6}>
              <Statistic
                title="Current Position"
                value={`${selectedRobotData.position.x}, ${selectedRobotData.position.y}`}
                prefix={<EnvironmentOutlined />}
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Battery"
                value={selectedRobotData.battery}
                suffix="%"
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Distance Travelled"
                value={selectedRobotData.distance}
                suffix="m"
                precision={1}
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Deliveries Completed"
                value={selectedRobotData.deliveries}
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Waiting Time"
                value={selectedRobotData.waitingTime}
                suffix="s"
                precision={1}
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Assigned Task"
                value={selectedRobotData.currentTask || "None"}
              />
            </Col>

            <Col xs={12} md={6}>
              <Statistic
                title="Status"
                value={selectedRobotData.status.toUpperCase()}
              />
            </Col>
          </Row>
        </Card>
      )}
    </div>
  )
}

export default RobotFleet
