import { Genome } from '../neat/Genome';
import { ConnectionGene, NodeGene, NodeType } from '../neat/Gene';

export interface HiveMindState {
    masterGenome: ReturnType<Genome['toJSON']>;
    generation: number;
    totalExperience: number;
    learningRate: number;
    sigma: number;
    bestFitness: number;
    allTimeBest: number;
}

export class HiveMind {
    public masterGenome: Genome;
    public generation: number = 0;
    public totalExperience: number = 0;
    public learningRate: number = 0.01;
    public sigma: number = 0.1;
    public bestFitness: number = 0;
    public allTimeBest: number = 0;
    
    private perturbations: Map<string, number[]> = new Map();
    
    constructor(inputSize: number, outputSize: number) {
        this.masterGenome = this.createInitialGenome(inputSize, outputSize);
    }
    
    private createInitialGenome(inputs: number, outputs: number): Genome {
        const g = new Genome();
        let innovation = 0;
        
        for (let i = 0; i < inputs; i++) {
            g.addNode(new NodeGene(i, NodeType.INPUT, 0, (i + 1) / (inputs + 1)));
        }
        
        for (let i = 0; i < outputs; i++) {
            g.addNode(new NodeGene(inputs + i, NodeType.OUTPUT, 1, (i + 1) / (outputs + 1)));
        }
        
        for (let i = 0; i < inputs; i++) {
            for (let o = 0; o < outputs; o++) {
                const conn = new ConnectionGene(i, inputs + o, 0, true, ++innovation);
                g.addConnection(conn);
            }
        }
        
        return g;
    }
    
    getWorkerGenome(creatureId: string): Genome {
        const worker = this.masterGenome.clone();
        const epsilon: number[] = [];
        
        for (const conn of worker.connections) {
            const noise = this.gaussian() * this.sigma;
            epsilon.push(noise);
            conn.weight += noise;
        }
        
        this.perturbations.set(creatureId, epsilon);
        return worker;
    }
    
    updateFromRollouts(results: { id: string; fitness: number }[]) {
        if (results.length === 0) return;
        
        const fitnesses = results.map(r => r.fitness);
        const mean = fitnesses.reduce((a, b) => a + b, 0) / fitnesses.length;
        const std = Math.sqrt(fitnesses.reduce((a, f) => a + (f - mean) ** 2, 0) / fitnesses.length) || 1;
        
        const normalized = results.map(r => ({
            id: r.id,
            fitness: (r.fitness - mean) / std
        }));
        
        const numWeights = this.masterGenome.connections.length;
        const gradient: number[] = new Array(numWeights).fill(0);
        
        for (const { id, fitness } of normalized) {
            const epsilon = this.perturbations.get(id);
            if (!epsilon) continue;
            
            for (let i = 0; i < numWeights; i++) {
                gradient[i] += fitness * epsilon[i];
            }
        }
        
        const scale = this.learningRate / (results.length * this.sigma);
        for (let i = 0; i < this.masterGenome.connections.length; i++) {
            this.masterGenome.connections[i].weight += scale * gradient[i];
            this.masterGenome.connections[i].weight = Math.max(-20, Math.min(20, this.masterGenome.connections[i].weight));
        }
        
        this.bestFitness = Math.max(...fitnesses);
        this.allTimeBest = Math.max(this.allTimeBest, this.bestFitness);
        this.totalExperience += fitnesses.reduce((a, b) => a + b, 0);
        this.generation++;
        
        this.perturbations.clear();
    }
    
    private gaussian(): number {
        let u = 0, v = 0;
        while (u === 0) u = Math.random();
        while (v === 0) v = Math.random();
        return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    }
    
    proposeTopologyMutation(): void {
        if (Math.random() < 0.02 && this.masterGenome.connections.length > 0) {
            const connIdx = Math.floor(Math.random() * this.masterGenome.connections.length);
            const conn = this.masterGenome.connections[connIdx];
            if (!conn.enabled) return;
            
            const maxId = this.masterGenome.nodes.reduce((max, n) => Math.max(max, n.id), 0);
            const newId = maxId + 1;
            const maxInno = this.masterGenome.connections.reduce((max, c) => Math.max(max, c.innovation), 0);
            
            this.masterGenome.mutateAddNode(connIdx, newId, maxInno + 1, maxInno + 2);
        }
        
        if (Math.random() < 0.05) {
            const nodes = this.masterGenome.nodes;
            const n1 = nodes[Math.floor(Math.random() * nodes.length)];
            const n2 = nodes[Math.floor(Math.random() * nodes.length)];
            
            if (n1.type !== NodeType.OUTPUT && n2.type !== NodeType.INPUT && n1.id !== n2.id) {
                const maxInno = this.masterGenome.connections.reduce((max, c) => Math.max(max, c.innovation), 0);
                this.masterGenome.mutateAddConnection(n1.id, n2.id, maxInno + 1, 0);
            }
        }
    }
    
    exportState(): HiveMindState {
        return {
            masterGenome: this.masterGenome.toJSON(),
            generation: this.generation,
            totalExperience: this.totalExperience,
            learningRate: this.learningRate,
            sigma: this.sigma,
            bestFitness: this.bestFitness,
            allTimeBest: this.allTimeBest
        };
    }
    
    importState(state: HiveMindState): void {
        this.masterGenome = Genome.fromJSON(state.masterGenome);
        this.generation = state.generation;
        this.totalExperience = state.totalExperience;
        this.learningRate = state.learningRate ?? 0.01;
        this.sigma = state.sigma ?? 0.1;
        this.bestFitness = state.bestFitness ?? 0;
        this.allTimeBest = state.allTimeBest ?? 0;
    }
}
