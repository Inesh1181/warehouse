"""Core simulation engine for the Warehouse Robot Fleet Coordination System.

Simplified implementation avoiding Python dataclass inheritance ordering issues.
Uses standalone dataclasses without BaseMessage inheritance.
"""

import heapq
import random
import time
from dataclasses import dataclass, field
from enum import Enum, auto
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

    def is_traversable(self) -> bool:
        return self.cell_type in (
            CellType.EMPTY, CellType.AISLE, CellType.CORRIDOR, CellType.INTERSECTION
        ) and not self.obstacle

    def is_station(self) -> bool:
        return self.cell_type in (CellType.PICKUP, CellType.PACKING)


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
    robot_id: int
    position: Tuple[int, int] = (0, 0)
    destination: Optional[Tuple[int, int]] = None
    status: RobotStatus = RobotStatus.IDLE
    battery: float = 100.0
    max_battery: float = 100.0
    planned_route: List[Tuple[int, int]] = field(default_factory=list)
    assigned_task_id: Optional[int] = None
    distance_traveled: float = 0.0
    deliveries_completed: int = 0
    waiting_time: int = 0


# ─── Message Types (standalone dataclasses, no inheritance) ──────────────


class MessageType(Enum):
    POSITION_UPDATE = "position_update"
    TASK_BID = "task_bid"
    TASK_CLAIM = "task_claim"
    PATH_PROPOSAL = "path_proposal"
    CELL_RESERVATION = "cell_reservation"
    CONFLICT_ALERT = "conflict_alert"
    PRIORITY_NEGOTIATION = "priority_negotiation"
    DEADLOCK_ALERT = "deadlock_alert"
    REROUTE_REQUEST = "reroute_request"
    BATTERY_WARNING = "battery_warning"


@dataclass
class Message:
    message_type: MessageType
    sender_id: int
    content: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = field(default_factory=time.time)


# ─── A* Pathfinding ───────────────────────────────────────────────────────


def manhattan_distance(a: Tuple[int, int], b: Tuple[int, int]) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def a_star_search(
    start: Tuple[int, int],
    goal: Tuple[int, int],
    warehouse: Dict[Tuple[int, int], WarehouseCell],
    width: int,
    height: int,
) -> Optional[List[Tuple[int, int]]]:
    if start == goal:
        return [start]

    open_set: List[Tuple[int, Tuple[int, int]]] = [(0, start)]
    came_from: Dict[Tuple[int, int], Optional[Tuple[int, int]]] = {}
    g_score: Dict[Tuple[int, int], float] = {start: 0}
    f_score: Dict[Tuple[int, int], float] = {start: manhattan_distance(start, goal)}
    closed_set: Set[Tuple[int, int]] = set()

    while open_set:
        current_f, current = heapq.heappop(open_set)

        if current == goal:
            path: List[Tuple[int, int]] = []
            while current in came_from:
                path.append(current)
                current = came_from[current]
            path.append(start)
            path.reverse()
            return path

        if current in closed_set:
            continue
        closed_set.add(current)

        r, c = current
        neighbors: List[Tuple[int, int]] = [
            (r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1),
        ]

        for nr, nc in neighbors:
            if nr < 0 or nr >= height or nc < 0 or nc >= width:
                continue

            neighbor_pos = (nr, nc)
            neighbor_cell = warehouse.get(neighbor_pos)
            if neighbor_cell is None or not neighbor_cell.is_traversable():
                continue

            tentative_g = g_score[current] + 1
            if neighbor_pos in g_score and tentative_g >= g_score[neighbor_pos]:
                continue

            came_from[neighbor_pos] = current
            g_score[neighbor_pos] = tentative_g
            f_score[neighbor_pos] = tentative_g + manhattan_distance(neighbor_pos, goal)
            heapq.heappush(open_set, (f_score[neighbor_pos], neighbor_pos))

    return None


# ─── Simulation Engine ────────────────────────────────────────────────────


class SimulationEngine:
    def __init__(
        self,
        width: int = 20,
        height: int = 30,
        num_robots: int = 5,
        num_tasks: int = 10,
        grid_shelf_ratio: float = 0.3,
        communication_latency: float = 0.0,
        packet_loss: float = 0.0,
    ):
        self.width = width
        self.height = height
        self.num_robots = num_robots
        self.num_tasks = num_tasks
        self.grid_shelf_ratio = grid_shelf_ratio
        self.communication_latency = communication_latency
        self.packet_loss = packet_loss
        self.tick_count: int = 0

        # Build warehouse
        self.warehouse: Dict[Tuple[int, int], WarehouseCell] = {}
        self._build_warehouse()

        # Initialize robots
        self.robots: Dict[int, Robot] = {}
        self._initialize_robots()

        # Initialize tasks
        self.tasks: Dict[int, Dict[str, Any]] = {}
        self._initialize_tasks()

        # Simulation state
        self.running: bool = False
        self.paused: bool = True
        self.speed_multiplier: float = 1.0

        # Coordination
        self.active_strategy: str = "decentralized"
        self.messages: List[Message] = []
        self.reserved_cells: Set[Tuple[int, int]] = set()

        # Analytics
        self.metrics: Dict[str, Any] = {
            "ticks_performed": 0,
            "tasks_completed": 0,
            "total_distance_traveled": 0.0,
            "deadlocks_detected": 0,
            "conflicts_avoided": 0,
            "messages_sent": 0,
            "robot_waiting_time": 0,
        }

        # Network conditions
        self._latency_tick_counter: int = 0
        self._packet_loss_counter: int = 0

    def _build_warehouse(self):
        for r in range(self.height):
            for c in range(self.width):
                rand = random.random()
                if rand < self.grid_shelf_ratio:
                    cell_type = CellType.SHELF
                elif rand < self.grid_shelf_ratio * 0.6:
                    cell_type = CellType.OBSTACLE
                elif rand < self.grid_shelf_ratio * 0.8 + 0.2:
                    cell_type = CellType.AISLE
                elif rand < self.grid_shelf_ratio * 0.9 + 0.25:
                    cell_type = CellType.CORRIDOR
                elif rand < self.grid_shelf_ratio * 0.95 + 0.28:
                    cell_type = CellType.INTERSECTION
                elif rand < 0.7:
                    cell_type = CellType.PICKUP
                elif rand < 0.72:
                    cell_type = CellType.PACKING
                elif rand < 0.78:
                    cell_type = CellType.CHARGING
                else:
                    cell_type = CellType.EMPTY
                self.warehouse[(r, c)] = WarehouseCell(cell_type=cell_type)

        # Ensure traversable path from top-left to bottom-right
        for i in range(0, self.height, 3):
            for j in range(0, self.width, 5):
                if (i, j) in self.warehouse:
                    self.warehouse[(i, j)].cell_type = CellType.AISLE
                    self.warehouse[(i, j)].obstacle = False

    def _find_traversable_position(self, start_r: int = 1, start_c: int = 1) -> Tuple[int, int]:
        """Find the first traversable position near the given starting coordinates."""
        for r in range(start_r, min(start_r + 5, self.height)):
            for c in range(start_c, min(start_c + 5, self.width)):
                pos = (r, c)
                if pos in self.warehouse and self.warehouse[pos].is_traversable():
                    return pos
        # Fallback: scan entire warehouse
        for r in range(self.height):
            for c in range(self.width):
                pos = (r, c)
                if pos in self.warehouse and self.warehouse[pos].is_traversable():
                    return pos
        # Absolute last resort
        return (1, 1)

    def _initialize_robots(self):
        self.robots = {}
        for i in range(self.num_robots):
            # Find a traversable position for each robot, spreading them out
            base_r = 1 + (i // 3) * 4  # Spread across rows
            base_c = 1 + (i % 3) * 6   # Spread across columns
            start_pos = self._find_traversable_position(base_r, base_c)
            robot_id = i + 1
            self.robots[robot_id] = Robot(
                robot_id=robot_id,
                position=start_pos,
                status=RobotStatus.IDLE,
                battery=100.0,
            )

    def _initialize_tasks(self):
        self.tasks = {}
        for i in range(1, self.num_tasks + 1):
            pickup_r = random.randint(1, 4)
            pickup_c = random.randint(1, self.width // 2 - 1)
            pickup_pos = (pickup_r, pickup_c)
            delivery_r = random.randint(self.height - 4, self.height - 2)
            delivery_c = random.randint(self.width // 2 + 1, self.width - 2)
            delivery_pos = (delivery_r, delivery_c)

            # Ensure traversable
            for _ in range(self.width * self.height):
                if self.warehouse.get(pickup_pos, WarehouseCell()).is_traversable():
                    break
                pickup_pos = (pickup_r, (pickup_c + 1) % (self.width // 2))
            for _ in range(self.width * self.height):
                if self.warehouse.get(delivery_pos, WarehouseCell()).is_traversable():
                    break
                delivery_pos = (delivery_r, (delivery_c - 1) % (self.width // 2 + 1))

            task_id = i
            self.tasks[task_id] = {
                "task_id": task_id,
                "pickup_location": pickup_pos,
                "delivery_location": delivery_pos,
                "priority": random.choice([1, 2, 3]),
                "status": "pending",
                "assigned_robot": None,
                "created_tick": self.tick_count,
            }

    def start(self):
        self.running = True
        self.paused = False

    def pause(self):
        self.paused = True

    def resume(self):
        self.paused = False

    def stop(self):
        self.running = False
        self.paused = True
        self.tick_count = 0

    def reset(self):
        self.start()
        self._initialize_robots()
        self._initialize_tasks()
        self.messages = []
        self.reserved_cells = set()
        self.tick_count = 0
        self.metrics = {
            "ticks_performed": 0,
            "tasks_completed": 0,
            "total_distance_traveled": 0.0,
            "deadlocks_detected": 0,
            "conflicts_avoided": 0,
            "messages_sent": 0,
            "robot_waiting_time": 0,
        }

    def set_speed(self, speed: float):
        self.speed_multiplier = max(0.1, min(3.0, speed))

    def add_robot(self):
        new_id = max(self.robots.keys()) + 1 if self.robots else 1
        for r in range(1, 5):
            for c in range(1, self.width - 1):
                pos = (r, c)
                if pos in self.warehouse and self.warehouse[pos].is_traversable():
                    self.robots[new_id] = Robot(
                        robot_id=new_id, position=pos, status=RobotStatus.IDLE, battery=100.0,
                    )
                    return
        self.robots[new_id] = Robot(robot_id=new_id, position=(1, 1), status=RobotStatus.IDLE)

    def remove_robot(self):
        if self.robots:
            last_id = max(self.robots.keys())
            del self.robots[last_id]

    def reset_robots(self):
        self._initialize_robots()
        for task in self.tasks.values():
            task["status"] = "pending"
            task["assigned_robot"] = None

    def create_task_manual(self) -> Dict[str, Any]:
        pickup_r = random.randint(1, 4)
        pickup_c = random.randint(1, self.width // 2 - 1)
        pickup_pos = (pickup_r, pickup_c)
        delivery_r = random.randint(self.height - 4, self.height - 2)
        delivery_c = random.randint(self.width // 2 + 1, self.width - 2)
        delivery_pos = (delivery_r, delivery_c)

        for _ in range(self.width * self.height):
            if self.warehouse.get(pickup_pos, WarehouseCell()).is_traversable():
                break
            pickup_pos = (pickup_r, (pickup_c + 1) % (self.width // 2))
        for _ in range(self.width * self.height):
            if self.warehouse.get(delivery_pos, WarehouseCell()).is_traversable():
                break
            delivery_pos = (delivery_r, (delivery_c - 1) % (self.width // 2 + 1))

        task_id = max(self.tasks.keys()) + 1 if self.tasks else 1
        self.tasks[task_id] = {
            "task_id": task_id,
            "pickup_location": pickup_pos,
            "delivery_location": delivery_pos,
            "priority": random.choice([1, 2, 3]),
            "status": "pending",
            "assigned_robot": None,
            "created_tick": self.tick_count,
        }
        return self.tasks[task_id]

    def generate_random_tasks(self) -> List[Dict[str, Any]]:
        generated = []
        for _ in range(self.num_tasks):
            task = self.create_task_manual()
            generated.append(task)
        return generated

    def assign_tasks_auto(self) -> Dict[str, Any]:
        """Auto-assign tasks to robots using distributed auction-based bidding.

        Bid = α×Distance + β×Workload + γ×Energy Cost
        Each robot can only have one task at a time for even distribution.
        Routes are verified after assignment; infeasible assignments retry with next robot.
        """
        # Collect all pending tasks
        pending_tasks = [
            t for t in self.tasks.values() if t["status"] == "pending"
        ]

        if not pending_tasks:
            return {"assigned": 0, "details": []}

        bid_results: List[Dict[str, Any]] = []

        # Track which robots already have tasks assigned
        robot_has_task: Set[int] = set()
        for rid, robot in self.robots.items():
            if robot.assigned_task_id and robot.assigned_task_id in self.tasks:
                robot_has_task.add(rid)

        # Track which tasks have been successfully assigned
        assigned_task_ids: Set[int] = set()

        # Process each pending task, trying each robot in bid order
        for task in pending_tasks:
            if task["task_id"] in assigned_task_ids:
                continue

            pickup = task["pickup_location"]

            # Find the best robot for this task using bidding
            # Collect all robots with their bids and route feasibility
            robot_bids: List[Tuple[float, int, bool]] = []  # (bid, robot_id, route_feasible)

            for robot_id, robot in self.robots.items():
                # Skip robots that already have a task (for even distribution)
                if robot_id in robot_has_task:
                    continue

                distance = manhattan_distance(robot.position, pickup)
                workload = len([
                    t for t in self.tasks.values()
                    if t.get("assigned_robot") == robot_id
                    and t["status"] in ("pending", "available_for_bidding", "moving_to_pickup")
                ])
                energy_cost = distance * 0.1
                if robot.battery <= 0:
                    energy_cost = float("inf")

                alpha = 1.0
                beta = 0.5
                gamma = 0.3
                bid = alpha * distance + beta * workload + gamma * energy_cost

                # Check route feasibility
                route = a_star_search(
                    robot.position,
                    pickup,
                    self.warehouse,
                    self.width,
                    self.height,
                )
                route_feasible = route is not None and len(route) > 1

                robot_bids.append((bid, robot_id, route_feasible))

            # Sort by bid (lower is better), feasible routes first
            robot_bids.sort(key=lambda x: (not x[2], x[0]))  # feasible first, then by bid

            # Try each robot in order until we find one that works
            assigned = False
            for bid, robot_id, route_feasible in robot_bids:
                if robot_id in robot_has_task:
                    continue

                robot = self.robots[robot_id]
                robot.assigned_task_id = task["task_id"]
                task["status"] = "available_for_bidding"
                task["assigned_robot"] = robot_id
                robot_has_task.add(robot_id)
                assigned_task_ids.add(task["task_id"])

                # Plan route using A*
                route = a_star_search(
                    robot.position,
                    task["pickup_location"],
                    self.warehouse,
                    self.width,
                    self.height,
                )

                if route and len(route) > 1:
                    # Route found - set robot in motion
                    robot.planned_route = route[1:]
                    robot.destination = route[-1]
                    robot.status = RobotStatus.MOVING

                    bid_results.append({
                        "task_id": task["task_id"],
                        "robot_id": robot_id,
                        "bid": round(bid, 4),
                        "distance": distance,
                        "route_length": len(robot.planned_route),
                    })
                    self.metrics["messages_sent"] = self.metrics.get("messages_sent", 0) + 1
                    assigned = True
                    break
                else:
                    # Route not feasible - reset and try next robot
                    robot.status = RobotStatus.IDLE
                    robot.assigned_task_id = None
                    robot_has_task.discard(robot_id)

            if not assigned:
                # No robot could handle this task - skip and retry later
                # Put task back by not adding to assigned_task_ids
                # and not clearing robot_has_task for robots we tried
                # Since we reset robots above, they'll be available next time
                pass

        return {"assigned": len(bid_results), "details": bid_results}

    def _was_route_feasible(self, robot_id: int, pickup: Tuple[int, int]) -> bool:
        """Check if the robot's current planned route was feasible to the pickup location.

        Returns True if the robot already has a route planned to this or a nearby pickup.
        """
        robot = self.robots.get(robot_id)
        if robot is None or not robot.planned_route:
            return False

        # Check if the planned route starts moving toward the pickup
        # The first element of planned_route should be a step toward the pickup
        next_pos = robot.planned_route[0]
        if next_pos == pickup:
            return True

        # Simple check: is the next position closer to the pickup than the robot's current position?
        robot_pos = robot.position
        original_dist = abs(robot_pos[0] - pickup[0]) + abs(robot_pos[1] - pickup[1])
        next_dist = abs(next_pos[0] - pickup[0]) + abs(next_pos[1] - pickup[1])
        return next_dist < original_dist

    def tick(self):
        if self.paused or not self.running:
            return

        self.tick_count += 1
        self.metrics["ticks_performed"] = self.tick_count

        # Apply network conditions
        self._apply_network_conditions()

        # Process all robots
        robots_to_process = list(self.robots.values())
        for robot in robots_to_process:
            self._process_robot_tick(robot)

        # Detect and resolve deadlocks
        self._detect_and_resolve_deadlocks()

        # Update metrics
        self._update_metrics()

    def _apply_network_conditions(self):
        self._latency_tick_counter += 1
        self._packet_loss_counter += 1
        if self._latency_tick_counter % 10 == 0 and self.communication_latency > 0:
            pass
        if self._packet_loss_counter % 20 == 0 and self.packet_loss > 0:
            pass

    def _process_robot_tick(self, robot: Robot):
        """Process one tick for a single robot."""
        # Battery management
        if robot.status == RobotStatus.MOVING:
            robot.battery = max(0, robot.battery - 1.0)
            robot.waiting_time = 0

            if robot.planned_route:
                next_pos = robot.planned_route[0]

                if next_pos in self.warehouse and self.warehouse[next_pos].is_traversable():
                    # Check for collisions
                    collision = False
                    for other_id, other in self.robots.items():
                        if other_id != robot.robot_id and other.status == RobotStatus.MOVING:
                            if other.position == next_pos:
                                collision = True
                                break

                    if not collision:
                        # Move robot
                        robot.position = next_pos
                        robot.planned_route = robot.planned_route[1:]
                        robot.distance_traveled += 1
                        self.metrics["total_distance_traveled"] += 1

                        # Check pickup station
                        if (
                            self.warehouse.get(robot.position)
                            and self.warehouse[robot.position].is_station()
                        ):
                            robot.status = RobotStatus.AT_PICKUP
                            robot.planned_route = []
                        elif len(robot.planned_route) == 0:
                            # Reached end of route - check if at destination
                            if robot.destination and robot.position == robot.destination:
                                robot.status = RobotStatus.AT_DELIVERY
                                # Task completed
                                if robot.assigned_task_id and robot.assigned_task_id in self.tasks:
                                    task = self.tasks[robot.assigned_task_id]
                                    task["status"] = "completed"
                                    task["assigned_robot"] = None
                                    robot.assigned_task_id = None
                                    robot.deliveries_completed += 1
                                    robot.battery = 100.0  # Full battery after delivery
                                    robot.status = RobotStatus.IDLE
                                    robot.planned_route = []
                                    robot.destination = None
                                    self.metrics["tasks_completed"] += 1
                    else:
                        # Collision detected - wait with timeout to prevent indefinite blocking
                        robot.waiting_time += 1
                        robot.status = RobotStatus.WAITING
                        # If waiting too long, revert to IDLE and re-plan
                        if robot.waiting_time > 30:
                            robot.status = RobotStatus.IDLE
                            robot.waiting_time = 0
                            robot.planned_route = []
                            robot.destination = None
                else:
                    # Cell is not traversable - reroute
                    robot.status = RobotStatus.WAITING
            elif robot.status == RobotStatus.AT_PICKUP:
                # At pickup station - task is now carrying
                if robot.assigned_task_id and robot.assigned_task_id in self.tasks:
                    task = self.tasks[robot.assigned_task_id]
                    task["status"] = "carrying"
                    robot.status = RobotStatus.CARRYING
                    # Plan route to delivery
                    route = a_star_search(
                        robot.position,
                        task["delivery_location"],
                        self.warehouse,
                        self.width,
                        self.height,
                    )
                    if route and len(route) > 1:
                        robot.planned_route = route[1:]
                        robot.destination = route[-1]
                        robot.status = RobotStatus.MOVING
                    else:
                        robot.status = RobotStatus.WAITING
                else:
                    robot.status = RobotStatus.IDLE
            elif robot.status == RobotStatus.CARRYING:
                # Already handled in MOVING case via route following
                pass
            elif robot.status == RobotStatus.AT_DELIVERY:
                # Delivery completed - handled in MOVING case
                pass
            elif robot.status == RobotStatus.IDLE:
                # Idle robot - try to pick up a new task
                self._assign_new_task_to_robot(robot)
            elif robot.status == RobotStatus.CHARGING:
                robot.battery = min(robot.max_battery, robot.battery + 0.5)
                if robot.battery >= 90.0:
                    robot.status = RobotStatus.IDLE
            elif robot.status in (RobotStatus.NEGOTIATING, RobotStatus.WAITING):
                robot.waiting_time += 1
                if robot.waiting_time > 20:  # Timeout after too long
                    robot.status = RobotStatus.IDLE
                    robot.waiting_time = 0

    def _assign_new_task_to_robot(self, robot: Robot):
        """Try to assign a new task to an idle robot."""
        # Find a pending task
        for task_id, task in self.tasks.items():
            if task["status"] == "pending":
                # Check if robot is close enough to pickup
                pickup = task["pickup_location"]
                distance = manhattan_distance(robot.position, pickup)

                if distance <= 3:  # Robot is close to pickup
                    # Plan route to pickup first
                    route = a_star_search(
                        robot.position,
                        task["pickup_location"],
                        self.warehouse,
                        self.width,
                        self.height,
                    )
                    if route and len(route) > 1:
                        # Assign task only if valid route exists
                        robot.assigned_task_id = task["task_id"]
                        task["status"] = "available_for_bidding"
                        task["assigned_robot"] = robot.robot_id
                        robot.planned_route = route[1:]
                        robot.destination = route[-1]
                        robot.status = RobotStatus.MOVING
                    else:
                        # No valid route - robot stays idle, try next pending task
                        pass
                    # No break - continue trying other pending tasks

    # ── Deadlock Detection ────────────────────────────────────────────────

    def _detect_and_resolve_deadlocks(self):
        """Detect deadlocks using wait-for graph and resolve them.

        A deadlock occurs when robots are circularly waiting for each other's
        cells (e.g., in narrow corridors).
        """
        # Build wait-for graph: robot A waits for robot B if A's next planned
        # position is occupied by B and B is also moving
        wait_for: Dict[int, int] = {}  # robot_id -> robot_id it waits for

        for robot_id, robot in self.robots.items():
            if robot.status != RobotStatus.MOVING or not robot.planned_route:
                continue

            next_pos = robot.planned_route[0] if robot.planned_route else robot.position

            # Check if next position is occupied by another moving robot
            for other_id, other in self.robots.items():
                if other_id == robot_id or other.status != RobotStatus.MOVING:
                    continue
                if other.position == next_pos:
                    # Check if other is also waiting
                    if other_id not in wait_for:
                        wait_for[robot_id] = other_id
                    break

        # Check for cycles in wait-for graph
        # Simple cycle detection: follow the chain from each robot
        visited: Set[int] = set()
        for start_id in wait_for:
            if start_id in visited:
                continue

            path: List[int] = []
            current = start_id
            while current in wait_for and current not in path:
                path.append(current)
                visited.add(current)
                current = wait_for[current]

            # If we found a cycle back to a node in our path
            if current in path:
                cycle_start = path.index(current)
                cycle = path[cycle_start:] + [current]

                # Deadlock detected - resolve it
                self.metrics["deadlocks_detected"] += 1

                # Resolution: randomly reroute one robot in the cycle
                if cycle and cycle[0] in self.robots:
                    robot_to_reroute = self.robots[cycle[0]]
                    robot_to_reroute.status = RobotStatus.WAITING
                    robot_to_reroute.waiting_time = 0
                    robot_to_reroute.planned_route = []
                    robot_to_reroute.destination = None

                # Mark other robots as free to move
                for cid in cycle[1:]:
                    if cid in self.robots:
                        self.robots[cid].status = RobotStatus.MOVING

    # ── Metrics Update ─────────────────────────────────────────────────────

    def _update_metrics(self):
        """Update simulation metrics."""
        active = sum(1 for r in self.robots.values()
                     if r.status in (RobotStatus.MOVING, RobotStatus.CARRYING, RobotStatus.AT_PICKUP, RobotStatus.AT_DELIVERY))
        idle = sum(1 for r in self.robots.values() if r.status == RobotStatus.IDLE)
        charging = sum(1 for r in self.robots.values() if r.status == RobotStatus.CHARGING)

        self.metrics.update({
            "active_robots": active,
            "idle_robots": idle,
            "charging_robots": charging,
            "tasks_completed": self.metrics.get("tasks_completed", 0),
            "robot_waiting_time": self.metrics.get("robot_waiting_time", 0),
        })

    # ── Message Passing ───────────────────────────────────────────────────

    def broadcast_message(self, message: Message):
        """Broadcast a message from a robot with packet loss simulation.

        In a real system with network latency, messages would be delivered
        after a delay. Here we simulate with probability-based dropping.
        """
        # Apply packet loss
        if random.random() < self.packet_loss:
            # Message dropped - don't add to broadcast list
            return

        # Add timestamp adjustment for latency
        message.timestamp = time.time() + self.communication_latency / 1000.0

        self.messages.append(message)
        self.metrics["messages_sent"] = self.metrics.get("messages_sent", 0) + 1

    def broadcast_position_update(self, robot_id: int):
        """Send a position update message for a robot."""
        if robot_id not in self.robots:
            return

        robot = self.robots[robot_id]
        msg = Message(
            message_type=MessageType.POSITION_UPDATE,
            sender_id=robot_id,
            content={
                "robot_id": robot.robot_id,
                "x": robot.position[0],
                "y": robot.position[1],
                "battery": robot.battery,
                "status": robot.status.name,
            },
        )
        self.broadcast_message(msg)

    def broadcast_task_bid(self, robot_id: int, task_id: int, bid: float, distance: float,
                          workload: float, energy_cost: float):
        """Send a task bid message from a robot."""
        if robot_id not in self.robots:
            return

        msg = Message(
            message_type=MessageType.TASK_BID,
            sender_id=robot_id,
            content={
                "robot_id": robot_id,
                "task_id": task_id,
                "bid_value": bid,
                "distance": distance,
                "workload": workload,
                "energy_cost": energy_cost,
            },
        )
        self.broadcast_message(msg)

    # ── Public API for simulation state ────────────────────────────────────

    def get_coordination_state(self) -> Dict[str, Any]:
        """Get current coordination state for API responses."""
        return {
            "strategy": self.active_strategy,
            "tick_count": self.tick_count,
            "running": self.running,
            "paused": self.paused,
            "robots": {
                rid: {
                    "id": r.robot_id,
                    "position": r.position,
                    "status": r.status.name,
                    "battery": round(r.battery, 1),
                    "assigned_task": r.assigned_task_id,
                }
                for rid, r in self.robots.items()
            },
            "tasks": {
                tid: {
                    "id": t["task_id"],
                    "pickup": t["pickup_location"],
                    "delivery": t["delivery_location"],
                    "status": t["status"],
                }
                for tid, t in self.tasks.items()
            },
        }

    def get_messages(self) -> List[Dict[str, Any]]:
        """Get recent messages from the simulation."""
        return [
            {
                "type": m.message_type.value,
                "sender": m.sender_id,
                "content": m.content,
                "timestamp": m.timestamp,
            }
            for m in self.messages[-20:]  # Last 20 messages
        ]

    def get_metrics(self) -> Dict[str, Any]:
        """Get current simulation metrics."""
        base = self.metrics.copy()
        base["robots"] = {
            rid: {
                "id": r.robot_id,
                "status": r.status.name,
                "battery": round(r.battery, 1),
            }
            for rid, r in self.robots.items()
        }
        base["warehouse_size"] = f"{self.width}×{self.height}"
        return base

    def get_status(self) -> Dict[str, Any]:
        """Get current simulation status for API /api/status endpoint."""
        return self.get_metrics()

    def get_warehouse_layout(self) -> Dict[str, Any]:
        """Get warehouse grid layout for frontend visualization."""
        layout = []
        for r in range(self.height):
            row = []
            for c in range(self.width):
                cell = self.warehouse.get((r, c))
                if cell:
                    row.append({
                        "cell_type": cell.cell_type.name,
                        "obstacle": cell.obstacle,
                        "traversable": cell.is_traversable(),
                        "is_station": cell.is_station(),
                    })
                else:
                    row.append({
                        "cell_type": CellType.EMPTY.name,
                        "obstacle": False,
                        "traversable": True,
                        "is_station": False,
                    })
            layout.append(row)
        return {
            "width": self.width,
            "height": self.height,
            "layout": layout,
        }

    def export_metrics_csv(self) -> str:
        """Export metrics as CSV string for download."""
        lines = ["tick,tasks_completed,deadlocks,conflicts,throughput,avg_wait"]
        completed = self.metrics.get("tasks_completed", 0)
        deadlocks = self.metrics.get("deadlocks_detected", 0)
        conflicts = self.metrics.get("conflicts_avoided", 0)
        ticks = self.metrics.get("ticks_performed", 1)
        throughput = completed / ticks if ticks > 0 else 0

        # Calculate average wait time (simplified)
        total_wait = self.metrics.get("robot_waiting_time", 0)
        avg_wait = total_wait / len(self.robots) if self.robots else 0

        lines.append(f"0,{completed},{deadlocks},{conflicts},{throughput:.4f},{avg_wait:.2f}")
        return "\n".join(lines)


# ─── Global Instance ──────────────────────────────────────────────────────

_simulation_engine: Optional[SimulationEngine] = None


def get_engine() -> SimulationEngine:
    """Get or create the global simulation engine instance."""
    global _simulation_engine
    if _simulation_engine is None:
        _simulation_engine = SimulationEngine()
    return _simulation_engine


def reset_engine():
    """Reset the global simulation engine."""
    global _simulation_engine
    _simulation_engine = SimulationEngine()