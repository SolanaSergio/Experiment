import { create } from 'zustand';
import { Simulation } from '../core/Simulation';
import type { SimulationStats, GenerationRecord } from '../core/Simulation';
import { Creature } from '../core/Creature';

interface SimulationStore {
    simulation: Simulation | null;
    isRunning: boolean;
    timeScale: number;
    selectedCreatureId: string | null;
    selectedCreature: Creature | null;

    stats: SimulationStats;
    generationHistory: GenerationRecord[];
    logs: { time: string; message: string; type: 'info' | 'success' | 'warning' | 'error' }[];

    creatures: {
        id: string;
        fitness: number;
        isDead: boolean;
        color: string;
        isElite: boolean;
        energy: number;
    }[];

    setSimulation: (sim: Simulation) => void;
    setTimeScale: (scale: number) => void;
    toggleRunning: () => void;
    selectCreature: (id: string) => void;
    updateStats: () => void;
    addLog: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
    reset: () => void;
}

const defaultStats: SimulationStats = {
    generation: 1,
    bestFitness: 0,
    avgFitness: 0,
    aliveCount: 0,
    totalPopulation: 50,
    eliteCount: 0,
    mutationRate: 0.8,
    speciesDiversity: 0,
    avgEnergy: 100,
    avgSpeed: 0,
    topSpeed: 0
};

export const useSimulationStore = create<SimulationStore>((set, get) => ({
    simulation: null,
    isRunning: true,
    timeScale: 1,
    selectedCreatureId: null,
    selectedCreature: null,
    stats: defaultStats,
    generationHistory: [],
    logs: [],
    creatures: [],

    setSimulation: (sim) => set({ simulation: sim }),

    setTimeScale: (scale) => {
        set({ timeScale: scale });
    },

    toggleRunning: () => {
        const sim = get().simulation;
        const isRunning = get().isRunning;
        if (sim) {
            sim.toggleRunning();
        }
        set({ isRunning: !isRunning });
    },

    selectCreature: (id) => {
        const sim = get().simulation;
        if (!sim) return;

        const creature = sim.creatures.find(c => c.id === id);
        set({
            selectedCreatureId: id,
            selectedCreature: creature || null
        });
    },

    updateStats: () => {
        const sim = get().simulation;
        if (!sim) return;

        const stats = sim.getStats();
        const creatures = sim.creatures.map(c => ({
            id: c.id,
            fitness: c.fitness,
            isDead: c.isDead,
            color: c.color,
            isElite: c.isElite,
            energy: c.energy
        }));

        let selectedCreature = get().selectedCreature;
        const selectedId = get().selectedCreatureId;

        if (selectedId) {
            const found = sim.creatures.find(c => c.id === selectedId);
            if (found) {
                selectedCreature = found;
            } else {
                // Selected creature no longer in sim (e.g. after spawn) – clear to avoid using disposed body
                selectedCreature = null;
            }
        } else if (sim.creatures.length > 0) {
            const best = [...sim.creatures].sort((a, b) => b.fitness - a.fitness)[0];
            selectedCreature = best;
            set({ selectedCreatureId: best.id });
        }

        set({
            stats,
            creatures,
            generationHistory: sim.generationRecords,
            selectedCreature,
            ...(selectedCreature === null && selectedId != null ? { selectedCreatureId: null } : {})
        });
    },

    addLog: (message, type = 'info') => {
        const time = new Date().toLocaleTimeString('en-US', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        set(state => ({
            logs: [{ time, message, type }, ...state.logs].slice(0, 50)
        }));
    },

    reset: () => {
        const sim = get().simulation;
        if (sim) sim.stop();
        set({
            simulation: null,
            isRunning: true,
            selectedCreatureId: null,
            selectedCreature: null,
            stats: defaultStats,
            generationHistory: [],
            logs: [],
            creatures: []
        });
    }
}));
