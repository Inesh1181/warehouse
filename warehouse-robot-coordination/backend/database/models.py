"""Database models for the Warehouse Robot Fleet Coordination System.

Provides persistent experiment tracking using JSON file-based storage.
Designed to be simple and file-based, avoiding external database dependencies
while supporting persistence of experiment records across sessions.
"""

import json
import os
import uuid
from datetime import datetime
from typing import Dict, List, Optional, Any

# Database file path (sibling to this module, in ../database/db.json)
_db_file = os.path.join(os.path.dirname(__file__), "db.json")


def _get_db_path() -> str:
    """Return the absolute path to the database JSON file."""
    return _db_file


def _load_db() -> Dict[str, Any]:
    """Load the entire database from JSON file, initializing if missing."""
    if os.path.exists(_db_file):
        try:
            with open(_db_file, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            pass
    # Initialize empty database structure
    db: Dict[str, Any] = {"experiments": []}
    _save_db(db)
    return db


def _save_db(db: Dict[str, Any]) -> None:
    """Persist the entire database to JSON file."""
    os.makedirs(os.path.dirname(_db_file), exist_ok=True)
    with open(_db_file, "w", encoding="utf-8") as f:
        json.dump(db, f, indent=2)


def get_database() -> Dict[str, Any]:
    """Get the database instance (factory function for dependency injection).

    Returns:
        Dict containing the database state, with an 'experiments' key
        holding a list of experiment record dictionaries.
    """
    return _load_db()


class ExperimentDatabase:
    """Manages experiment records stored in the database.

    Each experiment record contains:
    - id: Unique identifier
    - name: User-friendly experiment name
    - description: Optional description
    - created_at: ISO timestamp
    - metrics: Simulation metrics at the time of experiment completion
    - status: Current status (running, completed, failed)
    - task_count: Number of tasks involved
    - robot_count: Number of robots involved
    """

    def __init__(self, db: Optional[Dict[str, Any]] = None):
        self.db = get_database() if db is None else db
        self._experiments: List[Dict[str, Any]] = self.db.get("experiments", [])

    # ---- CRUD ----

    def create(self, name: str, description: str = "", metrics: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Create a new experiment record.

        Args:
            name: Experiment name
            description: Optional description
            metrics: Optional metrics dict from experiment completion

        Returns:
            The created experiment record with assigned ID.
        """
        exp_id = str(uuid.uuid4())
        record = {
            "id": exp_id,
            "name": name,
            "description": description,
            "created_at": datetime.utcnow().isoformat() + "Z",
            "metrics": metrics or {},
            "status": "running",
            "task_count": 0,
            "robot_count": 0,
        }
        self._experiments.append(record)
        self._save()
        return record

    def get_all(self) -> List[Dict[str, Any]]:
        """Return all experiment records, most recent first."""
        return sorted(self._experiments, key=lambda e: e.get("created_at", ""), reverse=True)

    def get(self, exp_id: str) -> Optional[Dict[str, Any]]:
        """Get a single experiment by ID."""
        for rec in self._experiments:
            if rec.get("id") == exp_id:
                return rec
        return None

    def delete(self, exp_id: str) -> bool:
        """Delete an experiment by ID. Returns True if deleted."""
        for i, rec in enumerate(self._experiments):
            if rec.get("id") == exp_id:
                self._experiments.pop(i)
                self._save()
                return True
        return False

    def update_status(self, exp_id: str, status: str) -> Optional[Dict[str, Any]]:
        """Update experiment status. Returns updated record or None."""
        for rec in self._experiments:
            if rec.get("id") == exp_id:
                rec["status"] = status
                self._save()
                return rec
        return None

    def update_metrics(self, exp_id: str, metrics: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Update experiment metrics. Returns updated record or None."""
        for rec in self._experiments:
            if rec.get("id") == exp_id:
                rec["metrics"] = metrics
                rec["status"] = "completed"
                self._save()
                return rec
        return None

    # ---- Persistence ----

    def _save(self) -> None:
        """Persist the current experiment list to disk."""
        db = _load_db()
        db["experiments"] = self._experiments
        _save_db(db)


# Factory function for dependency injection
def get_experiment_database() -> ExperimentDatabase:
    """Get an ExperimentDatabase instance connected to the persistent store."""
    return ExperimentDatabase()