Decentralised Warehouse Robot Fleet Coordination
Group G14 · SIH26123 · AI Foundation · Lovely Professional University

A grid-based warehouse simulation for studying how autonomous mobile robots share routes, allocate tasks and respond to congestion and unreliable communication.

Project repository
Project status: Simulation prototype. The source snapshot contains routing, task management, coordination routines and dashboard pages. End-to-end operation, fault injection and comparative performance have not yet been verified for the latest revision.

Contents
- Problem statement
- Features and status
- Architecture
- Algorithms
- Repository structure
- Getting started
- API reference
- Demonstration workflow
- Evaluation and testing
- Troubleshooting
- Limitations and roadmap
- Team and references
Problem statement
The project addresses SIH26123, associated with Bharat Electronics Limited: Edge-AI based distributed fleet coordination for autonomous mobile robots in smart warehouses. A central planner can become less effective when network latency increases or robots enter communication dead zones. Shared aisles can also create congestion and deadlocks.

Our objective is to compare centralised planning and local coordination under equivalent conditions, using throughput, deadlock frequency and message count as the main measurements. The warehouse simulation is intended to make these behaviours visible without requiring physical robots.
Features and status
Module	Available in inspected source	Verification status
Overview dashboard	Robot and task statistics, event display	Latest rendering unverified
Warehouse simulation	Grid and robot state, simulation controls	Movement integration unverified
Robot fleet	Fleet view and reset route	End-to-end testing pending
Task management	Manual/random task creation, assignment and cancellation routes	End-to-end testing pending
Coordination	Local assignment, message routines and wait-for cycle detection	Recovery and policy comparison pending
Analytics	Metrics and CSV export routes	Accuracy pending
Experiments	Run, list and delete routes; JSON persistence	Persistence testing pending
Communication settings	Latency and packet-loss controls	Fault effects incomplete in inspected engine


Architecture
```mermaid
flowchart TD
    U[User] --> F[React / Vite dashboard]
    F -->|HTTP /api| A[FastAPI routes]
    A --> E[Python simulation engine]
    E --> G[Grid and A* routing]
    E --> T[Robot and task state]
    E --> C[Coordination and deadlock routines]
    A --> D[JSON experiment storage]
    E -->|State and metrics| A
    A --> F
```
The frontend uses React 18, Vite 5, Tailwind CSS 3, Ant Design, Zustand, Axios and charting libraries. The backend uses Python and FastAPI. The inspected experiment database uses JSON rather than an external SQL service.
Algorithms
Grid validation
A robot's route may use empty cells, aisles, corridors and intersections, provided the cell has no obstacle. This is checked by WarehouseCell.is_traversable().
A* pathfinding
A* evaluates a candidate cell using f(n) = g(n) + h(n), where g is the accumulated path cost and h estimates the remaining distance. The engine uses Manhattan distance for grid coordinates:
def manhattan_distance(a: Tuple[int, int], b: Tuple[int, int]) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])
For example, the distance from (1, 2) to (4, 6) is seven grid steps. This estimate does not account for detours around obstacles.
Local task assignment
The inspected idle-robot routine considers pending pickups within a Manhattan distance of three cells and attempts to find a route. Message broadcast and task bid routines are present. A complete distributed auction with task ownership and acknowledgements is not yet established.
Deadlock handling
The engine checks a wait-for relation for cycles. On detection, it clears a selected robot's route and changes its state to waiting. Tests must establish whether this restores progress and preserves task ownership.
Centralised versus decentralised coordination
The intended baseline is a central planner that resolves movement conflicts globally. The local approach should rely on nearby information and negotiation. Both must be tested with the same map, tasks, fleet size and network conditions. A validated comparison is still pending.
Repository structure
The uploaded archive contains an outer backend and a nested application. Use the nested application as the working root; the current GitHub layout may differ.
warehouse-robot-coordination/
├── backend/
│   ├── main.py
│   ├── api/routes.py
│   ├── database/models.py
│   ├── simulation/simulation_engine.py
│   └── test_engine.py
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── hooks/useStore.jsx
│   │   └── pages/
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── documentation/
├── experiments/
└── tests/
Getting started
Prerequisites
- Python 3 (a supported release compatible with FastAPI and Uvicorn)
- Node.js 20.19+ or a compatible supported LTS release, with npm
- Git and a browser
- VS Code (optional)
1. Clone the repository
git clone https://github.com/Inesh1181/warehouse.git
cd warehouse
If the repository is private, authenticate with an authorised GitHub account. Locate the directory containing both frontend/package.json and backend/main.py. In the uploaded archive this is warehouse-robot-coordination:
cd warehouse-robot-coordination
Skip that command if already in the application root.
2. Start the backend (terminal 1)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi "uvicorn[standard]"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8080
The inspected archive has a directory named requirements.txt, not a usable requirements file. If the latest repository supplies a valid dependency manifest, install from it instead. The command above installs the core dependencies identified in the snapshot.
- API documentation: http://127.0.0.1:8080/docs
- Health check: http://127.0.0.1:8080/health
3. Start the frontend (terminal 2)
From the same application root:
cd frontend
npm ci
npm run build
npm run dev
If the lockfile is inconsistent, review the dependency mismatch before using npm install to regenerate it. Open the address printed by Vite, normally http://127.0.0.1:5174. Keep both terminals running.
4. Check connectivity
Invoke-RestMethod http://127.0.0.1:8080/health
Invoke-RestMethod http://127.0.0.1:8080/api/status
Vite proxies /api and /health to port 8080. A healthy API alone does not establish that simulation movement works.
API reference
Routes below are declared in the inspected backend. Use /docs to check the current request and response schemas.
Method	Endpoint	Purpose
GET	/health	Service health
GET	/api/status	Simulation status
POST	/api/simulation/start	Start
POST	/api/simulation/pause	Pause
POST	/api/simulation/resume	Resume
POST	/api/simulation/stop	Stop
POST	/api/simulation/reset	Reset
POST	/api/simulation/set-speed	Set speed (speed query parameter)
POST	/api/robots/reset	Reset robots
POST	/api/tasks/create-manual	Manual task route
POST	/api/tasks/generate-random	Generate tasks
POST	/api/tasks/assign-auto	Assign tasks
POST	/api/tasks/cancel	Cancel (task_id query parameter)
GET	/api/coordination/state	Coordination state
GET	/api/coordination/messages	Messages
GET	/api/analytics/metrics	Metrics
GET	/api/analytics/export-csv	CSV export
POST	/api/experiments/run	Run experiment
GET	/api/experiments/list	Experiment history
DELETE	/api/experiments/{exp_id}	Delete experiment
GET	/api/warehouse/layout	Layout
POST	/api/warehouse/reset	Reset layout
POST	/api/communication/set-latency	Latency (latency query parameter)
POST	/api/communication/set-packet-loss	Packet loss (pct query parameter)


Demonstration workflow
1. Start both services and check API health.
2. Open the warehouse simulation and inspect the grid and robot state.
3. Generate tasks, assign them and start the simulation.
4. Observe whether robot positions change along valid routes and tasks complete.
5. Pause, resume and reset; check that the state changes accordingly.
6. Inspect coordination messages and analytics.
7. Try communication settings and verify their actual effects before presenting them as functional.
8. Run and save an experiment, then verify its history and export.
These are demonstration and acceptance steps, not a claim that every step currently passes.
Warehouse order-picking dataset
The team reports using [df_lines.csv](df_lines.csv), supplied as warehouse order-line data. The original publisher, collection method and redistribution licence have not been supplied; real-world provenance is not independently verified.
Statistic	Value
Order lines	5,000
Distinct orders	3,584
Distinct SKUs	1,050
Total pieces	5,425
Aisles	11
Distinct aisle-cell identifiers	205
Distinct date labels	16
Missing values	0


Fields: DATE, OrderNumber, SKU, PCS, ReferenceID, Location, Alley_Number, Cellule, Coord, AlleyCell, plus a row index.
Order	SKU	Qty	Aisle	Cell	Coordinates
3780678	399573	1	A11	19	[19.5, 21.0]
3780650	340308	1	A07	21	[32.5, 22.5]
3780649	399573	1	A11	19	[19.5, 21.0]


Dataset-to-simulation mapping
Use order lines as pickup requests, PCS as quantity, and location/aisle/cell/coordinates as spatial inputs. Map coordinates to valid grid cells and configure delivery stations separately. The CSV does not supply robot trajectories, deadlocks or communication measurements; those must be generated by the simulation. The reviewed code snapshot does not independently verify CSV ingestion or dataset-driven runs.

Place the CSV beside this README if redistribution is authorised. Otherwise retain it locally and document its original source and licence.
Evaluation and testing
Metric	Definition
Throughput	Completed tasks / elapsed simulation minutes
Deadlock frequency	Detected deadlock events per run
Message count	Actual simulated coordination messages
Collision count	Recorded conflicting movements
Task time	Completion timestamp minus creation timestamp


Suggested experiment matrix: 5, 15 and 30 robots where supported; normal network, delayed communication and dead zones after fault injection is implemented. Keep the map, task sequence, starting positions, duration and random seed identical for each pair of policy runs. Repeat runs and report failures as well as successes.

From the application root, the inspected snapshot includes a smoke-test script:
cd backend
..\.venv\Scripts\python.exe test_engine.py
Review the script before execution. Add automated assertions for valid paths, cell conflicts, task completion, deadlock recovery, API integration and experiment persistence. Run npm run build from frontend to detect compilation errors. A successful build does not prove runtime correctness.

No benchmark figures are published here because verified measurements have not been supplied.
Troubleshooting
Symptom	Action
Uvicorn missing	Install backend dependencies in the active environment
Frontend offline	Check /health, port 8080 and the Vite proxy
JSX closing-tag mismatch	Inspect the first reported component error and match opening/closing tags; rebuild
Empty dashboard	Inspect /api/status, browser network requests and simulation state
Port occupied	Stop the previous project process or update both server and proxy configuration consistently
Experiment history fails	Inspect backend errors and JSON storage permissions; back up existing data before changes


Limitations and roadmap
- Implement actual delayed/dropped message delivery and spatial dead zones; the inspected network routine contains placeholder branches.
- Validate centralised and local policies with repeatable experiments.
- Strengthen deadlock recovery and collision prevention with explicit tests.
- Improve the digital twin with actual route trails, congestion indicators and robot inspection.
- Add reproducible benchmark exports and verified screenshots after successful execution.
- Review authentication and CORS before any public deployment. This is a local simulation, not a safety-certified physical robot controller.
Do not commit .env files, credentials, personal database records, virtual environments, node_modules, generated dist or Python caches. No software licence is asserted here; check the repository for its licence before redistribution.
Team and references
Group G14 — Lovely Professional University
- Inesh Pal Singh
- Arshpreet Singh
- Course: AI Foundation
- Faculty: Piyush Sharma
References:
- Smart India Hackathon 2026, SIH26123 (team-supplied problem statement).
- Hart, Nilsson and Raphael (1968), A Formal Basis for the Heuristic Determination of Minimum Cost Paths.
- FastAPI
- React
- Vite
- Project source
