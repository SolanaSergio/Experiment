import RAPIER from '@dimforge/rapier2d-compat';

export class PhysicsWorld {
    world: RAPIER.World | null = null;

    // Singleton instance access if needed, though we will likely manage this via the Simulation class

    async init() {
        await RAPIER.init();
        const gravity = { x: 0.0, y: 9.81 }; // RAPIER uses positive Y down usually, or verify coordinate system. 
        // Standard game dev 2D: Y is down if canvas based usually. but in math Y is up.
        // MatterJS: Y is down.
        // Rapier: Agnostic. Let's stick to standard Y down (Gravity > 0) to match Canvas coords for simplicity, 
        // or Y up (Gravity < 0) and flip rendering. 
        // Let's stick to MatterJS convention: Physics coordinates match Canvas coordinates (Y down).

        this.world = new RAPIER.World(gravity);
    }

    step() {
        if (!this.world) return;
        this.world.step();
    }

    clear() {
        if (this.world) {
            this.world.free();
            this.world = null;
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
