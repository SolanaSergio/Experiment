import React, { memo } from 'react';
import { Creature } from '../core/Creature';
import { Zap, Timer, Award, Target, Activity, Heart } from 'lucide-react';

interface Props {
    creature: Creature | null;
}

const DetailRow: React.FC<{
    icon: React.ReactNode;
    label: string;
    value: string | number;
    color?: string;
    showBar?: boolean;
    barValue?: number;
    barMax?: number;
}> = memo(({ icon, label, value, color = '#94a3b8', showBar, barValue = 0, barMax = 100 }) => (
    <div className="flex items-center gap-3 py-1.5">
        <div className="text-slate-500">{icon}</div>
        <div className="flex-1">
            <div className="flex justify-between items-center mb-1">
                <span className="text-[10px] text-slate-400 uppercase">{label}</span>
                <span className="text-xs font-mono font-semibold" style={{ color }}>{value}</span>
            </div>
            {showBar && (
                <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                        className="h-full rounded-full"
                        style={{ backgroundColor: color, width: `${Math.min((barValue / barMax) * 100, 100)}%` }}
                    />
                </div>
            )}
        </div>
    </div>
));

export const CreatureDetails: React.FC<Props> = ({ creature }) => {
    if (!creature) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-center p-4">
                <div className="w-12 h-12 rounded-full bg-slate-800/50 flex items-center justify-center mb-3">
                    <Target className="w-6 h-6 text-slate-600" />
                </div>
                <span className="text-xs text-slate-500">No creature selected</span>
                <span className="text-[10px] text-slate-600 mt-1">Click on a creature to track</span>
            </div>
        );
    }

    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div 
                        className="w-8 h-8 rounded-lg"
                        style={{ 
                            background: creature.color,
                            boxShadow: `0 0 15px ${creature.color}44`
                        }}
                    />
                    <div>
                        <div className="text-sm font-bold text-white font-mono">{creature.id}</div>
                        <div className="flex items-center gap-2">
                            {creature.isElite && (
                                <span className="text-[8px] px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded uppercase font-bold">
                                    Elite
                                </span>
                            )}
                            <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase font-bold ${
                                creature.isDead 
                                    ? 'bg-red-500/20 text-red-400' 
                                    : 'bg-emerald-500/20 text-emerald-400'
                            }`}>
                                {creature.isDead ? 'Dead' : 'Alive'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
            
            <DetailRow
                icon={<Award className="w-3.5 h-3.5" />}
                label="Current Fitness"
                value={creature.fitness.toFixed(2)}
                color="#10b981"
                showBar
                barValue={creature.fitness}
                barMax={creature.maxFitness || 10}
            />
            
            <DetailRow
                icon={<Zap className="w-3.5 h-3.5" />}
                label="Energy"
                value={`${creature.energy.toFixed(0)}%`}
                color={creature.energy > 50 ? '#06b6d4' : creature.energy > 25 ? '#f59e0b' : '#ef4444'}
                showBar
                barValue={creature.energy}
                barMax={100}
            />
            
            <DetailRow
                icon={<Activity className="w-3.5 h-3.5" />}
                label="Speed"
                value={creature.speed.toFixed(2)}
                color="#8b5cf6"
            />
            
            <DetailRow
                icon={<Target className="w-3.5 h-3.5" />}
                label="Distance"
                value={`${creature.distanceTraveled.toFixed(1)}m`}
                color="#f59e0b"
            />
            
            <DetailRow
                icon={<Timer className="w-3.5 h-3.5" />}
                label="Time Alive"
                value={`${creature.timeAlive.toFixed(1)}s`}
                color="#94a3b8"
            />
            
            <DetailRow
                icon={<Heart className="w-3.5 h-3.5" />}
                label="Max Fitness"
                value={creature.maxFitness.toFixed(2)}
                color="#ec4899"
            />
            
            <div className="pt-3 mt-3 border-t border-white/5">
                <div className="text-[9px] text-slate-500 uppercase tracking-wide mb-2">Neural Architecture</div>
                <div className="flex gap-1">
                    {creature.brain.layers.map((layer, i) => (
                        <div 
                            key={i}
                            className="flex-1 bg-slate-800/50 rounded-lg p-2 text-center"
                        >
                            <div className="text-xs font-mono font-bold text-white">{layer.size}</div>
                            <div className="text-[8px] text-slate-500 uppercase">{
                                i === 0 ? 'IN' : 
                                i === creature.brain.layers.length - 1 ? 'OUT' : 
                                `H${i}`
                            }</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};
