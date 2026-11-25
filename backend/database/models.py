"""Database module for storing simulation experiments using SQLite."""

import sqlite3
import json
import os
from datetime import datetime
from typing import Any, Dict, List, Optional


class ExperimentDatabase:
    """Handles SQLite storage for simulation experiment results."""

    def __init__(self, db_path: str = "experiments.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        """Initialize the database with required tables."""
        with self._get_connection() as conn:
            conn.execute("""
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
            """)

    def _get_connection(self):
        """Get a database connection context."""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def save_experiment(
        self,
        strategy: str,
        robot_count: int,
        task_count: int,
        simulation_duration: float,
        scenario_seed: int,
        network_conditions: Optional[Dict] = None,
        performance_metrics: Optional[Dict] = None,
    ) -> Dict[str, Any]:
        """Save an experiment result."""
        if performance_metrics is None:
            performance_metrics = {}

        # Calculate derived metrics
        date_time = datetime.now().isoformat()

        with self._get_connection() as conn:
            cursor = conn.execute(
                """INSERT INTO experiments
                   (date_time, strategy, robot_count, task_count, simulation_duration,
                    scenario_seed, network_conditions, performance_metrics)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    date_time,
                    strategy,
                    robot_count,
                    task_count,
                    simulation_duration,
                    scenario_seed,
                    json.dumps(network_conditions) if network_conditions else None,
                    json.dumps(performance_metrics) if performance_metrics else "{}",
                ),
            )
            experiment_id = cursor.lastrowid
            conn.commit()

        # Return the saved experiment record
        return self.get_experiment(experiment_id)

    def get_experiment(self, experiment_id: int) -> Optional[Dict[str, Any]]:
        """Get a specific experiment by ID."""
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM experiments WHERE experiment_id = ?", (experiment_id,)
            ).fetchone()

        if row is None:
            return None

        return {
            "experiment_id": row["experiment_id"],
            "date_time": row["date_time"],
            "strategy": row["strategy"],
            "robot_count": row["robot_count"],
            "task_count": row["task_count"],
            "simulation_duration": row["simulation_duration"],
            "scenario_seed": row["scenario_seed"],
            "network_conditions": json.loads(row["network_conditions"]) if row["network_conditions"] else None,
            "performance_metrics": json.loads(row["performance_metrics"]),
            "created_at": row["created_at"],
        }

    def list_experiments(
        self, strategy: Optional[str] = None, robot_count: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """List experiments, optionally filtered by strategy and robot count."""
        with self._get_connection() as conn:
            if strategy or robot_count is not None:
                query = "SELECT * FROM experiments WHERE 1=1"
                params = []
                if strategy:
                    query += " AND strategy = ?"
                    params.append(strategy)
                if robot_count is not None:
                    query += " AND robot_count = ?"
                    params.append(robot_count)
                rows = conn.execute(query, params).fetchall()
            else:
                rows = conn.execute("SELECT * FROM experiments ORDER BY experiment_id DESC").fetchall()

        experiments = []
        for row in rows:
            experiments.append(
                {
                    "experiment_id": row["experiment_id"],
                    "date_time": row["date_time"],
                    "strategy": row["strategy"],
                    "robot_count": row["robot_count"],
                    "task_count": row["task_count"],
                    "simulation_duration": row["simulation_duration"],
                    "scenario_seed": row["scenario_seed"],
                    "network_conditions": json.loads(row["network_conditions"]) if row["network_conditions"] else None,
                    "performance_metrics": json.loads(row["performance_metrics"]),
                    "created_at": row["created_at"],
                }
            )
        return experiments

    def delete_experiment(self, experiment_id: int):
        """Delete an experiment by ID."""
        with self._get_connection() as conn:
            conn.execute("DELETE FROM experiments WHERE experiment_id = ?", (experiment_id,))
            conn.commit()

    def get_all_experiments(self) -> List[Dict[str, Any]]:
        """Get all experiments sorted by creation date (newest first)."""
        return self.list_experiments()


# Global instance
_db_instance: Optional[ExperimentDatabase] = None


def get_database() -> ExperimentDatabase:
    """Get or create the global database instance."""
    global _db_instance
    if _db_instance is None:
        _db_instance = ExperimentDatabase()
    return _db_instance