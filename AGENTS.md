# AGENTS.md

## Commands
- **Dev server**: `npm run dev` (Vite with React)
- **Build**: `npm run build` (TypeScript + Vite)
- **Lint**: `npm run lint` (ESLint)
- **Backend server**: `npm run server` (Node.js server in /server for brain persistence)

## Architecture
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS 4 + Zustand state management
- **Physics**: Rapier2D WASM physics engine (`@dimforge/rapier2d-compat`)
- **Core simulation**: `src/core/` - Creature, Simulation, PhysicsWorld, SimulationConfig, HiveMind
- **Evolution**: Two modes available:
  - **NEAT** (default): `src/neat/` - Genome, Gene, Species, NEATController, Phenotype
  - **HiveMind**: `src/core/HiveMind.ts` - Evolution Strategies with ONE central brain
- **Spiking Neural Network**: Phenotype.ts implements LIF neurons with `firedPrev` tracking
- **State**: `src/store/useSimulationStore.ts` - Zustand store for global state
- **Components**: `src/components/` - NeuralVisualizer (real-time trace), TelemetryDashboard, ConfigPanel
- **Backend**: `server/index.js` - Express server with brain_data.json persistence (port 3001)

## Key Files
- `SimulationConfig.ts` - All configurable parameters (population, learning rates, physics)
- `Phenotype.ts` - SNN with real spike propagation via `lastTraceData`
- `NeuralVisualizer.tsx` - Canvas-based neural network visualization with synapse pulses

## Code Style
- TypeScript strict mode; use explicit types for function params and return values
- React functional components with hooks; use `useCallback`/`useMemo` for perf
- Imports: React first, then external libs, then local (use relative paths)
- Naming: PascalCase for components/classes, camelCase for functions/variables
- Styling: Tailwind CSS utility classes; use `clsx` + `tailwind-merge` for conditionals
- NO mock data - all UI must reflect real simulation state
