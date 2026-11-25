
import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"

const initialMetrics = {
  totalRobots: 5,
  activeRobots: 0,
  idleRobots: 5,
  chargingRobots: 0,
  totalTasks: 0,
  completedTasks: 0,
  pendingTasks: 0,
  congestionLevel: 0,
  recentEvents: 0,
  activeTasks: 0,
  deadlocksDetected: 0,
  deadlocksRecovered: 0
}

export const useStore = create(
  persist(
    (set, get) => ({
      // Simulation state
      simulation: null,

      // Metrics
      metrics: { ...initialMetrics },

      // Connection status
      connected: false,

      // Simulation actions
      setSimulation: (simulation) => {
        set({
          simulation,
          metrics: {
            ...get().metrics,
            totalRobots: Array.isArray(simulation?.robots)
              ? simulation.robots.length
              : Object.keys(simulation?.robots || {}).length
          }
        })
      },

      // Update metrics using an object or updater function
      setMetrics: (update) =>
        set((state) => ({
          metrics:
            typeof update === "function"
              ? update(state.metrics)
              : {
                  ...state.metrics,
                  ...update
                }
        })),

      // Connection status
      setConnected: (connected) =>
        set({ connected }),

      // Event handling
      onEvent: (event) =>
        set((state) => ({
          metrics: {
            ...state.metrics,
            recentEvents: state.metrics.recentEvents + 1,
            ...(event?.metrics || {})
          }
        })),

      // Clear metrics without destroying the simulation instance
      resetMetrics: () =>
        set({
          metrics: { ...initialMetrics }
        }),

      // Full store reset
      clearStore: () =>
        set({
          simulation: null,
          metrics: { ...initialMetrics },
          connected: false
        }),

      // Compatibility with existing reset() calls
      reset: () =>
        set((state) => ({
          metrics: {
            ...initialMetrics,
            totalRobots: Array.isArray(state.simulation?.robots)
              ? state.simulation.robots.length
              : Object.keys(state.simulation?.robots || {}).length
          }
        }))
    }),
    {
      name: "warehouse-storage",
      storage: createJSONStorage(() => localStorage),

      // Never serialize the simulation engine instance.
      partialize: (state) => ({
        metrics: state.metrics
      })
    }
  )
)
