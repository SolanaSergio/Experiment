export interface SimulationConfig {
    // Population
    populationSize: number;
    spawnSpacing: number;
    episodeLength: number;  // maxTimer for creatures

    // Evolution Mode
    useHiveMind: boolean;  // true = ES HiveMind, false = NEAT

    // NEAT Learning (research-backed defaults)
    mutationRate: number;
    addNodeRate: number;
    addConnectionRate: number;
    compatibilityThreshold: number;
    cullRate: number;  // % to kill each gen
    eliteCount: number;  // elites to keep per species (best practice: 1–2)

    // HiveMind (ES) Parameters
    hiveMindLearningRate: number;
    hiveMindSigma: number;

    // Creature Morphology
    legCount: number;  // 2, 4, 6, 8
    bodyWidth: number;
    bodyHeight: number;
    legLength: number;
    motorStrength: number;
    motorDamping: number;  // PD damping for joint motors
    jointLimitDegrees: number;  // ±degrees for revolute joints (e.g. 60 = ±60°)

    // Physics (fixed timestep best practice)
    physicsDt: number;  // fixed sim step in seconds (e.g. 1/60)
    maxPhysicsStepsPerFrame: number;  // cap to avoid spiral of death
    gravity: number;
    friction: number;

    // SNN (LIF)
    snnRefractoryTicks: number;  // ticks after spike during which neuron cannot fire (0 = disabled)
}

export const DEFAULT_CONFIG: SimulationConfig = {
    populationSize: 50,
    spawnSpacing: 60,
    episodeLength: 3000,
    useHiveMind: false,
    mutationRate: 0.8,
    addNodeRate: 0.03,
    addConnectionRate: 0.05,
    compatibilityThreshold: 3.0,
    cullRate: 0.5,
    eliteCount: 1,
    hiveMindLearningRate: 0.01,
    hiveMindSigma: 0.1,
    legCount: 2,
    bodyWidth: 44,
    bodyHeight: 22,
    legLength: 44,
    motorStrength: 100000,
    motorDamping: 1000,
    jointLimitDegrees: 60,
    physicsDt: 1 / 60,
    maxPhysicsStepsPerFrame: 5,
    gravity: 9.81,
    friction: 1.0,
    snnRefractoryTicks: 1
};
