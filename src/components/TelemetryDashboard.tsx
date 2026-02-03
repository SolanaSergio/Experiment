import React, { useMemo } from 'react';
import { Area, AreaChart, Line, LineChart, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Bar, BarChart, Cell } from 'recharts';
import { Activity, GitBranch, Users, TrendingUp } from 'lucide-react';
import type { GenerationRecord } from '../core/Simulation';

interface Props {
    history: GenerationRecord[];
}

interface TooltipProps {
    active?: boolean;
    payload?: { name: string; value: number; color: string; dataKey?: string }[];
    label?: string;
}

const CustomTooltip = ({ active, payload, label }: TooltipProps) => {
    if (active && payload && payload.length) {
        const sortedPayload = [...payload].sort((a, b) => b.value - a.value);
        return (
            <div className="bg-slate-900/95 backdrop-blur-md border border-white/10 p-3 rounded-lg shadow-2xl min-w-[140px]">
                <p className="text-[11px] text-slate-300 font-mono mb-2 border-b border-white/10 pb-2 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                    Generation {label}
                </p>
                <div className="space-y-1.5">
                    {sortedPayload.map((p, i) => (
                        <div key={i} className="flex justify-between items-center gap-6">
                            <span className="text-[10px] uppercase font-semibold tracking-wide" style={{ color: p.color }}>
                                {p.name}
                            </span>
                            <span className="text-xs font-mono text-white tabular-nums">
                                {Number(p.value).toFixed(1)}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    }
    return null;
};

const VelocityTooltip = ({ active, payload, label }: TooltipProps) => {
    if (active && payload && payload.length) {
        const velocity = payload[0]?.value ?? 0;
        const isPositive = velocity > 0;
        return (
            <div className="bg-slate-900/95 backdrop-blur-md border border-white/10 p-3 rounded-lg shadow-2xl min-w-[120px]">
                <p className="text-[11px] text-slate-300 font-mono mb-2 border-b border-white/10 pb-2">
                    Generation {label}
                </p>
                <div className="flex justify-between items-center gap-4">
                    <span className="text-[10px] uppercase font-semibold tracking-wide text-slate-400">
                        Δ Fitness
                    </span>
                    <span className={`text-sm font-mono font-bold tabular-nums ${isPositive ? 'text-emerald-400' : velocity < 0 ? 'text-red-400' : 'text-slate-400'}`}>
                        {isPositive ? '+' : ''}{Number(velocity).toFixed(1)}
                    </span>
                </div>
            </div>
        );
    }
    return null;
};

const ChartContainer: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode; fadeKey?: number }> = ({ title, icon, children, fadeKey }) => (
    <div 
        key={fadeKey}
        className="bg-slate-950/60 rounded-xl border border-white/5 p-3 flex flex-col h-full relative overflow-hidden group animate-fadeIn min-h-0"
    >
        <div className="flex items-center gap-2 mb-2 z-10 relative shrink-0">
            {icon}
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{title}</span>
        </div>
        {/* min-h and min-w ensure Recharts ResponsiveContainer never gets width/height -1 */}
        <div className="flex-1 z-10 relative w-full min-h-[72px] min-w-[120px]" style={{ minWidth: 0 }}>
            {children}
        </div>
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none group-hover:bg-indigo-500/10 transition-colors duration-500" />
    </div>
);

export const TelemetryDashboard: React.FC<Props> = ({ history }) => {
    const data = history.slice(-50);

    const velocityData = useMemo(() => {
        return data.map((d, i) => ({
            gen: d.gen,
            velocity: i > 0 ? d.best - data[i - 1].best : 0
        }));
    }, [data]);

    const fadeKey = data.length;

    if (data.length === 0) {
        return (
            <div className="h-full flex flex-col items-center justify-center space-y-2 opacity-50">
                <Activity className="w-8 h-8 text-slate-600 animate-pulse" />
                <span className="text-xs text-slate-500 font-mono uppercase">Awaiting Telemetry...</span>
            </div>
        );
    }

    const topologyChanges = data.filter(d => d.topologyChange);

    return (
        <div className="h-full flex flex-col gap-2">
            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0.7; }
                    to { opacity: 1; }
                }
                .animate-fadeIn {
                    animation: fadeIn 0.3s ease-out;
                }
            `}</style>

            {/* Row 1: Fitness with percentile bands */}
            <div className="min-h-[72px] flex-1 flex flex-col">
                <ChartContainer title="Fitness Distribution" icon={<Activity className="w-3.5 h-3.5 text-emerald-400" />} fadeKey={fadeKey}>
                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={0}>
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorP90" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.15} />
                                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.05} />
                                </linearGradient>
                                <linearGradient id="colorBest" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.4} />
                                    <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                            <XAxis 
                                dataKey="gen" 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                interval="preserveStartEnd"
                            />
                            <YAxis 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                domain={[0, 'auto']}
                                width={35}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff15' }} />
                            
                            {/* Percentile band: p90 area */}
                            <Area
                                type="monotone"
                                dataKey="p90"
                                name="90th %"
                                stroke="none"
                                fill="url(#colorP90)"
                                isAnimationActive={false}
                            />
                            {/* Cover below p10 */}
                            <Area
                                type="monotone"
                                dataKey="p10"
                                name="10th %"
                                stroke="none"
                                fill="#020617"
                                isAnimationActive={false}
                            />
                            
                            {/* Topology change markers */}
                            {topologyChanges.map(d => (
                                <ReferenceLine
                                    key={d.gen}
                                    x={d.gen}
                                    stroke="#8b5cf6"
                                    strokeDasharray="3 3"
                                    strokeOpacity={0.6}
                                    label={{ value: "🧬", position: "top", fontSize: 10 }}
                                />
                            ))}
                            
                            <Area
                                type="monotone"
                                dataKey="best"
                                name="Best"
                                stroke="#34d399"
                                strokeWidth={2}
                                fill="url(#colorBest)"
                                isAnimationActive={false}
                            />
                            <Line
                                type="monotone"
                                dataKey="median"
                                name="Median"
                                stroke="#fbbf24"
                                strokeWidth={1.5}
                                dot={false}
                                isAnimationActive={false}
                            />
                            <Line
                                type="monotone"
                                dataKey="avg"
                                name="Average"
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

            {/* Row 2: Learning Velocity */}
            <div className="min-h-[72px] flex-1 flex flex-col">
                <ChartContainer title="Learning Velocity" icon={<TrendingUp className="w-3.5 h-3.5 text-sky-400" />} fadeKey={fadeKey}>
                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={0}>
                        <BarChart data={velocityData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                            <XAxis 
                                dataKey="gen" 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                interval="preserveStartEnd"
                            />
                            <YAxis 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                width={35}
                            />
                            <Tooltip content={<VelocityTooltip />} cursor={{ fill: '#ffffff08' }} />
                            <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
                            <Bar dataKey="velocity" name="Velocity" isAnimationActive={false} radius={[2, 2, 0, 0]}>
                                {velocityData.map((entry, index) => (
                                    <Cell
                                        key={`cell-${index}`}
                                        fill={entry.velocity > 0 ? '#34d399' : entry.velocity < 0 ? '#f87171' : '#64748b'}
                                        fillOpacity={0.8}
                                    />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>

            {/* Row 3: Neural Complexity */}
            <div className="min-h-[72px] flex-1 flex flex-col">
                <ChartContainer title="Neural Complexity" icon={<GitBranch className="w-3.5 h-3.5 text-cyan-400" />} fadeKey={fadeKey}>
                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={0}>
                        <LineChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                            <XAxis 
                                dataKey="gen" 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                interval="preserveStartEnd"
                            />
                            <YAxis 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                domain={['auto', 'auto']}
                                width={35}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff15' }} />
                            
                            {topologyChanges.map(d => (
                                <ReferenceLine
                                    key={d.gen}
                                    x={d.gen}
                                    stroke="#8b5cf6"
                                    strokeDasharray="3 3"
                                    strokeOpacity={0.4}
                                />
                            ))}
                            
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

            {/* Row 4: Species Diversity */}
            <div className="min-h-[72px] flex-1 flex flex-col">
                <ChartContainer title="Species Diversity" icon={<Users className="w-3.5 h-3.5 text-purple-400" />} fadeKey={fadeKey}>
                    <ResponsiveContainer width="100%" height="100%" minHeight={60} minWidth={0}>
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorDiversity" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#c084fc" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#c084fc" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" vertical={false} />
                            <XAxis 
                                dataKey="gen" 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                interval="preserveStartEnd"
                            />
                            <YAxis 
                                tick={{ fontSize: 9, fill: '#64748b' }}
                                axisLine={{ stroke: '#334155' }}
                                tickLine={{ stroke: '#334155' }}
                                width={35}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ffffff15' }} />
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
        </div>
    );
};
