
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Card,
  Table,
  Form,
  InputNumber,
  Select,
  Button,
  Tag,
  Modal,
  message,
  Space,
  Row,
  Col,
  Typography,
  Popconfirm,
} from "antd";
import {
  PlusOutlined,
  SyncOutlined,
  ReloadOutlined,
  EyeOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import axios from "axios";

const { Title, Text } = Typography;

const API = "/api";

const priorityOptions = [
  { value: 1, label: "Low" },
  { value: 2, label: "Medium" },
  { value: 3, label: "High" },
];

const statusColors = {
  pending: "default",
  available_for_bidding: "blue",
  available: "blue",
  assigned: "cyan",
  moving_to_pickup: "processing",
  carrying: "purple",
  delivering: "geekblue",
  completed: "success",
  failed: "error",
};

const priorityColors = {
  1: "green",
  2: "orange",
  3: "red",
  low: "green",
  medium: "orange",
  high: "red",
};

const formatLocation = (location) => {
  if (!location) return "--";
  return `${location.x}, ${location.y}`;
};

const normalizeTask = (task) => ({
  ...task,
  task_id: task.task_id || task.taskId,
  pickup_location: task.pickup_location || task.pickupLocation,
  delivery_location: task.delivery_location || task.deliveryLocation,
  assigned_robot: task.assigned_robot || task.assignedRobot || null,
  status: task.status || "pending",
});

const TaskManagement = () => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [datasetOffset, setDatasetOffset] = useState(0);
  const [form] = Form.useForm();

  const fetchTasks = useCallback(async () => {
    setLoading(true);

    try {
      const response = await axios.get(`${API}/tasks/list`);
      const taskList = response.data.tasks || [];

      setTasks(taskList.map(normalizeTask));
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to load tasks"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();

    const interval = setInterval(fetchTasks, 3000);

    return () => clearInterval(interval);
  }, [fetchTasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const statusMatches =
        statusFilter === "all" || task.status === statusFilter;

      const priority = String(task.priority ?? 2);
      const priorityMatches =
        priorityFilter === "all" ||
        priority === priorityFilter;

      return statusMatches && priorityMatches;
    });
  }, [tasks, statusFilter, priorityFilter]);

  const generateRandomTask = async () => {
    setActionLoading(true);

    try {
      const response = await axios.post(
        `${API}/tasks/generate-random`,
        null,
        { params: { count: 1 } }
      );

      await fetchTasks();

      message.success(
        `${response.data.count || 1} task generated successfully`
      );
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Task generation failed"
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreate = async (values) => {
    setActionLoading(true);

    try {
      await axios.post(
        `${API}/tasks/create-manual`,
        null,
        {
          params: {
            pickup_x: values.pickup_x,
            pickup_y: values.pickup_y,
            delivery_x: values.delivery_x,
            delivery_y: values.delivery_y,
            priority: values.priority,
          },
        }
      );

      message.success("Task created successfully");
      setFormVisible(false);
      form.resetFields();

      await fetchTasks();
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to create task"
      );
    } finally {
      setActionLoading(false);
    }
  };

  const assignTaskAuto = async () => {
    setActionLoading(true);

    try {
      const response = await axios.post(`${API}/tasks/assign-auto`);

      await fetchTasks();

      message.success(
        `${response.data.assigned_count ?? 0} task(s) assigned`
      );
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Automatic assignment failed"
      );
    } finally {
      setActionLoading(false);
    }
  };

  const loadRealDatasetBatch = async (datasetName = "real_wms_orders") => {
    setActionLoading(true);
    try {
      const nextOffset = (datasetOffset + 10) % 4950;
      const response = await axios.post(`${API}/dataset/load`, null, {
        params: { dataset: datasetName, count: 10, offset: nextOffset },
      });
      setDatasetOffset(nextOffset);
      await fetchTasks();
      message.success(
        `Loaded ${response.data.count || 10} real orders (${datasetName})`
      );
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Failed to load real dataset"
      );
    } finally {
      setActionLoading(false);
    }
  };

  const cancelTask = async (taskId) => {
    if (!taskId) {
      message.error("Task ID is missing");
      return;
    }

    setActionLoading(true);

    try {
      await axios.post(
        `${API}/tasks/cancel`,
        null,
        { params: { task_id: taskId } }
      );

      message.success(`Task ${taskId} cancelled`);
      await fetchTasks();
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to cancel task"
      );
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      title: "Task ID",
      dataIndex: "task_id",
      key: "task_id",
      render: (value, record) => (
        <div>
          <Text strong>{value || "--"}</Text>
          {record.order_number && (
            <div className="text-xs text-muted">
              Ord #{record.order_number} · SKU {record.sku}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Pickup",
      key: "pickup",
      render: (_, record) =>
        formatLocation(record.pickup_location),
    },
    {
      title: "Delivery",
      key: "delivery",
      render: (_, record) =>
        formatLocation(record.delivery_location),
    },
    {
      title: "Priority",
      dataIndex: "priority",
      key: "priority",
      render: (priority) => (
        <Tag color={priorityColors[priority] || "default"}>
          {priorityOptions.find(
            (option) => option.value === Number(priority)
          )?.label || String(priority || "Medium")}
        </Tag>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) => (
        <Tag color={statusColors[status] || "default"}>
          {(status || "pending").replaceAll("_", " ").toUpperCase()}
        </Tag>
      ),
    },
    {
      title: "Assigned Robot",
      dataIndex: "assigned_robot",
      key: "robot",
      render: (robot) => robot || "Unassigned",
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => {
        const finished = ["completed", "failed"].includes(record.status);

        return (
          <Space>
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setSelectedTask(record)}
            >
              View
            </Button>

            {!finished && (
              <Popconfirm
                title="Cancel this task?"
                description="This will mark the task as failed."
                onConfirm={() => cancelTask(record.task_id)}
                okText="Cancel task"
                cancelText="Keep task"
              >
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  loading={actionLoading}
                >
                  Cancel
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const statusOptions = [
    { value: "all", label: "All statuses" },
    { value: "pending", label: "Pending" },
    { value: "available_for_bidding", label: "Available for bidding" },
    { value: "assigned", label: "Assigned" },
    { value: "moving_to_pickup", label: "Moving to pickup" },
    { value: "carrying", label: "Carrying" },
    { value: "delivering", label: "Delivering" },
    { value: "completed", label: "Completed" },
    { value: "failed", label: "Failed" },
  ];

  return (
    <div className="space-y-6">

      <div className="fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Title level={2} style={{ margin: 0 }}>
              Task Management
            </Title>
            <Space wrap className="mt-1">
              <Text type="secondary">
                Create, assign, monitor and manage warehouse tasks
              </Text>
              <Tag color="green">Real WMS Dataset: df_lines.csv (5,000 lines)</Tag>
            </Space>
          </div>

          <Button
            icon={<ReloadOutlined />}
            onClick={fetchTasks}
            loading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card>
            <Text type="secondary">Total Tasks</Text>
            <Title level={2}>{tasks.length}</Title>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card>
            <Text type="secondary">Pending Tasks</Text>
            <Title level={2}>
              {tasks.filter((task) => task.status === "pending").length}
            </Title>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card>
            <Text type="secondary">Completed Tasks</Text>
            <Title level={2}>
              {tasks.filter((task) => task.status === "completed").length}
            </Title>
          </Card>
        </Col>
      </Row>

      <Card variant="borderless" className="fade-in">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <Title level={4} style={{ margin: 0 }}>
            Task Operations
          </Title>

          <Space wrap>
            <Button
              onClick={() => loadRealDatasetBatch("real_wms_orders")}
              loading={actionLoading}
            >
              Load Real WMS Orders
            </Button>

            <Button
              onClick={() => loadRealDatasetBatch("movingai_mapf")}
              loading={actionLoading}
            >
              Load MovingAI MAPF
            </Button>

            <Button
              icon={<PlusOutlined />}
              onClick={generateRandomTask}
              loading={actionLoading}
            >
              Generate Random Task
            </Button>

            <Button
              type="primary"
              icon={<SyncOutlined />}
              onClick={assignTaskAuto}
              loading={actionLoading}
            >
              Auto Assign
            </Button>

            <Button
              type="primary"
              ghost
              icon={<PlusOutlined />}
              onClick={() => setFormVisible(true)}
            >
              Create Manual Task
            </Button>
          </Space>
        </div>

        <Row gutter={[12, 12]} className="mb-5">
          <Col xs={24} md={12}>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={statusOptions}
              style={{ width: "100%" }}
              placeholder="Filter by status"
            />
          </Col>

          <Col xs={24} md={12}>
            <Select
              value={priorityFilter}
              onChange={setPriorityFilter}
              style={{ width: "100%" }}
              placeholder="Filter by priority"
              options={[
                { value: "all", label: "All priorities" },
                { value: "1", label: "Low" },
                { value: "2", label: "Medium" },
                { value: "3", label: "High" },
              ]}
            />
          </Col>
        </Row>

        <Table
          rowKey="task_id"
          loading={loading}
          dataSource={filteredTasks}
          columns={columns}
          pagination={{
            pageSize: 8,
            showSizeChanger: true,
            showTotal: (total) => `${total} tasks`,
          }}
          scroll={{ x: 900 }}
          locale={{ emptyText: "No tasks available" }}
        />
      </Card>

      <Modal
        title="Create Manual Task"
        open={formVisible}
        onCancel={() => {
          setFormVisible(false);
          form.resetFields();
        }}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreate}
          initialValues={{ priority: 2 }}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="pickup_x"
                label="Pickup X"
                rules={[{ required: true, message: "Enter pickup X" }]}
              >
                <InputNumber min={1} max={28} style={{ width: "100%" }} />
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="pickup_y"
                label="Pickup Y"
                rules={[{ required: true, message: "Enter pickup Y" }]}
              >
                <InputNumber min={1} max={18} style={{ width: "100%" }} />
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="delivery_x"
                label="Delivery X"
                rules={[{ required: true, message: "Enter delivery X" }]}
              >
                <InputNumber min={1} max={28} style={{ width: "100%" }} />
              </Form.Item>
            </Col>

            <Col span={12}>
              <Form.Item
                name="delivery_y"
                label="Delivery Y"
                rules={[{ required: true, message: "Enter delivery Y" }]}
              >
                <InputNumber min={1} max={18} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="priority"
            label="Priority"
            rules={[{ required: true }]}
          >
            <Select options={priorityOptions} />
          </Form.Item>

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={actionLoading}
            >
              Create Task
            </Button>

            <Button
              onClick={() => {
                setFormVisible(false);
                form.resetFields();
              }}
            >
              Cancel
            </Button>
          </Space>
        </Form>
      </Modal>

      <Modal
        title="Task Details"
        open={Boolean(selectedTask)}
        onCancel={() => setSelectedTask(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedTask(null)}>
            Close
          </Button>,
        ]}
      >
        {selectedTask && (
          <Space direction="vertical" size="middle">
            <Text>
              <strong>Task ID:</strong> {selectedTask.task_id}
            </Text>

            <Text>
              <strong>Status:</strong> {selectedTask.status}
            </Text>

            <Text>
              <strong>Priority:</strong> {selectedTask.priority}
            </Text>

            <Text>
              <strong>Pickup:</strong>{" "}
              {formatLocation(selectedTask.pickup_location)}
            </Text>

            <Text>
              <strong>Delivery:</strong>{" "}
              {formatLocation(selectedTask.delivery_location)}
            </Text>

            <Text>
              <strong>Assigned Robot:</strong>{" "}
              {selectedTask.assigned_robot || "Unassigned"}
            </Text>

            {selectedTask.order_number && (
              <>
                <Text>
                  <strong>Order Number:</strong> {selectedTask.order_number}
                </Text>
                <Text>
                  <strong>SKU / PCS:</strong> {selectedTask.sku} ({selectedTask.pcs ?? 1} pcs)
                </Text>
                <Text>
                  <strong>Warehouse Location:</strong> {selectedTask.location_code || "--"} ({selectedTask.alley_cell || "--"})
                </Text>
              </>
            )}
          </Space>
        )}
      </Modal>
    </div>
  );
};

export default TaskManagement;
