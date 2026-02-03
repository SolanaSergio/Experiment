import { ConnectionGene, NodeGene, NodeType } from './Gene';
import type { ISerializedGenome, ISerializedNodeGene, ISerializedConnectionGene } from './SerializationTypes';

export class Genome {
    public nodes: NodeGene[] = [];
    public connections: ConnectionGene[] = [];
    public fitness: number = 0;
    public adjustedFitness: number = 0;

    constructor() { }

    clone(): Genome {
        const copy = new Genome();
        copy.nodes = this.nodes.map(n => n.clone());
        copy.connections = this.connections.map(c => c.clone());
        copy.fitness = this.fitness;
        return copy;
    }

    toJSON(): ISerializedGenome {
        return {
            nodes: this.nodes.map(n => n.toJSON()),
            connections: this.connections.map(c => c.toJSON()),
            fitness: this.fitness
        };
    }

    static fromJSON(json: ISerializedGenome): Genome {
        const gene = new Genome();
        gene.nodes = json.nodes.map((n: ISerializedNodeGene) => NodeGene.fromJSON(n));
        gene.connections = json.connections.map((c: ISerializedConnectionGene) => ConnectionGene.fromJSON(c));
        gene.fitness = json.fitness;
        return gene;
    }

    addNode(node: NodeGene) {
        this.nodes.push(node);
    }

    addConnection(connection: ConnectionGene) {
        this.connections.push(connection);
    }

    // Mutation: Perturb weights
    mutateWeights(power: number) {
        for (const conn of this.connections) {
            if (Math.random() < 0.8) { // 80% chance to perturb
                conn.weight += (Math.random() * 2 - 1) * power;
            } else { // 20% chance to replace
                conn.weight = (Math.random() * 2 - 1);
            }

            // Clamp weights
            if (conn.weight > 20) conn.weight = 20;
            if (conn.weight < -20) conn.weight = -20;
        }
    }

    // Mutation: Add Connection
    // Note: Actual logic heavily relies on global innovation history, usually passed from Controller
    // Here we provide the logic given correct innovation numbers
    mutateAddConnection(inNodeId: number, outNodeId: number, innovation: number, weight: number): boolean {
        // Check if connection already exists
        for (const conn of this.connections) {
            if (conn.inNode === inNodeId && conn.outNode === outNodeId) return false;
        }

        // Validity checks (e.g. no self loops if desired, no recursive if feed-forward only)
        // For now, we allow recurrent

        const newConn = new ConnectionGene(inNodeId, outNodeId, weight, true, innovation);
        this.connections.push(newConn);
        return true;
    }

    // Mutation: Add Node
    // Splits a connection into two
    mutateAddNode(connIndex: number, newNodeId: number, innovation1: number, innovation2: number): boolean {
        const conn = this.connections[connIndex];
        if (!conn.enabled) return false;

        conn.enabled = false; // Disable old connection

        const inNode = this.getNode(conn.inNode);
        const outNode = this.getNode(conn.outNode);

        if (!inNode || !outNode) return false;

        // Create new node at midpoint (visual helper)
        const newNode = new NodeGene(newNodeId, NodeType.HIDDEN, (inNode.x + outNode.x) / 2, (inNode.y + outNode.y) / 2 + (Math.random() * 0.1 - 0.05));
        this.nodes.push(newNode);

        // Link in -> New -> Out
        // In -> New (weight 1.0)
        const conn1 = new ConnectionGene(inNode.id, newNode.id, 1.0, true, innovation1);

        // New -> Out (previous weight)
        const conn2 = new ConnectionGene(newNode.id, outNode.id, conn.weight, true, innovation2);

        this.connections.push(conn1);
        this.connections.push(conn2);

        return true;
    }

    getNode(id: number): NodeGene | undefined {
        return this.nodes.find(n => n.id === id);
    }

    // Crossover (breeding)
    static crossover(parent1: Genome, parent2: Genome): Genome {
        const child = new Genome();

        // Parents: 1 is fitter
        let p1 = parent1;
        let p2 = parent2;
        if (p2.fitness > p1.fitness) {
            p1 = parent2;
            p2 = parent1;
        }

        // Inherit Nodes from fittest
        // (Simplification implies topology is relatively compatible or we merge nodes)
        // Standard NEAT usually inherits all nodes from fittest, or union. 
        // We will inherit from fittest to avoid disjoint node structures failing
        child.nodes = p1.nodes.map(n => n.clone());

        // Match connection genes by innovation
        const p1Genes = new Map<number, ConnectionGene>();
        p1.connections.forEach(c => p1Genes.set(c.innovation, c));

        const p2Genes = new Map<number, ConnectionGene>();
        p2.connections.forEach(c => p2Genes.set(c.innovation, c));

        // Iterate all innovations in parent 1 (fittest)
        // Disjoint/Excess genes from fittest are inherited.
        // Matching genes are inherited randomly.
        // Disjoint/Excess from Loser are discarded.

        for (const [inno, gene1] of p1Genes) {
            const gene2 = p2Genes.get(inno);

            if (gene2) {
                // Matching gene: inherit randomly
                if (Math.random() < 0.5) {
                    child.addConnection(gene1.clone());
                } else {
                    child.addConnection(gene2.clone());
                }

                // If either parent is disabled, chance to disable child
                if (!gene1.enabled || !gene2.enabled) {
                    if (Math.random() < 0.75) {
                        child.connections[child.connections.length - 1].enabled = false;
                    }
                }
            } else {
                // Disjoint/Excess in fittest: inherit
                child.addConnection(gene1.clone());
            }
        }

        return child;
    }

    // Compatibility Distance
    static distance(g1: Genome, g2: Genome, c1: number = 1.0, c2: number = 1.0, c3: number = 0.4): number {
        let matching = 0;
        let disjoint = 0;
        let excess = 0;
        let weightDiff = 0;

        // Sort by innovation
        const c1Genes = [...g1.connections].sort((a, b) => a.innovation - b.innovation);
        const c2Genes = [...g2.connections].sort((a, b) => a.innovation - b.innovation);

        let i1 = 0;
        let i2 = 0;



        while (i1 < c1Genes.length && i2 < c2Genes.length) {
            const gene1 = c1Genes[i1];
            const gene2 = c2Genes[i2];

            if (gene1.innovation === gene2.innovation) {
                matching++;
                weightDiff += Math.abs(gene1.weight - gene2.weight);
                i1++;
                i2++;
            } else if (gene1.innovation < gene2.innovation) {
                disjoint++;
                i1++;
            } else {
                disjoint++;
                i2++;
            }
        }

        // Count remaining as excess
        excess = (c1Genes.length - i1) + (c2Genes.length - i2);

        const N = Math.max(c1Genes.length, c2Genes.length);
        const divN = N < 20 ? 1 : N; // For small genomes, don't normalize heavily

        return (c1 * excess / divN) + (c2 * disjoint / divN) + (c3 * (matching > 0 ? weightDiff / matching : 0));
    }
}
