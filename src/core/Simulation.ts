import RAPIER from '@dimforge/rapier2d-compat';
import { Creature } from './Creature';
import { PhysicsWorld } from './PhysicsWorld';
import { NEATController } from '../neat/NEATController';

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
    diversity: number;
    avgNodes: number;
    avgConnections: number;
}

export class Simulation {
    physics: PhysicsWorld;
    creatures: Creature[] = [];
    populationSize: number = 50;
    generation: number = 1;

    // NEAT Controller
    neat: NEATController;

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
        this.neat = new NEATController(13, 4, this.populationSize);
    }

    async init() {
        await this.physics.init();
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

    // Main Loop
    update() {
        if (!this.isRunning || !this.physics.world) return;

        this.physics.step();

        this.creatures.forEach(c => c.update(this.physics.world!));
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
            history: this.fitnessHistory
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
    }

    spawnGeneration(previousCreatures?: Creature[]) {
        if (!this.physics.world) return;

        // Evolutionary Strategy
        if (previousCreatures && previousCreatures.length > 0) {
            // Assign fitness to genomes
            previousCreatures.forEach(c => {
                c.genome.fitness = c.fitness;
            });

            // Sort to find best for stats
            previousCreatures.sort((a, b) => b.fitness - a.fitness);

            this.bestFitness = previousCreatures[0].fitness;
            this.avgFitness = previousCreatures.reduce((a, c) => a + c.fitness, 0) / previousCreatures.length;
            this.allTimeBest = Math.max(this.allTimeBest, this.bestFitness);
            this.fitnessHistory.push(this.bestFitness);

            // Record Stats
            // Nodes / Connections
            let totalNodes = 0;
            let totalConns = 0;
            previousCreatures.forEach(c => {
                totalNodes += c.genome.nodes.length;
                totalConns += c.genome.connections.filter(con => con.enabled).length;
            });

            this.generationRecords.push({
                gen: this.generation,
                best: this.bestFitness,
                avg: this.avgFitness,
                worst: previousCreatures[previousCreatures.length - 1].fitness,
                diversity: this.neat.species.length,
                avgNodes: totalNodes / previousCreatures.length,
                avgConnections: totalConns / previousCreatures.length
            });

            // Evolve NEAT
            this.neat.evolve();

            this.generation++;

            // Auto-Save every generation (or every 5 if too heavy, but JSON is small for now)
            this.saveHiveMind().then(() => {
                // Optional: Flash UI or log
            });

            // Cleanup
            previousCreatures.forEach(c => c.dispose(this.physics.world!));
        }

        this.creatures = [];

        // Determine if we are starting fresh or from evolved genomes
        // neat.genomes has the new population ready
        const genomes = this.neat.genomes;

        for (let i = 0; i < genomes.length; i++) {
            const genome = genomes[i];
            const c = new Creature(this.physics.world, 120, 550, genome);
            if (i === 0 && previousCreatures) {
                // Mark the first one as Elite/Champ for visual flair if desired (approximation)
                c.isElite = true;
            }
            this.creatures.push(c);
        }
    }

    getStats(): SimulationStats {
        const alive = this.creatures.filter(c => !c.isDead);
        const avgEnergy = alive.reduce((a, c) => a + c.energy, 0) / (alive.length || 1);
        const avgSpeed = alive.reduce((a, c) => a + c.speed, 0) / (alive.length || 1);
        const topSpeed = Math.max(...this.creatures.map(c => c.speed), 0);

        // Approximate diversity by species count
        const diversity = this.neat.species.length;

        return {
            generation: this.generation,
            bestFitness: this.bestFitness,
            avgFitness: this.avgFitness,
            aliveCount: alive.length,
            totalPopulation: this.populationSize,
            eliteCount: 1,
            mutationRate: this.neat.MUTATION_RATE,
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