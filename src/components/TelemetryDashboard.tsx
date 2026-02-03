import React from 'react';
import { Area, AreaChart, Line, LineChart, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, GitBranch, Users } from 'lucide-react';
import type { GenerationRecord } from '../core/Simulation';

interface Props {
    history: GenerationRecord[];
}

interface TooltipProps {
    active?: boolean;
    payload?: { name: string; value: number; color: string }[];
    label?: string;
}

const CustomTooltip = ({ active, payload, label }: TooltipProps) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-slate-900/90 backdrop-blur border border-white/10 p-2 rounded shadow-xl min-w-[120px]">
                <p className="text-[10px] text-slate-400 font-mono mb-2 border-b border-white/5 pb-1">GEN {label}</p>
                {payload.map((p, i) => (
                    <div key={i} className="flex justify-between items-center gap-4 mb-1">
                        <span className="text-[10px] uppercase font-bold" style={{ color: p.color }}>
                            {p.name}
                        </span>
                        <span className="text-xs font-mono text-white">
                            {Number(p.value).toFixed(1)}
                        </span>
                    </div>
                ))}
            </div>
        );
    }
    return null;
};

const ChartContainer: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode }> = ({ title, icon, children }) => (
    <div className="bg-slate-950/60 rounded-xl border border-white/5 p-3 flex flex-col h-full relative overflow-hidden group">
        <div className="flex items-center gap-2 mb-2 z-10 relative">
            {icon}
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{title}</span>
        </div>
        <div className="flex-1 min-h-[100px] z-10 relative">
            {children}
        </div>
        {/* Glow effect */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/10 transition-colors" />
    </div>
);

export const TelemetryDashboard: React.FC<Props> = ({ history }) => {
    const data = history.slice(-50); // Last 50 gens

    if (data.length === 0) {
        return (
            <div className="h-full flex flex-col items-center justify-center space-y-2 opacity-50">
                <Activity className="w-8 h-8 text-slate-600 animate-pulse" />
                <span className="text-xs text-slate-500 font-mono uppercase">Awaiting Telemetry...</span>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col gap-3">
            {/* Row 1: Complexity */}
            <div className="h-1/3">
                <ChartContainer title="Neural Complexity" icon={<GitBranch className="w-3.5 h-3.5 text-cyan-400" />}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                            <XAxis dataKey="gen" hide />
                            <YAxis hide domain={['auto', 'auto']} />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff10' }} />
                            <Line
                                type="monotone"
                                dataKey="avgNodes"
                                name="Nodes"
                                stroke="#22d3ee"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                            />
                            <Line
                                type="monotone"
                                dataKey="avgConnections"
                                name="Synapses"
                                stroke="#818cf8"
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>

            {/* Row 2: Diversity */}
            <div className="h-1/3">
                <ChartContainer title="Species Diversity" icon={<Users className="w-3.5 h-3.5 text-purple-400" />}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorDiversity" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#c084fc" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#c084fc" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                            <XAxis dataKey="gen" hide />
                            <YAxis hide />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff10' }} />
                            <Area
                                type="step"
                                dataKey="diversity"
                                name="Species"
                                stroke="#c084fc"
                                strokeWidth={2}
                                fill="url(#colorDiversity)"
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>

            {/* Row 3: Fitness Trends */}
            <div className="h-1/3">
                <ChartContainer title="Fitness Velocity" icon={<Activity className="w-3.5 h-3.5 text-emerald-400" />}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorFitness" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                            <XAxis dataKey="gen" hide />
                            <YAxis hide domain={[0, 'auto']} />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff10' }} />
                            <Area
                                type="monotone"
                                dataKey="best"
                                name="Max Fit"
                                stroke="#34d399"
                                strokeWidth={2}
                                fill="url(#colorFitness)"
                                isAnimationActive={false}
                            />
                            <Line
                                type="monotone"
                                dataKey="avg"
                                name="Avg Fit"
                                stroke="#f59e0b"
                                strokeWidth={1}
                                strokeDasharray="4 4"
                                dot={false}
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>
        </div>
    );
};
