import RAPIER from '@dimforge/rapier2d-compat';
import { Creature } from './Creature';
import { PhysicsWorld } from './PhysicsWorld';
import { NEATController } from '../neat/NEATController';
import { HiveMind } from './HiveMind';
import type { SimulationConfig } from './SimulationConfig';
import { DEFAULT_CONFIG } from './SimulationConfig';

export interface SimulationStats {
    generation: number;
    bestFitness: number;
    avgFitness: number;
    aliveCount: number;
    totalPopulation: number;
    eliteCount: number;
    mutationRate: number;
    speciesDiversity: number;
    avgEnergy: number;
    avgSpeed: number;
    topSpeed: number;
}

export interface GenerationRecord {
    gen: number;
    best: number;
    avg: number;
    worst: number;
    median: number;
    p90: number;
    p10: number;
    diversity: number;
    avgNodes: number;
    avgConnections: number;
    topologyChange: boolean;
}

export class Simulation {
    physics: PhysicsWorld;
    creatures: Creature[] = [];
    generation: number = 1;

    // NEAT Controller
    neat: NEATController;

    // HiveMind (ES) Controller
    hiveMind: HiveMind;

    // Configuration
    config: SimulationConfig = { ...DEFAULT_CONFIG };

    bestFitness: number = 0;
    avgFitness: number = 0;
    allTimeBest: number = 0;

    fitnessHistory: number[] = [];
    generationRecords: GenerationRecord[] = [];

    private isRunning: boolean = true;

    // Server Config - Kept for future integration
    private API_URL = 'http://localhost:3001/api/brain';

    constructor() {
        this.physics = new PhysicsWorld();
        // 13 Inputs, 4 Outputs (TargetAngleL, TargetAngleR, StrengthL, StrengthR)
        this.neat = new NEATController(13, 4, this.config.populationSize);
        this.hiveMind = new HiveMind(13, 4);
        this.applyConfigToNEAT();
    }

    setConfig(partial: Partial<SimulationConfig>) {
        this.config = { ...this.config, ...partial };
        this.applyConfigToNEAT();
    }

    private applyConfigToNEAT() {
        this.neat.MUTATION_RATE = this.config.mutationRate;
        this.neat.ADD_NODE_RATE = this.config.addNodeRate;
        this.neat.ADD_CONN_RATE = this.config.addConnectionRate;
        this.neat.COMPATIBILITY_THRESHOLD = this.config.compatibilityThreshold;
        this.neat.CULL_RATE = this.config.cullRate;
        this.neat.ELITE_COUNT = this.config.eliteCount;

        this.hiveMind.learningRate = this.config.hiveMindLearningRate;
        this.hiveMind.sigma = this.config.hiveMindSigma;
    }

    async init() {
        await this.physics.init(this.config);
        this.initWorld();

        const loaded = await this.loadHiveMind();
        if (!loaded) {
            console.log("Starting Fresh Evolution...");
            this.spawnGeneration();
        } else {
            console.log("Resumed Hive Mind from Server.");
            // Genomes are already loaded into NEATController, just need to spawn bodies
            this.spawnGeneration();
        }
    }

    // Main Loop - IMPORTANT: Update creatures BEFORE physics step to avoid Rapier re-entrancy issues
    update() {
        if (!this.isRunning || !this.physics.world) return;

        try {
            // First: Update creatures (raycasts, neural processing, motor control)
            // This must happen BEFORE physics.step() to avoid "recursive use" errors in Rapier
            this.creatures.forEach(c => {
                if (!c.isDead) {
                    c.update(this.physics.world!);
                }
            });

            // Then: Step the physics simulation
            this.physics.step();
        } catch (e) {
            console.warn('Physics update error:', e);
        }
    }

    toggleRunning() {
        this.isRunning = !this.isRunning;
    }

    // Legacy Hive Mind or NEAT persistence can go here
    async saveHiveMind() {
        if (!this.neat) return;

        const data = {
            brain: this.neat.exportState(),
            generation: this.generation,
            bestFitness: this.bestFitness,
            history: this.fitnessHistory,
            config: this.config
        };

        try {
            const res = await fetch(this.API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (res.ok) {
                console.log("Hive Mind Saved successfully.");
            } else {
                console.error("Failed to save Hive Mind.");
            }
        } catch (e) {
            console.error("Server connection failed:", e);
        }
    }

    async loadHiveMind(): Promise<boolean> {
        try {
            const res = await fetch(this.API_URL);
            if (!res.ok) return false;

            const data = await res.json();
            if (!data || !data.brain) return false;

            console.log("Loading Hive Mind Data:", data);

            this.generation = data.generation || 1;
            this.bestFitness = data.bestFitness || 0;
            this.fitnessHistory = data.history || [];

            if (data.config) {
                this.config = { ...DEFAULT_CONFIG, ...data.config };
                this.applyConfigToNEAT();
            }

            this.neat.importState(data.brain);
            return true;
        } catch (e) {
            console.warn("Could not load Hive Mind (server might be down/empty):", e);
            return false;
        }
    }

    private initWorld() {
        if (!this.physics.world) return;

        // Ground
        const groundDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(7500, 680);
        const ground = this.physics.world.createRigidBody(groundDesc);
        const groundCol = RAPIER.ColliderDesc.cuboid(7500, 40)
            .setFriction(1.0)
            .setCollisionGroups(0x00010002); // Membership: 0001, Filter: 0002 (Creatures)
        this.physics.world.createCollider(groundCol, ground);

        // Wall Left
        this.physics.addBox(-50, 400, 100, 1000);

        // Track 1: Hurdles
        for (let i = 0; i < 6; i++) {
            const x = 1200 + i * 280;
            const height = 15 + i * 3;
            // Hurdle
            const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, 640 - height / 2);
            const body = this.physics.world.createRigidBody(bodyDesc);
            const col = RAPIER.ColliderDesc.cuboid(12.5, height / 2)
                .setFriction(0.8)
                .setCollisionGroups(0x00010002);
            this.physics.world.createCollider(col, body);
        }

        // Track 2: Steps
        for (let i = 0; i < 8; i++) {
            const x = 3000 + i * 250;
            const h = (i + 1) * 12;
            const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, 640 - h / 2);
            const body = this.physics.world.createRigidBody(bodyDesc);
            const col = RAPIER.ColliderDesc.cuboid(90, h / 2)
                .setFriction(1.0)
                .setCollisionGroups(0x00010002);
            this.physics.world.createCollider(col, body);
        }

        // Track 3: Mixed obstacles (research: terrain variety improves robustness)
        for (let i = 0; i < 5; i++) {
            const x = 5200 + i * 320;
            const height = 20 + (i % 2) * 10;
            const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, 640 - height / 2);
            const body = this.physics.world.createRigidBody(bodyDesc);
            const col = RAPIER.ColliderDesc.cuboid(40, height / 2)
                .setFriction(0.9)
                .setCollisionGroups(0x00010002);
            this.physics.world.createCollider(col, body);
        }
    }

    spawnGeneration(previousCreatures?: Creature[]) {
        if (!this.physics.world) return;

        if (previousCreatures && previousCreatures.length > 0) {
            previousCreatures.forEach(c => {
                c.genome.fitness = c.fitness;
            });

            previousCreatures.sort((a, b) => b.fitness - a.fitness);

            this.bestFitness = previousCreatures[0].fitness;
            this.avgFitness = previousCreatures.reduce((a, c) => a + c.fitness, 0) / previousCreatures.length;
            this.allTimeBest = Math.max(this.allTimeBest, this.bestFitness);
            this.fitnessHistory.push(this.bestFitness);

            let totalNodes = 0;
            let totalConns = 0;
            previousCreatures.forEach(c => {
                totalNodes += c.genome.nodes.length;
                totalConns += c.genome.connections.filter(con => con.enabled).length;
            });

            const sorted = previousCreatures.map(c => c.fitness).sort((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)];
            const p10 = sorted[Math.floor(sorted.length * 0.1)];
            const p90 = sorted[Math.floor(sorted.length * 0.9)];

            const diversity = this.config.useHiveMind ? 1 : this.neat.species.length;

            const prevRecord = this.generationRecords[this.generationRecords.length - 1];
            const prevAvgNodes = prevRecord ? prevRecord.avgNodes : 0;
            const prevAvgConns = prevRecord ? prevRecord.avgConnections : 0;
            const currentAvgNodes = totalNodes / previousCreatures.length;
            const currentAvgConns = totalConns / previousCreatures.length;
            const topologyChange = Math.abs(currentAvgNodes - prevAvgNodes) > 0.1 ||
                                   Math.abs(currentAvgConns - prevAvgConns) > 0.5;

            this.generationRecords.push({
                gen: this.generation,
                best: this.bestFitness,
                avg: this.avgFitness,
                worst: previousCreatures[previousCreatures.length - 1].fitness,
                median,
                p90,
                p10,
                diversity,
                avgNodes: currentAvgNodes,
                avgConnections: currentAvgConns,
                topologyChange
            });

            if (this.config.useHiveMind) {
                const results = previousCreatures.map(c => ({ id: c.id, fitness: c.fitness }));
                this.hiveMind.updateFromRollouts(results);
                this.hiveMind.proposeTopologyMutation();
            } else {
                this.neat.evolve();
            }

            this.generation++;

            this.saveHiveMind().then(() => {});

            previousCreatures.forEach(c => c.dispose(this.physics.world!));
        }

        this.creatures = [];

        const SPAWN_SPACING = this.config.spawnSpacing;
        const SPAWN_LANES = 5;
        const LANE_OFFSET = 20;

        if (this.config.useHiveMind) {
            for (let i = 0; i < this.config.populationSize; i++) {
                const creatureId = `hm-${this.generation}-${i}`;
                const genome = this.hiveMind.getWorkerGenome(creatureId);
                const lane = i % SPAWN_LANES;
                const spawnX = 120 + (i * SPAWN_SPACING);
                const spawnY = 550 + (lane - SPAWN_LANES / 2) * LANE_OFFSET;
                const c = new Creature(this.physics.world, spawnX, spawnY, genome, this.config);
                c.id = creatureId;
                this.creatures.push(c);
            }
        } else {
            const genomes = this.neat.genomes;
            for (let i = 0; i < genomes.length; i++) {
                const genome = genomes[i];
                const lane = i % SPAWN_LANES;
                const spawnX = 120 + (i * SPAWN_SPACING);
                const spawnY = 550 + (lane - SPAWN_LANES / 2) * LANE_OFFSET;
                const c = new Creature(this.physics.world, spawnX, spawnY, genome, this.config);
                if (i === 0 && previousCreatures) {
                    c.isElite = true;
                }
                this.creatures.push(c);
            }
        }
    }

    getStats(): SimulationStats {
        const alive = this.creatures.filter(c => !c.isDead);
        const avgEnergy = alive.reduce((a, c) => a + c.energy, 0) / (alive.length || 1);
        const avgSpeed = alive.reduce((a, c) => a + c.speed, 0) / (alive.length || 1);
        const topSpeed = Math.max(...this.creatures.map(c => c.speed), 0);

        const diversity = this.config.useHiveMind ? 1 : this.neat.species.length;

        return {
            generation: this.generation,
            bestFitness: this.bestFitness,
            avgFitness: this.avgFitness,
            aliveCount: alive.length,
            totalPopulation: this.config.populationSize,
            eliteCount: this.config.useHiveMind ? 0 : 1,
            mutationRate: this.config.useHiveMind ? this.hiveMind.sigma : this.neat.MUTATION_RATE,
            speciesDiversity: diversity,
            avgEnergy,
            avgSpeed,
            topSpeed
        };
    }

    isGenerationOver(): boolean {
        return this.creatures.every(c => c.isDead);
    }

    stop() {
        this.physics.clear();
        this.creatures = [];
    }
}