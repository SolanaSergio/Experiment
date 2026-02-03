
import Matter from 'matter-js';
import { Creature } from './src/core/Creature';
import { Simulation } from './src/core/Simulation';

const sim = new Simulation();
// Force single creature for clarity
sim.creatures.forEach(c => c.dispose(sim.engine.world));
sim.creatures = [];
const creature = new Creature(200, 300); // Spawn at 200, 300
Matter.World.add(sim.engine.world, creature.composite);
sim.creatures.push(creature);

console.log("--- Simulation Debug Start ---");
console.log(`Spawn Pos: (${creature.body.position.x}, ${creature.body.position.y})`);
console.log(`Ground Surface (approx): ${sim.height + 50 - 100}`); // y - halfHeight
console.log(`Death Y Threshold: 800`);

for (let i = 0; i < 120; i++) {
    // Mimic the Simulation loop
    Matter.Runner.tick(sim.runner, sim.engine, 1000 / 60);
    creature.think();
    creature.updateFitness();

    if (i % 10 === 0 || creature.isDead) {
        console.log(`Frame ${i}:`);
        console.log(`  Pos: (${creature.body.position.x.toFixed(1)}, ${creature.body.position.y.toFixed(1)})`);
        console.log(`  Vel: (${creature.body.velocity.x.toFixed(2)}, ${creature.body.velocity.y.toFixed(2)})`);
        console.log(`  Angle: ${creature.body.angle.toFixed(2)}`);
        console.log(`  Inputs: ${creature.brain.activations.input.map(n => n.toFixed(2)).join(',')}`);
        console.log(`  Outputs: ${creature.brain.activations.output.map(n => n.toFixed(2)).join(',')}`);
        console.log(`  IsDead: ${creature.isDead}`);
        console.log(`  Contacts: L=${creature.isLimbAContact} R=${creature.isLimbBContact}`);
        
        if (creature.isDead) {
            console.log("!!! CREATURE DIED !!!");
            break;
        }
    }
}
