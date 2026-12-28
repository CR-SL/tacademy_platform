import { createContext, useEffect, useMemo, useState } from 'react';
import { bunnyGuid } from './format';

// Em que ponto está cada vídeo do Bunny do curso: { guid: 'preparing' | 'ready' | 'failed' | 'unknown' }.
// O editor pergunta por todos (também com a aula fechada), para só deixar publicar quando estiverem prontos.
export const VideoStates = createContext({});

export const lessonGuid = (l) => ((l.kind ?? 'aula') === 'aula' && (l.parts ?? []).includes('video') ? bunnyGuid(l.url) : null);
export const videoReady = (l, states) => !lessonGuid(l) || states[lessonGuid(l)] === 'ready';

export function useVideoStates(c) {
    const [states, setStates] = useState({});
    const list = useMemo(() => [...new Set(c.modules.flatMap((m) => m.lessons.map(lessonGuid)).filter(Boolean))].sort().join(','), [c]);

    useEffect(() => {
        let timer;
        let gone = false;
        const settled = new Set();
        const ask = async () => {
            const waiting = list.split(',').filter((g) => g && !settled.has(g));
            // Um de cada vez, para um curso com muitos vídeos não fazer dezenas de pedidos juntos
            for (const guid of waiting) {
                let state = 'unknown';
                try {
                    // eslint-disable-next-line no-await-in-loop
                    state = (await window.axios.get(`/formador/videos/bunny/${guid}`)).data.state;
                } catch { /* pergunta outra vez daqui a pouco */ }
                if (gone) return;
                if (state === 'ready' || state === 'failed') settled.add(guid);
                setStates((s) => (s[guid] === state ? s : { ...s, [guid]: state }));
            }
            if (waiting.some((g) => !settled.has(g))) timer = setTimeout(ask, 10000 + waiting.length * 500);
        };
        ask();
        return () => { gone = true; clearTimeout(timer); };
    }, [list]);

    return states;
}
