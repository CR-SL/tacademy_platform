import { useEffect, useState } from 'react';

// Legendas do leitor (lote 13, 2026-12-30). O servidor entrega sempre WebVTT simples (ver App\Support\Captions).
// São desenhadas pelo leitor, para ficarem por cima da barra dos comandos e no ecrã inteiro; no iPhone, o ecrã inteiro é
// o do sistema e só mostra legendas do próprio <video>: aí passam para uma faixa de texto.

const KEY = 'ta-legendas'; // '' (desligadas) ou a língua; a escolha fica para as aulas seguintes
const seconds = (s) => s.split(':').reduce((a, x) => a * 60 + Number(x), 0);
const plain = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function parseVtt(text) {
    return text.replace(/\r\n?/g, '\n').split(/\n\n+/).flatMap((block) => {
        const [time, ...lines] = block.split('\n');
        const m = time.match(/^([\d:.]+) --> ([\d:.]+)/);
        return m ? [{ from: seconds(m[1]), to: seconds(m[2]), raw: lines.join('\n'), text: plain(lines.join('\n')) }] : [];
    });
}

/** O texto a mostrar neste segundo (duas pessoas a falar ao mesmo tempo: as duas linhas). */
export function cueAt(cues, s) {
    return cues.filter((c) => s >= c.from && s < c.to).map((c) => c.text).join('\n') || null;
}

const saved = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function useCaptions(list, video) {
    const [wanted, setWanted] = useState(saved);
    const [cues, setCues] = useState([]);
    // Legendas ligadas, mas esta aula não tem a língua escolhida: usa a que houver
    const track = wanted ? list.find((c) => c.lang === wanted) ?? list[0] ?? null : null;
    const lang = track?.lang ?? null;

    useEffect(() => {
        setCues([]);
        if (!track) return undefined;
        let live = true;
        fetch(track.url, { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.text() : ''))
            .then((x) => { if (live) setCues(parseVtt(x)); })
            .catch(() => {});
        return () => { live = false; };
    }, [track?.url]); // eslint-disable-line react-hooks/exhaustive-deps

    // iPhone: ecrã inteiro do sistema
    useEffect(() => {
        const v = video.current;
        if (!v || !cues.length || !('webkitEnterFullscreen' in v) || !window.VTTCue) return undefined;
        let native = null;
        const enter = () => {
            native ??= v.addTextTrack('captions', lang, lang);
            if (!native.cues?.length) cues.forEach((c) => native.addCue(new window.VTTCue(c.from, c.to, c.raw)));
            native.mode = 'showing';
        };
        const leave = () => { if (native) native.mode = 'disabled'; };
        v.addEventListener('webkitbeginfullscreen', enter);
        v.addEventListener('webkitendfullscreen', leave);
        return () => { leave(); v.removeEventListener('webkitbeginfullscreen', enter); v.removeEventListener('webkitendfullscreen', leave); };
    }, [cues, lang, video]);

    const pick = (k) => {
        setWanted(k ?? '');
        try { localStorage.setItem(KEY, k ?? ''); } catch { /* sem armazenamento: vale só nesta aula */ }
    };

    return { lang, cues, pick, toggle: () => pick(lang ? null : list[0]?.lang ?? null) };
}
