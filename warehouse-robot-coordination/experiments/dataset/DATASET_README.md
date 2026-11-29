# Warehouse Robot Fleet Coordination — Simulation Traces & Benchmarks

This directory contains structured execution traces exported directly from `SimulationEngine` running on the real WMS order-picking dataset (`experiments/real_dataset/df_lines.csv`, 5,000 order lines).

## Files Included

| File | Records | Description |
|---|---|---|
| `warehouse_grid_layout.csv` | 600 cells | Complete 30×20 warehouse grid (`x`, `y`, `cell_type`, `obstacle`, `traversable`, `is_station`). |
| `warehouse_tasks_dataset.csv` | 12 tasks | Real WMS order tasks (`order_number`, `sku`, `pcs`, `location_code`, `alley_cell`, `order_date`) mapped to pickup/delivery cells and completion ticks. |
| `robot_telemetry_timeseries.csv` | 490 rows | Tick-by-tick telemetry for AMRs `R1`–`R5` across a 98-tick decentralised run (including a dynamic aisle block at tick 25 triggering 1 reroute). |
| `p2p_coordination_messages.csv` / `.jsonl` | 508 messages | Peer-to-peer inter-robot messages (`POSITION_UPDATE`, `TASK_BID`, `TASK_CLAIM`, `PRIORITY_NEGOTIATION`, `CONFLICT_ALERT`, `REROUTE_REQUEST`). |
| `benchmark_strategy_comparison.csv` / `.json` | 9 runs (3 workloads × 3 strategies) | Head-to-head comparison of `decentralized`, `stop_and_wait`, and `centralized` on `real_wms_orders` across `5R/10T` (37.3% faster), `5R/12T` (20.9% faster), and `10R/20T` (63.5% faster), all with 0 collisions. |
| `experiments_db_export.csv` | Stored DB rows | Export of saved runs from SQLite `backend/database/experiments.db`. |
