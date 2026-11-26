import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

const initialMetrics = {
  totalRobots: 5,
  activeRobots: 0,
  idleRobots: 5,
  chargingRobots: 0,
  totalTasks: 0,
  completedTasks: 0,
  pendingTasks: 0,
  activeTasks: 0,
  congestionLevel: 0,
  recentEvents: 0,
  deadlocksDetected: 0,
  deadlocksRecovered: 0,
  collisionEvents: 0,
  messagesSent: 0,
};

export const useStore = create(
  persist(
    (set, get) => ({
      simulation: null,
      coordinationState: null,
      warehouseLayout: null,
      recentMessages: [],
      metrics: { ...initialMetrics },
      connected: false,

      setSimulation: (update) =>
        set((state) => {
          const nextSim =
            typeof update === "function" ? update(state.simulation) : update;
          return {
            simulation: nextSim,
            metrics: {
              ...state.metrics,
              totalRobots: Array.isArray(nextSim?.robots)
                ? nextSim.robots.length
                : Object.keys(nextSim?.robots || {}).length ||
                  state.metrics.totalRobots,
            },
          };
        }),

      setCoordinationState: (coordinationState) => set({ coordinationState }),
      setWarehouseLayout: (warehouseLayout) => set({ warehouseLayout }),
      setRecentMessages: (recentMessages) => set({ recentMessages }),

      setMetrics: (update) =>
        set((state) => ({
          metrics:
            typeof update === "function"
              ? update(state.metrics)
              : {
                  ...state.metrics,
                  ...update,
                },
        })),

      setConnected: (connected) => set({ connected }),

      onEvent: (event) =>
        set((state) => ({
          metrics: {
            ...state.metrics,
            recentEvents: state.metrics.recentEvents + 1,
            ...(event?.metrics || {}),
          },
        })),

      resetMetrics: () =>
        set({
          metrics: { ...initialMetrics },
        }),

      clearStore: () =>
        set({
          simulation: null,
          coordinationState: null,
          warehouseLayout: null,
          recentMessages: [],
          metrics: { ...initialMetrics },
          connected: false,
        }),

      reset: () =>
        set((state) => ({
          metrics: {
            ...initialMetrics,
            totalRobots: Array.isArray(state.simulation?.robots)
              ? state.simulation.robots.length
              : Object.keys(state.simulation?.robots || {}).length || 5,
          },
        })),
    }),
    {
      name: "warehouse-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        metrics: state.metrics,
      }),
    }
  )
);
