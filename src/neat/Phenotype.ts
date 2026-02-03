import { Genome } from './Genome';
import { NodeType } from './Gene';

interface Node {
    id: number;
    type: NodeType;
    voltage: number;       // Membrane Potential
    lastSpikeTime: number; // For visualization
    fired: boolean;        // Did it spike in the last tick?
    firedPrev: boolean;    // Did it spike in the previous tick? (for propagation)
    refractoryTicksLeft: number; // Ticks until neuron can fire again (reduces burstiness)
    bias: number;
    incoming: Link[];
    depth: number;
}

interface Link {
    inNode: number;
    weight: number;
    enabled: boolean;
}

export class Phenotype {
    public nodes: Map<number, Node> = new Map();
    public inputOrder: number[] = [];
    public outputOrder: number[] = [];
    public triggerNodes: number[] = [];

    // Real-time trace data for visualization (reused to avoid GC)
    public lastTraceData: {
        tick: number;
        nodeFired: Map<number, boolean>;
        activeConnections: { inNode: number; outNode: number; magnitude: number }[];
    } = {
        tick: 0,
        nodeFired: new Map(),
        activeConnections: []
    };

    // LIF Parameters
    private DECAY = 0.85;      // Voltage decay per tick
    private THRESHOLD = 1.0;   // Firing threshold
    private RESTING = 0.0;     // Reset potential
    private REFRACTORY_TICKS: number; // 0 = disabled

    constructor(genome: Genome, options?: { refractoryTicks?: number }) {
        this.REFRACTORY_TICKS = options?.refractoryTicks ?? 0;
        // Build Nodes
        genome.nodes.forEach(ng => {
            this.nodes.set(ng.id, {
                id: ng.id,
                type: ng.type,
                voltage: this.RESTING,
                lastSpikeTime: -1000,
                fired: false,
                firedPrev: false,
                refractoryTicksLeft: 0,
                bias: 0,
                incoming: [],
                depth: ng.type === NodeType.INPUT ? 0 : (ng.type === NodeType.OUTPUT ? 1 : 0.5)
            });

            if (ng.type === NodeType.INPUT) this.inputOrder.push(ng.id);
            if (ng.type === NodeType.OUTPUT) this.outputOrder.push(ng.id);
        });

        this.inputOrder.sort((a, b) => a - b);
        this.outputOrder.sort((a, b) => a - b);

        // Build Connections
        genome.connections.forEach(cg => {
            if (!cg.enabled) return;
            const target = this.nodes.get(cg.outNode);
            if (target) {
                target.incoming.push({
                    inNode: cg.inNode,
                    weight: cg.weight,
                    enabled: cg.enabled
                });
            }
        });

        this.triggerNodes = Array.from(this.nodes.values())
            .filter(n => n.type !== NodeType.INPUT)
            .map(n => n.id);
    }

    // Returns array of 1s (fired) or 0s (didn't fire) for outputs
    activate(inputs: number[], timestamp: number): number[] {
        // 1. Save previous fired state, reset 'fired', decay, and update refractory
        this.triggerNodes.forEach(id => {
            const node = this.nodes.get(id);
            if (node) {
                node.firedPrev = node.fired;
                node.fired = false;
                node.voltage *= this.DECAY;
                if (node.refractoryTicksLeft > 0) node.refractoryTicksLeft--;
            }
        });

        // 2. Set Inputs
        for (let i = 0; i < Math.min(inputs.length, this.inputOrder.length); i++) {
            const node = this.nodes.get(this.inputOrder[i]);
            if (node) {
                node.voltage = inputs[i];
            }
        }

        // 3. Integrate Signals (Two-Pass for synchronous update simulation)
        // Pass 1: Calculate all incoming currents based on PREVIOUS firing state/voltage
        // Note: For Inputs, we use current voltage as direct injection.
        // For Hidden, we typically use *incoming spikes*.
        // Since we don't have a double-buffer for 'fired', we need to decide modification order.
        // If we compute in-place, one neuron might fire and immediately trigger its neighbor in same tick.
        // That is actually fine (avalanche), but might cause infinite loops if recurrent without delay.
        // SAFE APPROACH: Calculate all injections first, then apply.

        const currentInjections = new Map<number, number>();
        const activeConnections: { inNode: number; outNode: number; magnitude: number }[] = [];

        this.triggerNodes.forEach(id => {
            const node = this.nodes.get(id);
            if (!node) return;

            let injection = node.bias;

            for (const link of node.incoming) {
                const src = this.nodes.get(link.inNode);
                if (src) {
                    let contrib = 0;
                    if (src.type === NodeType.INPUT) {
                        // Inputs inject current continuously
                        contrib = src.voltage * link.weight * 0.5;
                    } else {
                        // Use previous tick's spike state for propagation
                        if (src.firedPrev) {
                            contrib = link.weight * 0.8;  // Spike impulse
                        }
                    }
                    injection += contrib;
                    
                    // Track active connections for visualization
                    if (Math.abs(contrib) > 0.1) {
                        activeConnections.push({ inNode: src.id, outNode: node.id, magnitude: contrib });
                    }
                }
            }
            currentInjections.set(id, injection);
        });

        // 4. Apply Injections & Check Spikes
        this.triggerNodes.forEach(id => {
            const node = this.nodes.get(id);
            if (!node) return;

            node.voltage += currentInjections.get(id) || 0;

            // Check Threshold (refractory period prevents burstiness)
            const canFire = this.REFRACTORY_TICKS === 0 || node.refractoryTicksLeft === 0;
            if (canFire && node.voltage > this.THRESHOLD) {
                node.fired = true;
                node.voltage = this.RESTING;
                node.lastSpikeTime = timestamp;
                if (this.REFRACTORY_TICKS > 0) node.refractoryTicksLeft = this.REFRACTORY_TICKS;
            } else if (node.voltage < -2.0) {
                node.voltage = -2.0; // Floor
            }
        });

        // 5. Store trace data for visualization (reuse objects to avoid GC pressure)
        this.lastTraceData.tick = timestamp;
        this.lastTraceData.nodeFired.clear();
        this.nodes.forEach((n, id) => this.lastTraceData.nodeFired.set(id, n.fired));
        this.lastTraceData.activeConnections = activeConnections;

        // 6. Gather Outputs
        return this.outputOrder.map(id => this.nodes.get(id)?.fired ? 1.0 : 0.0);
    }

    get layers(): { size: number }[] {
        const depthCounts = new Map<number, number>();
        this.nodes.forEach(n => {
            const d = n.type === NodeType.INPUT ? 0 : (n.type === NodeType.OUTPUT ? 1 : 0.5);
            depthCounts.set(d, (depthCounts.get(d) || 0) + 1);
        });

        const sortedDepths = Array.from(depthCounts.keys()).sort();
        return sortedDepths.map(d => ({ size: depthCounts.get(d) || 0 }));
    }
}
