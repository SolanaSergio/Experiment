export interface LayerConfig {
    size: number;
    activation: 'tanh' | 'relu' | 'sigmoid' | 'leaky_relu';
}

export interface SynapseActivity {
    from: number;
    to: number;
    fromLayer: number;
    toLayer: number;
    weight: number;
    signal: number;
    timestamp: number;
}

export interface PropagationEvent {
    from: number;
    to: number;
    fromLayer: number;
    toLayer: number;
    weight: number;
    signal: number;
    absSignal: number;
    timestamp: number;
    layerTime: number;
    dominantInputIndex: number;
}

export interface ActivityFrame {
    tick: number;
    timestamp: number;
    activations: number[][];
    firingMask: boolean[][];
    events: PropagationEvent[];
    outputs: number[];
    inputContributions: number[];
}

export interface NeuronState {
    activation: number;
    bias: number;
    error: number;
    firingRate: number;
    lastFired: number;
}

export class NeuralNetwork {
    layers: LayerConfig[];
    weights: number[][][];
    biases: number[][];
    
    neuronStates: NeuronState[][];
    activations: number[][];
    
    recentActivity: SynapseActivity[] = [];
    
    currentFrame: ActivityFrame | null = null;
    frameHistory: ActivityFrame[] = [];
    private tick: number = 0;
    private layerDelayMs: number = 12;
    private maxEventsPerFrame: number = 200;
    private maxFrameHistory: number = 60;
    dominantInputs: number[][] = [];
    
    learningRate: number = 0.01;
    hebbianRate: number = 0.001;
    plasticityEnabled: boolean = false;
    
    totalSynapses: number = 0;
    activeSynapses: number = 0;
    firingNeurons: number = 0;
    avgActivation: number = 0;
    networkEntropy: number = 0;

    constructor(layerConfigs: LayerConfig[]) {
        this.layers = layerConfigs;
        this.weights = [];
        this.biases = [];
        this.neuronStates = [];
        this.activations = [];
        
        for (let l = 0; l < layerConfigs.length; l++) {
            const size = layerConfigs[l].size;
            this.neuronStates.push(Array(size).fill(0).map(() => ({
                activation: 0,
                bias: 0,
                error: 0,
                firingRate: 0,
                lastFired: 0
            })));
            this.activations.push(Array(size).fill(0));
            
            this.dominantInputs.push(Array(size).fill(-1));
            
            if (l > 0) {
                const prevSize = layerConfigs[l - 1].size;
                const scale = Math.sqrt(2 / (prevSize + size));
                
                this.weights.push(
                    Array(prevSize).fill(0).map(() => 
                        Array(size).fill(0).map(() => (Math.random() * 2 - 1) * scale)
                    )
                );
                this.biases.push(Array(size).fill(0).map(() => (Math.random() * 0.1 - 0.05)));
                this.totalSynapses += prevSize * size;
            }
        }
    }

    private activate(x: number, type: 'tanh' | 'relu' | 'sigmoid' | 'leaky_relu'): number {
        switch (type) {
            case 'tanh': return Math.tanh(x);
            case 'relu': return Math.max(0, x);
            case 'sigmoid': return 1 / (1 + Math.exp(-x));
            case 'leaky_relu': return x > 0 ? x : 0.01 * x;
        }
    }

    predict(inputs: number[]): number[] {
        const now = Date.now();
        this.tick++;
        this.activeSynapses = 0;
        this.firingNeurons = 0;
        let totalActivation = 0;
        let neuronCount = 0;
        
        const candidateEvents: PropagationEvent[] = [];
        const firingMask: boolean[][] = [];
        const inputContributions: number[] = Array(inputs.length).fill(0);
        
        this.activations[0] = [...inputs];
        firingMask.push([]);
        for (let i = 0; i < inputs.length; i++) {
            this.neuronStates[0][i].activation = inputs[i];
            this.dominantInputs[0][i] = i;
            const isFiring = Math.abs(inputs[i]) > 0.1;
            firingMask[0].push(isFiring);
            if (isFiring) {
                this.neuronStates[0][i].lastFired = now;
                this.neuronStates[0][i].firingRate = 
                    this.neuronStates[0][i].firingRate * 0.95 + 0.05;
                this.firingNeurons++;
            }
            totalActivation += Math.abs(inputs[i]);
            neuronCount++;
        }

        for (let l = 1; l < this.layers.length; l++) {
            const prevActivations = this.activations[l - 1];
            const layerWeights = this.weights[l - 1];
            const layerBiases = this.biases[l - 1];
            const activation = this.layers[l].activation;
            const layerTime = now + l * this.layerDelayMs;
            
            firingMask.push([]);

            for (let j = 0; j < this.layers[l].size; j++) {
                let sum = layerBiases[j];
                let maxAbsContribution = 0;
                let dominantInputIdx = -1;
                
                for (let i = 0; i < prevActivations.length; i++) {
                    const weight = layerWeights[i][j];
                    const signal = prevActivations[i] * weight;
                    const absSignal = Math.abs(signal);
                    sum += signal;
                    
                    if (absSignal > 0.02) {
                        this.activeSynapses++;
                        
                        const prevDominant = this.dominantInputs[l - 1][i];
                        candidateEvents.push({
                            from: i,
                            to: j,
                            fromLayer: l - 1,
                            toLayer: l,
                            weight,
                            signal,
                            absSignal,
                            timestamp: now,
                            layerTime,
                            dominantInputIndex: prevDominant
                        });
                        
                        if (absSignal > maxAbsContribution) {
                            maxAbsContribution = absSignal;
                            dominantInputIdx = prevDominant;
                        }
                    }
                    
                    if (this.plasticityEnabled && Math.abs(prevActivations[i]) > 0.2) {
                        const hebbianDelta = this.hebbianRate * prevActivations[i] * this.activations[l - 1][i];
                        layerWeights[i][j] += hebbianDelta;
                        layerWeights[i][j] = Math.max(-2, Math.min(2, layerWeights[i][j]));
                    }
                }
                
                this.dominantInputs[l][j] = dominantInputIdx;

                const output = this.activate(sum, activation);
                this.activations[l][j] = output;
                this.neuronStates[l][j].activation = output;
                
                const isFiring = Math.abs(output) > 0.3;
                firingMask[l].push(isFiring);
                
                if (isFiring) {
                    this.neuronStates[l][j].lastFired = now;
                    this.neuronStates[l][j].firingRate = 
                        this.neuronStates[l][j].firingRate * 0.9 + 0.1;
                    this.firingNeurons++;
                    
                    if (l === this.layers.length - 1 && dominantInputIdx >= 0) {
                        inputContributions[dominantInputIdx] += Math.abs(output);
                    }
                } else {
                    this.neuronStates[l][j].firingRate *= 0.99;
                }
                
                totalActivation += Math.abs(output);
                neuronCount++;
            }
        }
        
        candidateEvents.sort((a, b) => b.absSignal - a.absSignal);
        const topEvents = candidateEvents.slice(0, this.maxEventsPerFrame);
        
        const totalContrib = inputContributions.reduce((a, b) => a + b, 0);
        if (totalContrib > 0) {
            for (let i = 0; i < inputContributions.length; i++) {
                inputContributions[i] /= totalContrib;
            }
        }
        
        const outputs = this.activations[this.layers.length - 1];
        
        this.currentFrame = {
            tick: this.tick,
            timestamp: now,
            activations: this.activations.map(layer => [...layer]),
            firingMask,
            events: topEvents,
            outputs: [...outputs],
            inputContributions
        };
        
        this.frameHistory.push(this.currentFrame);
        if (this.frameHistory.length > this.maxFrameHistory) {
            this.frameHistory.shift();
        }
        
        this.avgActivation = totalActivation / neuronCount;
        this.recentActivity = topEvents.slice(0, 50).map(e => ({
            from: e.from,
            to: e.to,
            fromLayer: e.fromLayer,
            toLayer: e.toLayer,
            weight: e.weight,
            signal: e.signal,
            timestamp: e.timestamp
        }));
        this.calculateEntropy();
        
        return outputs;
    }

    private calculateEntropy() {
        let entropy = 0;
        for (const layer of this.activations) {
            for (const act of layer) {
                const p = (Math.abs(act) + 0.001);
                entropy -= p * Math.log2(p);
            }
        }
        this.networkEntropy = Math.max(0, Math.min(1, entropy / 10));
    }

    mutate(rate: number) {
        for (let l = 0; l < this.weights.length; l++) {
            for (let i = 0; i < this.weights[l].length; i++) {
                for (let j = 0; j < this.weights[l][i].length; j++) {
                    if (Math.random() < rate) {
                        if (Math.random() < 0.9) {
                            this.weights[l][i][j] += (Math.random() * 2 - 1) * 0.2;
                        } else {
                            this.weights[l][i][j] = (Math.random() * 2 - 1) * 0.5;
                        }
                        this.weights[l][i][j] = Math.max(-2, Math.min(2, this.weights[l][i][j]));
                    }
                    
                    if (Math.abs(this.weights[l][i][j]) < 0.02 && Math.random() < 0.05) {
                        this.weights[l][i][j] = 0;
                    }
                }
            }
            
            for (let j = 0; j < this.biases[l].length; j++) {
                if (Math.random() < rate) {
                    this.biases[l][j] += (Math.random() * 2 - 1) * 0.1;
                }
            }
        }
    }

    clone(): NeuralNetwork {
        const copy = new NeuralNetwork(this.layers);
        copy.weights = this.weights.map(layer => layer.map(row => [...row]));
        copy.biases = this.biases.map(layer => [...layer]);
        copy.learningRate = this.learningRate;
        copy.hebbianRate = this.hebbianRate;
        copy.plasticityEnabled = this.plasticityEnabled;
        return copy;
    }

    static crossover(a: NeuralNetwork, b: NeuralNetwork): NeuralNetwork {
        const child = new NeuralNetwork(a.layers);
        
        for (let l = 0; l < a.weights.length; l++) {
            for (let i = 0; i < a.weights[l].length; i++) {
                for (let j = 0; j < a.weights[l][i].length; j++) {
                    if (Math.random() < 0.5) {
                        child.weights[l][i][j] = a.weights[l][i][j];
                    } else {
                        child.weights[l][i][j] = b.weights[l][i][j];
                    }
                }
            }
            
            for (let j = 0; j < a.biases[l].length; j++) {
                child.biases[l][j] = Math.random() < 0.5 ? a.biases[l][j] : b.biases[l][j];
            }
        }
        
        return child;
    }

    addWeights(other: NeuralNetwork, scale: number) {
        for (let l = 0; l < this.weights.length; l++) {
            for (let i = 0; i < this.weights[l].length; i++) {
                for (let j = 0; j < this.weights[l][i].length; j++) {
                    this.weights[l][i][j] += other.weights[l][i][j] * scale;
                    // Clamp to prevent explosion
                    this.weights[l][i][j] = Math.max(-3, Math.min(3, this.weights[l][i][j]));
                }
            }
            for (let j = 0; j < this.biases[l].length; j++) {
                this.biases[l][j] += other.biases[l][j] * scale;
            }
        }
    }

    subtractWeights(other: NeuralNetwork) {
        for (let l = 0; l < this.weights.length; l++) {
            for (let i = 0; i < this.weights[l].length; i++) {
                for (let j = 0; j < this.weights[l][i].length; j++) {
                    this.weights[l][i][j] -= other.weights[l][i][j];
                }
            }
            for (let j = 0; j < this.biases[l].length; j++) {
                this.biases[l][j] -= other.biases[l][j];
            }
        }
    }

    perturb(sigma: number) {
        const gaussian = () => {
            let u = 0, v = 0;
            while(u === 0) u = Math.random();
            while(v === 0) v = Math.random();
            return Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
        };

        for (let l = 0; l < this.weights.length; l++) {
            for (let i = 0; i < this.weights[l].length; i++) {
                for (let j = 0; j < this.weights[l][i].length; j++) {
                    this.weights[l][i][j] += gaussian() * sigma;
                }
            }
            for (let j = 0; j < this.biases[l].length; j++) {
                this.biases[l][j] += gaussian() * sigma;
            }
        }
    }

    getNetworkStats() {
        let totalWeight = 0;
        let weightCount = 0;
        let pruned = 0;
        
        for (const layer of this.weights) {
            for (const row of layer) {
                for (const w of row) {
                    totalWeight += Math.abs(w);
                    weightCount++;
                    if (Math.abs(w) < 0.01) pruned++;
                }
            }
        }
        
        return {
            avgWeight: totalWeight / weightCount,
            prunedRatio: pruned / weightCount,
            totalSynapses: this.totalSynapses,
            activeSynapses: this.activeSynapses,
            firingNeurons: this.firingNeurons,
            avgActivation: this.avgActivation,
            entropy: this.networkEntropy
        };
    }

    getCurrentFrame(): ActivityFrame | null {
        return this.currentFrame;
    }

    getFrameHistory(): ActivityFrame[] {
        return [...this.frameHistory];
    }

    setLayerDelay(ms: number) {
        this.layerDelayMs = ms;
    }

    getInputContributions(): number[] {
        return this.currentFrame?.inputContributions ?? [];
    }
}
