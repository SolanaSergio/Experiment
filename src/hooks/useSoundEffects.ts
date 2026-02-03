import useSound from 'use-sound';
import { useCallback, useState } from 'react';

// You would need real sound files in public/sounds/
const SOUNDS = {
    hover: '/sounds/hover.mp3',
    click: '/sounds/click.mp3',
    spawn: '/sounds/spawn.mp3',
    record: '/sounds/record.mp3',
};

export const useSoundEffects = () => {
    const [muted, setMuted] = useState(false);
    const volume = 0.5;

    const [playHover] = useSound(SOUNDS.hover, { volume: volume * 0.2, soundEnabled: !muted });
    const [playClick] = useSound(SOUNDS.click, { volume: volume * 0.5, soundEnabled: !muted });
    const [playSpawn] = useSound(SOUNDS.spawn, { volume: volume * 0.6, soundEnabled: !muted });
    const [playRecord] = useSound(SOUNDS.record, { volume: volume * 0.8, soundEnabled: !muted });

    const toggleMute = useCallback(() => setMuted(p => !p), []);

    return {
        muted,
        toggleMute,
        playHover,
        playClick,
        playSpawn,
        playRecord
    };
};
