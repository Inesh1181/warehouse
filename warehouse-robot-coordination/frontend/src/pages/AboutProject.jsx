
import React from "react";
import {
  Card,
  Typography,
  List,
  Badge,
  Space,
  Tag,
  Divider,
  Row,
  Col,
} from "antd";

import {
  InfoCircleOutlined,
  BookOutlined,
  CodeOutlined,
  AimOutlined,
  CloudOutlined,
  SettingOutlined,
  SafetyOutlined,
  RobotOutlined,
  BarChartOutlined,
} from "@ant-design/icons";

const { Title, Text, Paragraph } = Typography;

const Section = ({ icon, title, description, children }) => (
  <div className="mb-6">
    <Space align="center" size="middle" className="mb-2">
      {icon}
      <Title level={4} style={{ margin: 0 }}>
        {title}
      </Title>
    </Space>

    {description && (
      <Paragraph type="secondary">{description}</Paragraph>
    )}

    {children}
  </div>
);

const AboutProject = () => {
  const objectives = [
    "Develop a warehouse simulation with five autonomous mobile robots.",
    "Implement decentralised coordination and robot-to-robot negotiation.",
    "Compare decentralised coordination with centralised planning.",
    "Handle communication latency and packet loss.",
    "Detect and resolve robot conflicts and deadlocks.",
    "Measure warehouse throughput, deadlock rate and message count.",
  ];

  const coreFeatures = [
    "Five-robot fleet: R1, R2, R3, R4 and R5.",
    "Warehouse grid and robot position visualization.",
    "Robot task allocation and task progress monitoring.",
    "Path planning and collision avoidance.",
    "Robot coordination and conflict handling.",
    "Communication latency and packet-loss configuration.",
    "Deadlock detection and recovery.",
    "Performance analytics and experiment comparison.",
  ];

  const technologies = [
    {
      title: "Frontend",
      description: "React.js, Vite, Ant Design, Tailwind CSS and Recharts.",
    },
    {
      title: "Backend",
      description: "Python, FastAPI and WebSockets.",
    },
    {
      title: "Simulation",
      description: "Python-based warehouse robot simulation engine.",
    },
    {
      title: "Database",
      description: "Existing backend database implementation.",
    },
    {
      title: "Algorithms",
      description:
        "A* pathfinding, multi-robot coordination, collision avoidance and deadlock detection.",
    },
  ];

  const metrics = [
    {
      title: "Throughput",
      description: "Number of successfully completed tasks.",
    },
    {
      title: "Deadlock Rate",
      description: "Frequency of deadlocks during simulation.",
    },
    {
      title: "Message Count",
      description:
        "Number of coordination messages exchanged by robots.",
    },
    {
      title: "Waiting Time",
      description:
        "Time robots spend waiting for access or coordination.",
    },
  ];

  return (
    <div className="p-4">
      <Card variant="borderless" className="card-hover">
        <div className="flex flex-col gap-8 w-full">
          {/* Project Header */}
          <div>
            <Space align="center" size="middle">
              <InfoCircleOutlined
                style={{ fontSize: 26, color: "#2563EB" }}
              />

              <Title level={2} style={{ margin: 0 }}>
                About the Project
              </Title>
            </Space>

            <Paragraph
              type="secondary"
              style={{ marginTop: 12 }}
            >
              A decentralised warehouse robot fleet coordination
              system designed to improve multi-robot coordination
              under network delays, communication failures and
              warehouse congestion.
            </Paragraph>

            <Space wrap>
              <Tag color="blue">SIH26123</Tag>
              <Tag color="green">AI & Intelligent Systems</Tag>
              <Tag color="purple">Five Robots</Tag>
            </Space>
          </div>

          <Divider />

          {/* Project Overview */}
          <Section
            icon={
              <BookOutlined style={{ color: "#2563EB" }} />
            }
            title="Project Overview"
            description="Project information and problem statement."
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Text strong>Project Title</Text>
                <Paragraph>
                  Decentralised Warehouse Robot Fleet Coordination System
                </Paragraph>
              </Col>

              <Col xs={24} md={12}>
                <Text strong>Problem Statement ID</Text>
                <Paragraph>SIH26123</Paragraph>
              </Col>

              <Col xs={24} md={12}>
                <Text strong>Organization</Text>
                <Paragraph>Bharat Electronics Limited</Paragraph>
              </Col>

              <Col xs={24} md={12}>
                <Text strong>Project Type</Text>
                <Paragraph>Individual Software Project</Paragraph>
              </Col>
            </Row>
          </Section>

          <Divider />

          {/* Problem Statement */}
          <Section
            icon={
              <AimOutlined style={{ color: "#0891B2" }} />
            }
            title="Problem Statement"
            description="The main challenge addressed by this system."
          >
            <Paragraph>
              Traditional centralized warehouse robot planning
              can become a bottleneck when network latency increases
              or communication is interrupted. Robots may experience
              conflicting routes, corridor congestion and deadlocks
              that can affect the entire warehouse operation.
            </Paragraph>

            <Paragraph>
              This project focuses on decentralised robot coordination,
              where robots negotiate locally, manage conflicts and
              continue operating under challenging network conditions.
            </Paragraph>
          </Section>

          <Divider />

          {/* Objectives */}
          <Section
            icon={
              <AimOutlined style={{ color: "#0891B2" }} />
            }
            title="Project Objectives"
            description="The major objectives of the SIH problem statement."
          >
            <List
              dataSource={objectives}
              renderItem={(item) => (
                <List.Item>
                  <Space align="start">
                    <Badge status="processing" />
                    <Text>{item}</Text>
                  </Space>
                </List.Item>
              )}
            />
          </Section>

          <Divider />

          {/* Robot Fleet */}
          <Section
            icon={
              <RobotOutlined style={{ color: "#16A34A" }} />
            }
            title="Robot Fleet"
            description="The system is designed around a fixed fleet of five robots."
          >
            <Row gutter={[12, 12]}>
              {["R1", "R2", "R3", "R4", "R5"].map((robot) => (
                <Col xs={24} sm={8} md={4} key={robot}>
                  <Card size="small" className="text-center">
                    <RobotOutlined
                      style={{
                        fontSize: 25,
                        color: "#2563EB",
                      }}
                    />

                    <Title
                      level={5}
                      style={{ margin: "8px 0 0" }}
                    >
                      {robot}
                    </Title>
                  </Card>
                </Col>
              ))}
            </Row>
          </Section>

          <Divider />

          {/* Core Features */}
          <Section
            icon={
              <SettingOutlined style={{ color: "#7C3AED" }} />
            }
            title="Core Features"
            description="The key functional areas of the warehouse coordination system."
          >
            <List
              dataSource={coreFeatures}
              renderItem={(item) => (
                <List.Item>
                  <Text style={{ color: "#172033" }}>
                    {item}
                  </Text>
                </List.Item>
              )}
            />
          </Section>

          <Divider />

          {/* Network Conditions */}
          <Section
            icon={
              <CloudOutlined style={{ color: "#0891B2" }} />
            }
            title="Network Conditions"
            description="Evaluate robot coordination under different communication conditions."
          >
            <Space wrap>
              <Tag color="blue">Communication Latency</Tag>
              <Tag color="orange">Packet Loss</Tag>
              <Tag color="red">Communication Outages</Tag>
              <Tag color="purple">Robot Negotiation</Tag>
            </Space>
          </Section>

          <Divider />

          {/* Performance Evaluation */}
          <Section
            icon={
              <SafetyOutlined style={{ color: "#16A34A" }} />
            }
            title="Performance Evaluation"
            description="Compare centralised and decentralised coordination."
          >
            <Row gutter={[16, 16]}>
              {metrics.map((metric) => (
                <Col xs={24} sm={12} key={metric.title}>
                  <Card size="small">
                    <Text
                      strong
                      style={{ color: "#2563EB" }}
                    >
                      {metric.title}
                    </Text>

                    <Paragraph
                      type="secondary"
                      style={{
                        marginBottom: 0,
                        marginTop: 6,
                      }}
                    >
                      {metric.description}
                    </Paragraph>
                  </Card>
                </Col>
              ))}
            </Row>
          </Section>

          <Divider />

          {/* Technology Stack */}
          <Section
            icon={
              <CodeOutlined style={{ color: "#2563EB" }} />
            }
            title="Technology Stack"
            description="Technologies used in the application."
          >
            <List
              dataSource={technologies}
              renderItem={(technology) => (
                <List.Item>
                  <div>
                    <Text
                      strong
                      style={{ color: "#2563EB" }}
                    >
                      {technology.title}
                    </Text>

                    <Paragraph
                      type="secondary"
                      style={{ marginBottom: 0 }}
                    >
                      {technology.description}
                    </Paragraph>
                  </div>
                </List.Item>
              )}
            />
          </Section>

          <Divider />

          {/* Project Goal */}
          <Section
            icon={
              <BarChartOutlined style={{ color: "#0891B2" }} />
            }
            title="Project Goal"
            description="The intended outcome of this software."
          >
            <Paragraph>
              Demonstrate how decentralised multi-robot coordination
              can improve warehouse operations under network latency
              and communication failures, while measuring throughput,
              deadlock rate and communication message count.
            </Paragraph>
          </Section>

          <Divider />

          <div className="text-center">
            <Badge
              status="processing"
              text="Decentralised Warehouse Robot Fleet Coordination System"
            />
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AboutProject;
