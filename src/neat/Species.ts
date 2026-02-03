import { Genome } from './Genome';
import type { ISerializedSpecies, ISerializedGenome } from './SerializationTypes';

export class Species {
    public id: number;
    public representative: Genome;
    public genomes: Genome[] = [];
    public averageFitness: number = 0;
    public bestFitness: number = 0;
    public staleness: number = 0; // Generations without improvement

    constructor(id: number, representative: Genome) {
        this.id = id;
        this.representative = representative;
        this.genomes.push(representative);
    }

    addGenome(genome: Genome) {
        this.genomes.push(genome);
    }

    // Standard NEAT explicit sharing (fitness sharing)
    calculateAverageFitness() {
        let total = 0;
        this.genomes.forEach(g => total += g.fitness);
        this.averageFitness = total / this.genomes.length;
    }

    sortGenomes() {
        this.genomes.sort((a, b) => b.fitness - a.fitness);
        if (this.genomes.length > 0) {
            if (this.genomes[0].fitness > this.bestFitness) {
                this.bestFitness = this.genomes[0].fitness;
                this.staleness = 0;
            } else {
                this.staleness++;
            }
            this.representative = this.genomes[0]; // New champion becomes representative
        }
    }

    // Kill bottom half
    cull(percentage: number = 0.5) {
        if (this.genomes.length <= 2) return;

        const survivorCount = Math.ceil(this.genomes.length * percentage);
        this.genomes = this.genomes.slice(0, survivorCount);
    }

    // Select parent based on fitness proportionate selection
    selectParent(): Genome {
        // If only one, return it
        if (this.genomes.length === 0) return this.representative;
        if (this.genomes.length === 1) return this.genomes[0];

        // Fitness Sum
        let fitnessSum = 0;
        this.genomes.forEach(g => fitnessSum += g.fitness);

        // Roulette
        let runningSum = 0;
        const target = Math.random() * fitnessSum;

        for (const g of this.genomes) {
            runningSum += g.fitness;
            if (runningSum >= target) return g;
        }

        return this.genomes[0]; // Fallback
    }

    toJSON(): ISerializedSpecies {
        return {
            id: this.id,
            representative: this.representative.toJSON(),
            genomes: this.genomes.map(g => g.toJSON()),
            averageFitness: this.averageFitness,
            bestFitness: this.bestFitness,
            staleness: this.staleness
        };
    }

    static fromJSON(json: ISerializedSpecies): Species {
        const rep = Genome.fromJSON(json.representative);
        const species = new Species(json.id, rep);
        species.genomes = json.genomes.map((g: ISerializedGenome) => Genome.fromJSON(g));
        species.averageFitness = json.averageFitness;
        species.bestFitness = json.bestFitness;
        species.staleness = json.staleness;
        return species;
    }
}
