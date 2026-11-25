
import React, { useState, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  useLocation
} from "react-router-dom";

import "./index.css";

import OverviewDashboard from "./pages/OverviewDashboard";
import WarehouseSimulation from "./pages/WarehouseSimulation";
import RobotFleet from "./pages/RobotFleet";
import TaskManagement from "./pages/TaskManagement";
import CoordinationEngine from "./pages/CoordinationEngine";
import PerformanceAnalytics from "./pages/PerformanceAnalytics";
import ExperimentHistory from "./pages/ExperimentHistory";
import SystemSettings from "./pages/SystemSettings";
import AboutProject from "./pages/AboutProject";

function DashboardLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("checking");
  const [simulationStatus, setSimulationStatus] = useState("stopped");
  const [lastTick, setLastTick] = useState(0);

  const location = useLocation();

  useEffect(() => {
    let mounted = true;

    const pollSimulationStatus = async () => {
      try {
        const response = await fetch("/api/status");

        if (!response.ok) {
          throw new Error("Backend unavailable");
        }

        const data = await response.json();

        if (!mounted) return;

        setConnectionStatus("online");

        setSimulationStatus(
          data.simulation_running
            ? "running"
            : data.simulation_paused
              ? "paused"
              : data.running
                ? "running"
                : data.paused
                  ? "paused"
                  : "stopped"
        );

        setLastTick(
          data.simulation_tick ?? data.ticks_performed ?? 0
        );
      } catch (error) {
        if (!mounted) return;

        setConnectionStatus("offline");
      }
    };

    pollSimulationStatus();

    const interval = setInterval(pollSimulationStatus, 2000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const navigation = [
    { path: "/", label: "Overview Dashboard" },
    { path: "/warehouse-simulation", label: "Warehouse Simulation" },
    { path: "/robot-fleet", label: "Robot Fleet" },
    { path: "/task-management", label: "Task Management" },
    { path: "/coordination-engine", label: "Coordination Engine" },
    { path: "/performance-analytics", label: "Performance Analytics" },
    { path: "/experiment-history", label: "Experiment History" },
    { path: "/system-settings", label: "System Settings" },
    { path: "/about", label: "About Project" }
  ];

  const icons = {
    "Overview Dashboard": "⌂",
    "Warehouse Simulation": "▦",
    "Robot Fleet": "▣",
    "Task Management": "✓",
    "Coordination Engine": "⚙",
    "Performance Analytics": "▥",
    "Experiment History": "◷",
    "System Settings": "⚙",
    "About Project": "ⓘ"
  };

  return (
    <div className="min-h-screen bg-background text-foreground">

      <header className="bg-card border-b border-border shadow-sm sticky top-0 z-20">
        <div className="max-w-[1600px] mx-auto px-6 py-4 flex items-center justify-between">

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center text-white font-bold text-xl">
              W
            </div>

            <span className="text-xl md:text-2xl font-bold text-foreground">
              Warehouse Robot
            </span>
          </div>

          <div className="flex items-center gap-3 md:gap-6">

            {/* Backend Connection Status */}
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold ${
                connectionStatus === "online"
                  ? "bg-green-100 text-green-700"
                  : connectionStatus === "checking"
                    ? "bg-yellow-100 text-yellow-700"
                    : "bg-red-100 text-red-700"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "online"
                    ? "bg-green-500 animate-pulse"
                    : connectionStatus === "checking"
                      ? "bg-yellow-500"
                      : "bg-red-500"
                }`}
              />
              {connectionStatus.toUpperCase()}
            </div>

            {/* Simulation Status */}
            <div
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold ${
                simulationStatus === "running"
                  ? "bg-green-100 text-green-700"
                  : simulationStatus === "paused"
                    ? "bg-yellow-100 text-yellow-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {simulationStatus.toUpperCase()}
            </div>

            {/* Simulation Tick */}
            <span className="hidden md:block text-sm text-muted">
              Tick {lastTick}
            </span>

            {/* Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setCollapsed((previous) => !previous)}
              className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
              aria-label="Toggle navigation"
            >
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 4h18M3 12h18M3 20h18" />
              </svg>
            </button>

          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-112px)]">

        {/* Sidebar */}
        <aside
          className={`bg-card border-r border-border transition-all duration-300 shrink-0 ${
            collapsed ? "w-20" : "w-20 md:w-64"
          }`}
        >

          <div className="p-5 border-b border-border">
            {!collapsed && (
              <>
                <div className="font-bold text-foreground">
                  Warehouse Robot Fleet
                </div>

                <div className="text-sm text-muted">
                  Coordination System
                </div>
              </>
            )}
          </div>

          <nav className="p-3 space-y-1">
            {navigation.map((item) => {
              const active = location.pathname === item.path;

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  title={item.label}
                  className={`flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                    active
                      ? "bg-primary text-white shadow-sm"
                      : "text-muted hover:bg-slate-100 hover:text-primary"
                  }`}
                >
                  <span className="w-5 text-center text-lg">
                    {icons[item.label]}
                  </span>

                  {!collapsed && (
                    <span>{item.label}</span>
                  )}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 overflow-y-auto">

          <Routes>
            <Route path="/" element={<OverviewDashboard />} />

            <Route
              path="/warehouse-simulation"
              element={<WarehouseSimulation />}
            />

            <Route
              path="/robot-fleet"
              element={<RobotFleet />}
            />

            <Route
              path="/task-management"
              element={<TaskManagement />}
            />

            <Route
              path="/coordination-engine"
              element={<CoordinationEngine />}
            />

            <Route
              path="/performance-analytics"
              element={<PerformanceAnalytics />}
            />

            <Route
              path="/experiment-history"
              element={<ExperimentHistory />}
            />

            <Route
              path="/system-settings"
              element={<SystemSettings />}
            />

            <Route
              path="/about"
              element={<AboutProject />}
            />

            <Route
              path="*"
              element={
                <div className="bg-card rounded-xl p-8 shadow-sm">
                  <h1 className="text-2xl font-bold text-foreground">
                    Page not found
                  </h1>

                  <Link
                    to="/"
                    className="text-primary mt-4 inline-block hover:underline"
                  >
                    Return to Dashboard
                  </Link>
                </div>
              }
            />
          </Routes>

        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <DashboardLayout />
    </Router>
  );
}
