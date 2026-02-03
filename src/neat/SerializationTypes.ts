import { NodeType } from './Gene';

export interface ISerializedNodeGene {
    id: number;
    type: NodeType;
    x: number;
    y: number;
}

export interface ISerializedConnectionGene {
    inNode: number;
    outNode: number;
    weight: number;
    enabled: boolean;
    innovation: number;
}

export interface ISerializedGenome {
    nodes: ISerializedNodeGene[];
    connections: ISerializedConnectionGene[];
    fitness: number;
}

export interface ISerializedSpecies {
    id: number;
    representative: ISerializedGenome;
    genomes: ISerializedGenome[];
    averageFitness: number;
    bestFitness: number;
    staleness: number;
}

export interface ISerializedNEATState {
    generation: number;
    globalInnovation: number;
    innovationHistory: [string, number][]; // Map entries
    species: ISerializedSpecies[];
    populationSize: number;
}
