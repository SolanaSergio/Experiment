import React, { memo } from 'react';
import { Play, Pause, RotateCcw, Zap, Timer, Dna, TrendingUp, Save } from 'lucide-react';
import type { SimulationStats } from '../core/Simulation';

interface Props {
    stats: SimulationStats;
    isRunning: boolean;
    timeScale: number;
    onToggleRunning: () => void;
    onTimeScaleChange: (scale: number) => void;
    onReset: () => void;
    onSave: () => void;
}

const Slider: React.FC<{
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
    color: string;
    suffix?: string;
    icon?: React.ReactNode;
}> = ({ label, value, min, max, step, onChange, color, suffix = '', icon }) => {
    const percentage = ((value - min) / (max - min)) * 100;
    
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    {icon}
                    <span className="text-[10px] text-slate-400 uppercase tracking-wide">{label}</span>
                </div>
                <span className="text-xs font-mono font-bold" style={{ color }}>{value.toFixed(1)}{suffix}</span>
            </div>
            <div className="relative h-2 bg-slate-800 rounded-full overflow-hidden">
                <div 
                    className="absolute left-0 top-0 h-full rounded-full transition-all duration-150"
                    style={{ 
                        width: `${percentage}%`,
                        background: `linear-gradient(90deg, ${color}66, ${color})`
                    }}
                />
                <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    onChange={e => onChange(parseFloat(e.target.value))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div 
                    className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-lg transition-all duration-150"
                    style={{ left: `calc(${percentage}% - 6px)` }}
                />
            </div>
        </div>
    );
};

const StatTile: React.FC<{
    label: string;
    value: string | number;
    subValue?: string;
    color: string;
    icon?: React.ReactNode;
}> = ({ label, value, subValue, color, icon }) => (
    <div className="bg-slate-950/60 rounded-xl p-3 border border-white/5">
        <div className="flex items-start justify-between mb-1">
            <span className="text-[9px] text-slate-500 uppercase tracking-wide">{label}</span>
            {icon}
        </div>
        <div className="text-xl font-bold font-mono" style={{ color }}>{value}</div>
        {subValue && <div className="text-[9px] text-slate-500 mt-0.5">{subValue}</div>}
    </div>
);

export const ControlPanel: React.FC<Props> = memo(({
    stats,
    isRunning,
    timeScale,
    onToggleRunning,
    onTimeScaleChange,
    onReset,
    onSave
}) => {
    return (
        <div className="space-y-4">
            <div className="flex gap-2">
                <button
                    onClick={onToggleRunning}
                    className={`
                        flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm
                        ${isRunning 
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30' 
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30'
                        }
                    `}
                >
                    {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {isRunning ? 'PAUSE' : 'RESUME'}
                </button>
                
                <button
                    onClick={onSave}
                    className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 hover:bg-blue-500/30"
                    title="Force Save to Hive Mind"
                >
                    <Save className="w-4 h-4" />
                </button>

                <button
                    onClick={onReset}
                    className="p-2.5 rounded-xl bg-slate-800/50 text-slate-400 border border-white/5 hover:bg-red-500/20 hover:text-red-400"
                >
                    <RotateCcw className="w-4 h-4" />
                </button>
            </div>
            
            <div className="pt-4 border-t border-white/5">
                <Slider
                    label="Time Dilation"
                    value={timeScale}
                    min={0.1}
                    max={5}
                    step={0.1}
                    onChange={onTimeScaleChange}
                    color="#f59e0b"
                    suffix="x"
                    icon={<Timer className="w-3 h-3 text-amber-500" />}
                />
            </div>
            
            <div className="grid grid-cols-2 gap-2 pt-4 border-t border-white/5">
                <StatTile
                    label="Generation"
                    value={stats.generation}
                    color="#fff"
                    icon={<Dna className="w-3 h-3 text-purple-400" />}
                />
                <StatTile
                    label="Best Fitness"
                    value={stats.bestFitness.toFixed(1)}
                    subValue={`Avg: ${stats.avgFitness.toFixed(1)}`}
                    color="#10b981"
                    icon={<TrendingUp className="w-3 h-3 text-emerald-400" />}
                />
                <StatTile
                    label="Population"
                    value={`${stats.aliveCount}/${stats.totalPopulation}`}
                    subValue={`${stats.eliteCount} elites`}
                    color="#06b6d4"
                />
                <StatTile
                    label="Mutation Rate"
                    value={`${(stats.mutationRate * 100).toFixed(0)}%`}
                    subValue={`Diversity: ${(stats.speciesDiversity * 100).toFixed(0)}%`}
                    color="#f59e0b"
                    icon={<Zap className="w-3 h-3 text-amber-400" />}
                />
            </div>
            
            <div className="pt-4 border-t border-white/5">
                <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-slate-950/40 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 uppercase">Avg Energy</div>
                        <div className="text-sm font-mono text-cyan-400">{stats.avgEnergy.toFixed(0)}%</div>
                    </div>
                    <div className="bg-slate-950/40 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 uppercase">Avg Speed</div>
                        <div className="text-sm font-mono text-purple-400">{stats.avgSpeed.toFixed(1)}</div>
                    </div>
                    <div className="bg-slate-950/40 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 uppercase">Top Speed</div>
                        <div className="text-sm font-mono text-amber-400">{stats.topSpeed.toFixed(1)}</div>
                    </div>
                </div>
            </div>
        </div>
    );
});
