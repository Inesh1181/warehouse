"""Core simulation engine for the Warehouse Robot Fleet Coordination System.

This module implements the decentralized warehouse robot coordination simulation
including A* pathfinding, distributed task allocation, collision avoidance,
deadlock detection/recovery, and communication between robots.
"""

import heapq
import json
import random
import sqlite3
import time
from collections import defaultdict, deque
from dataclasses import dataclass, asdict, field
from datetime import datetime
from enum import Enum, auto
from typing import Any, Dict, List, Optional, Set, Tuple

# ── Types and Enums ────────────────────────────────────────────────────────

class RobotStatus(Enum):
    MOVING = "moving"
    IDLE = "idle"
    NEGOTIATING = "negotiating"
    WAITING = "waiting"
    CHARGING = "charging"
    ERROR = "error"


class MessageType(Enum):
    POSITION_UPDATE = "POSITION_UPDATE"
    TASK_BID = "TASK_BID"
    TASK_CLAIM = "TASK_CLAIM"
    PATH_PROPOSAL = "PATH_PROPOSAL"
    CELL_RESERVATION = "CELL_RESERVATION"
    CONFLICT_ALERT = "CONFLICT_ALERT"
    PRIORITY_NEGOTIATION = "PRIORITY_NEGOTIATION"
    DEADLOCK_ALERT = "DEADLOCK_ALERT"
    REROUTE_REQUEST = "REROUTE_REQUEST"
    BATTERY_WARNING = "BATTERY_WARNING"


class TaskStatus(Enum):
    PENDING = "pending"
    AVAILABLE = "available_for_bidding"
    ASSIGNED = "assigned"
    MOVING_TO_PICKUP = "moving_to_pickup"
    CARRYING = "carrying"
    DELIVERING = "delivering"
    COMPLETED = "completed"
    FAILED = "failed"


class WarehouseCell:
    """Represents a cell in the warehouse grid."""

    def __init__(self, x: int, y: int, cell_type: str = "empty"):
        self.x = x
        self.y = y
        self.cell_type = cell_type  # 'empty', 'obstacle', 'shelf', 'aisle', 'corridor', etc.
        self.is_obstacle = cell_type == "obstacle"
        self.is_narrow_corridor = cell_type == "narrow_corridor"
        self.is_intersection = cell_type == "intersection"
        self.is_pickup = cell_type == "pickup"
        self.is_delivery = cell_type == "delivery"
        self.is_charging = cell_type == "charging"


@dataclass
class Vector2:
    """2D vector for positions and directions."""
    x: int
    y: int

    def __add__(self, other):
        return Vector2(self.x + other.x, self.y + other.y)

    def __eq__(self, other):
        if isinstance(other, Vector2):
            return self.x == other.x and self.y == other.y
        return False

    def __hash__(self):
        return hash((self.x, self.y))


# ── A* Pathfinding ────────────────────────────────────────────────────────

def heuristic(a: Vector2, b: Vector2) -> int:
    """Manhattan distance heuristic for A*."""
    return abs(a.x - b.x) + abs(a.y - b.y)


def astar_pathfind(
    grid: Dict[Tuple[int, int], WarehouseCell],
    start: Vector2,
    goal: Vector2,
    occupied_cells: Set[Vector2] = None,
    avoid_cells: Set[Vector2] = None,
) -> List[Vector2]:
    """Find path using A* algorithm.

    f(n) = g(n) + h(n)
    where g(n) is cost from start, h(n) is estimated cost to goal.
    """
    if occupied_cells is None:
        occupied_cells = set()
    if avoid_cells is None:
        avoid_cells = set()

    open_set = []
    heapq.heappush(open_set, (0, start, [start]))
    closed_set = set()
    g_score = {start: 0}

    while open_set:
        current_f, current, path = heapq.heappop(open_set)

        if current == goal:
            return path

        if current in closed_set:
            continue
        closed_set.add(current)

        # Explore neighbors (4-directional: up, down, left, right)
        neighbors = [
            Vector2(current.x + 1, current.y),
            Vector2(current.x - 1, current.y),
            Vector2(current.x, current.y + 1),
            Vector2(current.x, current.y - 1),
        ]

        for neighbor in neighbors:
            # Skip if out of bounds or obstacle
            if neighbor in occupied_cells or neighbor in avoid_cells:
                continue

            cell_key = (neighbor.x, neighbor.y)
            if cell_key in grid and grid[cell_key].is_obstacle:
                continue

            # Calculate tentative g score
            tentative_g = g_score[current] + 1

            if neighbor not in g_score or tentative_g < g_score[neighbor]:
                g_score[neighbor] = tentative_g
                f_score = tentative_g + heuristic(neighbor, goal)
                new_path = path + [neighbor]
                heapq.heappush(open_set, (f_score, neighbor, new_path))

    return []  # No path found


# ── Message Dataclasses ──────────────────────────────────────────────────


@dataclass(kw_only=True)
class BaseMessage:
    """Base class for all messages."""
    message_type: MessageType
    sender_id: str
    timestamp: float = field(default_factory=time.time)
    content: dict = field(default_factory=dict)


@dataclass(kw_only=True)
class PositionUpdateMsg(BaseMessage):
    """Message containing robot position update."""
    robot_id: str
    position: Vector2
    destination: Vector2
    battery: float


@dataclass(kw_only=True)
class TaskBidMsg(BaseMessage):
    """Message for task bidding."""
    robot_id: str
    task_id: str
    bid_value: float
    distance_to_pickup: float
    estimated_energy_cost: float


@dataclass(kw_only=True)
class TaskClaimMsg(BaseMessage):
    """Message claiming a task."""
    robot_id: str
    task_id: str
    bid_exchange_id: str


@dataclass(kw_only=True)
class PathProposalMsg(BaseMessage):
    """Message proposing a path through a cell."""
    robot_id: str
    task_id: str
    proposed_path: List[Vector2]
    target_cell: Vector2
    reservation_tick: int


@dataclass(kw_only=True)
class CellReservationMsg(BaseMessage):
    """Message reserving a cell."""
    robot_id: str
    task_id: str
    cell: Vector2
    reservation_tick: int


@dataclass(kw_only=True)
class ConflictAlertMsg(BaseMessage):
    """Message alerting about a conflict."""
    robot_id: str
    conflicting_robot_id: str
    cell: Vector2
    message_type: MessageType


@dataclass(kw_only=True)
class PriorityNegotiationMsg(BaseMessage):
    """Message for priority negotiation."""
    robot_id: str
    competing_robot_id: str
    target_cell: Vector2
    robot_priority: float
    competing_priority: float


@dataclass(kw_only=True)
class DeadlockAlertMsg(BaseMessage):
    """Message alerting about a deadlock."""
    robot_id: str
    cycle_members: List[str]
    wait_for_graph: Dict[str, List[str]]


@dataclass(kw_only=True)
class RerouteRequestMsg(BaseMessage):
    """Message requesting a reroute."""
    robot_id: str
    task_id: str
    current_path: List[Vector2]
    reason: str


@dataclass(kw_only=True)
class BatteryWarningMsg(BaseMessage):
    """Message warning about low battery."""
    robot_id: str
    battery_level: float
    low_threshold: float = 20.0


# ── Robot Agent ───────────────────────────────────────────────────────────


@dataclass
class RobotAgent:
    """Independent robot agent with local decision-making."""

    robot_id: str
    position: Vector2
    destination: Vector2
    battery: float = 100.0
    battery_depletion_rate: float = 1.0  # per simulation tick
    battery_charge_rate: float = 2.0  # per simulation tick while charging
    status: RobotStatus = RobotStatus.IDLE
    current_task_id: Optional[str] = None
    current_route: List[Vector2] = field(default_factory=list)
    local_priority: float = 0.5
    waiting_duration: int = 0
    neighbor_information: Dict[str, Any] = field(default_factory=dict)
    communication_state: str = "online"
    last_position_update: float = field(default_factory=time.time)
    total_distance_traveled: float = 0.0
    deliveries_completed: int = 0
    waiting_time_total: float = 0.0

    def update_battery(self, tick_delta: float, is_charging: bool = False):
        """Update battery level."""
        if is_charging:
            self.battery = min(100.0, self.battery + self.battery_charge_rate * tick_delta)
        else:
            self.battery = max(0.0, self.battery - self.battery_depletion_rate * tick_delta)

    def calculate_bid(
        self,
        task_distance: float,
        task_workload: float,
        energy_cost: float,
        alpha: float = 1.0,
        beta: float = 1.0,
        gamma: float = 1.0,
    ) -> float:
        """Calculate bid for task allocation.

        Bid = α × Distance + β × Workload + γ × Energy Cost
        """
        return alpha * task_distance + beta * task_workload + gamma * energy_cost

    def can_reach_destination(self, grid: Dict, occupied_cells: Set[Vector2]) -> bool:
        """Check if robot can reach its destination."""
        path = astar_pathfind(grid, self.position, self.destination, occupied_cells)
        return len(path) > 1  # More than just the start position


# ── Warehouse Environment ────────────────────────────────────────────────


class WarehouseEnvironment:
    """2D warehouse grid environment."""

    def __init__(self, width: int = 30, height: int = 20):
        self.width = width
        self.height = height
        self.grid: Dict[Tuple[int, int], WarehouseCell] = {}
        self.obstacles: Set[Vector2] = set()
        self.charging_stations: List[Vector2] = []
        self.pickup_stations: List[Vector2] = []
        self.delivery_stations: List[Vector2] = []
        self._initialize_grid()

    def _initialize_grid(self):
        """Initialize the warehouse grid with default layout."""
        for y in range(self.height):
            for x in range(self.width):
                # Create a mix of cells - mostly aisles, some obstacles, shelves
                if x == 0 or x == self.width - 1 or y == 0 or y == self.height - 1:
                    cell_type = "obstacle"  # Walls
                elif x % 5 == 0 and y % 5 == 0:
                    cell_type = "intersection"  # Intersections
                elif x % 3 == 0 or y % 3 == 0:
                    cell_type = "aisle"  # Aisles
                else:
                    cell_type = "empty"  # Empty storage area

                self.grid[(x, y)] = WarehouseCell(x, y, cell_type)

                if cell_type == "obstacle":
                    self.obstacles.add(Vector2(x, y))
                elif cell_type == "charging":
                    self.charging_stations.append(Vector2(x, y))
                elif cell_type == "pickup":
                    self.pickup_stations.append(Vector2(x, y))
                elif cell_type == "delivery":
                    self.delivery_stations.append(Vector2(x, y))

    def is_valid_cell(self, pos: Vector2) -> bool:
        """Check if a position is within bounds and not an obstacle."""
        return (
            0 <= pos.x < self.width
            and 0 <= pos.y < self.height
            and pos not in self.obstacles
        )

    def get_cell(self, pos: Vector2) -> Optional[WarehouseCell]:
        """Get cell at position."""
        if self.is_valid_cell(pos):
            return self.grid[(pos.x, pos.y)]
        return None

    def get_random_pickup(self) -> Vector2:
        """Get random pickup station."""
        if self.pickup_stations:
            return random.choice(self.pickup_stations)
        return Vector2(random.randint(2, self.width - 3), random.randint(2, self.height - 3))

    def get_random_delivery(self) -> Vector2:
        """Get random delivery station."""
        if self.delivery_stations:
            return random.choice(self.delivery_stations)
        return Vector2(random.randint(2, self.width - 3), random.randint(2, self.height - 3))

    def get_random_charging(self) -> Vector2:
        """Get random charging station."""
        if self.charging_stations:
            return random.choice(self.charging_stations)
        return Vector2(random.randint(2, self.width - 3), random.randint(2, self.height - 3))


# ── Simulation Engine ─────────────────────────────────────────────────────


class SimulationEngine:
    """Main simulation engine managing robots, tasks, and coordination."""

    def __init__(self, warehouse_width: int = 30, warehouse_height: int = 20):
        self.warehouse = WarehouseEnvironment(warehouse_width, warehouse_height)
        self.robots: Dict[str, RobotAgent] = {}
        self.tasks: Dict[str, dict] = {}
        self.messages: deque = deque(maxlen=500)
        self.simulation_tick: int = 0
        self.simulation_running: bool = False
        self.simulation_paused: bool = True
        self.simulation_speed: float = 1.0
        self.latency: float = 0.0  # Artificial communication latency
        self.packet_loss: float = 0.0  # Packet loss percentage
        self.running_robots: Set[str] = set()
        self.metrics: Dict[str, Any] = {
            "tasks_completed": 0,
            "tasks_started": 0,
            "collisions_avoided": 0,
            "deadlocks_detected": 0,
            "deadlocks_recovered": 0,
            "total_distance_traveled": 0.0,
            "messages_sent": 0,
            "start_time": time.time(),
        }
        self.wait_for_graph: Dict[str, Set[str]] = defaultdict(set)
        self.cell_reservations: Dict[Vector2, Set[str]] = defaultdict(set)

    # ── Simulation Control ──────────────────────────────────────────

    def start(self):
        """Start the simulation."""
        self.simulation_running = True
        self.simulation_paused = False
        self.simulation_tick = 0

    def pause(self):
        """Pause the simulation."""
        self.simulation_paused = True

    def resume(self):
        """Resume the simulation."""
        self.simulation_paused = False

    def stop(self):
        """Stop the simulation."""
        self.simulation_running = False
        self.simulation_paused = True
        self.robots.clear()
        self.tasks.clear()
        self.messages.clear()
        self.simulation_tick = 0
        self.wait_for_graph.clear()
        self.cell_reservations.clear()
        self.metrics = {
            "tasks_completed": 0,
            "tasks_started": 0,
            "collisions_avoided": 0,
            "deadlocks_detected": 0,
            "deadlocks_recovered": 0,
            "total_distance_traveled": 0.0,
            "messages_sent": 0,
            "start_time": time.time(),
        }

    def reset(self):
        """Reset simulation to initial state."""
        self.stop()
        # Reinitialize with same warehouse layout
        self.warehouse = WarehouseEnvironment(
            self.warehouse.width, self.warehouse.height
        )
        # Reset metrics
        for key in self.metrics:
            if key != "start_time":
                self.metrics[key] = 0
        self.metrics["start_time"] = time.time()

    # ── Robot Management ──────────────────────────────────────────────

    def add_robot(self, robot_id: Optional[str] = None) -> RobotAgent:
        """Add a robot to the simulation."""
        if robot_id is None:
            robot_id = f"robot_{len(self.robots) + 1:03d}"

        if robot_id in self.robots:
            return self.robots[robot_id]

        # Place robot at a random empty position
        empty_cells = [
            Vector2(x, y)
            for x in range(self.warehouse.width)
            for y in range(self.warehouse.height)
            if self.warehouse.is_valid_cell(Vector2(x, y))
            and Vector2(x, y) not in self.obstacles
        ]

        start_pos = random.choice(empty_cells) if empty_cells else Vector2(1, 1)

        robot = RobotAgent(robot_id=robot_id, position=start_pos)
        self.robots[robot_id] = robot
        self.running_robots.add(robot_id)
        return robot

    def remove_robot(self, robot_id: str):
        """Remove a robot from the simulation."""
        if robot_id in self.robots:
            del self.robots[robot_id]
            self.running_robots.discard(robot_id)

    def reset_robots(self):
        """Remove and re-add all robots."""
        self.robots.clear()
        self.running_robots.clear()
        for _ in range(5):  # Default to 5 robots
            self.add_robot()

    # ── Task Management ───────────────────────────────────────────────

    def create_task_manual(
        self,
        pickup: Optional[Vector2] = None,
        delivery: Optional[Vector2] = None,
        priority: int = 1,
    ) -> dict:
        """Create a task manually."""
        if pickup is None:
            pickup = self.warehouse.get_random_pickup()
        if delivery is None:
            delivery = self.warehouse.get_random_delivery()

        task_id = f"task_{len(self.tasks) + 1:04d}"

        task = {
            "task_id": task_id,
            "pickup_location": pickup,
            "delivery_location": delivery,
            "priority": priority,
            "estimated_distance": abs(pickup.x - delivery.x) + abs(pickup.y - delivery.y),
            "assigned_robot": None,
            "status": TaskStatus.PENDING.value,
            "creation_time": time.time(),
            "robot_id": None,
        }

        self.tasks[task_id] = task
        self.metrics["tasks_started"] += 1
        return task

    def generate_random_tasks(self, count: int = 5) -> List[dict]:
        """Generate random tasks."""
        tasks = []
        for _ in range(count):
            task = self.create_task_manual()
            tasks.append(task)
        return tasks

    def assign_tasks_auto(self) -> List[dict]:
        """Assign tasks using decentralized auction-based mechanism."""
        assigned = []

        # Filter pending tasks
        pending_tasks = [
            t for t in self.tasks.values() if t["status"] == TaskStatus.PENDING.value
        ]

        # Filter available robots (idle or with tasks in progress)
        available_robots = [
            r for r in self.robots.values()
            if r.status in [RobotStatus.IDLE, RobotStatus.WAITING]
            and r.battery > 20.0  # Minimum battery for task execution
        ]

        # Sort robots by battery level (prefer robots with more battery)
        available_robots.sort(key=lambda r: r.battery, reverse=True)

        for task in pending_tasks:
            best_robot = None
            best_bid = float("inf")

            # Each robot calculates a bid
            for robot in available_robots:
                # Calculate distance from robot to pickup
                distance = (
                    abs(robot.position.x - task["pickup_location"].x)
                    + abs(robot.position.y - task["pickup_location"].y)
                )

                # Energy cost estimation (simplified)
                energy_cost = distance * 0.5 + (100.0 - robot.battery) * 0.1

                # Calculate bid
                bid = robot.calculate_bid(
                    task_distance=distance,
                    task_workload=len([t for t in self.tasks.values() if t["assigned_robot"] == robot.robot_id]),
                    energy_cost=energy_cost,
                    alpha=1.0,
                    beta=0.5,
                    gamma=0.5,
                )

                # Check if robot can reach the pickup
                occupied_cells = {
                    r.position for r in self.robots.values()
                }
                if robot.can_reach_destination(self.warehouse.grid, occupied_cells):
                    if bid < best_bid:
                        best_bid = bid
                        best_robot = robot

            if best_robot is not None:
                # Assign task to best robot
                task["assigned_robot"] = best_robot.robot_id
                task["status"] = TaskStatus.ASSIGNED.value
                best_robot.current_task_id = task["task_id"]
                best_robot.status = RobotStatus.MOVING_TO_PICKUP
                best_robot.destination = task["pickup_location"]

                # Calculate route to pickup
                occupied_cells = {
                    r.position for r in self.robots.values() if r.robot_id != best_robot.robot_id
                }
                path = astar_pathfind(
                    self.warehouse.grid,
                    Vector2(best_robot.position.x, best_robot.position.y),
                    task["pickup_location"],
                    occupied_cells,
                )
                best_robot.current_route = path

                assigned.append(task)

        return assigned

    # ── Communication System ────────────────────────────────────────────

    def broadcast_message(self, message: BaseMessage):
        """Broadcast a message to all robots (with latency/packet loss simulation)."""
        # Simulate packet loss
        if random.random() < self.packet_loss:
            return  # Message lost

        # Apply latency (message delivered at next tick after delay)
        message.timestamp = self.simulation_tick - self.latency
        self.messages.append(message)
        self.metrics["messages_sent"] += 1

    def send_to_neighbors(self, message: BaseMessage, robot_id: str, radius: int = 5):
        """Send message to neighboring robots within radius."""
        # In a real decentralized system, robots would share positions locally
        # Here we broadcast and each robot filters by proximity
        self.broadcast_message(message)

    def process_messages(self):
        """Process incoming messages for all robots."""
        # This would be called each simulation tick
        # Robots use local information from messages to make decisions
        pass

    # ── Collision Avoidoid and Conflict Resolution ──────────────────────

    def check_cell_conflict(
        self, robot1: RobotAgent, robot2: RobotAgent, target_cell: Vector2
    ) -> Optional[str]:
        """Check if two robots conflict for a cell. Returns the robot that should yield or None."""
        # Simple rule: robot with lower priority yields
        # In practice, this would involve negotiation
        if robot1.local_priority > robot2.local_priority:
            return robot2.robot_id  # robot2 yields
        elif robot2.local_priority > robot1.local_priority:
            return robot1.robot_id  # robot1 yields
        else:
        # Tie-breaking: robot closer to destination yields
            dist1 = abs(robot1.position.x - robot1.destination.x) + abs(
                robot1.position.y - robot1.destination.y
            )
            dist2 = abs(robot2.position.x - robot2.destination.x) + abs(
                robot2.position.y - robot2.destination.y
            )
            if dist1 > dist2:
                return robot1.robot_id
            elif dist2 > dist1:
                return robot2.robot_id
        return None

    def handle_head_on_conflict(
        self, robot1: RobotAgent, robot2: RobotAgent
    ) -> Tuple[RobotAgent, RobotAgent]:
        """Handle head-on movement conflict between two robots."""
        # Determine which robot goes based on priority
        if robot1.local_priority >= robot2.local_priority:
            # robot1 proceeds, robot2 waits
            robot1.status = RobotStatus.MOVING
            robot2.status = RobotStatus.WAITING
            robot2.waiting_duration += 1
            return robot1, robot2
        else:
            # robot2 proceeds, robot1 waits
            robot2.status = RobotStatus.MOVING
            robot1.status = RobotStatus.WAITING
            robot1.waiting_duration += 1
            return robot2, robot1

    # ── Deadlock Detection ─────────────────────────────────────────────

    def detect_deadlock(self) -> Optional[List[str]]:
        """Detect deadlock using wait-for graph.

        Returns list of robot IDs in the cycle, or None if no deadlock.
        """
        # Build wait-for graph: robot A waits for robot B if A is blocked by B
        wait_for = defaultdict(set)

        for robot_id, robot in self.robots.items():
            # Check if robot is blocked by another robot's position
            for other_id, other in self.robots.items():
                if robot_id == other_id:
                    continue
                # Check if robots are in the same cell
                if robot.position == other.position:
                    # robot_id is waiting for other to move
                    wait_for[robot_id].add(other_id)

        # Check for cycles using DFS
        visited = set()
        rec_stack = set()

        def dfs(node: str) -> Optional[List[str]]:
            visited.add(node)
            rec_stack.add(node)

            for neighbor in wait_for.get(node, set()):
                if neighbor not in visited:
                    cycle = dfs(neighbor)
                    if cycle is not None:
                        return cycle
                elif neighbor in rec_stack:
                    # Found a cycle! Build the cycle list
                    cycle_start = neighbor
                    cycle = [cycle_start]
                    # Walk back through the recursion stack
                    # (simplified: just return what we found)
                    return cycle + [node]

            rec_stack.remove(node)
            return None

        # Run DFS from each robot
        for robot_id in self.robots:
            if robot_id not in visited:
                cycle = dfs(robot_id)
                if cycle is not None and len(cycle) > 1:
                    # Filter to only robot IDs that are in self.robots
                    valid_cycle = [r for r in cycle if r in self.robots]
                    if len(valid_cycle) > 1:
                        return valid_cycle

        return None

    def recover_from_deadlock(self, cycle_robots: List[str]):
        """Recover from a detected deadlock.

        1. Generate deadlock alert
        2. Identify affected robots
        3. Select a robot for recovery (the one waiting longest)
        4. Calculate alternative route
        5. Negotiate movement priority
        6. Release blocked reservations
        7. Resume simulation
        """
        # 1. Generate deadlock alert
        alert = DeadlockAlertMsg(
            message_type=MessageType.DEADLOCK_ALERT,
            sender_id="system",
            content={
                "cycle_robots": [r.robot_id for r in cycle_robots],
                "tick": self.simulation_tick,
            },
        )
        self.broadcast_message(alert)

        # 2. Identify affected robots (already have cycle_robots)
        affected = cycle_robots

        # 3. Select robot for recovery - the one with longest waiting time
        recovery_robot = max(affected, key=lambda r: self.robots[r].waiting_duration)

        # 4. Calculate alternative route for the recovery robot
        recovery = self.robots[recovery_robot.robot_id]
        # Reset its position/destination to find new path
        # In a real implementation, we'd find an alternative path avoiding other robots

        # 5. Negotiate movement priority - lower the recovering robot's priority
        # so others can proceed, then gradually restore it
        for robot_id in affected:
            if robot_id != recovery_robot.robot_id:
                self.robots[robot_id].local_priority *= 0.8  # Reduce priority

        # Temporarily increase recovery robot's priority to get it moving
        recovery.local_priority = min(1.0, recovery.local_priority + 0.2)

        # 6. Release blocked movement reservations
        self.cell_reservations.clear()  # Clear all reservations

        # 7. Mark deadlock as recovered
        self.metrics["deadlocks_recovered"] += 1
        self.metrics["deadlocks_detected"] += 1  # Count detection too

        return recovery

    # ── Coordination State ─────────────────────────────────────────────

    def get_coordination_state(self) -> Dict[str, Any]:
        """Get current coordination state for live monitoring."""
        robots_state = {}
        for robot_id, robot in self.robots.items():
            robots_state[robot_id] = {
                "position": {"x": robot.position.x, "y": robot.position.y},
                "destination": {"x": robot.destination.x, "y": robot.destination.y},
                "status": robot.status.value,
                "battery": robot.battery,
                "current_task_id": robot.current_task_id,
                "waiting_duration": robot.waiting_duration,
            }

        tasks_state = {}
        for task_id, task in self.tasks.items():
            tasks_state[task_id] = {
                "status": task["status"],
                "assigned_robot": task.get("assigned_robot"),
                "priority": task.get("priority"),
            }

        return {
            "simulation_tick": self.simulation_tick,
            "simulation_running": self.simulation_running,
            "simulation_paused": self.simulation_paused,
            "robots": robots_state,
            "tasks": tasks_state,
            "message_count": len(self.messages),
            "deadlocks_detected": self.metrics["deadlocks_detected"],
            "collisions_avoided": self.metrics["collisions_avoided"],
            "wait_for_graph": {
                k: list(v) for k, v in self.wait_for_graph.items()
            },
        }

    # ── Battery Management ─────────────────────────────────────────────

    def update_batteries(self, tick_delta: float):
        """Update battery levels for all robots."""
        for robot in self.robots.values():
            is_charging = (
                robot.status == RobotStatus.CHARGING
                and robot.position
                in [self.warehouse.get_random_charging() for _ in range(1)]
            )
            robot.update_battery(tick_delta, is_charging)

            # Check for low battery warning
            if robot.battery < 20.0 and robot.status != RobotStatus.CHARGING:
                warning = BatteryWarningMsg(
                    message_type=MessageType.BATTERY_WARNING,
                    sender_id=robot.robot_id,
                    battery_level=robot.battery,
                )
                self.broadcast_message(warning)

                # Robot should seek charging station
                if robot.battery < 10.0:
                    robot.status = RobotStatus.CHARGING
                    robot.destination = self.warehouse.get_random_charging()
                    occupied_cells = {
                        r.position for r in self.robots.values() if r.robot_id != robot.robot_id
                    }
                    path = astar_pathfind(
                        self.warehouse.grid,
                        Vector2(robot.position.x, robot.position.y),
                        robot.destination,
                        occupied_cells,
                    )
                    robot.current_route = path

    # ── Metrics Collection ─────────────────────────────────────────────

    def get_metrics(self) -> Dict[str, Any]:
        """Get current simulation metrics."""
        elapsed = time.time() - self.metrics["start_time"]
        total_robots = len(self.robots)
        active_robots = len(
            [r for r in self.robots.values() if r.status == RobotStatus.MOVING]
        )
        idle_robots = len(
            [r for r in self.robots.values() if r.status == RobotStatus.IDLE]
        )
        charging_robots = len(
            [r for r in self.robots.values() if r.status == RobotStatus.CHARGING]
        )

        completed_tasks = len(
            [t for t in self.tasks.values() if t["status"] == TaskStatus.COMPLETED.value]
        )

        return {
            "total_robots": total_robots,
            "active_robots": active_robots,
            "idle_robots": idle_robots,
            "charging_robots": charging_robots,
            "total_tasks": len(self.tasks),
            "completed_tasks": completed_tasks,
            "pending_tasks": len(
                [t for t in self.tasks.values() if t["status"] == TaskStatus.PENDING.value]
            ),
            "elapsed_time": round(elapsed, 2),
            "battery_distribution": self._get_battery_distribution(),
            "metrics": self.metrics,
        }

    def _get_battery_distribution(self) -> Dict[str, int]:
        """Get battery level distribution."""
        distribution = {"0-20%": 0, "20-40%": 0, "40-60%": 0, "60-80%": 0, "80-100%": 0}
        for robot in self.robots.values():
            b = robot.battery
            if b <= 20:
                distribution["0-20%"] += 1
            elif b <= 40:
                distribution["20-40%"] += 1
            elif b <= 60:
                distribution["40-60%"] += 1
            elif b <= 80:
                distribution["60-80%"] += 1
            else:
                distribution["80-100%"] += 1
        return distribution

    # ── Status ────────────────────────────────────────────────────────

    def get_status(self) -> Dict[str, Any]:
        """Get overall system status."""
        return {
            "simulation_running": self.simulation_running,
            "simulation_paused": self.simulation_paused,
            "simulation_tick": self.simulation_tick,
            "num_robots": len(self.robots),
            "num_tasks": len(self.tasks),
            "latency": self.latency,
            "packet_loss": self.packet_loss,
        }

    # ── Warehouse Reset ────────────────────────────────────────────────

    def reset_warehouse(self):
        """Reset warehouse layout (reinitialize grid)."""
        self.warehouse = WarehouseEnvironment(
            self.warehouse.width, self.warehouse.height
        )

    # ── Experiment/Export ──────────────────────────────────────────────

    def export_metrics_csv(self) -> str:
        """Export metrics as CSV string."""
        lines = [
            "metric,value",
            f"tasks_completed,{self.metrics['tasks_completed']}",
            f"deadlocks_detected,{self.metrics['deadlocks_detected']}",
            f"deadlocks_recovered,{self.metrics['deadlocks_recovered']}",
            f"collisions_avoided,{self.metrics['collisions_avoided']}",
            f"total_distance,{self.metrics['total_distance_traveled']}",
            f"messages_sent,{self.metrics['messages_sent']}",
            f"simulation_ticks,{self.simulation_tick}",
        ]
        return "\n".join(lines)


# ── Global Simulation Instance ────────────────────────────────────────────

_simulation_instance: Optional[SimulationEngine] = None


def get_simulation() -> SimulationEngine:
    """Get or create the global simulation instance."""
    global _simulation_instance
    if _simulation_instance is None:
        _simulation_instance = SimulationEngine()
    return _simulation_instance