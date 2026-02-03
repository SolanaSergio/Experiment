import type { ISerializedNodeGene, ISerializedConnectionGene } from './SerializationTypes';

export const NodeType = {
    INPUT: 'INPUT',
    HIDDEN: 'HIDDEN',
    OUTPUT: 'OUTPUT'
} as const;

export type NodeType = typeof NodeType[keyof typeof NodeType];

export class NodeGene {
    public id: number;
    public type: NodeType;
    public x: number;
    public y: number;

    constructor(id: number, type: NodeType, x: number, y: number) {
        this.id = id;
        this.type = type;
        this.x = x;
        this.y = y;
    }

    clone(): NodeGene {
        return new NodeGene(this.id, this.type, this.x, this.y);
    }

    toJSON(): ISerializedNodeGene {
        return {
            id: this.id,
            type: this.type,
            x: this.x,
            y: this.y
        };
    }

    static fromJSON(json: ISerializedNodeGene): NodeGene {
        return new NodeGene(json.id, json.type, json.x, json.y);
    }
}

export class ConnectionGene {
    public inNode: number;
    public outNode: number;
    public weight: number;
    public enabled: boolean;
    public innovation: number;

    constructor(
        inNode: number,
        outNode: number,
        weight: number,
        enabled: boolean,
        innovation: number
    ) {
        this.inNode = inNode;
        this.outNode = outNode;
        this.weight = weight;
        this.enabled = enabled;
        this.innovation = innovation;
    }

    clone(): ConnectionGene {
        return new ConnectionGene(
            this.inNode,
            this.outNode,
            this.weight,
            this.enabled,
            this.innovation
        );
    }

    toJSON(): ISerializedConnectionGene {
        return {
            inNode: this.inNode,
            outNode: this.outNode,
            weight: this.weight,
            enabled: this.enabled,
            innovation: this.innovation
        };
    }

    static fromJSON(json: ISerializedConnectionGene): ConnectionGene {
        return new ConnectionGene(
            json.inNode,
            json.outNode,
            json.weight,
            json.enabled,
            json.innovation
        );
    }
}
