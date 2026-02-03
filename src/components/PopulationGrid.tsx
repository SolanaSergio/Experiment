import React, { memo } from 'react';

interface CreatureData {
    id: string;
    fitness: number;
    isDead: boolean;
    color: string;
    isElite: boolean;
    energy: number;
}

interface Props {
    creatures: CreatureData[];
    selectedId: string | null;
    onSelect: (id: string) => void;
    maxFitness: number;
}

const CreatureCell = memo(({ creature, isSelected, onSelect }: { 
    creature: CreatureData; 
    isSelected: boolean; 
    onSelect: () => void;
}) => (
    <button
        onClick={onSelect}
        className={`
            relative aspect-square rounded-md transition-colors
            ${isSelected ? 'ring-2 ring-white z-10' : ''}
            ${creature.isDead ? 'opacity-30' : ''}
        `}
        style={{
            background: creature.isDead ? '#1e293b' : creature.color
        }}
    >
        {creature.isElite && !creature.isDead && (
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-amber-400 rounded-full" />
        )}
    </button>
));

export const PopulationGrid: React.FC<Props> = memo(({ creatures, selectedId, onSelect }) => {
    const sorted = [...creatures].sort((a, b) => b.fitness - a.fitness);

    return (
        <div className="w-full">
            <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                    Population Matrix
                </span>
                <span className="text-[10px] text-cyan-400 font-mono">
                    {creatures.filter(c => !c.isDead).length}/{creatures.length} ACTIVE
                </span>
            </div>
            
            <div className="grid grid-cols-8 gap-1 p-2 bg-slate-950/60 rounded-xl border border-white/5">
                {sorted.map((creature) => (
                    <CreatureCell
                        key={creature.id}
                        creature={creature}
                        isSelected={creature.id === selectedId}
                        onSelect={() => onSelect(creature.id)}
                    />
                ))}
            </div>
            
            <div className="flex justify-between items-center mt-2 px-1">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-amber-400" />
                        <span className="text-[9px] text-slate-500">Elite</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-sm bg-slate-600" />
                        <span className="text-[9px] text-slate-500">Dead</span>
                    </div>
                </div>
            </div>
        </div>
    );
});
