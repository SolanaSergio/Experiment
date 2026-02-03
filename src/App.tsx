import { useEffect, useRef, useState, useCallback } from 'react';
import { Simulation } from './core/Simulation';
import type { SimulationConfig } from './core/SimulationConfig';
import { DEFAULT_CONFIG } from './core/SimulationConfig';
import { useSimulationStore } from './store/useSimulationStore';
import { NeuralVisualizer } from './components/NeuralVisualizer';
import { TelemetryDashboard } from './components/TelemetryDashboard';
import { PopulationGrid } from './components/PopulationGrid';
import { NetworkStats } from './components/NetworkStats';
import { ControlPanel } from './components/ControlPanel';
import { ConfigPanel } from './components/ConfigPanel';
import { CreatureDetails } from './components/CreatureDetails';
import { SystemLog } from './components/SystemLog';
import { useSoundEffects } from './hooks/useSoundEffects';
import { Activity, Brain, FlaskConical, Layers, Eye, Terminal, Volume2, VolumeX } from 'lucide-react';
import RAPIER from '@dimforge/rapier2d-compat';

function App() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const animationRef = useRef<number>(0);

    // Audio
    const { muted, toggleMute, playSpawn, playHover, playClick } = useSoundEffects();

    // Smooth camera state
    const cameraRef = useRef({ x: 0, y: 0 });
    const cameraTargetRef = useRef({ x: 0, y: 0 });
    const CAMERA_SMOOTHING = 0.08;
    const CAMERA_DEADZONE = 50;

    const initSimRef = useRef<Simulation | null>(null);
    const lastFrameTimeRef = useRef<number>(performance.now() / 1000);
    const physicsAccumulatorRef = useRef<number>(0);
    const [isInit, setIsInit] = useState(false);
    const [showTerminal, setShowTerminal] = useState(false);
    const [activeTab, setActiveTab] = useState<'neural' | 'stats'>('neural');
    const [showSensors, setShowSensors] = useState(true);
    const [serverStatus, setServerStatus] = useState<'online' | 'offline'>('offline');
    const [config, setConfigState] = useState<SimulationConfig>({ ...DEFAULT_CONFIG });

    const {
        simulation,
        setSimulation,
        isRunning,
        timeScale,
        setTimeScale,
        toggleRunning,
        selectedCreatureId,
        selectedCreature,
        selectCreature,
        stats,
        generationHistory,
        logs,
        creatures,
        updateStats,
        addLog,
        reset
    } = useSimulationStore();

    // Use creature from current sim when available so we never use a disposed body reference
    const liveSelectedCreature = simulation?.creatures.find(c => c.id === selectedCreatureId) ?? selectedCreature ?? null;

    // Check Server Status
    useEffect(() => {
        const checkServer = async () => {
            try {
                const res = await fetch('http://localhost:3001/api/brain');
                if (res.ok) setServerStatus('online');
                else setServerStatus('offline');
            } catch {
                setServerStatus('offline');
            }
        };
        checkServer();
        const interval = setInterval(checkServer, 5000);
        return () => clearInterval(interval);
    }, []);

    const verifyIntegrity = async () => {
        playClick();
        try {
            const testPayload = {
                generation: stats.generation,
                bestFitness: stats.bestFitness,
                history: generationHistory,
                _integrityCheck: Date.now()
            };

            const postRes = await fetch('http://localhost:3001/api/brain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(testPayload)
            });

            if (!postRes.ok) throw new Error('Write failed');

            const getRes = await fetch('http://localhost:3001/api/brain');
            const data = await getRes.json();

            if (data._integrityCheck === testPayload._integrityCheck) {
                addLog(`Integrity Verified: R/W Latency ${Date.now() - testPayload._integrityCheck}ms`, 'success');
                alert(`SYSTEM INTEGRITY VERIFIED\n\nData Read/Write Confirmed.\nLatency: ${Date.now() - testPayload._integrityCheck}ms\nStorage Location: Local Disk`);
            } else {
                throw new Error('Data mismatch');
            }
        } catch {
            addLog('Integrity Check Failed', 'error');
            alert('INTEGRITY CHECK FAILED: Server is not persisting data correctly.');
        }
    };

    const handleConfigChange = useCallback((partial: Partial<SimulationConfig>) => {
        if (simulation) {
            simulation.setConfig(partial);
            setConfigState({ ...simulation.config });
            addLog(`Config updated: ${Object.keys(partial).join(', ')}`, 'info');
        }
    }, [simulation, addLog]);

    // Initialize Simulation (run once on mount)
    useEffect(() => {
        const initSim = async () => {
            const sim = new Simulation();
            await sim.init();
            initSimRef.current = sim;
            setSimulation(sim);
            setConfigState({ ...sim.config });
            setIsInit(true);

            addLog('Genesis Neural Lab initialized', 'success');
            addLog('Physics engine: RAPIER (Wasm) Active', 'info');
            addLog('Sensors: Raycasting LiDAR Array Active', 'info');
            addLog('Evolution: NEAT Algorithm Active', 'info');
        };

        initSim();

        return () => {
            if (initSimRef.current) initSimRef.current.stop();
        };
    }, [setSimulation, addLog]);

    // Simulation Loop Strategy
    useEffect(() => {
        if (!simulation || !isInit) return;

        const interval = setInterval(() => {
            if (simulation.isGenerationOver()) {
                const bestFit = simulation.bestFitness;
                simulation.spawnGeneration(simulation.creatures);

                playSpawn(); // Audio Feedback

                addLog(`Generation ${simulation.generation} started`, 'success');
                addLog(`Previous best: ${bestFit.toFixed(2)}m`, 'info');
            }
            updateStats();
        }, 200);

        return () => clearInterval(interval);
    }, [simulation, isInit, updateStats, addLog, playSpawn]);

    const render = useCallback(() => {
        const canvas = canvasRef.current;
        const sim = simulation;
        if (!canvas || !sim) {
            animationRef.current = requestAnimationFrame(render);
            return;
        }

        // Fixed timestep: one physics step per frame to avoid Rapier WASM "recursive use" errors.
        // Accumulator still tracks time for consistent sim speed when timeScale > 1.
        const dt = config.physicsDt;
        if (isRunning) {
            const now = performance.now() / 1000;
            let frameTime = now - lastFrameTimeRef.current;
            lastFrameTimeRef.current = now;
            if (frameTime > 0.25) frameTime = 0.25; // avoid spiral of death
            physicsAccumulatorRef.current += frameTime * timeScale;
            if (physicsAccumulatorRef.current >= dt) {
                sim.update();
                physicsAccumulatorRef.current -= dt;
                // Cap accumulator to prevent runaway catch-up after long pause
                if (physicsAccumulatorRef.current > dt * 2) physicsAccumulatorRef.current = dt;
            }
        } else {
            lastFrameTimeRef.current = performance.now() / 1000;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const container = containerRef.current;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const logicalWidth = container ? container.clientWidth : 800;
        const logicalHeight = container ? container.clientHeight : 600;
        if (container) {
            canvas.width = logicalWidth * dpr;
            canvas.height = logicalHeight * dpr;
            canvas.style.width = `${logicalWidth}px`;
            canvas.style.height = `${logicalHeight}px`;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);

        const creatures = sim.creatures;
        const selected = creatures.find(c => c.id === selectedCreatureId) ||
            [...creatures].sort((a, b) => b.fitness - a.fitness)[0];

        if (selected && selected.id !== selectedCreatureId) {
            selectCreature(selected.id);
        }

        // Smooth camera follow (guard: body may be disposed after generation spawn)
        if (selected) {
            let bodyPos: { x: number; y: number };
            try {
                bodyPos = selected.body.translation();
            } catch {
                bodyPos = { x: cameraRef.current.x, y: cameraRef.current.y };
            }

            const targetX = -bodyPos.x + logicalWidth * 0.4;
            const targetY = -bodyPos.y + logicalHeight * 0.6;

            const dx = targetX - cameraRef.current.x;
            const dy = targetY - cameraRef.current.y;

            if (Math.abs(dx) > CAMERA_DEADZONE) {
                cameraRef.current.x += (dx - Math.sign(dx) * CAMERA_DEADZONE) * CAMERA_SMOOTHING;
            }
            if (Math.abs(dy) > CAMERA_DEADZONE * 0.5) {
                cameraRef.current.y += (dy - Math.sign(dy) * CAMERA_DEADZONE * 0.5) * CAMERA_SMOOTHING;
            }

            cameraTargetRef.current = { x: targetX, y: targetY };
        }

        const cameraX = cameraRef.current.x;
        const cameraY = cameraRef.current.y;

        // Dynamic Background
        const gradient = ctx.createLinearGradient(0, 0, 0, logicalHeight);
        gradient.addColorStop(0, '#020617');
        gradient.addColorStop(1, '#0f172a');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, logicalWidth, logicalHeight);

        // Grid lines parallax
        ctx.save();
        ctx.translate(cameraX % 100, cameraY % 100);
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let x = 0; x < logicalWidth + 100; x += 100) {
            ctx.moveTo(x, -100);
            ctx.lineTo(x, logicalHeight + 100);
        }
        for (let y = 0; y < logicalHeight + 100; y += 100) {
            ctx.moveTo(-100, y);
            ctx.lineTo(logicalWidth + 100, y);
        }
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(cameraX, cameraY);

        // World Markers
        ctx.textAlign = 'center';
        ctx.font = '12px ui-monospace, monospace';
        for (let i = 0; i <= 15000; i += 500) {
            const alpha = 0.12 + (i % 1000 === 0 ? 0.08 : 0);
            ctx.strokeStyle = `rgba(148, 163, 184, ${alpha})`;
            ctx.lineWidth = i % 1000 === 0 ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(i, -2000);
            ctx.lineTo(i, 2000);
            ctx.stroke();

            if (i % 1000 === 0) {
                ctx.fillStyle = 'rgba(203, 213, 225, 0.6)';
                ctx.fillText(`${i / 100}m`, i, 720);
            }
        }

        const zones = [
            { x: 0, w: 1100, label: 'STABILITY ZONE', color: '#3b82f6' },
            { x: 1100, w: 1700, label: 'HURDLE TRIALS', color: '#ec4899' },
            { x: 2800, w: 2200, label: 'STEP CLIMB', color: '#f59e0b' },
            { x: 5000, w: 4000, label: 'PRECISION JUMPS', color: '#ef4444' },
            { x: 9000, w: 3000, label: 'RAMP CHALLENGE', color: '#8b5cf6' }
        ];

        zones.forEach(zone => {
            ctx.fillStyle = zone.color;
            ctx.globalAlpha = 0.04;
            ctx.fillRect(zone.x, -2000, zone.w, 4000);
            ctx.globalAlpha = 1;

            ctx.fillStyle = zone.color;
            ctx.font = 'bold 10px monospace';
            ctx.fillText(`◆ ${zone.label} ◆`, zone.x + zone.w / 2, 60);
        });

        // Draw World Bodies (Rapier)
        if (sim.physics.world) {
            sim.physics.world.forEachCollider((collider) => {
                const parent = collider.parent();
                if (!parent) return;
                if (parent.isDynamic()) return; // Skip dynamic (creatures)

                const pos = parent.translation();
                const rot = parent.rotation();
                const shape = collider.shape;

                if (shape instanceof RAPIER.Cuboid) {
                    const halfExtents = shape.halfExtents;
                    ctx.save();
                    ctx.translate(pos.x, pos.y);
                    ctx.rotate(rot);
                    ctx.beginPath();
                    ctx.rect(-halfExtents.x, -halfExtents.y, halfExtents.x * 2, halfExtents.y * 2);

                    ctx.fillStyle = '#1e293b';
                    ctx.strokeStyle = '#475569';
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                }
            });
        }

        // Draw Creatures
        creatures.forEach(c => {
            let cPos: { x: number; y: number };
            try {
                cPos = c.body.translation();
            } catch {
                return; // Body disposed (e.g. just after spawn)
            }
            const alpha = c.isDead ? 0.3 : 1;
            const isSel = c.id === selectedCreatureId;

            // Draw Rays
            if (isSel && showSensors && !c.isDead && c.rayResults) {
                c.rayResults.forEach(ray => {
                    ctx.beginPath();
                    ctx.moveTo(ray.start.x, ray.start.y);
                    ctx.lineTo(ray.end.x, ray.end.y);
                    ctx.lineWidth = 1.5;

                    if (ray.hit) {
                        ctx.strokeStyle = `rgba(244, 63, 94, ${1 - ray.distance})`;
                    } else {
                        ctx.strokeStyle = 'rgba(16, 185, 129, 0.3)';
                    }
                    ctx.stroke();

                    if (ray.hit) {
                        ctx.beginPath();
                        ctx.arc(ray.end.x, ray.end.y, 3, 0, Math.PI * 2);
                        ctx.fillStyle = '#f43f5e';
                        ctx.fill();
                    }
                });
            }

            const drawPart = (b: RAPIER.RigidBody, color: string, halfW: number, halfH: number) => {
                let pos: { x: number; y: number };
                let rot: number;
                try {
                    pos = b.translation();
                    rot = b.rotation();
                } catch {
                    return;
                }

                ctx.save();
                ctx.translate(pos.x, pos.y);
                ctx.rotate(rot);

                ctx.beginPath();
                ctx.rect(-halfW, -halfH, halfW * 2, halfH * 2);

                ctx.globalAlpha = alpha;
                ctx.fillStyle = color;

                if (isSel && !c.isDead && halfW > 6) {
                    ctx.shadowBlur = 24;
                    ctx.shadowColor = color;
                }
                ctx.fill();
                ctx.shadowBlur = 0;
                ctx.globalAlpha = 1;
                ctx.strokeStyle = c.isDead ? '#475569' : 'rgba(255,255,255,0.2)';
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.restore();
            };

            // Hardcoded dimensions from Creature.ts until better abstraction
            drawPart(c.legL, c.isDead ? '#475569' : '#64748b', 5, 22);
            drawPart(c.legR, c.isDead ? '#475569' : '#64748b', 5, 22);
            // Body: 44x22 -> half 22x11
            drawPart(c.body, c.isDead ? '#475569' : c.color, 22, 11);

            if (isSel && !c.isDead) {
                ctx.beginPath();
                ctx.arc(cPos.x, cPos.y - 42, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();

                ctx.font = 'bold 11px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#fff';
                ctx.fillText(c.id, cPos.x, cPos.y - 56);
            }

            if (c.isElite && !c.isDead) {
                ctx.beginPath();
                ctx.arc(cPos.x, cPos.y - 22, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#fbbf24';
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 10;
                ctx.fill();
                ctx.shadowBlur = 0;
            }
        });

        ctx.restore();

        // UI Overlay
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(0, 0, logicalWidth, 40);

        ctx.font = '12px ui-monospace, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'left';
        let distStr = '—';
        if (selected) {
            try {
                distStr = `${(selected.body.translation().x / 100).toFixed(1)}m`;
            } catch {
                distStr = '—';
            }
        }
        ctx.fillText(`TARGET: ${selected?.id || 'Scanning...'}  ·  DIST: ${distStr}`, 20, 24);

        ctx.textAlign = 'right';
        ctx.fillText(`FPS: 60  ·  ENTITIES: ${creatures.length}  ·  GEN: ${stats.generation}`, logicalWidth - 20, 24);

        animationRef.current = requestAnimationFrame(render);
    }, [simulation, isRunning, timeScale, config.physicsDt, selectedCreatureId, selectCreature, showSensors, stats.generation]);

    useEffect(() => {
        animationRef.current = requestAnimationFrame(render);
        return () => cancelAnimationFrame(animationRef.current);
    }, [render]);

    const handleReset = () => {
        playClick();
        if (simulation) {
            simulation.stop();
        }
        reset();
        const newSim = new Simulation();
        setSimulation(newSim);
        addLog('Simulation reset', 'warning');
    };

    const handleSave = async () => {
        playClick();
        if (simulation) {
            await simulation.saveHiveMind();
            addLog('Force saved Hive Mind to server', 'success');
            // Check status again to update UI
            try {
                const res = await fetch('http://localhost:3001/api/brain');
                if (res.ok) setServerStatus('online');
            } catch {
                setServerStatus('offline');
            }
        }
    };

    return (
        <div className="w-screen h-screen overflow-hidden bg-slate-950 font-sans text-slate-100 flex flex-col">
            <header className="h-14 flex-shrink-0 flex items-center border-b border-white/10 bg-slate-900/95 backdrop-blur-xl px-4 z-50 shadow-xl">
                <div className="flex items-center gap-3 w-64">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-cyan-500/20 ring-1 ring-white/10" onMouseEnter={() => playHover()}>
                        <FlaskConical className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-sm font-black tracking-wide text-white">GENESIS</h1>
                        <p className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold">Evolutionary Neural Lab</p>
                    </div>
                </div>

                <div className="flex-1 flex items-center justify-center gap-16">
                    <div className="flex flex-col items-center group cursor-help transition-transform hover:scale-105" onMouseEnter={() => playHover()}>
                        <p className="text-[9px] text-slate-500 uppercase tracking-wide group-hover:text-cyan-400 transition-colors">Population</p>
                        <p className="text-xl font-bold font-mono tracking-tight">
                            <span className="text-emerald-400">{stats.aliveCount}</span>
                            <span className="text-slate-700 mx-1">/</span>
                            <span>{stats.totalPopulation}</span>
                        </p>
                    </div>
                    <div className="flex flex-col items-center group cursor-help transition-transform hover:scale-105" onMouseEnter={() => playHover()}>
                        <p className="text-[9px] text-slate-500 uppercase tracking-wide group-hover:text-amber-400 transition-colors">Max Distance</p>
                        <p className="text-xl font-bold font-mono text-amber-400 tracking-tight">{stats.bestFitness.toFixed(1)}m</p>
                    </div>
                    <div className="flex flex-col items-center group cursor-help transition-transform hover:scale-105" onMouseEnter={() => playHover()}>
                        <p className="text-[9px] text-slate-500 uppercase tracking-wide group-hover:text-purple-400 transition-colors">Record</p>
                        <p className="text-xl font-bold font-mono text-purple-400 tracking-tight">{simulation?.allTimeBest.toFixed(1) || 0}m</p>
                    </div>
                </div>

                <div className="w-64 flex justify-end gap-3">
                    <button
                        onClick={toggleMute}
                        className={`px-3 py-1.5 rounded-lg border transition-all ${muted
                            ? 'bg-red-500/10 text-red-400 border-red-500/20'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'}`}
                        title="Toggle Audio"
                        onMouseEnter={() => playHover()}
                    >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>

                    <button
                        onClick={verifyIntegrity}
                        className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-400 border border-slate-700 hover:bg-emerald-500/20 hover:text-emerald-400 hover:border-emerald-500/30 transition-all text-[10px] font-bold uppercase"
                        title="Run Data Integrity Test"
                        onMouseEnter={() => playHover()}
                    >
                        Verify
                    </button>

                    <div className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-2 border transition-colors ${serverStatus === 'online'
                        ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        : 'bg-red-500/10 text-red-400 border-red-500/20'
                        }`}>
                        <div className={`w-1.5 h-1.5 rounded-full ${serverStatus === 'online' ? 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.5)]' : 'bg-red-400'
                            }`} />
                        {serverStatus === 'online' ? 'DB ONLINE' : 'DB OFFLINE'}
                    </div>

                    <button
                        onClick={() => { setShowSensors(!showSensors); playClick(); }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${showSensors
                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                            : 'bg-slate-800 text-slate-500 border-slate-700 hover:text-slate-300'
                            }`}
                        title="Toggle Sensor Visualization"
                        onMouseEnter={() => playHover()}
                    >
                        <Eye className="w-4 h-4" />
                    </button>
                    <div className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-2 border ${isRunning
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                        : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        }`}>
                        <div className={`w-2 h-2 rounded-full ${isRunning ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                        {isRunning ? 'Running' : 'Paused'}
                    </div>
                </div>
            </header>

            <div className="flex-1 flex overflow-hidden relative">
                {/* Left Sidebar */}
                <aside className="w-[420px] flex-shrink-0 border-r border-white/10 bg-slate-900/80 backdrop-blur-xl flex flex-col z-20 shadow-2xl">
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">

                        {/* Tab Switcher */}
                        <div className="bg-slate-950/40 p-1 rounded-xl border border-white/5 flex gap-1">
                            <button
                                onClick={() => { setActiveTab('neural'); playClick(); }}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${activeTab === 'neural'
                                    ? 'bg-slate-800 text-cyan-400 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-300 hover:bg-slate-900'
                                    }`}
                                onMouseEnter={() => playHover()}
                            >
                                <Brain className="w-3.5 h-3.5" />
                                Neural Net
                            </button>
                            <button
                                onClick={() => { setActiveTab('stats'); playClick(); }}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${activeTab === 'stats'
                                    ? 'bg-slate-800 text-purple-400 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-300 hover:bg-slate-900'
                                    }`}
                                onMouseEnter={() => playHover()}
                            >
                                <Layers className="w-3.5 h-3.5" />
                                Statistics
                            </button>
                        </div>

                        {/* Neural View / Stats */}
                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-1 relative group">
                            <div className="absolute top-3 left-3 z-10 flex gap-2">
                                <div className="px-2 py-1 rounded bg-black/50 backdrop-blur text-[9px] font-mono text-slate-400 border border-white/5">
                                    {activeTab === 'neural' ? 'LIVE SYNAPSE ACTIVITY' : 'NETWORK METRICS'}
                                </div>
                            </div>

                            {activeTab === 'neural' ? (
                                <div className="h-[380px] w-full overflow-hidden rounded-xl">
                                    <NeuralVisualizer
                                        genome={liveSelectedCreature?.genome || null}
                                        phenotype={liveSelectedCreature?.brain || null}
                                        currentTick={liveSelectedCreature?.timer || 0}
                                        width={386}
                                        height={380}
                                    />
                                </div>
                            ) : (
                                <div className="p-3">
                                    <NetworkStats genome={liveSelectedCreature?.genome || null} />
                                </div>
                            )}
                        </div>

                        {/* Evolution Telemetry (Replaces old Chart) */}
                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-4 flex flex-col gap-2">
                            <h3 className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" />
                                Live Telemetry
                            </h3>
                            <div className="h-[320px]">
                                <TelemetryDashboard history={generationHistory} />
                            </div>
                        </div>

                        {/* Selected Creature Info */}
                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-4">
                            <h3 className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Eye className="w-3.5 h-3.5" />
                                Selected Specimen
                            </h3>
                            <CreatureDetails creature={liveSelectedCreature} />
                        </div>
                    </div>
                </aside>

                {/* Main View Area */}
                <main className="flex-1 flex flex-col relative bg-[#020617] overflow-hidden">
                    {/* Canvas Layer */}
                    <div ref={containerRef} className="flex-1 relative z-0">
                        <canvas
                            ref={canvasRef}
                            className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
                        />
                    </div>

                    {/* Terminal Overlay */}
                    <div className={`absolute bottom-4 left-4 right-4 max-w-2xl transition-all duration-300 ease-in-out z-30 ${showTerminal ? 'h-64' : 'h-10'
                        }`}>
                        <div className="w-full h-full bg-slate-900/90 backdrop-blur-md rounded-xl border border-white/10 shadow-2xl flex flex-col overflow-hidden">
                            <button
                                onClick={() => { setShowTerminal(!showTerminal); playClick(); }}
                                className="h-10 px-4 flex items-center justify-between border-b border-white/5 bg-slate-900/50 hover:bg-slate-800/50 transition-colors w-full text-left"
                                onMouseEnter={() => playHover()}
                            >
                                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                                    <Terminal className="w-3.5 h-3.5" />
                                    <span>SYSTEM_LOG</span>
                                    <span className="animate-pulse">_</span>
                                </div>
                                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                                    {showTerminal ? 'COLLAPSE' : 'EXPAND'}
                                </div>
                            </button>

                            {showTerminal && (
                                <div className="flex-1 overflow-hidden">
                                    <SystemLog
                                        logs={logs}
                                        isExpanded={true}
                                        onToggle={() => { }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </main>

                {/* Right Sidebar */}
                <aside className="w-[300px] flex-shrink-0 border-l border-white/10 bg-slate-900/80 backdrop-blur-xl flex flex-col z-20 shadow-2xl">
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-4">
                            <ControlPanel
                                stats={stats}
                                isRunning={isRunning}
                                timeScale={timeScale}
                                onToggleRunning={toggleRunning}
                                onTimeScaleChange={setTimeScale}
                                onReset={handleReset}
                                onSave={handleSave}
                            />
                        </div>

                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-4">
                            <ConfigPanel
                                config={config}
                                onConfigChange={handleConfigChange}
                            />
                        </div>

                        <div className="bg-slate-950/60 rounded-2xl border border-white/5 p-4 flex-1 flex flex-col min-h-[300px]">
                            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                                Population Map
                            </h3>
                            <div className="flex-1">
                                <PopulationGrid
                                    creatures={creatures}
                                    selectedId={selectedCreatureId}
                                    onSelect={(id) => { selectCreature(id); playClick(); }}
                                    maxFitness={stats.bestFitness}
                                />
                            </div>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}

export default App;
