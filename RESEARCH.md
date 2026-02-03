# Genesis Project: Research Report

**Purpose:** Detailed research on frameworks, tools, dependencies, and best practices for the Genesis artificial-life / evolutionary robotics simulation. Research was conducted via web search, documentation fetch, and synthesis of established literature and implementations.

---

## 1. Project Intent (Summary)

Genesis is an **evolutionary robotics / artificial life** simulation where:

- **World:** 2D physics (Rapier2D), ground plane, hurdles, steps; creatures spawn and are rewarded for moving right.
- **Creatures:** Body + two legs (revolute joints with position motors), raycast sensors (obstacle, gap, ground), 13 inputs → **spiking neural network (SNN)** brain → 4 outputs (leg target angles + motor stiffness).
- **Evolution:** Two modes:
  - **NEAT:** Neuroevolution of Augmenting Topologies (speciation, crossover, add node/connection mutations).
  - **HiveMind:** Single shared brain trained with **Evolution Strategies (ES)** (Gaussian perturbations, fitness-weighted gradient estimate).
- **Brain phenotype:** Leaky Integrate-and-Fire (LIF) neurons, spike propagation via `firedPrev`, muscle smoothing from discrete spikes.

Research below supports improving this stack end-to-end: simulation world, creature design, learning algorithms, and tooling.

---

## 2. NEAT / Neuroevolution

### 2.1 Existing Frameworks (JavaScript/TypeScript)

| Library | Notes |
|--------|--------|
| **NEAT-JavaScript** (neat-javascript.org, npm: `neat-javascript`) | Based on Stanley & Miikkulainen (2002). Browser + Node. Docs: config, genomes, populations, save/load, custom activation. Examples: Chrome Dino, Self-Driving Car, XOR, Flappy Bird, Pole Balancing, Ant Simulator, Snake. |
| **onino-js/NEAT** (GitHub) | TypeScript, MIT. Real-time network visualizer. |
| **ahmetfaslantas/NEAT** (GitHub) | TS/JS, XOR + tests, MIT. |

You are **not** required to switch: your custom NEAT in `src/neat/` is aligned with standard NEAT and gives full control over SNN phenotype. Referencing NEAT-JavaScript config and NEAT-Python docs is useful for tuning.

### 2.2 Configuration Best Practices (NEAT)

- **Compatibility threshold:** Default **3.0** is the standard. Lower → more species (finer diversity); higher → fewer species. Some implementations use dynamic adjustment to maintain a target number of species (e.g. ~15).
- **Speciation coefficients:** Your C1=1, C2=1, C3=0.4 match common practice (excess, disjoint, weight difference).
- **Mutation rates:**  
  - **NEAT-Python** “essential” defaults: add connection **0.5**, add node **0.2** (aggressive growth).  
  - **NEAT4J / many implementations:** add connection **0.05**, add node **0.03** (conservative).  
  Your current **addConnectionRate: 0.05**, **addNodeRate: 0.03** are on the conservative side; if evolution is slow, consider raising slightly (e.g. 0.08 / 0.05). If networks explode in size, lower them.
- **Survival/cull:** NEAT-JavaScript uses `survivalRate: 0.2` and `numOfElite: 10`. Your **cullRate: 0.5** is more aggressive (keep top 50%); consider an explicit elite count (e.g. always keep best 1–2 per species).
- **Weight mutation:** NEAT-JavaScript uses perturb ±0.5 and ~10% reinit. Your weight clamp [-20, 20] is reasonable; ensure perturb strength (e.g. power 2.0 in `mutateWeights`) doesn’t dominate.

### 2.3 References

- NEAT-JavaScript config: https://neat-javascript.org/config.html  
- NEAT-Python config essentials: https://neat-python.readthedocs.io/en/latest/config_essentials.html  

---

## 3. Physics Simulation (Rapier2D) and Creature Locomotion

### 3.1 Rapier: Joints and Motors

- **Revolute joints** are the right choice for 2D legs (single rotational DOF). Created with `JointData.revolute(anchor1, anchor2)` and `world.createImpulseJoint(params, body1, body2, true)`.
- **Joint motors** are implemented as **PD controllers** (Proportional-Derivative):
  - **configureMotorPosition(targetPos, stiffness, damping):** target relative position and zero relative velocity (your use case: target leg angle).
  - **configureMotorVelocity(targetVel, damping):** target velocity only.
  - **configureMotor(targetPos, targetVel, stiffness, damping):** full control.
- **Motor model:** Use **ForceBased** for predictable force/torque limits; your `configureMotorModel(RAPIER.MotorModel.ForceBased)` is correct.
- **Stiffness and damping:** In PD terms, high stiffness = strong pull toward target; damping reduces overshoot. Your `stiffness` from muscle activation and fixed damping (e.g. 1000) are in the right direction; tuning can improve gait stability (see “Biped / locomotion” below).

### 3.2 Character / Locomotion Best Practices

- **PD control:** Standard form τ = -kp(θ − θ_target) − kd·θ̇. Rapier’s motor position API encapsulates this; tuning kp (stiffness) and kd (damping) per joint improves balance and gait.
- **Joint limits:** Revolute joints in Rapier can have limits set on the joint instance (not only in JointData). Adding hip/knee range limits (e.g. ±60°) avoids unrealistic poses and can speed learning.
- **Torque/force limits:** Cap maximum motor impulse/force so behaviors stay physically plausible and learning is stable.
- **Biped references:** DART, MuJoCo Walker2d, and SIMBICON-style controllers use similar PD + trajectory ideas; your setup (body + two legs, motors) is in the same family. Zero Moment Point (ZMP) and explicit gait phases are optional next steps for more advanced biped control.

### 3.3 Rapier Docs

- Joints (revolute, motors, PD): https://rapier.rs/docs/user_guides/javascript/joints/  
- Character controller (kinematic) is for move-and-slide; your dynamic bodies + motors are the right choice for evolved locomotion.

---

## 4. Spiking Neural Networks (SNN) for Control

### 4.1 Why SNNs in Robotics

- **Efficiency:** Fast inference, low energy in hardware.
- **Biological interpretability:** Spike timing and rates map to neural dynamics.
- **Evolution:** Evolutionary algorithms are a proven way to train SNN controllers for locomotion; your LIF + evolution fits the literature.

### 4.2 LIF (Leaky Integrate-and-Fire) Parameters

- **Discrete-time update:** `U[t+1] = β·U[t] + (1−β)·I_in[t+1]` with β = (1 − Δt/τ). Your **DECAY = 0.85** is equivalent to a time constant on the order of a few steps; good for real-time control at ~60 Hz.
- **Threshold:** Biological models often use ~1.0 or normalized equivalents; your **THRESHOLD = 1.0** is standard.
- **Reset:** Hard reset to **RESTING = 0.0** after spike is simple and stable; “subtract threshold” is an alternative.
- **Refractory period:** Not implemented in your code; adding 1–2 timesteps of no firing after a spike can reduce burstiness and improve stability.
- **Input scaling:** You scale inputs (e.g. angle/π, tanh(vel), ray distances). Keeping inputs in a bounded range (e.g. [-1,1]) avoids LIF saturation; your 0.5 and 0.8 factors on input and spike contribution are in the right spirit—tune if neurons rarely spike or always spike.

### 4.3 Spike-to-Actuation (Muscle Smoothing)

- Converting binary spikes to continuous muscle activation is standard. Your **decay 0.90 + spike impulse 0.5** gives a smooth envelope; adjusting decay and impulse changes responsiveness and smoothness of gaits.
- Literature: “Evolving spiking neural network controllers for autonomous robots” (IEEE), “Fully Spiking Neural Network for Legged Robots” (arXiv:2310.05022), and soft-robot SNN controllers support that SNN + evolution is a valid and promising approach.

---

## 5. Evolution Strategies (ES) – HiveMind

### 5.1 Algorithm Summary

- **Distribution:** Gaussian around current policy (your master genome weights).
- **Perturbations:** σ (sigma) = standard deviation of noise; you use **hiveMindSigma: 0.1**.
- **Update:** Fitness-weighted combination of perturbations (estimate of gradient in reward space). Learning rate scales the step.

### 5.2 Best Practices (OpenAI ES and Follow-ups)

- **Sigma (exploration):** Larger σ → more exploration, slower refinement; smaller σ → finer tuning. 0.1 is a reasonable default; try 0.05–0.2 depending on plateau and diversity.
- **Learning rate:** Your **hiveMindLearningRate: 0.01** is in a typical range. If fitness oscillates, reduce; if progress is slow, increase slightly (e.g. 0.02–0.05).
- **Fitness normalization:** You normalize by mean and std across the population before weighting; this is correct and improves stability.
- **Scalability:** ES is easy to parallelize (evaluate rollouts independently); your single-thread loop is fine for moderate population sizes; consider Web Workers if you scale up.
- **Fewer hyperparameters:** ES avoids discount factors, value functions, and advantage estimation—good fit for a compact HiveMind implementation.

### 5.3 Topology Mutations in ES

- Your **proposeTopologyMutation** (add node with low prob, add connection with higher prob) gives the shared brain a way to grow. Keeping these rates low (e.g. 0.02 / 0.05) avoids destabilizing the policy; you can increase slightly if the population consistently plateaus with small networks.

---

## 6. Simulation and World Design

### 6.1 Timestep and Determinism

- **Fixed timestep** is strongly recommended for physics: same dt every step (e.g. 1/60 s) for reproducibility and stability.
- **Current setup:** You use `requestAnimationFrame` and advance `sim.update()` a number of times per frame (`steps = Math.ceil(timeScale)`). That gives multiple physics steps per frame but ties step count to frame rate and timeScale.
- **Best practice (Gaffer On Games, “Fix Your Timestep!”):**
  - Accumulate elapsed real time.
  - Consume time in fixed dt chunks (e.g. dt = 1/60), call physics step once per dt.
  - Optionally interpolate state for rendering (previous/current state blended by remainder/dt) to avoid stutter.
- **Recommendation:** Drive physics with a fixed dt (e.g. 1/60) and an accumulator; run as many steps per frame as needed to catch up, with a max cap to avoid “spiral of death” on slow frames. Decouple simulation time from render frame rate.

### 6.2 World and Terrain

- **Obstacles:** Your hurdles and steps are good for selecting for jumping and climbing. Reusing similar patterns (e.g. more hurdles, gaps, ramps) increases difficulty gradually.
- **Procedural terrain:** References (e.g. Evolution Gym, Genesis terrain docs) use flat, random, stairs, stepping stones, etc. You could add:
  - Variable hurdle heights and spacing.
  - Gaps (remove ground) to encourage timing.
  - Ramps or slopes (Rapier supports rotated colliders).
- **Curriculum:** Start with flat or easy obstacles and increase difficulty when fitness passes a threshold (or by generation); research shows automated curriculum helps in evolutionary and RL settings.

### 6.3 Fitness and Reward Shaping

- Your composite reward (distance, forward velocity, upright bonus, body-contact penalty, angular velocity penalty) is sensible.
- **Recommendations:**
  - Keep a **dominant** term (e.g. distance or velocity) so the objective is clear.
  - Use small penalties (e.g. body contact, high angular velocity) so they don’t overwhelm the main objective.
  - Optional: energy efficiency term (reward per distance / energy) to favor efficient gaits.
- **Death conditions** (timer, fall, backward, stagnation, energy, extreme tilt) are appropriate; stagnation threshold (e.g. 400 steps without progress) can be tuned to allow more or less patience.

---

## 7. Dependencies and Stack

### 7.1 Current Stack (Aligned with Goals)

| Dependency | Role | Verdict |
|------------|------|--------|
| **@dimforge/rapier2d-compat** | 2D physics, joints, motors | Keep; well-suited for 2D creature simulation. |
| **React 19 + Vite + TypeScript** | UI and tooling | Standard and appropriate. |
| **Zustand** | Global state | Good for simulation state and UI. |
| **Tailwind CSS 4** | Styling | Fine for dashboards and panels. |
| **Recharts** | Charts | Good for fitness/history. |
| **Framer Motion** | Animations | Optional; use where it improves UX. |

### 7.2 Optional Additions (Not Required)

- **NEAT-JavaScript:** For comparison or config reference only; your NEAT is already feature-complete.
- **Worker pool:** If you later run many rollouts (e.g. ES with large population), Web Workers can parallelize evaluation without changing the core design.
- **Deterministic RNG:** For full reproducibility, seed a PRNG (e.g. from seed) for mutations and ES perturbations.

---

## 8. Summary of Recommendations

1. **Physics timestep:** Use a fixed dt (e.g. 1/60 s) and an accumulator; cap max steps per frame; optionally interpolate for render.
2. **NEAT:** Keep compatibility threshold 3.0; consider elite count per species; tune add-node/add-connection rates if growth is too slow or too fast.
3. **Rapier motors:** Consider joint limits on revolute joints; tune stiffness/damping per joint if needed; optional torque/force limits.
4. **SNN:** Optional refractory period; keep LIF decay/threshold in current range; tune input and spike scaling if activity is too low/high.
5. **ES (HiveMind):** Keep fitness normalization; tune sigma and learning rate on a few runs; keep topology mutation rates low.
6. **World:** Add more obstacle variety and/or procedural difficulty; consider simple curriculum (e.g. harder terrain after N generations or fitness threshold).
7. **Fitness:** Keep current reward structure; ensure one dominant objective; use small penalties.
8. **References:** Use NEAT-Javascript and NEAT-Python docs for NEAT; Rapier joints guide for motors; “Fix Your Timestep!” for simulation loop; OpenAI ES paper and blog for ES details.

This report is a synthesis of public documentation, papers, and best-practice articles. No Firecrawl MCP was available; research was done via web search and direct documentation fetch.

---

## 9. Implementation Summary (Project Overhaul)

The following changes were applied to align the codebase with the recommendations above:

| Area | Change |
|------|--------|
| **Physics timestep** | Fixed dt (default 1/60 s) set on `PhysicsWorld` via `integrationParameters.dt`. App loop uses an accumulator: frame time × timeScale is accumulated; steps run at fixed `physicsDt` with a cap of `maxPhysicsStepsPerFrame` (default 5) to avoid spiral of death. |
| **SimulationConfig** | New fields: `physicsDt`, `maxPhysicsStepsPerFrame`, `eliteCount`, `motorDamping`, `jointLimitDegrees`, `snnRefractoryTicks`. |
| **NEAT** | Configurable `eliteCount` (default 1); that many top genomes per species are kept as elites each generation. |
| **Rapier / Creature** | Revolute joints use `setLimits(-θ, θ)` with `jointLimitDegrees` (default ±60°). Motor damping is configurable via `motorDamping` (default 1000). |
| **SNN (Phenotype)** | Optional refractory period: `snnRefractoryTicks` (default 1). For 1–2 ticks after a spike the neuron cannot fire again, reducing burstiness. |
| **World** | Track 3 added: mixed obstacles (5 platforms) around x 5200+ for more terrain variety. |
| **Persistence** | Save/load still uses `{ ...DEFAULT_CONFIG, ...data.config }`, so old saves get new config defaults for missing keys. |
