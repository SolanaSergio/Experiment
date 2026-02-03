import React, { memo } from 'react';
import { Settings, Users, Zap, Brain, Gauge, Network } from 'lucide-react';
import type { SimulationConfig } from '../core/SimulationConfig';

interface Props {
    config: SimulationConfig;
    onConfigChange: (partial: Partial<SimulationConfig>) => void;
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
                <span className="text-xs font-mono font-bold" style={{ color }}>{value.toFixed(step < 1 ? 2 : 0)}{suffix}</span>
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

export const ConfigPanel: React.FC<Props> = memo(({ config, onConfigChange }) => {
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2">
                <Settings className="w-4 h-4 text-slate-400" />
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Simulation Config
                </h3>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/5">
                <div className="text-[9px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
                    <Network className="w-3 h-3" /> Evolution Mode
                </div>
                <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">Algorithm</span>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => onConfigChange({ useHiveMind: false })}
                            className={`px-2 py-1 text-[9px] rounded transition-all ${
                                !config.useHiveMind 
                                    ? 'bg-blue-500 text-white' 
                                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                            }`}
                        >
                            NEAT
                        </button>
                        <button
                            onClick={() => onConfigChange({ useHiveMind: true })}
                            className={`px-2 py-1 text-[9px] rounded transition-all ${
                                config.useHiveMind 
                                    ? 'bg-purple-500 text-white' 
                                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                            }`}
                        >
                            HiveMind
                        </button>
                    </div>
                </div>
                {config.useHiveMind && (
                    <div className="text-[8px] text-purple-400 bg-purple-500/10 px-2 py-1 rounded">
                        All creatures share ONE brain using Evolution Strategies
                    </div>
                )}
            </div>

            <div className="space-y-3 pt-2 border-t border-white/5">
                <div className="text-[9px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
                    <Users className="w-3 h-3" /> Population
                </div>
                <Slider
                    label="Population Size"
                    value={config.populationSize}
                    min={10}
                    max={200}
                    step={10}
                    onChange={(v) => onConfigChange({ populationSize: v })}
                    color="#06b6d4"
                    icon={<Users className="w-3 h-3 text-cyan-500" />}
                />
                <Slider
                    label="Episode Length"
                    value={config.episodeLength}
                    min={1000}
                    max={10000}
                    step={500}
                    onChange={(v) => onConfigChange({ episodeLength: v })}
                    color="#8b5cf6"
                    suffix=" ticks"
                />
            </div>

            {config.useHiveMind ? (
                <div className="space-y-3 pt-3 border-t border-white/5">
                    <div className="text-[9px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
                        <Brain className="w-3 h-3" /> HiveMind (ES)
                    </div>
                    <Slider
                        label="Learning Rate"
                        value={config.hiveMindLearningRate}
                        min={0.001}
                        max={0.1}
                        step={0.001}
                        onChange={(v) => onConfigChange({ hiveMindLearningRate: v })}
                        color="#a855f7"
                        icon={<Zap className="w-3 h-3 text-purple-500" />}
                    />
                    <Slider
                        label="Sigma (Exploration)"
                        value={config.hiveMindSigma}
                        min={0.01}
                        max={0.5}
                        step={0.01}
                        onChange={(v) => onConfigChange({ hiveMindSigma: v })}
                        color="#c084fc"
                    />
                </div>
            ) : (
            <div className="space-y-3 pt-3 border-t border-white/5">
                <div className="text-[9px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
                    <Brain className="w-3 h-3" /> NEAT Learning
                </div>
                <Slider
                    label="Mutation Rate"
                    value={config.mutationRate}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(v) => onConfigChange({ mutationRate: v })}
                    color="#f59e0b"
                    icon={<Zap className="w-3 h-3 text-amber-500" />}
                />
                <Slider
                    label="Add Node Rate"
                    value={config.addNodeRate}
                    min={0}
                    max={0.2}
                    step={0.01}
                    onChange={(v) => onConfigChange({ addNodeRate: v })}
                    color="#10b981"
                />
                <Slider
                    label="Add Connection Rate"
                    value={config.addConnectionRate}
                    min={0}
                    max={0.2}
                    step={0.01}
                    onChange={(v) => onConfigChange({ addConnectionRate: v })}
                    color="#3b82f6"
                />
            </div>
            )}

            <div className="space-y-3 pt-3 border-t border-white/5">
                <div className="text-[9px] text-slate-500 uppercase tracking-wide flex items-center gap-1">
                    <Gauge className="w-3 h-3" /> Physics
                </div>
                <Slider
                    label="Motor Strength"
                    value={config.motorStrength}
                    min={10000}
                    max={500000}
                    step={10000}
                    onChange={(v) => onConfigChange({ motorStrength: v })}
                    color="#ef4444"
                />
                <Slider
                    label="Gravity"
                    value={config.gravity}
                    min={1}
                    max={20}
                    step={0.5}
                    onChange={(v) => onConfigChange({ gravity: v })}
                    color="#a855f7"
                />
            </div>
        </div>
    );
});
