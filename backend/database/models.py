"""Database module for storing simulation experiments using SQLite."""

import json
import os
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Optional


_DEFAULT_DB_PATH = os.path.join(os.path.dirname(__file__), "experiments.db")


class ExperimentDatabase:
    """Handles SQLite storage for simulation experiment results."""

    def __init__(self, db_path: str = _DEFAULT_DB_PATH):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_connection() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS experiments (
                    experiment_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    date_time TEXT NOT NULL,
                    strategy TEXT NOT NULL,
                    robot_count INTEGER NOT NULL,
                    task_count INTEGER NOT NULL,
                    simulation_duration REAL NOT NULL,
                    scenario_seed INTEGER NOT NULL,
                    network_conditions TEXT,
                    performance_metrics TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            conn.commit()

    def save_experiment(
        self,
        strategy: str,
        robot_count: int,
        task_count: int,
        simulation_duration: float,
        scenario_seed: int,
        network_conditions: Optional[Dict[str, Any]] = None,
        performance_metrics: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        date_time = datetime.now().isoformat()
        with self._get_connection() as conn:
            cursor = conn.execute(
                """
                INSERT INTO experiments
                    (date_time, strategy, robot_count, task_count, simulation_duration,
                     scenario_seed, network_conditions, performance_metrics)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    date_time,
                    strategy,
                    int(robot_count),
                    int(task_count),
                    float(simulation_duration),
                    int(scenario_seed),
                    json.dumps(network_conditions or {}),
                    json.dumps(performance_metrics or {}),
                ),
            )
            experiment_id = cursor.lastrowid
            conn.commit()
        return self.get_experiment(experiment_id)  # type: ignore[arg-type]

    def _row_to_dict(self, row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "experiment_id": row["experiment_id"],
            "id": row["experiment_id"],
            "date_time": row["date_time"],
            "strategy": row["strategy"],
            "robot_count": row["robot_count"],
            "task_count": row["task_count"],
            "simulation_duration": row["simulation_duration"],
            "scenario_seed": row["scenario_seed"],
            "network_conditions": (
                json.loads(row["network_conditions"]) if row["network_conditions"] else {}
            ),
            "performance_metrics": (
                json.loads(row["performance_metrics"]) if row["performance_metrics"] else {}
            ),
            "created_at": row["created_at"],
        }

    def get_experiment(self, experiment_id: int) -> Optional[Dict[str, Any]]:
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM experiments WHERE experiment_id = ?",
                (experiment_id,),
            ).fetchone()
        return self._row_to_dict(row) if row else None

    def list_experiments(
        self,
        strategy: Optional[str] = None,
        robot_count: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            query = "SELECT * FROM experiments WHERE 1=1"
            params: List[Any] = []
            if strategy:
                query += " AND strategy = ?"
                params.append(strategy)
            if robot_count is not None:
                query += " AND robot_count = ?"
                params.append(robot_count)
            query += " ORDER BY experiment_id DESC"
            rows = conn.execute(query, params).fetchall()
        return [self._row_to_dict(row) for row in rows]

    def delete_experiment(self, experiment_id: int) -> bool:
        with self._get_connection() as conn:
            cursor = conn.execute(
                "DELETE FROM experiments WHERE experiment_id = ?",
                (experiment_id,),
            )
            conn.commit()
            return cursor.rowcount > 0


_db_instance: Optional[ExperimentDatabase] = None


def get_database() -> ExperimentDatabase:
    global _db_instance
    if _db_instance is None:
        _db_instance = ExperimentDatabase()
    return _db_instance


def get_experiment_database() -> ExperimentDatabase:
    return get_database()
