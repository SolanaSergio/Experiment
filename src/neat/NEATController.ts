import { Genome } from './Genome';
import { Species } from './Species';
import { ConnectionGene, NodeGene, NodeType } from './Gene';
import type { ISerializedNEATState, ISerializedSpecies } from './SerializationTypes';

export class NEATController {
    public populationSize: number;
    public genomes: Genome[] = [];
    public species: Species[] = [];
    public generation: number = 0;

    // Innovation History
    private globalInnovation: number = 0;
    private innovationHistory: Map<string, number> = new Map(); // Key: "inNode-outNode", Value: InnovationID

    // Config
    public C1: number = 1.0;
    public C2: number = 1.0;
    public C3: number = 0.4;
    public COMPATIBILITY_THRESHOLD: number = 3.0;
    public MUTATION_RATE: number = 0.8;
    public ADD_NODE_RATE: number = 0.03;
    public ADD_CONN_RATE: number = 0.05;
    public CULL_RATE: number = 0.5;
    public ELITE_COUNT: number = 1; // Elites to keep per species (best practice: 1–2)

    constructor(inputSize: number, outputSize: number, populationSize: number) {
        this.populationSize = populationSize;
        this.initializePopulation(inputSize, outputSize);
    }

    private initializePopulation(inputs: number, outputs: number) {
        for (let i = 0; i < this.populationSize; i++) {
            const g = new Genome();

            // Create Input Nodes
            for (let j = 0; j < inputs; j++) {
                g.addNode(new NodeGene(j, NodeType.INPUT, 0, (j + 1) / (inputs + 1)));
            }

            // Create Output Nodes
            for (let j = 0; j < outputs; j++) {
                g.addNode(new NodeGene(inputs + j, NodeType.OUTPUT, 1, (j + 1) / (outputs + 1)));
            }

            // Fully connect initially (optional, but good for starting)
            // Or start empty. Standard NEAT often starts empty or fully connected.
            // Let's do random connection for variety
            // Let's do random connection for variety
            for (let inNode = 0; inNode < inputs; inNode++) {
                for (let outNode = 0; outNode < outputs; outNode++) {
                    const key = `${inNode}-${inputs + outNode}`;
                    let innovationId = this.innovationHistory.get(key);
                    if (innovationId === undefined) {
                        innovationId = ++this.globalInnovation;
                        this.innovationHistory.set(key, innovationId);
                    }

                    // 50% chance to start connected
                    if (Math.random() < 0.5) {
                        const weight = Math.random() * 2 - 1;
                        g.addConnection(new ConnectionGene(inNode, inputs + outNode, weight, true, innovationId));
                    }
                }
            }

            this.genomes.push(g);
        }
        this.speciate();
    }

    getInnovation(inNode: number, outNode: number): number {
        const key = `${inNode}-${outNode}`;
        if (this.innovationHistory.has(key)) {
            return this.innovationHistory.get(key)!;
        }
        this.globalInnovation++;
        this.innovationHistory.set(key, this.globalInnovation);
        return this.globalInnovation;
    }

    speciate() {
        // Clear species members (keep representatives)
        this.species.forEach(s => s.genomes = []);

        // Assign genomes
        for (const g of this.genomes) {
            let found = false;
            for (const s of this.species) {
                const d = Genome.distance(g, s.representative, this.C1, this.C2, this.C3);
                if (d < this.COMPATIBILITY_THRESHOLD) {
                    s.addGenome(g);
                    found = true;
                    break;
                }
            }

            if (!found) {
                // Create new species
                const newSpecies = new Species(this.species.length + 1, g);
                this.species.push(newSpecies);
            }
        }

        // Remove empty species
        this.species = this.species.filter(s => s.genomes.length > 0);
    }

    evolve() {
        this.generation++;

        // 1. Evaluate Fitness (Assumed done externally before calling evolve)
        // 2. Speciate (Already maintained, but good to re-check if done dynamically)
        // Note: Speciation usually happens AFTER breeding new generation in some implementations, 
        // OR we speciate the current generation to select parents. 
        // We will assume `speciate` was called on initialization, and we maintain it.

        // 3. Sort and Cull Species
        this.species.forEach(s => {
            s.sortGenomes();
            s.cull(this.CULL_RATE);
        });

        // 4. Remove stagnant species (optional, maybe later)

        // 5. Explicit Fitness Sharing / Offspring Count
        let totalAvgFitness = 0;
        this.species.forEach(s => {
            s.calculateAverageFitness();
            totalAvgFitness += s.averageFitness;
        });

        // 6. Reproduction
        const nextGen: Genome[] = [];

        for (const s of this.species) {
            // How many babies regarding global average?
            const offspringCount = Math.floor((s.averageFitness / totalAvgFitness) * this.populationSize) || 1;

            // Elitism: Keep top ELITE_COUNT per species (research best practice)
            for (let e = 0; e < this.ELITE_COUNT && e < s.genomes.length; e++) {
                nextGen.push(s.genomes[e].clone());
            }

            for (let i = 0; i < offspringCount; i++) {
                if (nextGen.length >= this.populationSize) break;

                let child: Genome;

                // Crossover
                if (Math.random() < 0.75 && s.genomes.length > 1) { // 75% sexual reproduction
                    const p1 = s.selectParent();
                    const p2 = s.selectParent();
                    child = Genome.crossover(p1, p2);
                } else { // Asexual
                    child = s.selectParent().clone();
                }

                // Mutation
                if (Math.random() < this.MUTATION_RATE) {
                    child.mutateWeights(2.0); // Power
                }

                if (Math.random() < this.ADD_CONN_RATE) {
                    // Try to add connection
                    // Randomly pick two nodes
                    const node1 = child.nodes[Math.floor(Math.random() * child.nodes.length)];
                    const node2 = child.nodes[Math.floor(Math.random() * child.nodes.length)];

                    if (node1.type !== NodeType.OUTPUT && node2.type !== NodeType.INPUT && node1.id !== node2.id) {
                        const inno = this.getInnovation(node1.id, node2.id);
                        child.mutateAddConnection(node1.id, node2.id, inno, Math.random() * 2 - 1);
                    }
                }

                if (Math.random() < this.ADD_NODE_RATE) {
                    if (child.connections.length > 0) {
                        const connIndex = Math.floor(Math.random() * child.connections.length);
                        // Make new node ID (global unique ideally, but per-genome unique ok if mapped)
                        // Simplified: Max ID + 1
                        const maxId = child.nodes.reduce((max, n) => Math.max(max, n.id), 0);
                        const newId = maxId + 1;

                        const conn = child.connections[connIndex];
                        const inno1 = this.getInnovation(conn.inNode, newId);
                        const inno2 = this.getInnovation(newId, conn.outNode);

                        child.mutateAddNode(connIndex, newId, inno1, inno2);
                    }
                }

                nextGen.push(child);
            }
        }

        // Fill remaining if rounding errors
        while (nextGen.length < this.populationSize) {
            if (this.species.length > 0) {
                const s = this.species[Math.floor(Math.random() * this.species.length)];
                nextGen.push(s.selectParent().clone());
            } else {
                // Fallback
                nextGen.push(new Genome());
            }
        }

        this.genomes = nextGen;
        this.speciate(); // Classify new generation
    }
    exportState(): ISerializedNEATState {
        return {
            generation: this.generation,
            globalInnovation: this.globalInnovation,
            // Convert Map to Array for JSON serialization
            innovationHistory: Array.from(this.innovationHistory.entries()),
            species: this.species.map(s => s.toJSON()),
            populationSize: this.populationSize
        };
    }

    importState(data: ISerializedNEATState) {
        this.generation = data.generation;
        this.globalInnovation = data.globalInnovation;
        this.populationSize = data.populationSize;

        // Reconstruct Innovation History
        this.innovationHistory = new Map(data.innovationHistory);

        // Reconstruct Species and Population
        this.species = data.species.map((s: ISerializedSpecies) => Species.fromJSON(s));

        // Flatten genomes from species to rebuild main population array
        this.genomes = [];
        this.species.forEach(s => {
            this.genomes.push(...s.genomes);
        });

        // Explicitly sort genomes to align with species structure if needed, 
        // but rebuilding `this.genomes` from species is enough to resume evolution.

        // Ensure we have correct population size if it changed (trim or pad if needed, but for now specific load)
    }
}
