"""API routes for the Warehouse Robot Fleet Coordination System."""

import os
import random
import sys
import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from database.models import ExperimentDatabase, get_database
from simulation.simulation_engine import SimulationEngine, get_engine


router = APIRouter(tags=["warehouse"])


class ExperimentRunRequest(BaseModel):
    strategy: str = "decentralized"
    robot_count: int = 5
    task_count: int = 10
    simulation_duration: float = 300.0
    scenario_seed: Optional[int] = None
    network_conditions: Optional[Dict[str, Any]] = None
    performance_metrics: Optional[Dict[str, Any]] = None


class BenchmarkRequest(BaseModel):
    robot_count: int = 5
    task_count: int = 12
    max_ticks: int = 400
    latency_ms: float = 120.0
    packet_loss_pct: float = 5.0
    seed: int = 42
    dataset: str = "real_wms_orders"


class SettingsUpdateRequest(BaseModel):
    warehouse_width: Optional[int] = None
    warehouse_height: Optional[int] = None
    task_count: Optional[int] = None
    simulation_speed: Optional[float] = None
    battery_depletion_rate: Optional[float] = None
    battery_charge_rate: Optional[float] = None
    communication_latency: Optional[float] = None
    packet_loss_percentage: Optional[float] = None
    deadlock_detection: Optional[bool] = None
    strategy: Optional[str] = None


# ── Simulation Control ────────────────────────────────────────────────────


@router.post("/simulation/start")
async def start_simulation():
    engine = get_engine()
    engine.start()
    return {"status": "started", "tick": engine.tick_count}


@router.post("/simulation/pause")
async def pause_simulation():
    engine = get_engine()
    engine.pause()
    return {"status": "paused", "tick": engine.tick_count}


@router.post("/simulation/resume")
async def resume_simulation():
    engine = get_engine()
    engine.resume()
    return {"status": "resumed", "tick": engine.tick_count}


@router.post("/simulation/stop")
async def stop_simulation():
    engine = get_engine()
    engine.stop()
    return {"status": "stopped", "tick": engine.tick_count}


@router.post("/simulation/reset")
async def reset_simulation():
    engine = get_engine()
    engine.reset()
    return {"status": "reset", "tick": engine.tick_count}


@router.post("/simulation/step")
async def step_simulation():
    engine = get_engine()
    engine.step_once()
    return {"status": "stepped", "tick": engine.tick_count}


@router.post("/simulation/set-speed")
async def set_simulation_speed(speed: float):
    if speed <= 0:
        raise HTTPException(status_code=400, detail="Simulation speed must be greater than zero")
    engine = get_engine()
    engine.set_speed(speed)
    return {"status": "speed_set", "speed": engine.speed_multiplier}


@router.post("/simulation/set-strategy")
async def set_simulation_strategy(strategy: str):
    engine = get_engine()
    engine.set_strategy(strategy)
    return {"status": "strategy_set", "strategy": engine.active_strategy}


# ── Robot Management ──────────────────────────────────────────────────────


@router.get("/robots/list")
async def list_robots():
    engine = get_engine()
    state = engine.get_coordination_state()
    return {"robots": list(state["robots"].values())}


@router.post("/robots/add")
async def add_robot():
    engine = get_engine()
    if len(engine.robots) >= 5:
        raise HTTPException(status_code=400, detail="The live demonstration is limited to five robots")
    robot = engine.add_robot()
    if robot is None:
        raise HTTPException(status_code=400, detail="Could not add robot")
    return {
        "status": "robot_added",
        "robot_id": robot.robot_id,
        "position": {"x": robot.position[0], "y": robot.position[1]},
        "robot_status": robot.status.name.lower(),
        "num_robots": len(engine.robots),
    }


@router.post("/robots/remove")
async def remove_robot(robot_id: Optional[str] = None):
    engine = get_engine()
    if len(engine.robots) <= 1:
        raise HTTPException(status_code=400, detail="At least one robot must remain")
    removed_id = engine.remove_robot(robot_id)
    if removed_id is None:
        raise HTTPException(status_code=404, detail="Robot not found")
    return {"status": "robot_removed", "robot_id": removed_id, "num_robots": len(engine.robots)}


@router.post("/robots/reset")
async def reset_robots():
    engine = get_engine()
    engine.reset_robots()
    return {"status": "robots_reset", "num_robots": len(engine.robots)}


# ── Task Management ───────────────────────────────────────────────────────


@router.get("/tasks/list")
async def list_tasks():
    engine = get_engine()
    return {"tasks": engine.list_tasks()}


@router.post("/tasks/create-manual")
async def create_task_manual(
    pickup_x: Optional[int] = None,
    pickup_y: Optional[int] = None,
    delivery_x: Optional[int] = None,
    delivery_y: Optional[int] = None,
    priority: int = 2,
):
    if (pickup_x is None) != (pickup_y is None):
        raise HTTPException(status_code=400, detail="Both pickup coordinates are required")
    if (delivery_x is None) != (delivery_y is None):
        raise HTTPException(status_code=400, detail="Both delivery coordinates are required")
    if not 1 <= priority <= 3:
        raise HTTPException(status_code=400, detail="Priority must be between 1 and 3")

    engine = get_engine()
    task = engine.create_task_manual(pickup_x, pickup_y, delivery_x, delivery_y, priority)
    serialized = engine.serialize_task(task)
    return {"status": "task_created", **serialized, "task": serialized}


@router.post("/tasks/generate-random")
async def generate_random_tasks(count: int = 5):
    if count < 1 or count > 50:
        raise HTTPException(status_code=400, detail="Task count must be between 1 and 50")
    engine = get_engine()
    tasks = engine.generate_random_tasks(count)
    serialized = [engine.serialize_task(t) for t in tasks]
    return {"status": "tasks_generated", "count": len(serialized), "tasks": serialized}


@router.post("/tasks/assign-auto")
async def assign_tasks_auto():
    engine = get_engine()
    results = engine.assign_tasks_auto()
    return {
        "status": "tasks_assigned",
        "assigned_count": results["assigned"],
        "results": results,
    }


@router.post("/tasks/cancel")
async def cancel_task(task_id: str):
    engine = get_engine()
    if task_id not in engine.tasks:
        raise HTTPException(status_code=404, detail="Task not found")
    ok = engine.cancel_task(task_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Completed or failed tasks cannot be cancelled")
    return {"status": "task_cancelled", "task_id": task_id}


# ── Coordination Engine & Benchmarking ────────────────────────────────────


@router.get("/coordination/state")
async def get_coordination_state():
    return get_engine().get_coordination_state()


@router.get("/coordination/messages")
async def get_messages(limit: int = 40):
    msgs = get_engine().get_messages(limit=limit)
    return {"status": "messages_retrieved", "messages": msgs}


@router.post("/coordination/compare")
async def compare_strategies(payload: Optional[BenchmarkRequest] = Body(default=None)):
    req = payload or BenchmarkRequest()
    robot_count = max(3, min(20, req.robot_count))
    task_count = max(4, min(40, req.task_count))
    return SimulationEngine.run_benchmark_suite(
        robot_count=robot_count,
        task_count=task_count,
        max_ticks=req.max_ticks,
        latency_ms=req.latency_ms,
        packet_loss_pct=req.packet_loss_pct,
        seed=req.seed,
        dataset=req.dataset,
    )


# ── Real Dataset Management ───────────────────────────────────────────────


@router.get("/dataset/info")
async def get_dataset_info():
    return get_engine().get_dataset_info()


@router.post("/dataset/load")
async def load_real_dataset(
    dataset: str = "real_wms_orders",
    count: int = 10,
    offset: int = 0,
):
    if count < 1 or count > 50:
        raise HTTPException(status_code=400, detail="Task count must be between 1 and 50")
    engine = get_engine()
    res = engine.load_real_dataset(dataset_name=dataset, count=count, offset=offset)
    return {"status": "dataset_loaded", **res, "tasks": engine.list_tasks()}


# ── Analytics ─────────────────────────────────────────────────────────────


@router.get("/analytics/metrics")
async def get_metrics():
    return get_engine().get_metrics()


@router.get("/analytics/export-csv")
async def export_metrics_csv():
    csv_data = get_engine().export_metrics_csv()
    return Response(
        content=csv_data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=warehouse_metrics.csv"},
    )


@router.get("/download-csv")
async def download_csv():
    csv_data = get_engine().export_metrics_csv()
    return JSONResponse(content={"csv": csv_data})


# ── Experiment History ────────────────────────────────────────────────────


@router.post("/experiments/run")
async def run_experiment(payload: Optional[ExperimentRunRequest] = Body(default=None)):
    req = payload or ExperimentRunRequest()
    db: ExperimentDatabase = get_database()

    seed = req.scenario_seed if req.scenario_seed is not None else random.randint(1, 9999)
    net = req.network_conditions or {}
    latency_ms = float(net.get("latency", 0.0))
    packet_loss_pct = float(net.get("packetLoss", net.get("packet_loss", 0.0)))

    # If performance_metrics were not explicitly provided, execute a real backend simulation run
    if req.performance_metrics is None:
        sim = SimulationEngine(
            width=30,
            height=20,
            num_robots=max(3, min(20, req.robot_count)),
            num_tasks=max(1, min(100, req.task_count)),
            communication_latency=latency_ms,
            packet_loss=packet_loss_pct,
            seed=seed,
        )
        sim.set_strategy(req.strategy)
        sim.start()
        max_ticks = max(20, min(1000, int(req.simulation_duration)))
        for _ in range(max_ticks):
            sim.tick()
            if sim.metrics["tasks_completed"] >= req.task_count:
                break
        m = sim.get_metrics()
        perf_metrics = {
            "tasks_completed": m["completed_tasks"],
            "completedTasks": m["completed_tasks"],
            "deadlocks_detected": m["metrics"]["deadlocks_detected"],
            "deadlocks_recovered": m["metrics"]["deadlocks_recovered"],
            "collisions_avoided": m["metrics"]["conflicts_avoided"],
            "collisions_occurred": m["metrics"]["collisions_occurred"],
            "total_distance_traveled": round(m["metrics"]["total_distance_traveled"], 1),
            "messages_sent": m["metrics"]["messages_sent"],
            "ticks_performed": sim.tick_count,
            "simulation_time_sec": round(sim.tick_count / 10.0, 2),
        }
        duration_sec = round(sim.tick_count / 10.0, 2)
    else:
        perf_metrics = req.performance_metrics
        duration_sec = float(req.simulation_duration)

    record = db.save_experiment(
        strategy=req.strategy,
        robot_count=req.robot_count,
        task_count=req.task_count,
        simulation_duration=duration_sec,
        scenario_seed=seed,
        network_conditions={"latency": latency_ms, "packetLoss": packet_loss_pct},
        performance_metrics=perf_metrics,
    )
    return {"status": "experiment_run", **record}


@router.get("/experiments/list")
async def list_experiments(strategy: Optional[str] = None, robot_count: Optional[int] = None):
    db = get_database()
    return {"status": "listed", "experiments": db.list_experiments(strategy=strategy, robot_count=robot_count)}


@router.delete("/experiments/{exp_id}")
async def delete_experiment(exp_id: int):
    db = get_database()
    deleted = db.delete_experiment(exp_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return {"status": "deleted", "experiment_id": exp_id}


# ── Warehouse Management ──────────────────────────────────────────────────


@router.post("/warehouse/reset")
async def reset_warehouse():
    get_engine().reset_warehouse()
    return {"status": "warehouse_reset"}


@router.get("/warehouse/layout")
async def get_warehouse_layout():
    return get_engine().get_warehouse_layout()


@router.post("/warehouse/toggle-obstacle")
async def toggle_obstacle(x: int, y: int):
    result = get_engine().toggle_obstacle(x, y)
    if not result.get("changed"):
        raise HTTPException(status_code=400, detail=result.get("reason", "Cannot toggle obstacle"))
    return {"status": "obstacle_toggled", **result}


# ── Communication & System Settings ───────────────────────────────────────


@router.post("/communication/set-latency")
async def set_communication_latency(latency: float):
    engine = get_engine()
    engine.set_latency(latency)
    return {"status": "latency_set", "latency": engine.communication_latency}


@router.post("/communication/set-packet-loss")
async def set_packet_loss(pct: float):
    engine = get_engine()
    engine.set_packet_loss(pct)
    return {"status": "packet_loss_set", "loss": engine.packet_loss}


@router.post("/settings/update")
async def update_settings(req: SettingsUpdateRequest):
    engine = get_engine()
    rebuild = False
    if req.warehouse_width is not None and req.warehouse_width != engine.width:
        engine.width = max(10, min(60, req.warehouse_width))
        rebuild = True
    if req.warehouse_height is not None and req.warehouse_height != engine.height:
        engine.height = max(10, min(50, req.warehouse_height))
        rebuild = True
    if req.task_count is not None:
        engine.default_task_count = max(1, min(100, req.task_count))
    if req.simulation_speed is not None and req.simulation_speed > 0:
        engine.set_speed(req.simulation_speed)
    if req.battery_depletion_rate is not None:
        engine.battery_depletion_rate = max(0.0, req.battery_depletion_rate)
    if req.battery_charge_rate is not None:
        engine.battery_charge_rate = max(0.1, req.battery_charge_rate)
    if req.communication_latency is not None:
        engine.set_latency(req.communication_latency)
    if req.packet_loss_percentage is not None:
        engine.set_packet_loss(req.packet_loss_percentage)
    if req.deadlock_detection is not None:
        engine.deadlock_detection_enabled = req.deadlock_detection
    if req.strategy is not None:
        # Map system settings strategy presets or coordination strategy
        if req.strategy in ("decentralized", "stop_and_wait", "centralized", "naive"):
            engine.set_strategy(req.strategy)
        elif req.strategy == "safety":
            engine.set_strategy("decentralized")
            engine.deadlock_detection_enabled = True
        elif req.strategy in ("balanced", "efficiency", "speed"):
            engine.set_strategy("decentralized")

    if rebuild:
        engine.reset()

    return {"status": "settings_updated", "settings": engine.get_status()}


# ── Status ────────────────────────────────────────────────────────────────


@router.get("/status")
async def get_status():
    return get_engine().get_status()
