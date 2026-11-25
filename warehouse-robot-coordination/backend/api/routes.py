"""API routes for the warehouse robot coordination system."""

from typing import Optional

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
import sys
import os

sys.path.insert(0, os.path.dirname(__file__))

from simulation.simulation_engine import SimulationEngine, get_engine
from database.models import ExperimentDatabase, get_experiment_database

router = APIRouter(tags=["warehouse"])


# Simulation control
@router.post("/simulation/start")
async def start_simulation():
    get_engine().start()
    return {"status": "started"}


@router.post("/simulation/pause")
async def pause_simulation():
    get_engine().pause()
    return {"status": "paused"}


@router.post("/simulation/resume")
async def resume_simulation():
    get_engine().resume()
    return {"status": "resumed"}


@router.post("/simulation/stop")
async def stop_simulation():
    get_engine().stop()
    return {"status": "stopped"}


@router.post("/simulation/reset")
async def reset_simulation():
    get_engine().reset()
    return {"status": "reset"}


@router.post("/simulation/set-speed")
async def set_simulation_speed(speed: float):
    get_engine().set_speed(speed)
    return {"status": "speed_set", "speed": speed}






@router.post("/robots/reset")
async def reset_robots():
    get_engine().reset_robots()
    return {"status": "robots_reset"}


# Task management
@router.post("/tasks/create-manual")
async def create_task_manual():
    task = get_engine().create_task_manual()
    return {"status": "task_created", "task": task}


@router.post("/tasks/generate-random")
async def generate_random_tasks():
    tasks = get_engine().generate_random_tasks()
    return {"status": "tasks_generated", "count": len(tasks), "tasks": tasks}


@router.post("/tasks/assign-auto")
async def assign_tasks_auto():
    results = get_engine().assign_tasks_auto()
    return {"status": "tasks_assigned", "results": results}


@router.post("/tasks/cancel")
async def cancel_task(task_id: str):
    get_engine().cancel_task(task_id)
    return {"status": "task_cancelled", "task_id": task_id}


# Coordination engine
@router.get("/coordination/state")
async def get_coordination_state():
    return get_engine().get_coordination_state()


@router.get("/coordination/messages")
async def get_messages():
    return get_engine().get_messages()


# Analytics
@router.get("/analytics/metrics")
async def get_metrics():
    return get_engine().get_metrics()


@router.get("/analytics/export-csv")
async def export_metrics_csv():
    csv_data = get_engine().export_metrics_csv()
    return {"status": "exported", "data": csv_data}


# Experiment history
_exp_db: Optional[ExperimentDatabase] = None


def _get_exp_db() -> ExperimentDatabase:
    global _exp_db
    if _exp_db is None:
        _exp_db = get_experiment_database()
    return _exp_db


@router.post("/experiments/run")
async def run_experiment():
    """Start a new experiment simulation run.

    Returns experiment ID so the frontend can track progress.
    The simulation engine handles the actual running; we record the experiment.
    """
    global _exp_db
    _exp_db = _get_exp_db()
    # Create experiment record with simulation params
    exp = _exp_db.create(
        name="Robot Fleet Experiment",
        description="Decentralised warehouse robot fleet coordination simulation",
        metrics={"robots": 5, "tasks": 10, "strategy": "decentralized"},
    )
    # Start the simulation engine if not already running
    engine = get_engine()
    if not engine.running:
        engine.start()
    return {"status": "started", "experiment_id": exp["id"]}


@router.get("/experiments/list")
async def list_experiments():
    """List all experiment records, most recent first."""
    _exp_db = _get_exp_db()
    return {"status": "listed", "experiments": _exp_db.get_all()}


@router.delete("/experiments/{exp_id}")
async def delete_experiment(exp_id: str):
    """Delete an experiment record by ID."""
    _exp_db = _get_exp_db()
    success = _exp_db.delete(exp_id)
    return {"status": "deleted" if success else "not_found"}


# Warehouse management
@router.post("/warehouse/reset")
async def reset_warehouse():
    get_engine().reset_warehouse()
    return {"status": "warehouse_reset"}


@router.get("/warehouse/layout")
async def get_warehouse_layout():
    return get_engine().get_warehouse_layout()


# Communication settings
@router.post("/communication/set-latency")
async def set_communication_latency(latency: float):
    get_engine().set_latency(latency)
    return {"status": "latency_set", "latency": latency}


@router.post("/communication/set-packet-loss")
async def set_packet_loss(pct: float):
    get_engine().set_packet_loss(pct)
    return {"status": "packet_loss_set", "loss": pct}


# Status
@router.get("/status")
async def get_status():
    return get_engine().get_status()