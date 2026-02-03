import RAPIER from '@dimforge/rapier2d-compat';
import type { SimulationConfig } from './SimulationConfig';

export class PhysicsWorld {
    world: RAPIER.World | null = null;

    async init(config?: Pick<SimulationConfig, 'physicsDt' | 'gravity'>) {
        // Rapier WASM glue expects a single options object to avoid deprecation; TS types say no args
        await (RAPIER.init as (opts?: {}) => Promise<void>)({});
        const gravity = { x: 0.0, y: config?.gravity ?? 9.81 };
        this.world = new RAPIER.World(gravity);
        // Fixed timestep for deterministic, stable simulation (research best practice)
        const dt = config?.physicsDt ?? 1 / 60;
        this.world.integrationParameters.dt = dt;
    }

    step() {
        if (!this.world) return;
        this.world.step();
    }

    clear() {
        if (this.world) {
            // Use setTimeout to defer the free() call to next tick
            // This avoids "attempted to take ownership while borrowed" errors
            const worldToFree = this.world;
            this.world = null;
            setTimeout(() => {
                try {
                    worldToFree.free();
                } catch (e) {
                    console.warn('Physics world cleanup deferred:', e);
                }
            }, 0);
        }
    }

    addBox(x: number, y: number, w: number, h: number, isStatic: boolean = true) {
        if (!this.world) return;

        const bodyDesc = isStatic ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
        bodyDesc.setTranslation(x, y);
        const body = this.world.createRigidBody(bodyDesc);

        const colliderDesc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2)
            .setFriction(1.0)
            .setCollisionGroups(0x00010002); // Ground Membership 1, Filter 2 (Creatures)

        this.world.createCollider(colliderDesc, body);
        return body;
    }
}
