import RAPIER from '@dimforge/rapier2d-compat';
import { Genome } from '../neat/Genome';
import { Phenotype } from '../neat/Phenotype';
import type { SimulationConfig } from './SimulationConfig';
import { DEFAULT_CONFIG } from './SimulationConfig';

// Collision Categories (Bitmasks)
const CATEGORY_GROUND = 0x0001;
const CATEGORY_CREATURE = 0x0002;

export class Creature {
    id: string;
    genome: Genome;
    brain: Phenotype;

    // Rapier Physics Objects
    body: RAPIER.RigidBody;
    legL: RAPIER.RigidBody;
    legR: RAPIER.RigidBody;
    jointL: RAPIER.ImpulseJoint;
    jointR: RAPIER.ImpulseJoint;

    fitness: number = 0;
    maxFitness: number = 0;
    isDead: boolean = false;
    isElite: boolean = false;
    color: string;
    hue: number;

    private initialX: number;
    public timer: number = 0;
    private maxTimer: number;
    private motorStrength: number;
    private motorDamping: number;
    private jointLimitRad: number;
    private stagnationCounter: number = 0;
    private lastX: number = 0;

    energy: number = 100;
    speed: number = 0;
    distanceTraveled: number = 0;
    jumpCount: number = 0;
    obstaclesPassed: number = 0;
    timeAlive: number = 0;

    rayResults: { start: { x: number, y: number }, end: { x: number, y: number }, hit: boolean, distance: number }[] = [];

    sensorData: {
        groundAhead: number;
        obstacleDistance: number;
        gapAhead: number;
    } = { groundAhead: 1, obstacleDistance: 1, gapAhead: 1 };

    constructor(world: RAPIER.World, x: number, y: number, genome: Genome, config: SimulationConfig = DEFAULT_CONFIG) {
        this.id = Math.random().toString(36).substr(2, 9).toUpperCase();
        this.initialX = x;
        this.lastX = x;
        this.maxTimer = config.episodeLength;
        this.motorStrength = config.motorStrength;
        this.motorDamping = config.motorDamping;
        this.jointLimitRad = (config.jointLimitDegrees * Math.PI) / 180;

        this.genome = genome;
        this.brain = new Phenotype(genome, { refractoryTicks: config.snnRefractoryTicks });

        this.hue = Math.floor(Math.random() * 360);
        this.color = `hsl(${this.hue}, 75%, 55%)`;

        const bodyHalfWidth = config.bodyWidth / 2;
        const bodyHalfHeight = config.bodyHeight / 2;
        const legHalfLength = config.legLength / 2;

        // 1. Main Body
        const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(x, y)
            .setLinearDamping(0.5)
            .setAngularDamping(0.5);
        this.body = world.createRigidBody(bodyDesc);

        const bodyCollider = RAPIER.ColliderDesc.cuboid(bodyHalfWidth, bodyHalfHeight)
            .setDensity(0.5)
            .setFriction(config.friction)
            .setRestitution(0.1)
            .setCollisionGroups((CATEGORY_CREATURE << 16) | CATEGORY_GROUND);
        world.createCollider(bodyCollider, this.body);

        // 2. Legs
        const legDesc = RAPIER.RigidBodyDesc.dynamic()
            .setLinearDamping(0.5)
            .setAngularDamping(0.5);

        const legOffsetX = bodyHalfWidth * 0.73;
        const legOffsetY = bodyHalfHeight + legHalfLength * 0.55;

        // Left Leg
        legDesc.setTranslation(x - legOffsetX, y + legOffsetY);
        this.legL = world.createRigidBody(legDesc);
        const legCollider = RAPIER.ColliderDesc.cuboid(5, legHalfLength)
            .setDensity(0.8)
            .setFriction(config.friction * 1.2)
            .setCollisionGroups((CATEGORY_CREATURE << 16) | CATEGORY_GROUND);
        world.createCollider(legCollider, this.legL);

        // Right Leg
        legDesc.setTranslation(x + legOffsetX, y + legOffsetY);
        this.legR = world.createRigidBody(legDesc);
        world.createCollider(legCollider, this.legR);

        // 3. Joints (Revolute with Motor)
        const jointAnchorY = bodyHalfHeight * 0.73;
        const legAnchorY = -legHalfLength * 0.91;

        const jointParamsL = RAPIER.JointData.revolute(
            { x: -legOffsetX, y: jointAnchorY },
            { x: 0, y: legAnchorY }
        );
        this.jointL = world.createImpulseJoint(jointParamsL, this.body, this.legL, true);

        const jointParamsR = RAPIER.JointData.revolute(
            { x: legOffsetX, y: jointAnchorY },
            { x: 0, y: legAnchorY }
        );
        this.jointR = world.createImpulseJoint(jointParamsR, this.body, this.legR, true);

        // Initialize motors (ForceBased = predictable torque limits) and joint limits (best practice)
        const revL = this.jointL as RAPIER.RevoluteImpulseJoint;
        const revR = this.jointR as RAPIER.RevoluteImpulseJoint;
        revL.configureMotorModel(RAPIER.MotorModel.ForceBased);
        revR.configureMotorModel(RAPIER.MotorModel.ForceBased);
        revL.setLimits(-this.jointLimitRad, this.jointLimitRad);
        revR.setLimits(-this.jointLimitRad, this.jointLimitRad);
    }

    // Muscle state for smoothing SNN spikes
    muscleActivations: number[] = [0, 0, 0, 0];

    update(world: RAPIER.World) {
        if (this.isDead) return;
        this.timer++;
        this.timeAlive = this.timer / 60;

        try {
            this.updateInternal(world);
        } catch {
            this.isDead = true;
        }
    }

    private updateInternal(world: RAPIER.World) {
        const pos = this.body.translation();
        const angle = this.body.rotation();

        // 1. Raycasting
        // Directions rotated by body angle
        const forward = { x: Math.cos(angle), y: Math.sin(angle) };
        const down = { x: Math.cos(angle + Math.PI / 4), y: Math.sin(angle + Math.PI / 4) };
        const up = { x: Math.cos(angle - Math.PI / 6), y: Math.sin(angle - Math.PI / 6) };

        const eyePos = {
            x: pos.x + forward.x * 20,
            y: pos.y + forward.y * 20
        };

        const rayRange = 300;

        const cast = (dir: { x: number, y: number }, dist: number) => {
            try {
                const ray = new RAPIER.Ray(eyePos, dir);
                const hit = world.castRay(ray, dist, true, CATEGORY_GROUND);

                if (hit) {
                    const toi = (hit as unknown as { toi: number }).toi;
                    return {
                        start: eyePos,
                        end: ray.pointAt(toi),
                        hit: true,
                        distance: toi / dist,
                        point: ray.pointAt(toi)
                    };
                }
            } catch {
                // Raycast failed, return default
            }
            return {
                start: eyePos,
                end: { x: eyePos.x + dir.x * dist, y: eyePos.y + dir.y * dist },
                hit: false,
                distance: 1,
                point: { x: eyePos.x + dir.x * dist, y: eyePos.y + dir.y * dist }
            };
        };

        const r1 = cast(forward, rayRange);
        const r2 = cast(down, rayRange * 0.7);
        const r3 = cast(up, rayRange * 0.7);

        this.rayResults = [r1, r2, r3];

        this.sensorData = {
            obstacleDistance: r1.distance,
            gapAhead: r2.distance,
            groundAhead: r2.hit ? 1 : 0
        };

        // 2. Physics Inputs
        const checkGrounded = (body: RAPIER.RigidBody) => {
            try {
                const p = body.translation();
                const r = body.rotation();
                const downDir = { x: Math.cos(r + Math.PI / 2), y: Math.sin(r + Math.PI / 2) };
                const ray = new RAPIER.Ray(p, downDir);
                const hit = world.castRay(ray, 25, true, CATEGORY_GROUND);
                return hit ? 1 : 0;
            } catch {
                return 0;
            }
        };

        const contactL = checkGrounded(this.legL);
        const contactR = checkGrounded(this.legR);
        const bodyContact = checkGrounded(this.body); // Bad if body touches

        const vel = this.body.linvel();
        const angVel = this.body.angvel();
        this.speed = Math.sqrt(vel.x ** 2 + vel.y ** 2);

        const inputs = [
            angle / Math.PI,                                         // 0: Angle
            Math.tanh(vel.x * 0.15),                                 // 1: Vel X
            Math.tanh(vel.y * 0.15),                                 // 2: Vel Y
            Math.tanh(angVel * 0.5),                                 // 3: Ang Vel
            (this.legL.rotation() - angle) / Math.PI,                // 4: Leg L
            (this.legR.rotation() - angle) / Math.PI,                // 5: Leg R
            contactL,                                                // 6: Touch L
            contactR,                                                // 7: Touch R
            bodyContact,                                             // 8: Touch Body
            r1.distance,                                             // 9: Forward Dist
            r2.distance,                                             // 10: Ground Dist
            r3.distance,                                             // 11: High Obst
            (this.energy / 100) * 2 - 1                              // 12: Energy
        ];

        // 3. Brain Process (SNN Integration)
        // We pass a timestamp (timer) to the brain for spike timing
        const spikes = this.brain.activate(inputs, this.timer);

        // 4. Actuation (Muscle Smoothing)
        // Convert spikes (0/1) into continuous muscle activation
        for (let i = 0; i < 4; i++) {
            const spike = spikes[i] || 0;
            // Decay existing activation + Add Spike Impulse
            // 0.90 decay = ~10 frames to drop significantly
            // Impulse 0.5 means a single spike jumps to 0.5 activation
            this.muscleActivations[i] = (this.muscleActivations[i] * 0.90) + (spike * 0.5);

            // Clamp
            if (this.muscleActivations[i] > 1.0) this.muscleActivations[i] = 1.0;
            if (this.muscleActivations[i] < -1.0) this.muscleActivations[i] = -1.0; // Shouldn't happen with add-only, but safety
        }

        // Outputs: [TargetAngleL, TargetAngleR, StrengthL, StrengthR]
        // Map 0..1 activations to range
        const m = this.muscleActivations;

        // Target Angle: centered at 0, range -PI/2 to PI/2 approx
        // We use m[0] (0..1) -> map to -1..1
        const val0 = (m[0] * 2) - 1;
        const val1 = (m[1] * 2) - 1;

        const targetAngleL = val0 * (Math.PI / 2.2);
        const targetAngleR = val1 * (Math.PI / 2.2);

        // Strength: 0..1 -> Use directly
        const stiffL = (m[2] + 0.2) * this.motorStrength;
        const stiffR = (m[3] + 0.2) * this.motorStrength;

        // Use Motors to reach target angle relative to body
        // configureMotorPosition(targetPos, stiffness, damping)
        // Safety check: Ensure values are valid numbers to prevent Rapier WASM errors
        if (Number.isFinite(targetAngleL) && Number.isFinite(stiffL)) {
            (this.jointL as RAPIER.RevoluteImpulseJoint).configureMotorPosition(targetAngleL, stiffL, this.motorDamping);
        }
        if (Number.isFinite(targetAngleR) && Number.isFinite(stiffR)) {
            (this.jointR as RAPIER.RevoluteImpulseJoint).configureMotorPosition(targetAngleR, stiffR, this.motorDamping);
        }

        // 5. Fitness & Status
        const dist = (pos.x - this.initialX) / 100;
        const velX = vel.x;
        const upright = Math.cos(angle);

        let reward = Math.max(0, dist * 2.0);
        if (velX > 0.5) reward += velX * 0.1;
        if (upright > 0.5) reward += 0.05;
        if (bodyContact > 0) reward -= 0.5;
        if (Math.abs(angVel) > 1.0) reward -= 0.1;

        this.energy -= 0.01 + Math.abs(angVel) * 0.005;

        if (pos.x > this.lastX + 30) {
            this.distanceTraveled += (pos.x - this.lastX) / 100;
            this.lastX = pos.x;
            this.stagnationCounter = 0;
        } else {
            this.stagnationCounter++;
        }

        this.fitness = Math.max(0, reward);
        this.maxFitness = Math.max(this.maxFitness, this.fitness);

        // Death checks
        if (this.timer > this.maxTimer) this.isDead = true;
        if (pos.y > 1500) this.isDead = true;
        if (pos.x < this.initialX - 200) this.isDead = true;
        if (this.stagnationCounter > 400) this.isDead = true;
        if (this.energy <= 0) this.isDead = true;
        if (Math.abs(angle) > Math.PI * 0.8) this.isDead = true;

        if (this.isDead) {
            // Optional: Freeze body or something?
        }
    }

    /** Call when creature is removed from the world (e.g. new generation). */
    dispose(world: RAPIER.World) {
        world.removeRigidBody(this.body);
        world.removeRigidBody(this.legL);
        world.removeRigidBody(this.legR);
    }
}

