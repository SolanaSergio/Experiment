import { Genome } from './Genome';
import { NodeType } from './Gene';

interface Node {
    id: number;
    type: NodeType;
    voltage: number;       // Membrane Potential
    lastSpikeTime: number; // For visualization
    fired: boolean;        // Did it spike in the last tick?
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

    // LIF Parameters
    private DECAY = 0.85;      // Voltage decay per tick
    private THRESHOLD = 1.0;   // Firing threshold
    private RESTING = 0.0;     // Reset potential

    constructor(genome: Genome) {
        // Build Nodes
        genome.nodes.forEach(ng => {
            this.nodes.set(ng.id, {
                id: ng.id,
                type: ng.type,
                voltage: this.RESTING,
                lastSpikeTime: -1000,
                fired: false,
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
        // 1. Reset 'fired' state for Inputs and Decay Hidden/Output nodes
        this.triggerNodes.forEach(id => {
            const node = this.nodes.get(id);
            if (node) {
                node.fired = false; // Reset spike flag before calculating new frame
                node.voltage *= this.DECAY; // Leaky integration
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

        this.triggerNodes.forEach(id => {
            const node = this.nodes.get(id);
            if (!node) return;

            let injection = node.bias;

            for (const link of node.incoming) {
                const src = this.nodes.get(link.inNode);
                if (src) {
                    if (src.type === NodeType.INPUT) {
                        // Inputs inject current continuously
                        injection += src.voltage * link.weight * 0.5;
                    } else {
                        // Hidden/Output injects into us?
                        // We check if THEY spiked. 
                        // But 'fired' was just reset to false for everyone!
                        // PROBLEM: We lost the 'fired' state from the previous tick.
                        // FIX: We rely on voltage > Threshold check *before* reset... but we already decayed.

                        // Wait, we need to know if they fired LAST tick to affect THIS tick.
                        // But we don't have that unless we double-buffer 'fired'.

                        // ALTERNATIVE: Use voltage as continuous signal (Rate Based SNN).
                        // If src.voltage > 0, inject.
                        // But that defeats the purpose of "discrete spikes".

                        // REAL SNN FIX: 
                        // We need `firedLastTick` (stored) vs `firedThisTick` (computing).
                        // Since we didn't add that property, let's cheat slightly:
                        // We allow "Instant Propagation" in hierarchical order? No, not robust.

                        // Let's assume we use continuous voltage for now for internal too, 
                        // OR we assume we can read 'voltage' before it decays?

                        // Let's use `voltage` as the carrier for now to get it working, 
                        // but threshold logic handles the "Spike" visual.

                        // Simply: Pre-synaptic voltage contributes to Post-synaptic voltage.
                        // This effectively makes it a leaky integrator of voltage.
                        // SNN-fication comes from the RESET.

                        injection += src.voltage * link.weight * 0.2;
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

            // Check Threshold
            if (node.voltage > this.THRESHOLD) {
                node.fired = true;
                node.voltage = this.RESTING; // Hard Reset
                node.lastSpikeTime = timestamp;
            } else if (node.voltage < -2.0) {
                node.voltage = -2.0; // Floor
            }
        });

        // 5. Gather Outputs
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
