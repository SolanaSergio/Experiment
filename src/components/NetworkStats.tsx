import React from 'react';
import { Genome } from '../neat/Genome';
import { NodeType } from '../neat/Gene';

interface Props {
    genome: Genome | null;
}

const StatBar: React.FC<{
    label: string;
    value: number;
    max: number;
    color: string;
    suffix?: string;
}> = ({ label, value, max, color, suffix = '' }) => {
    const percentage = Math.min((value / max) * 100, 100);

    return (
        <div className="space-y-1">
            <div className="flex justify-between text-[9px]">
                <span className="text-slate-500 uppercase tracking-wide">{label}</span>
                <span className="text-slate-300 font-mono">{value.toFixed(2)}{suffix}</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                        width: `${percentage}%`,
                        background: `linear-gradient(90deg, ${color}88, ${color})`
                    }}
                />
            </div>
        </div>
    );
};

const MiniGauge: React.FC<{
    value: number;
    label: string;
    color: string;
}> = ({ value, label, color }) => {
    const angle = -135 + (value * 270);

    return (
        <div className="flex flex-col items-center">
            <div className="relative w-14 h-14">
                <svg viewBox="0 0 100 100" className="w-full h-full">
                    <circle
                        cx="50"
                        cy="50"
                        r="40"
                        fill="none"
                        stroke="#1e293b"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray="188.5"
                        strokeDashoffset="47"
                        transform="rotate(135 50 50)"
                    />
                    <circle
                        cx="50"
                        cy="50"
                        r="40"
                        fill="none"
                        stroke={color}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray="188.5"
                        strokeDashoffset={188.5 - (value * 141.4) + 47}
                        transform="rotate(135 50 50)"
                        className="transition-all duration-300"
                        style={{
                            filter: `drop-shadow(0 0 4px ${color}66)`
                        }}
                    />
                    <line
                        x1="50"
                        y1="50"
                        x2="50"
                        y2="25"
                        stroke="#fff"
                        strokeWidth="2"
                        strokeLinecap="round"
                        transform={`rotate(${angle} 50 50)`}
                        className="transition-all duration-300"
                    />
                    <circle cx="50" cy="50" r="4" fill="#fff" />
                </svg>
            </div>
            <span className="text-[8px] text-slate-500 uppercase mt-1">{label}</span>
        </div>
    );
};

export const NetworkStats: React.FC<Props> = ({ genome }) => {
    if (!genome) {
        return (
            <div className="flex items-center justify-center h-full">
                <span className="text-xs text-slate-500">No genome data</span>
            </div>
        );
    }

    const totalSynapses = genome.connections.length;
    const activeSynapses = genome.connections.filter(c => c.enabled).length;
    const avgWeight = totalSynapses > 0 ? genome.connections.reduce((sum, c) => sum + Math.abs(c.weight), 0) / totalSynapses : 0;

    // Nodes
    const totalNodes = genome.nodes.length;
    const hiddenNodes = genome.nodes.filter(n => n.type === NodeType.HIDDEN).length;

    return (
        <div className="space-y-4">
            <div className="flex justify-around">
                <MiniGauge
                    value={Math.min(activeSynapses / 50, 1)}
                    label="Complexity"
                    color="#10b981"
                />
                <MiniGauge
                    value={Math.min(hiddenNodes / 20, 1)}
                    label="Depth"
                    color="#8b5cf6"
                />
                <MiniGauge
                    value={activeSynapses / (totalSynapses || 1)}
                    label="Efficiency"
                    color="#f59e0b"
                />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/5">
                <div className="bg-slate-900/50 rounded-lg p-2.5 border border-white/5">
                    <div className="text-[9px] text-slate-500 uppercase mb-1">Total Genes</div>
                    <div className="text-lg font-bold text-white font-mono">{totalSynapses + totalNodes}</div>
                </div>
                <div className="bg-slate-900/50 rounded-lg p-2.5 border border-white/5">
                    <div className="text-[9px] text-slate-500 uppercase mb-1">Active Links</div>
                    <div className="text-lg font-bold text-emerald-400 font-mono">{activeSynapses}</div>
                </div>
                <div className="bg-slate-900/50 rounded-lg p-2.5 border border-white/5">
                    <div className="text-[9px] text-slate-500 uppercase mb-1">Hidden Nodes</div>
                    <div className="text-lg font-bold text-cyan-400 font-mono">{hiddenNodes}</div>
                </div>
                <div className="bg-slate-900/50 rounded-lg p-2.5 border border-white/5">
                    <div className="text-[9px] text-slate-500 uppercase mb-1">Disabled</div>
                    <div className="text-lg font-bold text-amber-400 font-mono">{totalSynapses - activeSynapses}</div>
                </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-white/5">
                <StatBar
                    label="Avg Weight Strength"
                    value={avgWeight}
                    max={2.5}
                    color="#06b6d4"
                />
            </div>
        </div>
    );
};
