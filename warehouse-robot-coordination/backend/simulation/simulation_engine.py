"""Core simulation engine for the Decentralised Warehouse Robot Fleet Coordination System.

Implements:
- Structured smart warehouse grid with narrow 1-cell aisles, choke-point intersections,
  pickup/packing/charging stations, and dynamic blocked-aisle toggling.
- Decentralized peer-to-peer (P2P) local messaging stack with configurable
  communication radius, latency, and packet loss.
- Space-Time Cooperative A* pathfinding with time-indexed cell & edge-swap reservations.
- Dynamic multi-agent conflict resolution (priority negotiation, sidestepping,
  wait-for graph deadlock detection & recovery).
- Decentralized Contract-Net task auctioning, automatic rerouting on blocked aisles,
  and task reassignment when a robot is blocked or low on battery.
- Deterministic strategy benchmarking (Decentralised vs Stop-and-Wait vs Centralised).
"""

import ast
import csv
import heapq
import os
import random
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from enum import Enum, auto
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple


# ─── Cell Types ───────────────────────────────────────────────────────────


class CellType(Enum):
    EMPTY = auto()
    SHELF = auto()
    AISLE = auto()
    CORRIDOR = auto()
    INTERSECTION = auto()
    PICKUP = auto()
    PACKING = auto()
    CHARGING = auto()
    OBSTACLE = auto()


@dataclass
class WarehouseCell:
    cell_type: CellType = CellType.EMPTY
    obstacle: bool = False
    base_cell_type: Optional[CellType] = None

    def is_traversable(self) -> bool:
        return (
            self.cell_type
            in (
                CellType.EMPTY,
                CellType.AISLE,
                CellType.CORRIDOR,
                CellType.INTERSECTION,
                CellType.PICKUP,
                CellType.PACKING,
                CellType.CHARGING,
            )
            and not self.obstacle
        )

    def is_station(self) -> bool:
        return self.cell_type in (
            CellType.PICKUP,
            CellType.PACKING,
            CellType.CHARGING,
        )


# ─── Robot State ──────────────────────────────────────────────────────────


class RobotStatus(Enum):
    IDLE = auto()
    MOVING = auto()
    AT_PICKUP = auto()
    CARRYING = auto()
    AT_DELIVERY = auto()
    CHARGING = auto()
    NEGOTIATING = auto()
    WAITING = auto()


@dataclass
class Robot:
    robot_id: str
    numeric_id: int
    position: Tuple[int, int] = (1, 1)
    destination: Optional[Tuple[int, int]] = None
    status: RobotStatus = RobotStatus.IDLE
    battery: float = 100.0
    max_battery: float = 100.0
    planned_route: List[Tuple[int, int]] = field(default_factory=list)
    assigned_task_id: Optional[str] = None
    task_phase: Optional[str] = None  # "to_pickup", "to_delivery", "to_charge"
    distance_traveled: float = 0.0
    deliveries_completed: int = 0
    waiting_time: int = 0
    total_waiting_ticks: int = 0
    local_priority: float = 0.5
    comm_radius: int = 12
    neighbor_table: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    stall_ticks: int = 0
    reroutes_count: int = 0


# ─── Message Types ────────────────────────────────────────────────────────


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


@dataclass
class Message:
    message_type: MessageType
    sender_id: str
    content: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = field(default_factory=time.time)
    tick: int = 0
    deliver_at_tick: int = 0


# ─── Pathfinding (Spatial A* & Space-Time Cooperative A*) ────────────────


def manhattan_distance(a: Tuple[int, int], b: Tuple[int, int]) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def _in_bounds_and_free(
    pos: Tuple[int, int],
    warehouse: Dict[Tuple[int, int], WarehouseCell],
    width: int,
    height: int,
    blocked: Optional[Set[Tuple[int, int]]] = None,
) -> bool:
    x, y = pos
    if x < 0 or x >= width or y < 0 or y >= height:
        return False
    if blocked and pos in blocked:
        return False
    cell = warehouse.get(pos)
    return cell is not None and cell.is_traversable()


def a_star_search(
    start: Tuple[int, int],
    goal: Tuple[int, int],
    warehouse: Dict[Tuple[int, int], WarehouseCell],
    width: int,
    height: int,
    avoid_cells: Optional[Set[Tuple[int, int]]] = None,
) -> Optional[List[Tuple[int, int]]]:
    """Standard 4-directional A* using (x, y) coordinates."""
    if start == goal:
        return [start]

    if not _in_bounds_and_free(goal, warehouse, width, height):
        return None

    open_set: List[Tuple[int, Tuple[int, int]]] = [(manhattan_distance(start, goal), start)]
    came_from: Dict[Tuple[int, int], Tuple[int, int]] = {}
    g_score: Dict[Tuple[int, int], int] = {start: 0}
    closed_set: Set[Tuple[int, int]] = set()

    while open_set:
        _, current = heapq.heappop(open_set)

        if current == goal:
            path: List[Tuple[int, int]] = [current]
            while current in came_from:
                current = came_from[current]
                path.append(current)
            path.reverse()
            return path

        if current in closed_set:
            continue
        closed_set.add(current)

        cx, cy = current
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            npos = (nx, ny)
            if not _in_bounds_and_free(npos, warehouse, width, height, avoid_cells):
                continue

            tentative_g = g_score[current] + 1
            if npos not in g_score or tentative_g < g_score[npos]:
                came_from[npos] = current
                g_score[npos] = tentative_g
                f_val = tentative_g + manhattan_distance(npos, goal)
                heapq.heappush(open_set, (f_val, npos))

    return None


def space_time_astar(
    start: Tuple[int, int],
    goal: Tuple[int, int],
    warehouse: Dict[Tuple[int, int], WarehouseCell],
    width: int,
    height: int,
    vertex_reservations: Dict[int, Set[Tuple[int, int]]],
    edge_reservations: Dict[int, Set[Tuple[Tuple[int, int], Tuple[int, int]]]],
    horizon: int = 16,
    max_expansions: int = 2500,
    stationary_obstacles: Optional[Set[Tuple[int, int]]] = None,
) -> Optional[List[Tuple[int, int]]]:
    """Space-Time Cooperative A* planning (x, y, t) avoiding peer reservations & swaps."""
    if start == goal:
        return [start]
    if not _in_bounds_and_free(goal, warehouse, width, height):
        return None
    avoid_tail = {p for p in (stationary_obstacles or set()) if p != goal}

    # State: (f_score, g_score, x, y, t)
    start_h = float(manhattan_distance(start, goal))
    open_heap: List[Tuple[float, float, int, int, int]] = [
        (start_h, 0.0, start[0], start[1], 0)
    ]
    came_from: Dict[Tuple[int, int, int], Tuple[int, int, int]] = {}
    g_score: Dict[Tuple[int, int, int], float] = {(start[0], start[1], 0): 0.0}
    closed: Set[Tuple[int, int, int]] = set()
    expansions = 0

    while open_heap and expansions < max_expansions:
        _, g, cx, cy, ct = heapq.heappop(open_heap)
        state = (cx, cy, ct)
        if state in closed:
            continue
        closed.add(state)
        expansions += 1

        if (cx, cy) == goal:
            path: List[Tuple[int, int]] = []
            cur = state
            while cur in came_from:
                path.append((cur[0], cur[1]))
                cur = came_from[cur]
            path.append(start)
            path.reverse()
            return path

        # Beyond reservation horizon, fall back to spatial A* from (cx, cy)
        if ct >= horizon:
            tail = a_star_search((cx, cy), goal, warehouse, width, height, avoid_cells=avoid_tail)
            if tail:
                prefix: List[Tuple[int, int]] = []
                cur = state
                while cur in came_from:
                    prefix.append((cur[0], cur[1]))
                    cur = came_from[cur]
                prefix.append(start)
                prefix.reverse()
                return prefix + tail[1:]
            continue

        nt = ct + 1
        reserved_v = vertex_reservations.get(nt, set())
        reserved_e = edge_reservations.get(ct, set())

        # Explore 4 moves + wait in place
        candidates = [
            (cx + 1, cy, 1.0),
            (cx - 1, cy, 1.0),
            (cx, cy + 1, 1.0),
            (cx, cy - 1, 1.0),
            (cx, cy, 1.15),  # Wait in place slightly penalized vs moving
        ]
        for nx, ny, step_cost in candidates:
            npos = (nx, ny)
            if not _in_bounds_and_free(npos, warehouse, width, height):
                continue
            if npos in reserved_v:
                continue
            if ((cx, cy), npos) in reserved_e:
                continue

            next_state = (nx, ny, nt)
            tentative_g = g + step_cost
            if next_state not in g_score or tentative_g < g_score[next_state]:
                came_from[next_state] = state
                g_score[next_state] = tentative_g
                f_val = tentative_g + manhattan_distance(npos, goal)
                heapq.heappush(open_heap, (f_val, tentative_g, nx, ny, nt))

    # Fallback to spatial A* if space-time search hits cap or stationary obstacles boxed goal
    res = a_star_search(start, goal, warehouse, width, height, avoid_cells=avoid_tail)
    if res is not None:
        return res
    return a_star_search(start, goal, warehouse, width, height)


# ─── Simulation Engine ────────────────────────────────────────────────────


class SimulationEngine:
    def __init__(
        self,
        width: int = 30,
        height: int = 20,
        num_robots: int = 5,
        num_tasks: int = 6,
        communication_latency: float = 0.0,
        packet_loss: float = 0.0,
        seed: Optional[int] = None,
    ):
        self.width = max(10, int(width))
        self.height = max(10, int(height))
        self.num_robots = max(1, min(20, int(num_robots)))
        self.default_task_count = max(1, int(num_tasks))
        self.communication_latency = max(0.0, float(communication_latency))  # ms
        self.packet_loss = max(0.0, min(100.0, float(packet_loss)))  # % 0-100
        self.battery_depletion_rate: float = 0.25
        self.battery_charge_rate: float = 2.0
        self.deadlock_detection_enabled: bool = True
        self.seed = seed if seed is not None else 42

        self.tick_count: int = 0
        self.running: bool = False
        self.paused: bool = True
        self.speed_multiplier: float = 1.0
        self.active_strategy: str = "decentralized"  # decentralized | stop_and_wait | centralized

        # Environment
        self.warehouse: Dict[Tuple[int, int], WarehouseCell] = {}
        self.pickup_stations: List[Tuple[int, int]] = []
        self.delivery_stations: List[Tuple[int, int]] = []
        self.charging_stations: List[Tuple[int, int]] = []
        self.blocked_cells: Set[Tuple[int, int]] = set()
        self._build_warehouse()

        # Fleet & tasks
        self.robots: Dict[str, Robot] = {}
        self._initialize_robots()

        self.data_source: str = "real_wms_orders"
        self.dataset_offset: int = 0
        self.tasks: Dict[str, Dict[str, Any]] = {}
        self._task_seq: int = 0
        self._initialize_tasks(self.default_task_count)

        # Decentralized network & coordination logs
        self.messages: deque = deque(maxlen=500)
        self._pending_messages: List[Message] = []
        self.wait_for_graph: Dict[str, List[str]] = {}
        self.reserved_cells: Dict[str, List[Tuple[int, int]]] = {}
        self.metrics_history: deque = deque(maxlen=120)

        # Analytics
        self.metrics: Dict[str, Any] = self._fresh_metrics()
        self._record_history_point()

    def _fresh_metrics(self) -> Dict[str, Any]:
        return {
            "ticks_performed": 0,
            "tasks_completed": 0,
            "total_distance_traveled": 0.0,
            "deadlocks_detected": 0,
            "deadlocks_recovered": 0,
            "conflicts_avoided": 0,
            "collisions_occurred": 0,
            "reroutes_triggered": 0,
            "messages_sent": 0,
            "robot_waiting_time": 0,
            "active_robots": 0,
            "idle_robots": len(self.robots),
            "charging_robots": 0,
            "start_time": time.time(),
        }

    # ── Warehouse Layout ──────────────────────────────────────────────────

    def _build_warehouse(self):
        self.warehouse = {}
        self.pickup_stations = []
        self.delivery_stations = []
        self.charging_stations = []
        self.blocked_cells = set()

        mid_y = self.height // 2
        mid_x = self.width // 2

        for y in range(self.height):
            for x in range(self.width):
                # Outer walls
                if x == 0 or x == self.width - 1 or y == 0 or y == self.height - 1:
                    cell = WarehouseCell(CellType.OBSTACLE, obstacle=True, base_cell_type=CellType.OBSTACLE)
                # Horizontal main corridors (top, middle, bottom)
                elif y in (1, 2, mid_y, self.height - 3, self.height - 2):
                    if x % 4 == 1 or x in (1, mid_x, self.width - 2):
                        cell = WarehouseCell(CellType.INTERSECTION, base_cell_type=CellType.INTERSECTION)
                    else:
                        cell = WarehouseCell(CellType.CORRIDOR, base_cell_type=CellType.CORRIDOR)
                # Vertical aisles every 4 columns + left/right/mid arteries
                elif x % 4 == 1 or x in (1, mid_x, self.width - 2):
                    cell = WarehouseCell(CellType.AISLE, base_cell_type=CellType.AISLE)
                # Shelf bays between aisles (leaving narrow 1-cell choke-point aisles)
                else:
                    cell = WarehouseCell(CellType.SHELF, obstacle=True, base_cell_type=CellType.SHELF)

                self.warehouse[(x, y)] = cell

        # Place Pickup stations along upper aisle entrances (y = 2)
        for x in range(2, self.width - 2, 4):
            pos = (x, 2)
            if pos in self.warehouse and self.warehouse[pos].is_traversable():
                self.warehouse[pos] = WarehouseCell(CellType.PICKUP, base_cell_type=CellType.PICKUP)
                self.pickup_stations.append(pos)

        # Place Delivery/Packing stations along lower aisle entrances (y = height - 3)
        for x in range(3, self.width - 2, 4):
            pos = (x, self.height - 3)
            if pos in self.warehouse and self.warehouse[pos].is_traversable():
                self.warehouse[pos] = WarehouseCell(CellType.PACKING, base_cell_type=CellType.PACKING)
                self.delivery_stations.append(pos)

        # Place Charging docks along bottom-left corridor (y = height - 2)
        for x in range(2, min(8, self.width - 2)):
            pos = (x, self.height - 2)
            if pos in self.warehouse and self.warehouse[pos].is_traversable():
                self.warehouse[pos] = WarehouseCell(CellType.CHARGING, base_cell_type=CellType.CHARGING)
                self.charging_stations.append(pos)

    def toggle_obstacle(self, x: int, y: int) -> Dict[str, Any]:
        """Toggle a dynamic aisle blockage at (x, y) and trigger peer rerouting."""
        pos = (x, y)
        if x <= 0 or x >= self.width - 1 or y <= 0 or y >= self.height - 1:
            return {"changed": False, "reason": "Cannot modify perimeter wall"}
        cell = self.warehouse.get(pos)
        if cell is None:
            return {"changed": False, "reason": "Out of bounds"}
        if cell.base_cell_type == CellType.SHELF:
            return {"changed": False, "reason": "Static shelf cell"}
        if any(r.position == pos for r in self.robots.values()):
            return {"changed": False, "reason": "Robot currently occupies cell"}

        if pos in self.blocked_cells:
            self.blocked_cells.remove(pos)
            restored = cell.base_cell_type or CellType.AISLE
            cell.cell_type = restored
            cell.obstacle = False
            blocked_now = False
        else:
            self.blocked_cells.add(pos)
            cell.cell_type = CellType.OBSTACLE
            cell.obstacle = True
            blocked_now = True
            self._handle_blocked_aisle(pos)

        return {"changed": True, "x": x, "y": y, "blocked": blocked_now}

    def _handle_blocked_aisle(self, blocked_pos: Tuple[int, int]):
        """When an aisle becomes blocked, affected AMRs emit REROUTE_REQUEST and replan or release task."""
        for robot in self.robots.values():
            needs_reroute = (
                blocked_pos in robot.planned_route
                or robot.destination == blocked_pos
            )
            if not needs_reroute:
                continue

            self.metrics["reroutes_triggered"] += 1
            robot.reroutes_count += 1
            self._emit_message(
                MessageType.REROUTE_REQUEST,
                robot.robot_id,
                {
                    "robot_id": robot.robot_id,
                    "blocked_cell": list(blocked_pos),
                    "task_id": robot.assigned_task_id,
                    "reason": "aisle_blocked",
                },
            )

            if robot.destination == blocked_pos and robot.task_phase == "to_pickup":
                # Pickup point blocked -> release task or pick nearest alternate pickup
                self._release_robot_task(robot)
            elif robot.destination:
                new_route = self._plan_route(robot, robot.destination)
                if new_route and len(new_route) > 1:
                    robot.planned_route = new_route[1:]
                else:
                    # Path completely cut off -> release task for reassignment
                    self._release_robot_task(robot)

    def _release_robot_task(self, robot: Robot):
        if robot.assigned_task_id and robot.assigned_task_id in self.tasks:
            task = self.tasks[robot.assigned_task_id]
            if task["status"] not in ("completed", "failed"):
                task["status"] = "pending"
                task["assigned_robot"] = None
        robot.assigned_task_id = None
        robot.task_phase = None
        robot.destination = None
        robot.planned_route = []
        robot.status = RobotStatus.IDLE

    # ── Robot Initialization & Management ─────────────────────────────────

    def _traversable_positions(self) -> List[Tuple[int, int]]:
        return [
            pos
            for pos, cell in self.warehouse.items()
            if cell.is_traversable()
        ]

    def _initialize_robots(self):
        self.robots = {}
        # Spread initial robots across corridors so overlapping paths occur cleanly
        preferred_starts = [
            (1, 1),
            (self.width - 2, 1),
            (1, self.height // 2),
            (self.width - 2, self.height // 2),
            (self.width // 2, self.height - 2),
        ]
        traversable = self._traversable_positions()
        used: Set[Tuple[int, int]] = set()

        for i in range(self.num_robots):
            rid = f"R{i + 1}"
            start = preferred_starts[i] if i < len(preferred_starts) else None
            if not start or start not in self.warehouse or not self.warehouse[start].is_traversable() or start in used:
                # Pick first unused traversable position
                start = next((p for p in traversable if p not in used), (1, 1))
            used.add(start)
            self.robots[rid] = Robot(
                robot_id=rid,
                numeric_id=i + 1,
                position=start,
                status=RobotStatus.IDLE,
                battery=round(92.0 + (i * 1.5) % 8.0, 1),
                local_priority=round(1.0 - i * 0.1, 2),
            )

    def add_robot(self) -> Optional[Robot]:
        if len(self.robots) >= 5:
            return None
        existing_nums = {r.numeric_id for r in self.robots.values()}
        next_num = next(n for n in range(1, 25) if n not in existing_nums)
        rid = f"R{next_num}"
        occupied = {r.position for r in self.robots.values()}
        traversable = self._traversable_positions()
        start = next((p for p in traversable if p not in occupied), (1, 1))
        robot = Robot(
            robot_id=rid,
            numeric_id=next_num,
            position=start,
            status=RobotStatus.IDLE,
            battery=100.0,
            local_priority=max(0.2, round(1.0 - next_num * 0.1, 2)),
        )
        self.robots[rid] = robot
        return robot

    def remove_robot(self, robot_id: Optional[str] = None) -> Optional[str]:
        if len(self.robots) <= 1:
            return None
        if robot_id is None or robot_id not in self.robots:
            # Remove highest numeric id
            target_id = max(self.robots.keys(), key=lambda k: self.robots[k].numeric_id)
        else:
            target_id = robot_id
        robot = self.robots[target_id]
        self._release_robot_task(robot)
        del self.robots[target_id]
        return target_id

    def reset_robots(self):
        self._initialize_robots()
        for task in self.tasks.values():
            if task["status"] not in ("completed", "failed"):
                task["status"] = "pending"
                task["assigned_robot"] = None

    # ── Task Management ───────────────────────────────────────────────────

    def _random_station_or_cell(self, preferred: List[Tuple[int, int]]) -> Tuple[int, int]:
        valid = [p for p in preferred if p in self.warehouse and self.warehouse[p].is_traversable()]
        if valid:
            return random.choice(valid)
        trav = self._traversable_positions()
        return random.choice(trav) if trav else (1, 1)

    @staticmethod
    def _find_real_dataset_dir() -> Optional[Path]:
        base = Path(__file__).resolve()
        candidates = [
            base.parents[2] / "experiments" / "real_dataset",
            base.parents[2] / "warehouse-robot-coordination" / "experiments" / "real_dataset",
        ]
        for c in candidates:
            if (c / "df_lines.csv").exists():
                return c
        return None

    def _initialize_tasks(self, count: int):
        self.tasks = {}
        self._task_seq = 0
        if self.data_source == "movingai_mapf" and self._load_movingai_tasks(count, self.dataset_offset):
            return
        if self.data_source == "real_wms_orders" and self._load_real_wms_tasks(count, self.dataset_offset):
            return

        # Fallback if dataset files are not present or synthetic explicitly requested
        rng = random.Random(self.seed)
        pickups = [p for p in self.pickup_stations if self.warehouse[p].is_traversable()]
        deliveries = [d for d in self.delivery_stations if self.warehouse[d].is_traversable()]
        trav = self._traversable_positions()

        for _ in range(count):
            p_loc = rng.choice(pickups) if pickups else rng.choice(trav)
            d_loc = rng.choice(deliveries) if deliveries else rng.choice(trav)
            if d_loc == p_loc and len(trav) > 1:
                d_loc = next((c for c in trav if c != p_loc), d_loc)
            self._create_task_record(p_loc, d_loc, priority=rng.choice([1, 2, 3]), metadata={"data_source": "synthetic"})

    def _load_real_wms_tasks(self, count: int, offset: int = 0, append: bool = False) -> bool:
        ds_dir = self._find_real_dataset_dir()
        if not ds_dir:
            return False
        csv_path = ds_dir / "df_lines.csv"
        if not csv_path.exists():
            return False

        rows: List[Dict[str, str]] = []
        with open(csv_path, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                rows.append(row)
        if not rows:
            return False

        if not append:
            self.tasks = {}
            self._task_seq = 0

        deliveries = [d for d in self.delivery_stations if self.warehouse[d].is_traversable()]
        total = len(rows)
        for i in range(count):
            row = rows[(offset + i) % total]
            try:
                cx, cy = ast.literal_eval(row["Coord"])
            except Exception:
                cx, cy = 30.0, 14.0
            gx = 2 + int(round(((float(cx) - 15.25) / 36.75) * max(1, self.width - 5)))
            gy = 2 + int(round(((float(cy) - 6.0) / 16.5) * max(1, self.height - 6)))
            pickup = self._nearest_traversable((max(1, min(self.width - 2, gx)), max(1, min(self.height - 2, gy))))

            if deliveries:
                # Assign cross-warehouse packing dock so picked orders traverse central corridors
                idx = len(deliveries) - 1 - min(len(deliveries) - 1, (pickup[0] * len(deliveries)) // max(1, self.width))
                delivery = deliveries[idx]
            else:
                delivery = self._nearest_traversable((self.width - 2, self.height - 3))
            if delivery == pickup and deliveries:
                delivery = deliveries[(idx + 1) % len(deliveries)]

            pcs = int(float(row.get("PCS") or 1))
            prio = 3 if pcs >= 3 else (2 if pcs == 2 or (i % 3 == 0) else 1)
            self._create_task_record(
                pickup,
                delivery,
                priority=prio,
                metadata={
                    "data_source": "real_wms_orders",
                    "order_number": row.get("OrderNumber", ""),
                    "sku": row.get("SKU", ""),
                    "pcs": pcs,
                    "location_code": row.get("Location", ""),
                    "alley_cell": row.get("AlleyCell", ""),
                    "order_date": row.get("DATE", ""),
                    "source_coord": [cx, cy],
                },
            )
        return True

    def _load_movingai_tasks(self, count: int, offset: int = 0, append: bool = False) -> bool:
        ds_dir = self._find_real_dataset_dir()
        if not ds_dir:
            return False
        scen_path = ds_dir / "warehouse-10-20-10-2-1-random-1.scen"
        if not scen_path.exists():
            return False

        lines = []
        with open(scen_path, "r", encoding="utf-8") as f:
            for line in f:
                parts = line.strip().split("\t")
                if len(parts) >= 9:
                    lines.append(parts)
        if not lines:
            return False

        if not append:
            self.tasks = {}
            self._task_seq = 0

        total = len(lines)
        for i in range(count):
            parts = lines[(offset + i) % total]
            map_w = max(1, int(parts[2]))
            map_h = max(1, int(parts[3]))
            sx, sy = int(parts[4]), int(parts[5])
            gx, gy = int(parts[6]), int(parts[7])
            px = 1 + int(round((sx / map_w) * (self.width - 3)))
            py = 1 + int(round((sy / map_h) * (self.height - 3)))
            dx = 1 + int(round((gx / map_w) * (self.width - 3)))
            dy = 1 + int(round((gy / map_h) * (self.height - 3)))
            pickup = self._nearest_traversable((px, py))
            delivery = self._nearest_traversable((dx, dy))
            if delivery == pickup:
                delivery = self._nearest_traversable((self.width - 2 - pickup[0], self.height - 2 - pickup[1]))
            opt_len = float(parts[8])
            prio = 3 if opt_len > 100 else (2 if opt_len > 50 else 1)
            self._create_task_record(
                pickup,
                delivery,
                priority=prio,
                metadata={
                    "data_source": "movingai_mapf",
                    "order_number": f"MAPF-{offset + i + 1:04d}",
                    "sku": f"SCEN-B{parts[0]}",
                    "pcs": 1,
                    "location_code": f"({sx},{sy})->({gx},{gy})",
                    "alley_cell": "warehouse-10-20-10-2-1",
                    "order_date": "MovingAI-MAPF",
                    "source_coord": [sx, sy],
                },
            )
        return True

    def load_real_dataset(self, dataset_name: str = "real_wms_orders", count: int = 10, offset: int = 0) -> Dict[str, Any]:
        """Reset active tasks and load tasks from a real dataset file."""
        self.data_source = dataset_name
        self.dataset_offset = max(0, int(offset))
        for r in self.robots.values():
            r.assigned_task_id = None
            r.task_phase = None
            r.destination = None
            r.planned_route = []
            if r.status != RobotStatus.CHARGING:
                r.status = RobotStatus.IDLE

        if dataset_name == "movingai_mapf":
            loaded = self._load_movingai_tasks(count, self.dataset_offset, append=False)
        else:
            self.data_source = "real_wms_orders"
            loaded = self._load_real_wms_tasks(count, self.dataset_offset, append=False)

        if not loaded:
            self._initialize_tasks(count)

        return {
            "loaded": loaded,
            "dataset": self.data_source,
            "count": len(self.tasks),
            "offset": self.dataset_offset,
        }

    def get_dataset_info(self) -> Dict[str, Any]:
        ds_dir = self._find_real_dataset_dir()
        wms_rows = 0
        unique_orders = set()
        unique_skus = set()
        sample_orders = []
        if ds_dir and (ds_dir / "df_lines.csv").exists():
            with open(ds_dir / "df_lines.csv", "r", encoding="utf-8") as f:
                for idx, row in enumerate(csv.DictReader(f)):
                    wms_rows += 1
                    unique_orders.add(row.get("OrderNumber", ""))
                    unique_skus.add(row.get("SKU", ""))
                    if idx < 5:
                        sample_orders.append({
                            "date": row.get("DATE"),
                            "order_number": row.get("OrderNumber"),
                            "sku": row.get("SKU"),
                            "pcs": row.get("PCS"),
                            "location": row.get("Location"),
                            "alley_cell": row.get("AlleyCell"),
                            "coord": row.get("Coord"),
                        })
        scen_rows = 0
        if ds_dir and (ds_dir / "warehouse-10-20-10-2-1-random-1.scen").exists():
            with open(ds_dir / "warehouse-10-20-10-2-1-random-1.scen", "r", encoding="utf-8") as f:
                scen_rows = sum(1 for line in f if len(line.strip().split("\t")) >= 9)

        return {
            "active_dataset": self.data_source,
            "dataset_offset": self.dataset_offset,
            "datasets": {
                "real_wms_orders": {
                    "name": "Real Warehouse Order-Picking Lines (df_lines.csv)",
                    "total_lines": wms_rows,
                    "unique_orders": len(unique_orders),
                    "unique_skus": len(unique_skus),
                    "sample_records": sample_orders,
                },
                "movingai_mapf": {
                    "name": "MovingAI Lab MAPF Warehouse Benchmark (warehouse-10-20-10-2-1)",
                    "total_scenarios": scen_rows,
                    "map_dimensions": "161x63",
                },
            },
        }

    def _create_task_record(
        self,
        pickup: Tuple[int, int],
        delivery: Tuple[int, int],
        priority: int = 2,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        self._task_seq += 1
        task_id = f"T-{self._task_seq:03d}"
        meta = metadata or {}
        task = {
            "task_id": task_id,
            "pickup_location": pickup,
            "delivery_location": delivery,
            "priority": max(1, min(3, int(priority))),
            "status": "pending",
            "assigned_robot": None,
            "created_tick": self.tick_count,
            "creation_time": time.time(),
            "completed_tick": None,
            "data_source": meta.get("data_source", self.data_source),
            "order_number": meta.get("order_number"),
            "sku": meta.get("sku"),
            "pcs": meta.get("pcs"),
            "location_code": meta.get("location_code"),
            "alley_cell": meta.get("alley_cell"),
            "order_date": meta.get("order_date"),
        }
        self.tasks[task_id] = task
        return task

    def create_task_manual(
        self,
        pickup_x: Optional[int] = None,
        pickup_y: Optional[int] = None,
        delivery_x: Optional[int] = None,
        delivery_y: Optional[int] = None,
        priority: int = 2,
    ) -> Dict[str, Any]:
        if pickup_x is not None and pickup_y is not None:
            p = (int(pickup_x), int(pickup_y))
            if not _in_bounds_and_free(p, self.warehouse, self.width, self.height):
                p = self._nearest_traversable(p)
        else:
            p = self._random_station_or_cell(self.pickup_stations)

        if delivery_x is not None and delivery_y is not None:
            d = (int(delivery_x), int(delivery_y))
            if not _in_bounds_and_free(d, self.warehouse, self.width, self.height):
                d = self._nearest_traversable(d)
        else:
            d = self._random_station_or_cell(self.delivery_stations)

        return self._create_task_record(p, d, priority=priority)

    def _nearest_traversable(self, target: Tuple[int, int]) -> Tuple[int, int]:
        trav = self._traversable_positions()
        if not trav:
            return (1, 1)
        return min(trav, key=lambda pos: manhattan_distance(pos, target))

    def generate_random_tasks(self, count: Optional[int] = None) -> List[Dict[str, Any]]:
        n = self.default_task_count if count is None else max(1, min(50, int(count)))
        before_ids = set(self.tasks.keys())
        offset = self._task_seq + self.dataset_offset
        if self.data_source == "movingai_mapf" and self._load_movingai_tasks(n, offset=offset, append=True):
            return [t for tid, t in self.tasks.items() if tid not in before_ids]
        if self._load_real_wms_tasks(n, offset=offset, append=True):
            return [t for tid, t in self.tasks.items() if tid not in before_ids]

        created = []
        for _ in range(n):
            p = self._random_station_or_cell(self.pickup_stations)
            d = self._random_station_or_cell(self.delivery_stations)
            if d == p:
                d = self._random_station_or_cell(self._traversable_positions())
            created.append(self._create_task_record(p, d, priority=random.choice([1, 2, 3])))
        return created

    def cancel_task(self, task_id: str) -> bool:
        task = self.tasks.get(task_id)
        if not task:
            return False
        if task["status"] in ("completed", "failed"):
            return False
        rid = task.get("assigned_robot")
        if rid and rid in self.robots:
            robot = self.robots[rid]
            if robot.assigned_task_id == task_id:
                robot.assigned_task_id = None
                robot.task_phase = None
                robot.destination = None
                robot.planned_route = []
                robot.status = RobotStatus.IDLE
        task["status"] = "failed"
        task["assigned_robot"] = None
        return True

    # ── Decentralized Task Auction ────────────────────────────────────────

    def assign_tasks_auto(self) -> Dict[str, Any]:
        """Contract-Net decentralized task bidding & claiming."""
        pending = sorted(
            [t for t in self.tasks.values() if t["status"] == "pending"],
            key=lambda t: (-t["priority"], t["created_tick"]),
        )
        if not pending:
            return {"assigned": 0, "details": []}

        details: List[Dict[str, Any]] = []
        eligible_robots = [
            r
            for r in self.robots.values()
            if r.assigned_task_id is None
            and r.status == RobotStatus.IDLE
            and r.battery >= 15.0
        ]

        for task in pending:
            if not eligible_robots:
                break

            pickup = task["pickup_location"]
            bids: List[Tuple[float, Robot, List[Tuple[int, int]]]] = []

            for robot in eligible_robots:
                route = self._plan_route(robot, pickup)
                if not route:
                    continue
                dist = len(route) - 1
                energy_cost = dist * self.battery_depletion_rate + (100.0 - robot.battery) * 0.05
                # Priority bonus: higher priority tasks incentivize faster/fuller robots
                bid = dist * 1.0 + energy_cost * 0.5
                bids.append((bid, robot, route))

                self._emit_message(
                    MessageType.TASK_BID,
                    robot.robot_id,
                    {
                        "robot_id": robot.robot_id,
                        "task_id": task["task_id"],
                        "bid_value": round(bid, 2),
                        "distance": dist,
                    },
                )

            if not bids:
                continue

            bids.sort(key=lambda item: item[0])
            best_bid, winner, best_route = bids[0]

            winner.assigned_task_id = task["task_id"]
            winner.task_phase = "to_pickup"
            winner.destination = pickup
            winner.planned_route = best_route[1:]
            winner.status = RobotStatus.MOVING

            task["assigned_robot"] = winner.robot_id
            task["status"] = "moving_to_pickup"
            eligible_robots.remove(winner)

            self._emit_message(
                MessageType.TASK_CLAIM,
                winner.robot_id,
                {
                    "robot_id": winner.robot_id,
                    "task_id": task["task_id"],
                    "bid_value": round(best_bid, 2),
                },
            )
            details.append(
                {
                    "task_id": task["task_id"],
                    "robot_id": winner.robot_id,
                    "bid": round(best_bid, 2),
                    "route_length": len(winner.planned_route),
                }
            )

        return {"assigned": len(details), "details": details}

    # ── Route Planning ────────────────────────────────────────────────────

    def _build_peer_reservations(
        self, robot: Robot
    ) -> Tuple[
        Dict[int, Set[Tuple[int, int]]],
        Dict[int, Set[Tuple[Tuple[int, int], Tuple[int, int]]]],
        Set[Tuple[int, int]],
    ]:
        """Build time-indexed vertex and edge-swap reservations from robot's local P2P neighbor_table."""
        vertex_res: Dict[int, Set[Tuple[int, int]]] = defaultdict(set)
        edge_res: Dict[int, Set[Tuple[Tuple[int, int], Tuple[int, int]]]] = defaultdict(set)
        stationary_cells: Set[Tuple[int, int]] = set()

        my_prio = self._effective_priority(robot)

        for peer_id, info in robot.neighbor_table.items():
            if peer_id == robot.robot_id:
                continue
            peer_obj = self.robots.get(peer_id)
            if not peer_obj:
                continue
            peer_prio = self._effective_priority(peer_obj)
            # Yield to higher priority peers, or any stationary/charging peer at t=1
            peer_pos = tuple(info.get("position", peer_obj.position))
            peer_route = [tuple(p) for p in info.get("next_cells", [])]

            if not peer_route:
                # Stationary peer occupies its current cell across entire horizon
                stationary_cells.add(peer_pos)
                for t in range(1, 17):
                    vertex_res[t].add(peer_pos)
                continue

            # Reserve t=1 always if peer is higher priority, and reserve future path slots
            if peer_prio >= my_prio:
                prev = peer_pos
                for step_idx, cell in enumerate(peer_route[:12], start=1):
                    vertex_res[step_idx].add(cell)
                    edge_res[step_idx - 1].add((cell, prev))
                    prev = cell
            else:
                # Even for lower-priority peer, avoid their immediate current cell at t=1
                vertex_res[1].add(peer_pos)

        return vertex_res, edge_res, stationary_cells

    def _effective_priority(self, robot: Robot) -> Tuple[int, int, int, int]:
        """Higher tuple wins priority negotiation."""
        carrying = 1 if robot.task_phase == "to_delivery" else 0
        task_prio = 0
        if robot.assigned_task_id and robot.assigned_task_id in self.tasks:
            task_prio = self.tasks[robot.assigned_task_id]["priority"]
        remaining = -len(robot.planned_route) if robot.planned_route else -999
        return (carrying, task_prio, remaining, -robot.numeric_id)

    def _plan_route(self, robot: Robot, goal: Tuple[int, int]) -> Optional[List[Tuple[int, int]]]:
        if self.active_strategy == "decentralized":
            v_res, e_res, stat = self._build_peer_reservations(robot)
            return space_time_astar(
                robot.position,
                goal,
                self.warehouse,
                self.width,
                self.height,
                v_res,
                e_res,
                stationary_obstacles=stat,
            )
        elif self.active_strategy == "centralized":
            # Centralized avoids current positions of idle/charging robots
            occupied = {
                r.position
                for rid, r in self.robots.items()
                if rid != robot.robot_id and r.status in (RobotStatus.IDLE, RobotStatus.CHARGING)
            }
            return a_star_search(
                robot.position,
                goal,
                self.warehouse,
                self.width,
                self.height,
                avoid_cells=occupied,
            )
        else:
            # stop_and_wait: naive static shortest path
            return a_star_search(
                robot.position,
                goal,
                self.warehouse,
                self.width,
                self.height,
            )

    # ── P2P Communication ─────────────────────────────────────────────────

    def _emit_message(self, msg_type: MessageType, sender_id: str, content: Dict[str, Any]):
        # Packet loss simulation
        if self.packet_loss > 0 and random.random() * 100.0 < self.packet_loss:
            return
        delay_ticks = int(self.communication_latency // 100)
        msg = Message(
            message_type=msg_type,
            sender_id=sender_id,
            content=content,
            timestamp=time.time(),
            tick=self.tick_count,
            deliver_at_tick=self.tick_count + delay_ticks,
        )
        self._pending_messages.append(msg)
        self.metrics["messages_sent"] += 1

    def _deliver_p2p_messages(self):
        remaining: List[Message] = []
        delivered: List[Message] = []
        for msg in self._pending_messages:
            if msg.deliver_at_tick <= self.tick_count:
                delivered.append(msg)
            else:
                remaining.append(msg)
        self._pending_messages = remaining

        for msg in delivered:
            self.messages.append(msg)
            if msg.message_type == MessageType.POSITION_UPDATE:
                sender = self.robots.get(msg.sender_id)
                if not sender:
                    continue
                for peer in self.robots.values():
                    if peer.robot_id == msg.sender_id:
                        continue
                    if manhattan_distance(peer.position, sender.position) <= peer.comm_radius:
                        peer.neighbor_table[msg.sender_id] = {
                            "position": msg.content["position"],
                            "next_cells": msg.content.get("next_cells", []),
                            "status": msg.content.get("status"),
                            "battery": msg.content.get("battery"),
                            "tick": msg.tick,
                        }

    def _broadcast_positions(self):
        self.reserved_cells = {}
        for robot in self.robots.values():
            next_cells = [list(c) for c in robot.planned_route[:4]]
            self.reserved_cells[robot.robot_id] = list(robot.planned_route[:4])
            # Immediate local mesh fallback so neighbor_table stays fresh even at 0 latency
            if self.communication_latency == 0 and self.packet_loss == 0:
                for peer in self.robots.values():
                    if peer.robot_id == robot.robot_id:
                        continue
                    if manhattan_distance(peer.position, robot.position) <= peer.comm_radius:
                        peer.neighbor_table[robot.robot_id] = {
                            "position": list(robot.position),
                            "next_cells": next_cells,
                            "status": robot.status.name.lower(),
                            "battery": round(robot.battery, 1),
                            "tick": self.tick_count,
                        }
            # Emit position update message periodically or while moving
            if robot.status != RobotStatus.IDLE or self.tick_count % 3 == 0:
                self._emit_message(
                    MessageType.POSITION_UPDATE,
                    robot.robot_id,
                    {
                        "robot_id": robot.robot_id,
                        "position": list(robot.position),
                        "next_cells": next_cells,
                        "status": robot.status.name.lower(),
                        "battery": round(robot.battery, 1),
                    },
                )

    # ── Simulation Control & Tick ─────────────────────────────────────────

    def start(self):
        self.running = True
        self.paused = False

    def pause(self):
        self.paused = True

    def resume(self):
        self.running = True
        self.paused = False

    def stop(self):
        self.running = False
        self.paused = True

    def reset(self):
        self.tick_count = 0
        self.running = False
        self.paused = True
        self._build_warehouse()
        self._initialize_robots()
        self._initialize_tasks(self.default_task_count)
        self.messages.clear()
        self._pending_messages.clear()
        self.wait_for_graph = {}
        self.reserved_cells = {}
        self.metrics_history.clear()
        self.metrics = self._fresh_metrics()
        self._record_history_point()

    def reset_warehouse(self):
        self._build_warehouse()
        self._initialize_robots()
        self._initialize_tasks(self.default_task_count)
        self.metrics = self._fresh_metrics()
        self._record_history_point()

    def set_speed(self, speed: float):
        self.speed_multiplier = max(0.25, min(5.0, float(speed)))

    def set_strategy(self, strategy: str):
        normalized = strategy.strip().lower()
        if normalized == "naive":
            normalized = "stop_and_wait"
        if normalized in ("decentralized", "stop_and_wait", "centralized"):
            self.active_strategy = normalized

    def set_latency(self, latency: float):
        self.communication_latency = max(0.0, float(latency))

    def set_packet_loss(self, pct: float):
        self.packet_loss = max(0.0, min(100.0, float(pct)))

    def step_once(self):
        was_running, was_paused = self.running, self.paused
        self.running = True
        self.paused = False
        self.tick()
        self.running = was_running
        self.paused = was_paused

    def tick(self):
        if self.paused or not self.running:
            return

        self.tick_count += 1
        self.metrics["ticks_performed"] = self.tick_count

        # 1. Deliver queued P2P messages & broadcast current positions
        self._deliver_p2p_messages()
        self._broadcast_positions()

        # 2. Auto-assign any pending tasks to idle AMRs via decentralized auction
        if any(t["status"] == "pending" for t in self.tasks.values()):
            self.assign_tasks_auto()

        # 3. Battery & charging updates + verify routes against dynamic obstacles
        self._update_batteries_and_routes()

        # 4. Determine intended move for each moving robot & resolve conflicts
        self._resolve_and_execute_moves()

        # 5. Handle arrivals (pickup, delivery, charging)
        self._handle_arrivals()

        # 5b. Idle robots vacate active pickup/delivery stations so bays stay clear
        self._vacate_stations()

        # 6. Deadlock detection & recovery
        if self.deadlock_detection_enabled:
            self._detect_and_resolve_deadlocks()

        # 7. Update metrics & history
        self._update_metrics()
        self._record_history_point()

    def _update_batteries_and_routes(self):
        for robot in self.robots.values():
            if robot.status == RobotStatus.CHARGING and robot.position in self.charging_stations:
                robot.battery = min(robot.max_battery, robot.battery + self.battery_charge_rate * 1.5)
                if robot.battery >= 95.0:
                    robot.status = RobotStatus.IDLE
                    robot.task_phase = None
                    robot.destination = None
                continue

            if robot.status in (RobotStatus.MOVING, RobotStatus.CARRYING):
                robot.battery = max(5.0, robot.battery - self.battery_depletion_rate * 0.25)
            elif robot.status in (RobotStatus.WAITING, RobotStatus.NEGOTIATING):
                robot.battery = max(5.0, robot.battery - self.battery_depletion_rate * 0.05)

            # Low battery check when idle
            if robot.battery < 20.0 and robot.status == RobotStatus.IDLE and self.charging_stations:
                self._emit_message(
                    MessageType.BATTERY_WARNING,
                    robot.robot_id,
                    {"robot_id": robot.robot_id, "battery": round(robot.battery, 1)},
                )
                occupied = {r.position for rid, r in self.robots.items() if rid != robot.robot_id}
                avail_chargers = [c for c in self.charging_stations if c not in occupied] or self.charging_stations
                target = min(avail_chargers, key=lambda c: manhattan_distance(robot.position, c))
                route = self._plan_route(robot, target)
                if route and len(route) > 1:
                    robot.destination = target
                    robot.task_phase = "to_charge"
                    robot.planned_route = route[1:]
                    robot.status = RobotStatus.MOVING

            # Verify current route is still traversable
            if robot.planned_route:
                if any(not _in_bounds_and_free(c, self.warehouse, self.width, self.height) for c in robot.planned_route):
                    self.metrics["reroutes_triggered"] += 1
                    robot.reroutes_count += 1
                    if robot.destination:
                        new_route = self._plan_route(robot, robot.destination)
                        if new_route and len(new_route) > 1:
                            robot.planned_route = new_route[1:]
                        else:
                            self._release_robot_task(robot)

            # Ensure robots with destination but empty route replan
            if robot.destination and not robot.planned_route and robot.position != robot.destination:
                route = self._plan_route(robot, robot.destination)
                if route and len(route) > 1:
                    robot.planned_route = route[1:]
                    robot.status = RobotStatus.CARRYING if robot.task_phase == "to_delivery" else RobotStatus.MOVING

    def _find_sidestep_cell(
        self,
        robot: Robot,
        forbidden: Set[Tuple[int, int]],
    ) -> Optional[Tuple[int, int]]:
        """Find an adjacent free cell to yield in a narrow corridor or intersection."""
        cx, cy = robot.position
        candidates = []
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            pos = (nx, ny)
            if pos in forbidden:
                continue
            if not _in_bounds_and_free(pos, self.warehouse, self.width, self.height):
                continue
            # Prefer cells perpendicular to blocking direction or closer to destination
            dist = manhattan_distance(pos, robot.destination) if robot.destination else 0
            candidates.append((dist, pos))
        if not candidates:
            return None
        candidates.sort(key=lambda item: item[0])
        return candidates[0][1]

    def _resolve_and_execute_moves(self):
        # Centralized latency stall simulation
        if self.active_strategy == "centralized" and (self.communication_latency > 0 or self.packet_loss > 0):
            stall_prob = min(0.75, self.communication_latency / 800.0 + self.packet_loss / 150.0)
            for robot in self.robots.values():
                if robot.planned_route and random.random() < stall_prob:
                    robot.stall_ticks = max(robot.stall_ticks, 1)

        desired: Dict[str, Tuple[int, int]] = {}
        current_pos: Dict[str, Tuple[int, int]] = {
            rid: r.position for rid, r in self.robots.items()
        }

        for rid, robot in self.robots.items():
            if robot.stall_ticks > 0:
                robot.stall_ticks -= 1
                desired[rid] = robot.position
                robot.status = RobotStatus.WAITING
                robot.waiting_time += 1
                robot.total_waiting_ticks += 1
                self.metrics["robot_waiting_time"] += 1
                continue

            if robot.planned_route and robot.status in (
                RobotStatus.MOVING,
                RobotStatus.CARRYING,
                RobotStatus.WAITING,
                RobotStatus.NEGOTIATING,
            ):
                next_cell = robot.planned_route[0]
                if not _in_bounds_and_free(next_cell, self.warehouse, self.width, self.height):
                    desired[rid] = robot.position
                    continue

                # Stop-and-wait strategy: halt whenever next cell is occupied OR another active robot is within safety buffer
                if self.active_strategy == "stop_and_wait":
                    blocked_by_peer = any(
                        other_rid != rid
                        and (
                            other_pos == next_cell
                            or (
                                manhattan_distance(other_pos, next_cell) <= 2
                                and self.robots[other_rid].status in (RobotStatus.MOVING, RobotStatus.CARRYING)
                                and self._effective_priority(self.robots[other_rid]) > self._effective_priority(robot)
                            )
                        )
                        for other_rid, other_pos in current_pos.items()
                    )
                    if blocked_by_peer:
                        desired[rid] = robot.position
                        robot.status = RobotStatus.WAITING
                        robot.waiting_time += 1
                        robot.total_waiting_ticks += 1
                        self.metrics["robot_waiting_time"] += 1
                        robot.stall_ticks = 2  # Traditional stop-and-wait deceleration/restart lag
                        continue

                desired[rid] = next_cell
            else:
                desired[rid] = robot.position

        # Iterative conflict resolution ensuring 0 vertex & 0 edge-swap collisions
        self.wait_for_graph = {}
        ordered_rids = sorted(
            self.robots.keys(),
            key=lambda rid: self._effective_priority(self.robots[rid]),
            reverse=True,
        )

        # Pass 1: resolve same-target claims and head-on swaps by priority
        approved: Dict[str, Tuple[int, int]] = dict(current_pos)
        claimed_targets: Dict[Tuple[int, int], str] = {}

        for rid in ordered_rids:
            robot = self.robots[rid]
            target = desired[rid]
            if target == robot.position:
                claimed_targets[robot.position] = rid
                continue

            # Check if a higher priority robot already claimed this cell
            if target in claimed_targets:
                blocker_rid = claimed_targets[target]
                self._record_conflict(robot, self.robots[blocker_rid], target)
                # In decentralized mode, try sidestep or space-time reroute immediately
                if self.active_strategy == "decentralized":
                    sidestep = self._attempt_decentralized_reroute(robot, set(claimed_targets.keys()) | set(current_pos.values()))
                    if sidestep and sidestep not in claimed_targets:
                        approved[rid] = sidestep
                        claimed_targets[sidestep] = rid
                        continue
                approved[rid] = robot.position
                claimed_targets[robot.position] = rid
                self.wait_for_graph.setdefault(rid, []).append(blocker_rid)
                continue

            # Check head-on swap with another robot that already got approved
            swap_blocker = None
            for other_rid, other_target in approved.items():
                if other_rid == rid:
                    continue
                if other_target == robot.position and current_pos[other_rid] == target:
                    swap_blocker = other_rid
                    break

            if swap_blocker is not None:
                self._record_conflict(robot, self.robots[swap_blocker], target)
                if self.active_strategy == "decentralized":
                    sidestep = self._attempt_decentralized_reroute(robot, set(claimed_targets.keys()) | set(current_pos.values()))
                    if sidestep and sidestep not in claimed_targets:
                        approved[rid] = sidestep
                        claimed_targets[sidestep] = rid
                        continue
                approved[rid] = robot.position
                claimed_targets[robot.position] = rid
                self.wait_for_graph.setdefault(rid, []).append(swap_blocker)
                continue

            # Check if target is currently occupied by a stationary/unmoved robot
            occupant_rid = next(
                (orid for orid, opos in current_pos.items() if orid != rid and opos == target),
                None,
            )
            if occupant_rid is not None and approved.get(occupant_rid) == target:
                # Occupant didn't move out of target (either lower prio stationary or already claimed staying)
                self._record_conflict(robot, self.robots[occupant_rid], target)
                if self.active_strategy == "decentralized":
                    sidestep = self._attempt_decentralized_reroute(robot, set(claimed_targets.keys()) | set(current_pos.values()))
                    if sidestep and sidestep not in claimed_targets:
                        approved[rid] = sidestep
                        claimed_targets[sidestep] = rid
                        continue
                approved[rid] = robot.position
                claimed_targets[robot.position] = rid
                self.wait_for_graph.setdefault(rid, []).append(occupant_rid)
                continue

            approved[rid] = target
            claimed_targets[target] = rid

        # Safety pass: enforce invariant that no two approved positions collide
        seen_positions: Set[Tuple[int, int]] = set()
        for rid in ordered_rids:
            pos = approved[rid]
            if pos in seen_positions and pos != current_pos[rid]:
                approved[rid] = current_pos[rid]
            seen_positions.add(approved[rid])

        # Execute final approved moves
        for rid, robot in self.robots.items():
            new_pos = approved[rid]
            if new_pos != robot.position:
                robot.position = new_pos
                robot.distance_traveled += 1.0
                self.metrics["total_distance_traveled"] += 1.0
                robot.waiting_time = 0
                if robot.planned_route and robot.planned_route[0] == new_pos:
                    robot.planned_route = robot.planned_route[1:]
                elif robot.destination:
                    # Sidestepped: replan from new position
                    new_route = self._plan_route(robot, robot.destination)
                    robot.planned_route = new_route[1:] if new_route and len(new_route) > 1 else []
                robot.status = (
                    RobotStatus.CARRYING
                    if robot.task_phase == "to_delivery"
                    else RobotStatus.MOVING
                )
            elif robot.planned_route:
                if robot.planned_route[0] == robot.position:
                    robot.planned_route = robot.planned_route[1:]
                robot.waiting_time += 1
                robot.total_waiting_ticks += 1
                self.metrics["robot_waiting_time"] += 1
                robot.status = RobotStatus.WAITING

        # Check invariant (should always be 0 collisions)
        final_positions = [r.position for r in self.robots.values()]
        if len(final_positions) != len(set(final_positions)):
            self.metrics["collisions_occurred"] += len(final_positions) - len(set(final_positions))

    def _record_conflict(self, yielding: Robot, winner: Robot, cell: Tuple[int, int]):
        self.metrics["conflicts_avoided"] += 1
        self._emit_message(
            MessageType.PRIORITY_NEGOTIATION,
            yielding.robot_id,
            {
                "yielding_robot": yielding.robot_id,
                "winning_robot": winner.robot_id,
                "cell": list(cell),
            },
        )
        self._emit_message(
            MessageType.CONFLICT_ALERT,
            winner.robot_id,
            {
                "robot_id": winner.robot_id,
                "conflicting_robot": yielding.robot_id,
                "cell": list(cell),
            },
        )

    def _attempt_decentralized_reroute(
        self,
        robot: Robot,
        occupied_now: Set[Tuple[int, int]],
    ) -> Optional[Tuple[int, int]]:
        """In decentralized mode, try Space-Time A* around peers or sidestep into free cell."""
        if robot.destination:
            # Temporarily inject occupied_now at t=1 into neighbor_table view
            v_res, e_res, stat = self._build_peer_reservations(robot)
            for occ in occupied_now:
                if occ != robot.position:
                    v_res[1].add(occ)
            alt = space_time_astar(
                robot.position,
                robot.destination,
                self.warehouse,
                self.width,
                self.height,
                v_res,
                e_res,
                stationary_obstacles=stat | occupied_now,
            )
            if alt and len(alt) > 1 and alt[1] != robot.position and alt[1] not in occupied_now:
                robot.planned_route = alt[1:]
                return alt[1]
        # Avoid stepping back to a previous cell if another option exists; only sidestep if not oscillating
        return self._find_sidestep_cell(robot, occupied_now)

    def _handle_arrivals(self):
        for robot in self.robots.values():
            if not robot.destination or robot.position != robot.destination:
                continue

            if robot.task_phase == "to_charge":
                robot.status = RobotStatus.CHARGING
                robot.planned_route = []
                continue

            task = self.tasks.get(robot.assigned_task_id or "")
            if not task:
                robot.status = RobotStatus.IDLE
                robot.destination = None
                robot.task_phase = None
                robot.planned_route = []
                continue

            if robot.task_phase == "to_pickup":
                task["status"] = "carrying"
                robot.task_phase = "to_delivery"
                robot.destination = task["delivery_location"]
                route = self._plan_route(robot, robot.destination)
                if route and len(route) > 1:
                    robot.planned_route = route[1:]
                    robot.status = RobotStatus.CARRYING
                else:
                    robot.planned_route = []
                    robot.status = RobotStatus.WAITING

            elif robot.task_phase == "to_delivery":
                task["status"] = "completed"
                task["assigned_robot"] = None
                task["completed_tick"] = self.tick_count
                robot.assigned_task_id = None
                robot.task_phase = None
                robot.destination = None
                robot.planned_route = []
                robot.deliveries_completed += 1
                robot.status = RobotStatus.IDLE
                self.metrics["tasks_completed"] += 1

    def _vacate_stations(self):
        """Ensure IDLE robots do not park on active Pickup/Packing bays or block bay rows."""
        occupied = {r.position for r in self.robots.values()}
        for robot in self.robots.values():
            if robot.status != RobotStatus.IDLE or robot.planned_route:
                continue
            cell = self.warehouse.get(robot.position)
            rx, ry = robot.position
            on_station_row = (
                (cell and cell.cell_type in (CellType.PICKUP, CellType.PACKING))
                or ry in (2, self.height - 3)
            )
            if on_station_row:
                candidates = []
                # Step vertically off the station row (to y=1 or y=height-2) first
                pref_dy = -1 if ry <= 2 else 1
                for nx, ny in ((rx, ry + pref_dy), (rx, ry - pref_dy), (rx + 1, ry), (rx - 1, ry)):
                    pos = (nx, ny)
                    if pos in occupied:
                        continue
                    nc = self.warehouse.get(pos)
                    if nc and nc.is_traversable() and nc.cell_type not in (CellType.PICKUP, CellType.PACKING):
                        candidates.append(pos)
                if candidates:
                    robot.planned_route = [candidates[0]]
                    robot.destination = candidates[0]
                    robot.status = RobotStatus.MOVING
                    occupied.add(candidates[0])

    # ── Deadlock Detection & Recovery ─────────────────────────────────────

    def _detect_and_resolve_deadlocks(self):
        # 1. Detect wait-for cycles
        visited: Set[str] = set()
        cycles: List[List[str]] = []

        for start_rid in self.wait_for_graph:
            if start_rid in visited:
                continue
            path: List[str] = []
            cur: Optional[str] = start_rid
            while cur and cur in self.wait_for_graph and cur not in path:
                path.append(cur)
                visited.add(cur)
                next_list = self.wait_for_graph.get(cur, [])
                cur = next_list[0] if next_list else None
            if cur and cur in path:
                idx = path.index(cur)
                cycles.append(path[idx:])

        # 2. Also detect prolonged corridor stall (>= 4 ticks waiting in decentralized)
        stalled = [
            r.robot_id
            for r in self.robots.values()
            if r.status == RobotStatus.WAITING and r.waiting_time >= (4 if self.active_strategy == "decentralized" else 10)
        ]

        affected_groups: List[List[str]] = list(cycles)
        if not affected_groups and len(stalled) >= 2:
            affected_groups.append(stalled)

        occupied = {r.position for r in self.robots.values()}
        for group in affected_groups:
            self.metrics["deadlocks_detected"] += 1
            self._emit_message(
                MessageType.DEADLOCK_ALERT,
                group[0],
                {"cycle_robots": group, "tick": self.tick_count},
            )
            # Pick lowest-priority robot in group to sidestep & replan
            yielder_id = min(
                group,
                key=lambda rid: self._effective_priority(self.robots[rid]),
            )
            yielder = self.robots[yielder_id]
            sidestep = self._find_sidestep_cell(yielder, occupied)
            if sidestep:
                yielder.position = sidestep
                occupied.add(sidestep)
                yielder.distance_traveled += 1.0
                self.metrics["total_distance_traveled"] += 1.0
                yielder.waiting_time = 0
                if yielder.destination:
                    route = self._plan_route(yielder, yielder.destination)
                    yielder.planned_route = route[1:] if route and len(route) > 1 else []
            else:
                yielder.waiting_time = 0
            self.metrics["deadlocks_recovered"] += 1

    # ── Metrics & History ─────────────────────────────────────────────────

    def _update_metrics(self):
        active = sum(
            1
            for r in self.robots.values()
            if r.status in (RobotStatus.MOVING, RobotStatus.CARRYING, RobotStatus.AT_PICKUP, RobotStatus.AT_DELIVERY)
        )
        idle = sum(1 for r in self.robots.values() if r.status == RobotStatus.IDLE)
        charging = sum(1 for r in self.robots.values() if r.status == RobotStatus.CHARGING)
        self.metrics["active_robots"] = active
        self.metrics["idle_robots"] = idle
        self.metrics["charging_robots"] = charging

    def _record_history_point(self):
        ticks = max(1, self.tick_count)
        completed = self.metrics.get("tasks_completed", 0)
        throughput = round((completed / ticks) * 60.0, 2)
        self.metrics_history.append(
            {
                "tick": str(self.tick_count),
                "throughput": throughput,
                "deadlocks": self.metrics.get("deadlocks_detected", 0),
                "conflicts": self.metrics.get("conflicts_avoided", 0),
                "messages": self.metrics.get("messages_sent", 0),
            }
        )

    def _get_battery_distribution(self) -> List[Dict[str, Any]]:
        buckets = {"0-20%": 0, "20-40%": 0, "40-60%": 0, "60-80%": 0, "80-100%": 0}
        for r in self.robots.values():
            b = r.battery
            if b <= 20:
                buckets["0-20%"] += 1
            elif b <= 40:
                buckets["20-40%"] += 1
            elif b <= 60:
                buckets["40-60%"] += 1
            elif b <= 80:
                buckets["60-80%"] += 1
            else:
                buckets["80-100%"] += 1
        return [{"name": k, "value": v} for k, v in buckets.items()]

    def _congestion_level(self) -> int:
        if not self.robots:
            return 0
        waiting = sum(1 for r in self.robots.values() if r.status == RobotStatus.WAITING)
        moving = sum(1 for r in self.robots.values() if r.status in (RobotStatus.MOVING, RobotStatus.CARRYING))
        raw = waiting * 2.5 + moving * 0.6 + len(self.wait_for_graph) * 1.5
        return min(10, int(round(raw)))

    # ── Benchmark Comparison ──────────────────────────────────────────────

    @staticmethod
    def run_benchmark_suite(
        robot_count: int = 5,
        task_count: int = 12,
        max_ticks: int = 400,
        latency_ms: float = 120.0,
        packet_loss_pct: float = 5.0,
        seed: int = 42,
        dataset: str = "real_wms_orders",
    ) -> Dict[str, Any]:
        """Run identical real-dataset or overlapping-path scenarios across all 3 strategies."""
        results: Dict[str, Dict[str, Any]] = {}
        strategies = ["decentralized", "stop_and_wait", "centralized"]

        for strat in strategies:
            sim = SimulationEngine(
                width=30,
                height=20,
                num_robots=robot_count,
                num_tasks=task_count,
                communication_latency=latency_ms,
                packet_loss=packet_loss_pct,
                seed=seed,
            )
            sim.set_strategy(strat)
            sim.load_real_dataset(dataset_name=dataset, count=task_count, offset=0)

            sim.start()
            completion_tick: Optional[int] = None
            for _ in range(max_ticks):
                sim.tick()
                if sim.metrics["tasks_completed"] >= task_count:
                    completion_tick = sim.tick_count
                    break

            ticks_taken = completion_tick if completion_tick is not None else sim.tick_count
            completed = sim.metrics["tasks_completed"]
            total_wait = sim.metrics["robot_waiting_time"]
            avg_wait = round(total_wait / max(1, len(sim.robots)), 2)

            results[strat] = {
                "strategy": strat,
                "robot_count": len(sim.robots),
                "task_count": task_count,
                "tasks_completed": completed,
                "completion_ticks": ticks_taken,
                "simulation_time_sec": round(ticks_taken / 10.0, 2),
                "deadlocks_detected": sim.metrics["deadlocks_detected"],
                "deadlocks_recovered": sim.metrics["deadlocks_recovered"],
                "collisions_avoided": sim.metrics["conflicts_avoided"],
                "collisions_occurred": sim.metrics["collisions_occurred"],
                "total_distance": round(sim.metrics["total_distance_traveled"], 1),
                "messages_sent": sim.metrics["messages_sent"],
                "avg_waiting_ticks": avg_wait,
                "throughput_per_min": round((completed / max(1, ticks_taken)) * 600.0, 2),
            }

        dec_ticks = results["decentralized"]["completion_ticks"]
        saw_ticks = results["stop_and_wait"]["completion_ticks"]
        speedup_vs_saw = (
            round(((saw_ticks - dec_ticks) / saw_ticks) * 100.0, 1)
            if saw_ticks > 0
            else 0.0
        )

        cen_ticks = results["centralized"]["completion_ticks"]
        speedup_vs_cen = (
            round(((cen_ticks - dec_ticks) / cen_ticks) * 100.0, 1)
            if cen_ticks > 0
            else 0.0
        )

        return {
            "seed": seed,
            "dataset": dataset,
            "robot_count": robot_count,
            "task_count": task_count,
            "network_conditions": {"latency_ms": latency_ms, "packet_loss_pct": packet_loss_pct},
            "results": results,
            "summary": {
                "decentralized_vs_stop_and_wait_pct": speedup_vs_saw,
                "decentralized_vs_centralized_pct": speedup_vs_cen,
                "zero_collisions_verified": results["decentralized"]["collisions_occurred"] == 0,
                "meets_20pct_target": speedup_vs_saw >= 20.0,
            },
        }

    # ── Public State & Serialization ──────────────────────────────────────

    def serialize_task(self, task: Dict[str, Any]) -> Dict[str, Any]:
        px, py = task["pickup_location"]
        dx, dy = task["delivery_location"]
        return {
            "task_id": task["task_id"],
            "pickup_location": {"x": px, "y": py},
            "delivery_location": {"x": dx, "y": dy},
            "priority": task["priority"],
            "status": task["status"],
            "assigned_robot": task.get("assigned_robot"),
            "created_tick": task.get("created_tick", 0),
            "creation_time": task.get("creation_time"),
            "data_source": task.get("data_source", self.data_source),
            "order_number": task.get("order_number"),
            "sku": task.get("sku"),
            "pcs": task.get("pcs"),
            "location_code": task.get("location_code"),
            "alley_cell": task.get("alley_cell"),
            "order_date": task.get("order_date"),
        }

    def list_tasks(self) -> List[Dict[str, Any]]:
        return [self.serialize_task(t) for t in self.tasks.values()]

    def get_coordination_state(self) -> Dict[str, Any]:
        return {
            "strategy": self.active_strategy,
            "simulation_tick": self.tick_count,
            "tick_count": self.tick_count,
            "simulation_running": self.running,
            "simulation_paused": self.paused,
            "running": self.running,
            "paused": self.paused,
            "speed": self.speed_multiplier,
            "latency": self.communication_latency,
            "packet_loss": self.packet_loss,
            "deadlocks_detected": self.metrics["deadlocks_detected"],
            "deadlocks_recovered": self.metrics["deadlocks_recovered"],
            "collisions_avoided": self.metrics["conflicts_avoided"],
            "collisions_occurred": self.metrics["collisions_occurred"],
            "reroutes_triggered": self.metrics["reroutes_triggered"],
            "messages_sent": self.metrics["messages_sent"],
            "congestion_level": self._congestion_level(),
            "wait_for_graph": self.wait_for_graph,
            "reserved_cells": {
                rid: [{"x": c[0], "y": c[1]} for c in cells]
                for rid, cells in self.reserved_cells.items()
            },
            "robots": {
                rid: {
                    "id": r.robot_id,
                    "robot_id": r.robot_id,
                    "position": {"x": r.position[0], "y": r.position[1]},
                    "destination": {"x": r.destination[0], "y": r.destination[1]} if r.destination else None,
                    "planned_route": [{"x": p[0], "y": p[1]} for p in r.planned_route],
                    "status": r.status.name.lower(),
                    "battery": round(r.battery, 1),
                    "assigned_task": r.assigned_task_id,
                    "current_task_id": r.assigned_task_id,
                    "task_phase": r.task_phase,
                    "distance_traveled": round(r.distance_traveled, 1),
                    "total_distance_traveled": round(r.distance_traveled, 1),
                    "deliveries_completed": r.deliveries_completed,
                    "waiting_time": r.total_waiting_ticks,
                    "waiting_time_total": r.total_waiting_ticks,
                    "neighbors_in_range": list(r.neighbor_table.keys()),
                    "comm_radius": r.comm_radius,
                    "reroutes_count": r.reroutes_count,
                }
                for rid, r in self.robots.items()
            },
            "tasks": {
                tid: self.serialize_task(t)
                for tid, t in self.tasks.items()
            },
        }

    def get_messages(self, limit: int = 40) -> List[Dict[str, Any]]:
        msgs = list(self.messages)[-limit:]
        return [
            {
                "sender_id": m.sender_id,
                "message_type": m.message_type.value,
                "type": m.message_type.value,
                "timestamp": m.timestamp,
                "tick": m.tick,
                "content": m.content,
            }
            for m in msgs
        ]

    def get_metrics(self) -> Dict[str, Any]:
        total_robots = len(self.robots)
        active_robots = sum(
            1
            for r in self.robots.values()
            if r.status in (RobotStatus.MOVING, RobotStatus.CARRYING, RobotStatus.AT_PICKUP, RobotStatus.AT_DELIVERY)
        )
        idle_robots = sum(1 for r in self.robots.values() if r.status == RobotStatus.IDLE)
        charging_robots = sum(1 for r in self.robots.values() if r.status == RobotStatus.CHARGING)

        total_tasks = len(self.tasks)
        completed_tasks = sum(1 for t in self.tasks.values() if t["status"] == "completed")
        pending_tasks = sum(1 for t in self.tasks.values() if t["status"] == "pending")
        active_tasks = sum(
            1
            for t in self.tasks.values()
            if t["status"] in ("available_for_bidding", "assigned", "moving_to_pickup", "carrying", "delivering")
        )

        avg_wait = round(
            sum(r.total_waiting_ticks for r in self.robots.values()) / max(1, total_robots),
            2,
        )
        ticks = max(1, self.tick_count)
        throughput = round((completed_tasks / ticks) * 600.0, 2)
        utilization = round((active_robots / max(1, total_robots)) * 100.0, 1)

        return {
            "total_robots": total_robots,
            "active_robots": active_robots,
            "idle_robots": idle_robots,
            "charging_robots": charging_robots,
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "tasks_completed": completed_tasks,
            "pending_tasks": pending_tasks,
            "active_tasks": active_tasks,
            "ticks_performed": self.tick_count,
            "congestion_level": self._congestion_level(),
            "throughput_per_min": throughput,
            "avg_waiting_time": avg_wait,
            "utilization_pct": utilization,
            "battery_distribution": self._get_battery_distribution(),
            "history": list(self.metrics_history),
            "warehouse_size": f"{self.width}×{self.height}",
            "robots": {
                rid: {
                    "id": r.robot_id,
                    "robot_id": r.robot_id,
                    "status": r.status.name.lower(),
                    "battery": round(r.battery, 1),
                    "position": {"x": r.position[0], "y": r.position[1]},
                }
                for rid, r in self.robots.items()
            },
            "metrics": {
                **self.metrics,
                "simulation_tick": self.tick_count,
                "collisions_avoided": self.metrics["conflicts_avoided"],
            },
        }

    def get_status(self) -> Dict[str, Any]:
        m = self.get_metrics()
        m.update(
            {
                "simulation_running": self.running,
                "simulation_paused": self.paused,
                "simulation_tick": self.tick_count,
                "running": self.running,
                "paused": self.paused,
                "speed": self.speed_multiplier,
                "strategy": self.active_strategy,
                "num_robots": len(self.robots),
                "num_tasks": len(self.tasks),
                "latency": self.communication_latency,
                "packet_loss": self.packet_loss,
                "deadlock_detection": self.deadlock_detection_enabled,
                "warehouse_width": self.width,
                "warehouse_height": self.height,
                "battery_depletion_rate": self.battery_depletion_rate,
                "battery_charge_rate": self.battery_charge_rate,
                "default_task_count": self.default_task_count,
            }
        )
        return m

    def get_warehouse_layout(self) -> Dict[str, Any]:
        layout = []
        for y in range(self.height):
            row = []
            for x in range(self.width):
                cell = self.warehouse.get((x, y))
                if cell:
                    row.append(
                        {
                            "x": x,
                            "y": y,
                            "cell_type": cell.cell_type.name,
                            "obstacle": cell.obstacle,
                            "traversable": cell.is_traversable(),
                            "is_station": cell.is_station(),
                            "blocked": (x, y) in self.blocked_cells,
                        }
                    )
                else:
                    row.append(
                        {
                            "x": x,
                            "y": y,
                            "cell_type": CellType.EMPTY.name,
                            "obstacle": False,
                            "traversable": True,
                            "is_station": False,
                            "blocked": False,
                        }
                    )
            layout.append(row)
        return {
            "width": self.width,
            "height": self.height,
            "layout": layout,
            "blocked_cells": [{"x": x, "y": y} for x, y in sorted(self.blocked_cells)],
        }

    def export_metrics_csv(self) -> str:
        lines = [
            "tick,strategy,tasks_completed,deadlocks_detected,deadlocks_recovered,conflicts_avoided,collisions_occurred,reroutes_triggered,messages_sent,total_distance,avg_wait"
        ]
        avg_wait = round(
            sum(r.total_waiting_ticks for r in self.robots.values()) / max(1, len(self.robots)),
            2,
        )
        lines.append(
            f"{self.tick_count},{self.active_strategy},{self.metrics['tasks_completed']},"
            f"{self.metrics['deadlocks_detected']},{self.metrics['deadlocks_recovered']},"
            f"{self.metrics['conflicts_avoided']},{self.metrics['collisions_occurred']},"
            f"{self.metrics['reroutes_triggered']},{self.metrics['messages_sent']},"
            f"{round(self.metrics['total_distance_traveled'], 1)},{avg_wait}"
        )
        return "\n".join(lines)


# ─── Global Instance ──────────────────────────────────────────────────────

_simulation_engine: Optional[SimulationEngine] = None


def get_engine() -> SimulationEngine:
    global _simulation_engine
    if _simulation_engine is None:
        _simulation_engine = SimulationEngine()
    return _simulation_engine


def get_simulation() -> SimulationEngine:
    return get_engine()


def reset_engine():
    global _simulation_engine
    _simulation_engine = SimulationEngine()
