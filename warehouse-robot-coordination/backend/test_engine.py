import sys
sys.path.insert(0, r'C:\Users\inesh\Desktop\warehouse\warehouse-robot-coordination\backend')

# Test 1: Import the module
import simulation.simulation_engine as se
print("Module imported OK")

# Test 2: Get the class
cls = se.SimulationEngine
print("Got class:", cls)

# Test 3: Create with 1x1
try:
    e = se.SimulationEngine(width=1, height=1)
    print("Created 1x1 engine, robots:", len(e.robots))
except Exception as ex:
    print("Error creating 1x1 engine:", ex)
    import traceback
    traceback.print_exc()

# Test 4: Create with 5x5
try:
    e = se.SimulationEngine(width=5, height=5, num_robots=1, num_tasks=1)
    print("Created 5x5 engine, robots:", len(e.robots), "tasks:", len(e.tasks))
except Exception as ex:
    print("Error creating 5x5 engine:", ex)
    import traceback
    traceback.print_exc()