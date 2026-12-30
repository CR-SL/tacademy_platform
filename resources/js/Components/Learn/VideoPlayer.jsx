import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import CinemaPlayer from '@/Components/Learn/CinemaPlayer';

import { t } from '@/i18n';

// Leitor da aula de vídeo. Conta os segundos REALMENTE reproduzidos num mapa de bits (1 bit por segundo):
// saltar à frente não conta e rever não conta duas vezes. Grava a posição para retomar e envia o progresso.
// Vídeos nossos (HLS .m3u8 ou MP4) usam o leitor próprio (CinemaPlayer); outros links abrem num separador
// e conta o tempo com a página visível. Sem YouTube nem Vimeo (2026-11-30: a política de cookies não os prevê).

const fromBase64 = (b64) => {
    try { return Uint8Array.from(atob(b64 || ''), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(0); }
};
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const BITS = Array.from({ length: 256 }, (_, i) => i.toString(2).split('1').length - 1);

const VideoPlayer = forwardRef(function VideoPlayer({ source, captions = [], lessonUlid, initial, canSave, onWatched, onSaved }, ref) {
    const player = useRef(null);
    // O endereço do Bunny é assinado e muda em cada pedido à página: fica o primeiro (há um leitor por aula, com key),
    // senão o vídeo recomeçava a meio quando a página pedia dados novos
    const [url] = useState(source.url);
    const map = useRef(fromBase64(initial.map));
    const state = useRef({ playing: false, lastT: null, dirty: false, position: initial.position, duration: initial.duration });
    const [, redraw] = useState(0);

    const count = () => map.current.reduce((a, b) => a + BITS[b], 0);
    const mark = (s) => {
        const i = s >> 3;
        if (i >= map.current.length) {
            const bigger = new Uint8Array(i + 1);
            bigger.set(map.current);
            map.current = bigger;
        }
        if (!(map.current[i] & (1 << (s & 7)))) {
            map.current[i] |= 1 << (s & 7);
            state.current.dirty = true;
        }
    };
    // Regista o avanço de lastT até t (até 3 s de diferença = reprodução normal, mesmo a 2×; mais = salto)
    const advance = (tx) => {
        const st = state.current;
        if (st.lastT != null && tx > st.lastT && tx - st.lastT <= 3) {
            for (let s = st.lastT; s < tx; s++) mark(s);
            onWatched?.(count(), st.duration);
        }
        st.lastT = tx;
        st.position = tx;
        redraw((n) => n + 1);
    };

    const save = useCallback((beacon = false, force = false) => {
        const st = state.current;
        if (!canSave || (!st.dirty && !beacon && !force)) return;
        st.dirty = false;
        const body = { position: Math.floor(st.position || 0), map: toBase64(map.current), duration: Math.floor(st.duration || 0) || null };
        const url = `/plataforma/aulas/${lessonUlid}/progresso`;
        if (beacon) {
            // Ao fechar a aula ou o separador: keepalive deixa o pedido acabar depois de a página fechar.
            // Leva o token do cookie XSRF-TOKEN (a página não tem o meta csrf-token; antes dava 419 e perdia-se).
            const xsrf = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '');
            fetch(url, {
                method: 'POST',
                keepalive: true,
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf },
                body: JSON.stringify(body),
            }).catch(() => {});
        } else {
            window.axios.post(url, body).then((r) => onSaved?.(r.data)).catch(() => { st.dirty = true; });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [canSave, lessonUlid]);

    useImperativeHandle(ref, () => ({
        pause: () => {
            if (source.kind === 'file') player.current?.pause();
        },
        // Saltar para o segundo de uma nota (não conta como visto)
        seek: (s) => {
            if (source.kind === 'file') player.current?.seek(s);
        },
        time: () => Math.floor(state.current.position || 0),
        flush: () => save(false, true),
    }), [source.kind, save]);

    useEffect(() => {
        let tick;
        const st = state.current;

        if (source.kind === 'file') {        } else if (source.kind === 'file') {
            // O CinemaPlayer avisa pelos eventos do <video> (onReady, onPlay, onTime, onPause)
        } else {
            // Link externo: conta o tempo com a página visível depois de abrir o vídeo
            st.lastT = count();
            tick = setInterval(() => {
                if (st.playing && document.visibilityState === 'visible') advance((st.lastT ?? 0) + 1);
            }, 1000);
        }

        const autosave = setInterval(() => save(), 15000);
        const onHide = () => { if (document.visibilityState === 'hidden') save(true); };
        document.addEventListener('visibilitychange', onHide);
        // Removido ao fechar o leitor: senão cada aula aberta deixava um ouvinte que, ao fechar a página,
        // enviava a posição antiga dessa aula e podia estragar o "retomar onde ficou"
        const onPageHide = () => save(true);
        window.addEventListener('pagehide', onPageHide);
        return () => {
            clearInterval(tick);
            clearInterval(autosave);
            document.removeEventListener('visibilitychange', onHide);
            window.removeEventListener('pagehide', onPageHide);
            save(true);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [source.kind, url, lessonUlid]);

    if (source.kind === 'link') {
        return (
            <div className="flex aspect-video flex-col items-center justify-center gap-4 bg-carbon p-6 text-center text-white">
                <p className="max-w-md text-white/80">{t('Este vídeo abre noutro separador. O tempo conta enquanto esta página estiver aberta depois de carregares em «Abrir vídeo».')}</p>
                <a href={url} target="_blank" rel="noopener noreferrer"
                    onClick={() => { state.current.playing = true; }}
                    className="ui-btn ui-btn-accent">
                    {t('Abrir vídeo ↗')}
                </a>
            </div>
        );
    }

    const st = state.current;
    return (
        <CinemaPlayer ref={player} src={url} captions={captions} startAt={initial.position} map={map.current} duration={st.duration}
            onReady={(d) => { st.duration = Math.floor(d) || st.duration; onWatched?.(count(), st.duration); }}
            onPlay={(tx) => { st.playing = true; st.lastT = Math.floor(tx); }}
            onTime={(tx) => { if (st.playing) advance(Math.floor(tx)); }}
            onPause={() => { st.playing = false; save(); }} />
    );
});

export default VideoPlayer;
