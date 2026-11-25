
"""API routes for the warehouse robot coordination system."""

import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from simulation.simulation_engine import (
    SimulationEngine,
    get_simulation,
    TaskStatus,
    Vector2,
)
from database.models import get_database, ExperimentDatabase


router = APIRouter(tags=["warehouse"])

simulation: Optional[SimulationEngine] = None


def get_sim() -> SimulationEngine:
    global simulation

    if simulation is None:
        simulation = get_simulation()

    return simulation


def get_db() -> ExperimentDatabase:
    return get_database()


def serialize_task(task: dict) -> dict:
    pickup = task["pickup_location"]
    delivery = task["delivery_location"]

    return {
        "task_id": task["task_id"],
        "pickup_location": {
            "x": pickup.x,
            "y": pickup.y,
        },
        "delivery_location": {
            "x": delivery.x,
            "y": delivery.y,
        },
        "priority": task["priority"],
        "status": task["status"],
        "assigned_robot": task.get("assigned_robot"),
        "creation_time": task.get("creation_time"),
    }


# ── Simulation Control ────────────────────────────────────────────────

@router.post("/simulation/start")
async def start_simulation():
    sim = get_sim()
    sim.start()

    return {
        "status": "started",
        "tick": sim.simulation_tick,
    }


@router.post("/simulation/pause")
async def pause_simulation():
    sim = get_sim()
    sim.pause()

    return {"status": "paused"}


@router.post("/simulation/resume")
async def resume_simulation():
    sim = get_sim()
    sim.resume()

    return {"status": "resumed"}


@router.post("/simulation/stop")
async def stop_simulation():
    sim = get_sim()
    sim.stop()

    return {"status": "stopped"}


@router.post("/simulation/reset")
async def reset_simulation():
    sim = get_sim()
    sim.reset()

    return {"status": "reset"}


@router.post("/simulation/set-speed")
async def set_simulation_speed(speed: float):
    sim = get_sim()

    if speed <= 0:
        raise HTTPException(
            status_code=400,
            detail="Simulation speed must be greater than zero",
        )

    sim.simulation_speed = speed

    return {
        "status": "speed_set",
        "speed": speed,
    }


# ── Robot Management ──────────────────────────────────────────────────

@router.post("/robots/add")
async def add_robot():
    sim = get_sim()

    if len(sim.robots) >= 5:
        raise HTTPException(
            status_code=400,
            detail="The live demonstration is limited to five robots",
        )

    robot = sim.add_robot()

    return {
        "status": "robot_added",
        "robot_id": robot.robot_id,
        "position": {
            "x": robot.position.x,
            "y": robot.position.y,
        },
        "robot_status": robot.status.value,
    }


@router.post("/robots/remove")
async def remove_robot(robot_id: str):
    sim = get_sim()

    if robot_id not in sim.robots:
        raise HTTPException(
            status_code=404,
            detail="Robot not found",
        )

    if len(sim.robots) <= 1:
        raise HTTPException(
            status_code=400,
            detail="At least one robot must remain",
        )

    sim.remove_robot(robot_id)

    return {
        "status": "robot_removed",
        "robot_id": robot_id,
    }


@router.post("/robots/reset")
async def reset_robots():
    sim = get_sim()
    sim.reset_robots()

    return {
        "status": "robots_reset",
        "num_robots": len(sim.robots),
    }


# ── Task Management ───────────────────────────────────────────────────

@router.get("/tasks/list")
async def list_tasks():
    sim = get_sim()

    return {
        "tasks": [
            serialize_task(task)
            for task in sim.tasks.values()
        ]
    }


@router.post("/tasks/create-manual")
async def create_task_manual(
    pickup_x: Optional[float] = None,
    pickup_y: Optional[float] = None,
    delivery_x: Optional[float] = None,
    delivery_y: Optional[float] = None,
    priority: int = 2,
):
    sim = get_sim()

    if (pickup_x is None) != (pickup_y is None):
        raise HTTPException(
            status_code=400,
            detail="Both pickup coordinates are required",
        )

    if (delivery_x is None) != (delivery_y is None):
        raise HTTPException(
            status_code=400,
            detail="Both delivery coordinates are required",
        )

    if not 1 <= priority <= 3:
        raise HTTPException(
            status_code=400,
            detail="Priority must be between 1 and 3",
        )

    pickup = (
        Vector2(int(pickup_x), int(pickup_y))
        if pickup_x is not None
        else None
    )

    delivery = (
        Vector2(int(delivery_x), int(delivery_y))
        if delivery_x is not None
        else None
    )

    task = sim.create_task_manual(
        pickup,
        delivery,
        priority,
    )

    return {
        "status": "task_created",
        **serialize_task(task),
    }


@router.post("/tasks/generate-random")
async def generate_random_tasks(count: int = 5):
    if count < 1 or count > 50:
        raise HTTPException(
            status_code=400,
            detail="Task count must be between 1 and 50",
        )

    sim = get_sim()
    tasks = sim.generate_random_tasks(count)

    return {
        "status": "tasks_generated",
        "count": len(tasks),
        "tasks": [
            serialize_task(task)
            for task in tasks
        ],
    }


@router.post("/tasks/assign-auto")
async def assign_tasks_auto():
    sim = get_sim()
    assigned = sim.assign_tasks_auto()

    return {
        "status": "tasks_assigned",
        "assigned_count": len(assigned),
        "assigned_tasks": [
            serialize_task(task)
            for task in assigned
        ],
    }


@router.post("/tasks/cancel")
async def cancel_task(task_id: str):
    sim = get_sim()

    if task_id not in sim.tasks:
        raise HTTPException(
            status_code=404,
            detail="Task not found",
        )

    task = sim.tasks[task_id]

    if task["status"] == TaskStatus.COMPLETED.value:
        raise HTTPException(
            status_code=400,
            detail="Completed tasks cannot be cancelled",
        )

    task["status"] = TaskStatus.FAILED.value
    task["assigned_robot"] = None

    return {
        "status": "task_cancelled",
        "task_id": task_id,
    }


# ── Coordination Engine ───────────────────────────────────────────────

@router.get("/coordination/state")
async def get_coordination_state():
    sim = get_sim()

    return sim.get_coordination_state()


@router.get("/coordination/messages")
async def get_messages():
    sim = get_sim()
    messages = list(sim.messages)[-20:]

    return {
        "status": "messages_retrieved",
        "messages": [
            {
                "sender_id": message.sender_id,
                "message_type": message.message_type.value,
                "timestamp": message.timestamp,
                "content": message.content,
            }
            for message in messages
        ],
    }


# ── Analytics ─────────────────────────────────────────────────────────

@router.get("/analytics/metrics")
async def get_metrics():
    sim = get_sim()

    return sim.get_metrics()


@router.get("/analytics/export-csv")
async def export_metrics_csv():
    sim = get_sim()
    csv_data = sim.export_metrics_csv()

    return {
        "status": "exported",
        "csv_data": csv_data,
        "download_url": "/api/download-csv",
    }


@router.get("/download-csv")
async def download_csv():
    sim = get_sim()
    csv_data = sim.export_metrics_csv()

    return JSONResponse(content={"csv": csv_data})


# ── Experiment History ────────────────────────────────────────────────

@router.post("/experiments/run")
async def run_experiment(
    strategy: Optional[str] = None,
    robot_count: Optional[int] = None,
    task_count: Optional[int] = None,
    simulation_duration: Optional[float] = None,
    scenario_seed: Optional[int] = None,
    network_conditions: Optional[Dict[str, Any]] = None,
    performance_metrics: Optional[Dict[str, Any]] = None,
):
    sim = get_sim()
    db = get_db()

    # Use provided values or fall back to current simulation state
    metrics = sim.get_metrics() if performance_metrics is None else performance_metrics

    experiment = db.save_experiment(
        strategy=strategy or "decentralized",
        robot_count=robot_count if robot_count is not None else len(sim.robots),
        task_count=task_count if task_count is not None else len(sim.tasks),
        simulation_duration=simulation_duration if simulation_duration is not None else sim.simulation_tick / 10.0,
        scenario_seed=scenario_seed if scenario_seed is not None else sim.tasks.get("seed", int(time.time())),
        network_conditions=network_conditions or {
            "latency": sim.latency,
            "packet_loss": sim.packet_loss,
        },
        performance_metrics=metrics,
    )

    return {
        "status": "experiment_run",
        "experiment_id": experiment["experiment_id"],
        "message": "Experiment saved to history",
    }


@router.get("/experiments/list")
async def list_experiments(
    strategy: Optional[str] = None,
    robot_count: Optional[int] = None,
):
    db = get_db()

    experiments = db.list_experiments(
        strategy=strategy,
        robot_count=robot_count,
    )

    return {
        "status": "listed",
        "experiments": experiments,
    }


@router.delete("/experiments/{exp_id}")
async def delete_experiment(exp_id: int):
    db = get_db()
    db.delete_experiment(exp_id)

    return {
        "status": "deleted",
        "experiment_id": exp_id,
    }


# ── Warehouse Management ──────────────────────────────────────────────

@router.post("/warehouse/reset")
async def reset_warehouse():
    sim = get_sim()
    sim.reset_warehouse()

    return {"status": "warehouse_reset"}


@router.get("/warehouse/layout")
async def get_warehouse_layout():
    sim = get_sim()
    layout = sim.warehouse

    return {
        "width": layout.width,
        "height": layout.height,
        "grid": {
            f"{cell.x},{cell.y}": {
                "cell_type": cell.cell_type,
                "is_obstacle": cell.is_obstacle,
                "is_narrow_corridor": cell.is_narrow_corridor,
                "is_intersection": cell.is_intersection,
                "is_pickup": cell.is_pickup,
                "is_delivery": cell.is_delivery,
                "is_charging": cell.is_charging,
            }
            for y in range(layout.height)
            for x in range(layout.width)
            for cell in [layout.grid[(x, y)]]
        },
    }


# ── Communication Settings ────────────────────────────────────────────

@router.post("/communication/set-latency")
async def set_communication_latency(latency: float):
    sim = get_sim()

    sim.latency = max(0.0, latency)

    return {
        "status": "latency_set",
        "latency": sim.latency,
    }


@router.post("/communication/set-packet-loss")
async def set_packet_loss(pct: float):
    sim = get_sim()

    sim.packet_loss = max(0.0, min(100.0, pct))

    return {
        "status": "packet_loss_set",
        "loss": sim.packet_loss,
    }


# ── Status ────────────────────────────────────────────────────────────

@router.get("/status")
async def get_status():
    sim = get_sim()

    return sim.get_status()
