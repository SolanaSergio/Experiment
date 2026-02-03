import React, { useEffect, useRef, useCallback, useMemo } from 'react';
import { Genome } from '../neat/Genome';
import { Phenotype } from '../neat/Phenotype';
import { NodeType } from '../neat/Gene';

// ─────────────────────────────────────────────────────────────
// Optimized Constants
// ─────────────────────────────────────────────────────────────
const NODE_RADIUS = 6;
const GRID_SPACING = 40;
const GRID_OPACITY = 0.04;
const PULSE_DURATION_MS = 200;
const THROTTLE_MS = 16; // ~60fps max

// Vibrant Neon Palette
const INPUT_COLORS = [
    { r: 255, g: 50, b: 50 },
    { r: 50, g: 255, b: 100 },
    { r: 50, g: 150, b: 255 },
    { r: 255, g: 220, b: 50 },
    { r: 180, g: 50, b: 255 },
    { r: 255, g: 50, b: 180 },
    { r: 0, g: 255, b: 255 },
    { r: 255, g: 150, b: 0 },
    { r: 100, g: 255, b: 150 },
    { r: 255, g: 255, b: 100 },
    { r: 255, g: 80, b: 150 },
    { r: 255, g: 140, b: 0 },
    { r: 80, g: 200, b: 255 },
];

interface NodePosition {
    x: number;
    y: number;
    color: { r: number; g: number; b: number };
    type: NodeType;
}

interface ActivePulse {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    magnitude: number;
    startTime: number;
}

interface Props {
    genome: Genome | null;
    phenotype?: Phenotype | null;
    currentTick?: number;
    width?: number;
    height?: number;
}

export const NeuralVisualizer: React.FC<Props> = React.memo(({ genome, phenotype, width = 800, height = 600 }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationRef = useRef<number>(0);
    const lastFrameRef = useRef<number>(0);
    const pulsesRef = useRef<ActivePulse[]>([]);
    const lastTickRef = useRef<number>(-1);
    const statsRef = useRef({ tick: 0, synapses: 0, firing: 0 });
    
    // Pre-computed node positions - only recalculate when genome changes
    const nodePositions = useMemo(() => {
        const positions = new Map<number, NodePosition>();
        if (!genome) return positions;
        
        const padding = { x: 50, y: 50 };
        const usableW = width - padding.x * 2;
        const usableH = height - padding.y * 2;
        
        genome.nodes.forEach(n => {
            let c = { r: 148, g: 163, b: 184 };
            if (n.type === NodeType.INPUT) {
                c = INPUT_COLORS[n.id % INPUT_COLORS.length] || c;
            } else if (n.type === NodeType.OUTPUT) {
                c = { r: 255, g: 255, b: 255 };
            }
            
            positions.set(n.id, {
                x: padding.x + n.x * usableW,
                y: padding.y + n.y * usableH,
                color: c,
                type: n.type
            });
        });
        
        return positions;
    }, [genome, width, height]);
    
    // Pre-computed connections for static layer
    const connections = useMemo(() => {
        if (!genome) return [];
        return genome.connections
            .filter(c => c.enabled && Math.abs(c.weight) > 0.1)
            .map(c => ({
                from: nodePositions.get(c.inNode),
                to: nodePositions.get(c.outNode),
                weight: c.weight
            }))
            .filter(c => c.from && c.to);
    }, [genome, nodePositions]);

    // Combined render loop - single canvas, throttled
    const render = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            animationRef.current = requestAnimationFrame(render);
            return;
        }
        
        const now = performance.now();
        
        // Throttle to ~60fps
        if (now - lastFrameRef.current < THROTTLE_MS) {
            animationRef.current = requestAnimationFrame(render);
            return;
        }
        lastFrameRef.current = now;
        
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
            animationRef.current = requestAnimationFrame(render);
            return;
        }
        
        // Setup canvas with DPR
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
        }
        
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        
        // ─────────────────────────────────────────────────────────────
        // BACKGROUND
        // ─────────────────────────────────────────────────────────────
        ctx.fillStyle = '#0a0f1a';
        ctx.fillRect(0, 0, width, height);
        
        // Subtle grid
        ctx.strokeStyle = `rgba(56, 189, 248, ${GRID_OPACITY})`;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let x = 0; x <= width; x += GRID_SPACING) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = 0; y <= height; y += GRID_SPACING) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
        
        // ─────────────────────────────────────────────────────────────
        // CONNECTIONS (Static layer)
        // ─────────────────────────────────────────────────────────────
        ctx.lineCap = 'round';
        for (const conn of connections) {
            if (!conn.from || !conn.to) continue;
            
            const absW = Math.abs(conn.weight);
            const thickness = Math.min(absW * 0.8, 2);
            const opacity = Math.min(0.4, 0.08 + absW * 0.08);
            
            ctx.beginPath();
            ctx.moveTo(conn.from.x, conn.from.y);
            ctx.lineTo(conn.to.x, conn.to.y);
            ctx.strokeStyle = conn.weight > 0 
                ? `rgba(6, 182, 212, ${opacity})`
                : `rgba(244, 63, 94, ${opacity})`;
            ctx.lineWidth = thickness;
            ctx.stroke();
        }
        
        // ─────────────────────────────────────────────────────────────
        // PROCESS NEW TRACE DATA
        // ─────────────────────────────────────────────────────────────
        if (phenotype?.lastTraceData) {
            const trace = phenotype.lastTraceData;
            
            if (trace.tick !== lastTickRef.current) {
                lastTickRef.current = trace.tick;
                
                // Add new pulses for active connections
                for (const conn of trace.activeConnections) {
                    const from = nodePositions.get(conn.inNode);
                    const to = nodePositions.get(conn.outNode);
                    if (from && to) {
                        pulsesRef.current.push({
                            fromX: from.x,
                            fromY: from.y,
                            toX: to.x,
                            toY: to.y,
                            magnitude: conn.magnitude,
                            startTime: now
                        });
                    }
                }
                
                // Update stats (no React setState - just ref)
                let firing = 0;
                trace.nodeFired.forEach(f => { if (f) firing++; });
                statsRef.current = {
                    tick: trace.tick,
                    synapses: trace.activeConnections.length,
                    firing
                };
            }
        }
        
        // ─────────────────────────────────────────────────────────────
        // SYNAPSE PULSES (Animated)
        // ─────────────────────────────────────────────────────────────
        // Remove expired pulses
        pulsesRef.current = pulsesRef.current.filter(p => now - p.startTime < PULSE_DURATION_MS);
        
        // Limit active pulses for performance
        const activePulses = pulsesRef.current.slice(-50);
        
        for (const pulse of activePulses) {
            const elapsed = now - pulse.startTime;
            const progress = elapsed / PULSE_DURATION_MS;
            const alpha = (1 - progress) * 0.9;
            
            if (alpha <= 0) continue;
            
            const px = pulse.fromX + (pulse.toX - pulse.fromX) * progress;
            const py = pulse.fromY + (pulse.toY - pulse.fromY) * progress;
            
            const isPositive = pulse.magnitude > 0;
            const r = isPositive ? 6 : 244;
            const g = isPositive ? 182 : 63;
            const b = isPositive ? 212 : 94;
            
            // Simple pulse circle (no gradient for performance)
            const pulseRadius = 3 + Math.min(Math.abs(pulse.magnitude) * 2, 4);
            
            ctx.beginPath();
            ctx.arc(px, py, pulseRadius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            ctx.fill();
            
            // Bright core
            ctx.beginPath();
            ctx.arc(px, py, pulseRadius * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
            ctx.fill();
        }
        
        // ─────────────────────────────────────────────────────────────
        // NODES
        // ─────────────────────────────────────────────────────────────
        nodePositions.forEach((pos, nodeId) => {
            const pn = phenotype?.nodes.get(nodeId);
            const voltage = pn?.voltage ?? 0;
            const isFired = pn?.fired ?? false;
            
            // Base node
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, NODE_RADIUS, 0, Math.PI * 2);
            ctx.fillStyle = '#1e293b';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();
            
            if (isFired) {
                // SPIKE - Bright flash
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, NODE_RADIUS * 2.5, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(6, 182, 212, 0.4)';
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, NODE_RADIUS, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();
            } else if (Math.abs(voltage) > 0.1) {
                // Voltage glow
                const intensity = Math.min(1, Math.abs(voltage));
                const r = voltage > 0 ? 6 : 244;
                const g = voltage > 0 ? 182 : 63;
                const b = voltage > 0 ? 212 : 94;
                
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, NODE_RADIUS + intensity * 4, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${intensity * 0.3})`;
                ctx.fill();
                
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, NODE_RADIUS, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${intensity * 0.8})`;
                ctx.fill();
            }
        });
        
        // ─────────────────────────────────────────────────────────────
        // HUD (drawn on canvas, no React)
        // ─────────────────────────────────────────────────────────────
        const stats = statsRef.current;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(8, 8, 200, 28);
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(8, 8, 200, 28);
        
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillStyle = '#ef4444';
        ctx.fillText('●', 16, 26);
        ctx.fillStyle = '#f87171';
        ctx.fillText('LIVE', 26, 26);
        
        ctx.fillStyle = '#64748b';
        ctx.fillText(`T:${stats.tick}`, 60, 26);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(`S:${stats.synapses}`, 110, 26);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`F:${stats.firing}`, 160, 26);
        
        animationRef.current = requestAnimationFrame(render);
    }, [width, height, nodePositions, connections, phenotype]);

    useEffect(() => {
        animationRef.current = requestAnimationFrame(render);
        return () => cancelAnimationFrame(animationRef.current);
    }, [render]);

    return (
        <div 
            className="relative rounded-2xl border border-slate-700/50 overflow-hidden shadow-2xl" 
            style={{ width, height, background: '#0a0f1a' }}
        >
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        </div>
    );
});

NeuralVisualizer.displayName = 'NeuralVisualizer';
