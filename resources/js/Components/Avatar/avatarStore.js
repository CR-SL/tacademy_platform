// A conversa com o avatar, partilhada por toda a plataforma (fora das páginas, para não cair ao navegar).
// O servidor cria a sala privada no Tavus (POST /plataforma/avatar/conversas) e a página entra nela com o Daily,
// a biblioteca de vídeo que o Tavus usa. O Daily só se carrega quando o aluno começa uma conversa.
import { useSyncExternalStore } from 'react';
import { t } from '@/i18n';

const idle = { status: 'idle', error: null, conv: null, place: null, name: null, photo: null, avatarVideo: null, avatarAudio: null, selfVideo: null, mic: true, cam: false, left: null, docked: 0, voice: false, speaking: false, caption: null };
let state = { ...idle };
const listeners = new Set();
let call = null;
let avatarWasHere = false;

function set(patch) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
}

export function useAvatarCall() {
    return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

// Estados: idle → starting (a pedir a sala) → waiting (na sala, à espera do avatar) → live → ended | error
export const isActive = (s) => ['starting', 'waiting', 'live'].includes(s.status);

/** A aula põe a conversa dentro do painel do avatar; enquanto estiver lá, a janela flutuante não aparece. */
export function dock(on) {
    set({ docked: Math.max(0, state.docked + (on ? 1 : -1)) });
}

const xsrf = () => decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '');

// Número do arranque em curso: "Terminar" enquanto a conversa se prepara muda-o, e o arranque antigo desiste
// (sem isto, a conversa entrava na sala segundos depois de o aluno a ter terminado, com o microfone aberto)
let attempt = 0;

// mode: 'video' (com a cara do avatar) ou 'voz' (só voz: o Tavus não manda vídeo, 2026-12-13)
export async function startAvatar({ place, lesson = null, name = null, photo = null, mode = 'video', course = null }) {
    if (isActive(state)) return;
    const mine = ++attempt;
    const cancelled = () => mine !== attempt;
    set({ ...idle, docked: state.docked, status: 'starting', place, name, photo, voice: mode === 'voz' });

    let conv;
    try {
        const { data } = await window.axios.post('/plataforma/avatar/conversas', { place, lesson, course, mode: mode === 'voz' ? 'voz' : 'video' });
        conv = data;
    } catch (e) {
        if (cancelled()) return;
        const res = e.response;
        set({ status: 'error', error: res?.data?.message || t('O avatar não está disponível agora. Tenta daqui a pouco.'), left: res?.data?.left ?? state.left });
        return;
    }
    // Terminou enquanto a sala era criada: fecha-a já no servidor e não entra
    if (cancelled()) { tellServer(conv.id); return; }
    set({ conv, left: conv.left, photo: conv.photo ?? null }); // a foto do avatar que vai falar (null = a inicial)

    try {
        const { default: Daily } = await import('@daily-co/daily-js');
        if (cancelled()) return; // endAvatar já avisou o servidor (a conversa estava guardada)
        call?.destroy?.();
        call = Daily.createCallObject({ subscribeToTracksAutomatically: true });
        avatarWasHere = false;
        const sync = () => syncTracks();
        call.on('participant-joined', sync).on('participant-updated', sync).on('participant-left', onParticipantLeft)
            .on('track-started', sync).on('track-stopped', sync)
            .on('joined-meeting', () => { if (cancelled()) return; set({ status: 'waiting' }); sync(); })
            .on('left-meeting', () => finish())
            // Quem está a falar (só voz: o anel à volta da foto) e a legenda da última frase (o Tavus manda o texto de cada vez)
            .on('active-speaker-change', (e) => {
                const id = e?.activeSpeaker?.peerId;
                const me = call?.participants()?.local?.session_id;
                set({ speaking: !!id && id !== me });
            })
            .on('app-message', (e) => {
                const m = e?.data;
                if (m?.event_type !== 'conversation.utterance' || !m.properties?.speech) return;
                set({ caption: { who: m.properties.role === 'user' ? 'user' : 'avatar', text: String(m.properties.speech).slice(0, 400) } });
            })
            .on('camera-error', () => fail(t('Precisamos do microfone para falares com o avatar. Autoriza-o no browser e tenta outra vez.')))
            .on('error', () => fail(t('A ligação ao avatar caiu. Tenta outra vez.')));
        const joining = call;
        await joining.join({ url: conv.url, token: conv.token || undefined, startVideoOff: true, startAudioOff: false });
        // Terminou enquanto entrava na sala: sai já (o finish do endAvatar pode ter corrido antes de haver chamada)
        if (cancelled() && joining === call) teardown();
    } catch {
        if (cancelled()) return;
        fail(t('Não foi possível ligar ao avatar. Verifica o microfone e a ligação à internet.'));
    }
}

function syncTracks() {
    if (!call) return;
    const ps = call.participants();
    const avatar = Object.values(ps).find((p) => !p.local);
    const track = (p, kind) => (p?.tracks?.[kind]?.state === 'playable' ? p.tracks[kind].persistentTrack : null);
    const avatarVideo = track(avatar, 'video');
    if (avatar) avatarWasHere = true;
    set({
        avatarVideo,
        avatarAudio: track(avatar, 'audio'),
        selfVideo: track(ps.local, 'video'),
        mic: call.localAudio(),
        cam: call.localVideo(),
        // Só voz: não há vídeo do avatar; a conversa começa quando chega a voz dele
        status: avatarVideo || (state.voice && track(avatar, 'audio')) || (avatar && state.status === 'live') ? 'live' : state.status,
    });
}

// O avatar sai quando o Tavus fecha a sala (tempo máximo); a conversa acaba também aqui
function onParticipantLeft(e) {
    if (e?.participant && !e.participant.local && avatarWasHere) endAvatar();
    else syncTracks();
}

function fail(message) {
    const conv = state.conv;
    teardown();
    if (conv) tellServer(conv.id);
    set({ status: 'error', error: message, avatarVideo: null, avatarAudio: null, selfVideo: null });
}

function finish() {
    if (state.status === 'ended' || state.status === 'error') return;
    teardown();
    set({ status: 'ended', avatarVideo: null, avatarAudio: null, selfVideo: null, speaking: false });
}

function teardown() {
    const c = call;
    call = null;
    if (c) {
        try { c.leave().finally(() => c.destroy()); } catch { /* já saiu */ }
    }
}

// Avisa o servidor (que fecha a sala no Tavus). keepalive: também funciona ao fechar o separador.
function tellServer(id, keepalive = false) {
    return fetch(`/plataforma/avatar/conversas/${id}/terminar`, {
        method: 'POST',
        keepalive,
        credentials: 'same-origin',
        headers: { 'X-XSRF-TOKEN': xsrf(), 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

export async function endAvatar() {
    const conv = state.conv;
    if (!conv && !isActive(state)) return;
    attempt++; // cancela um arranque que ainda esteja a meio
    finish();
    if (conv) {
        const data = await tellServer(conv.id);
        if (data?.left != null) set({ left: data.left });
    }
}

/** Fecha a janela depois de uma conversa terminada ou de um erro. */
export function dismissAvatar() {
    if (isActive(state)) return;
    set({ ...idle, docked: state.docked, left: state.left });
}

/** Mudou o curso do avatar: os minutos da última conversa eram do outro curso; valem os da página. */
export function forgetMinutes() {
    set({ left: null });
}

export function toggleMic() {
    if (!call) return;
    call.setLocalAudio(!call.localAudio());
    syncTracks();
}

export function toggleCam() {
    if (!call) return;
    call.setLocalVideo(!call.localVideo());
    syncTracks();
}

// Ao fechar o separador ou o browser, a sala fecha logo (o Tavus também a fecha sozinho passados 30 s)
if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
        if (state.conv && isActive(state)) tellServer(state.conv.id, true);
    });
}
