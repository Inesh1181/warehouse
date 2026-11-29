# Real Warehouse & MAPF Datasets

This folder stores the external real-world and academic benchmark datasets used by `SimulationEngine` (`backend/simulation/simulation_engine.py`).

## 1. Real Warehouse Order-Picking Lines (`df_lines.csv`)
- **Source**: `samirsaci/picking-route` (`static/in/df_lines.csv`)
- **Size**: `5,000` order-picking lines across `3,584` unique customer orders, `1,050` unique SKUs, and `11` warehouse alleys (`A01`–`A11`).
- **Columns**: `DATE`, `OrderNumber`, `SKU`, `PCS`, `ReferenceID`, `Location`, `Alley_Number`, `Cellule`, `Coord` (`[x, y]` in `x ∈ [15.25, 52.0]`, `y ∈ [6.0, 22.5]`), `AlleyCell`.
- **Integration**: `SimulationEngine._load_real_wms_tasks()` maps each order line's real 2D `Coord` onto the 30×20 grid (`pickup_location`), assigns a cross-warehouse packing dock (`delivery_location`), derives priority from `PCS`, and preserves `order_number`, `sku`, `pcs`, `location_code`, `alley_cell`, and `order_date` on each task.

## 2. MovingAI Lab MAPF Warehouse Benchmark (`warehouse-10-20-10-2-1`)
- **Source**: Nathan Sturtevant's MovingAI Lab MAPF Benchmarks (`warehouse-10-20-10-2-1.map` and `warehouse-10-20-10-2-1-random-1.scen`, mirrored from `ShuaiZhou302/PP-SIPP/demo`).
- **Size**: `161×63` grid map and `1,000` standard multi-agent start/goal scenarios.
- **Integration**: `SimulationEngine._load_movingai_tasks()` scales scenario start/goal pairs onto the active grid when `dataset="movingai_mapf"` is selected via `POST /api/dataset/load` or `POST /api/coordination/compare`.
