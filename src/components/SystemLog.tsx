import React, { useRef, memo } from 'react';
import { Terminal, AlertCircle, CheckCircle, AlertTriangle, Info, ChevronDown, ChevronUp } from 'lucide-react';

interface LogEntry {
    time: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
}

interface Props {
    logs: LogEntry[];
    isExpanded: boolean;
    onToggle: () => void;
}

const typeConfig = {
    info: { 
        icon: Info, 
        color: '#06b6d4', 
        bg: 'bg-cyan-500/10',
        prefix: 'INF'
    },
    success: { 
        icon: CheckCircle, 
        color: '#10b981', 
        bg: 'bg-emerald-500/10',
        prefix: 'OK'
    },
    warning: { 
        icon: AlertTriangle, 
        color: '#f59e0b', 
        bg: 'bg-amber-500/10',
        prefix: 'WRN'
    },
    error: { 
        icon: AlertCircle, 
        color: '#ef4444', 
        bg: 'bg-red-500/10',
        prefix: 'ERR'
    }
};

export const SystemLog: React.FC<Props> = memo(({ logs, isExpanded, onToggle }) => {
    const scrollRef = useRef<HTMLDivElement>(null);

    return (
        <div className={`bg-slate-900/95 border border-white/10 rounded-xl overflow-hidden ${isExpanded ? 'h-44' : 'h-10'}`}>
            <button
                onClick={onToggle}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/5"
            >
                <div className="flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-[10px] font-bold text-amber-500 uppercase">System Log</span>
                </div>
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronUp className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            
            <div ref={scrollRef} className="h-32 overflow-y-auto px-3 pb-2 space-y-1">
                {logs.slice(0, 20).map((log, i) => {
                    const config = typeConfig[log.type];
                    const Icon = config.icon;
                    return (
                        <div key={i} className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${config.bg}`}>
                            <Icon className="w-3 h-3 mt-0.5 flex-shrink-0" style={{ color: config.color }} />
                            <span className="text-slate-500">{log.time}</span>
                            <span className="text-slate-300 flex-1">{log.message}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
});
