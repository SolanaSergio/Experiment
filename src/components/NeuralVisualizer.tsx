import React, { useEffect, useRef, useCallback } from 'react';
import { Genome } from '../neat/Genome';
import { Phenotype } from '../neat/Phenotype';
import { NodeType } from '../neat/Gene';

// ─────────────────────────────────────────────────────────────
// Constants for "4K" Look
// ─────────────────────────────────────────────────────────────
const NODE_RADIUS = 6;
const MAX_WEIGHT_STROKE = 5;
const MIN_WEIGHT_VISIBLE = 0.1;
const GRID_SPACING = 40;
const GRID_OPACITY = 0.05;

// Vibrant Neon Palette
const INPUT_COLORS = [
    { r: 255, g: 50, b: 50 },    // Neon Red
    { r: 50, g: 255, b: 100 },   // Neon Green
    { r: 50, g: 150, b: 255 },   // Electric Blue
    { r: 255, g: 220, b: 50 },   // Bright Yellow
    { r: 180, g: 50, b: 255 },   // Vivid Purple
    { r: 255, g: 50, b: 180 },   // Hot Pink
    { r: 0, g: 255, b: 255 },    // Cyan
    { r: 255, g: 150, b: 0 },    // Neon Orange
    { r: 100, g: 255, b: 150 },  // Spring Green
    { r: 255, g: 255, b: 100 },  // Lemon
    { r: 255, g: 80, b: 150 },   // Magenta
    { r: 255, g: 140, b: 0 },    // Dark Orange
    { r: 80, g: 200, b: 255 },   // Sky Blue
];

interface Props {
    genome: Genome | null;
    phenotype?: Phenotype | null;
    currentTick?: number; // Passed from simulation to sync visual flashes
    width?: number;
    height?: number;
}

export const NeuralVisualizer: React.FC<Props> = ({ genome, phenotype, currentTick = 0, width = 800, height = 600 }) => {
    const staticCanvasRef = useRef<HTMLCanvasElement>(null);
    const dynamicCanvasRef = useRef<HTMLCanvasElement>(null);
    const animationRef = useRef<number>(0);

    // Cache map for node ID to pixel coordinates
    const nodeCache = useRef<Map<number, { x: number, y: number, color: { r: number, g: number, b: number } }>>(new Map());

    const drawStatic = useCallback(() => {
        const canvas = staticCanvasRef.current;
        if (!canvas || !genome) return;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        const dpr = Math.max(window.devicePixelRatio || 1, 2);
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.resetTransform();
        ctx.scale(dpr, dpr);

        // Background
        const bgGradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height));
        bgGradient.addColorStop(0, '#0f172a');
        bgGradient.addColorStop(1, '#020617');
        ctx.fillStyle = bgGradient;
        ctx.fillRect(0, 0, width, height);

        // Grid
        ctx.strokeStyle = `rgba(56, 189, 248, ${GRID_OPACITY})`;
        ctx.lineWidth = 1;
        for (let x = 0; x <= width; x += GRID_SPACING) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
        }
        for (let y = 0; y <= height; y += GRID_SPACING) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
        }

        // Pre-calculate node positions
        nodeCache.current.clear();
        const padding = { x: 50, y: 50 };
        const usableW = width - padding.x * 2;
        const usableH = height - padding.y * 2;

        genome.nodes.forEach(n => {
            const x = padding.x + n.x * usableW;
            const y = padding.y + n.y * usableH;

            // Determine Color
            let c = { r: 148, g: 163, b: 184 }; // Slate
            if (n.type === NodeType.INPUT) {
                c = INPUT_COLORS[n.id % INPUT_COLORS.length] || c;
            } else if (n.type === NodeType.OUTPUT) {
                c = { r: 255, g: 255, b: 255 };
            }

            nodeCache.current.set(n.id, { x, y, color: c });
        });

        // Draw Connections
        ctx.lineCap = 'round';
        genome.connections.forEach(conn => {
            if (!conn.enabled) return;
            const from = nodeCache.current.get(conn.inNode);
            const to = nodeCache.current.get(conn.outNode);

            if (from && to) {
                const absW = Math.abs(conn.weight);
                if (absW < MIN_WEIGHT_VISIBLE) return;

                const thickness = Math.min(absW * MAX_WEIGHT_STROKE, 4);
                const opacity = Math.min(0.5, 0.1 + absW * 0.2);

                const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
                if (conn.weight > 0) {
                    gradient.addColorStop(0, `rgba(6, 182, 212, ${opacity})`); // Cyan
                    gradient.addColorStop(1, `rgba(6, 182, 212, ${opacity * 0.5})`);
                } else {
                    gradient.addColorStop(0, `rgba(244, 63, 94, ${opacity})`); // Red
                    gradient.addColorStop(1, `rgba(244, 63, 94, ${opacity * 0.5})`);
                }

                ctx.beginPath();
                ctx.moveTo(from.x, from.y);
                ctx.lineTo(to.x, to.y);
                ctx.strokeStyle = gradient;
                ctx.lineWidth = thickness;
                ctx.stroke();
            }
        });

        // Draw Nodes
        nodeCache.current.forEach(n => {
            ctx.beginPath();
            ctx.arc(n.x, n.y, NODE_RADIUS + 2, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.1)';
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(n.x, n.y, NODE_RADIUS, 0, Math.PI * 2);
            ctx.fillStyle = '#1e293b';
            ctx.fill();
        });

    }, [genome, width, height]);

    useEffect(() => {
        drawStatic();
    }, [drawStatic]);

    useEffect(() => {
        const drawDynamic = () => {
            const canvas = dynamicCanvasRef.current;
            if (!canvas) {
                animationRef.current = requestAnimationFrame(drawDynamic);
                return;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const dpr = Math.max(window.devicePixelRatio || 1, 2);
            if (canvas.width !== width * dpr) {
                canvas.width = width * dpr;
                canvas.height = height * dpr;
                canvas.style.width = `${width}px`;
                canvas.style.height = `${height}px`;
                ctx.scale(dpr, dpr);
            } else {
                ctx.clearRect(0, 0, width, height);
            }

            // Ensure transforms are correct
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);

            if (!genome || !phenotype) {
                animationRef.current = requestAnimationFrame(drawDynamic);
                return;
            }

            // Render Active Nodes based on Phenotype state (SNN Voltage)
            genome.nodes.forEach(gn => {
                const pos = nodeCache.current.get(gn.id);
                const pn = phenotype.nodes.get(gn.id);

                if (pos && pn) {
                    // SNN Logic: Voltage = Glow, Fired = Flash
                    const voltage = pn.voltage;
                    let isFired = pn.fired;

                    // Fallback visual check if 'currentTick' is passed correctly
                    // Flash for 5 frames after spike
                    if (currentTick > 0 && (currentTick - pn.lastSpikeTime) < 5) {
                        isFired = true;
                    }

                    if (isFired) {
                        // SPIKE FLASH !
                        // Bright White/Cyan burst
                        const size = NODE_RADIUS * 3.5;
                        const glow = ctx.createRadialGradient(pos.x, pos.y, NODE_RADIUS, pos.x, pos.y, size);
                        glow.addColorStop(0, `rgba(255, 255, 255, 1.0)`);
                        glow.addColorStop(0.3, `rgba(6, 182, 212, 0.8)`);
                        glow.addColorStop(1, `rgba(6, 182, 212, 0)`);

                        ctx.beginPath();
                        ctx.arc(pos.x, pos.y, size, 0, Math.PI * 2);
                        ctx.fillStyle = glow;
                        ctx.fill();

                        ctx.beginPath();
                        ctx.arc(pos.x, pos.y, NODE_RADIUS + 1, 0, Math.PI * 2);
                        ctx.fillStyle = '#fff';
                        ctx.fill();

                    } else if (Math.abs(voltage) > 0.05) {
                        // Resting / Accumulating Glow
                        // Inputs (type 0) might just hold high voltage


                        const r = voltage > 0 ? 6 : 244;
                        const g = voltage > 0 ? 182 : 63;
                        const b = voltage > 0 ? 212 : 94;

                        // Limit intensity
                        const intensity = Math.min(1.0, Math.abs(voltage));

                        ctx.globalCompositeOperation = 'lighter';

                        // Glow
                        const size = NODE_RADIUS + intensity * 8;
                        const glow = ctx.createRadialGradient(pos.x, pos.y, NODE_RADIUS, pos.x, pos.y, size);
                        glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${intensity * 0.6})`);
                        glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

                        ctx.beginPath();
                        ctx.arc(pos.x, pos.y, size, 0, Math.PI * 2);
                        ctx.fillStyle = glow;
                        ctx.fill();

                        // Core
                        ctx.globalCompositeOperation = 'source-over';
                        ctx.beginPath();
                        ctx.arc(pos.x, pos.y, NODE_RADIUS, 0, Math.PI * 2);
                        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${intensity})`;
                        ctx.fill();
                    }
                }
            });

            // Unused constants usage
            // PULSE_DURATION_MS; FIRE_GLOW_DECAY_MS;

            animationRef.current = requestAnimationFrame(drawDynamic);
        };

        animationRef.current = requestAnimationFrame(drawDynamic);
        return () => cancelAnimationFrame(animationRef.current);
    }, [genome, phenotype, width, height]);

    return (
        <div className="relative rounded-2xl border border-slate-700/50 overflow-hidden shadow-2xl bg-[#020617]" style={{ width, height }}>
            <canvas ref={staticCanvasRef} className="absolute inset-0 w-full h-full" />
            <canvas ref={dynamicCanvasRef} className="absolute inset-0 w-full h-full" />
        </div>
    );
};