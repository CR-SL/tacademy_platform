import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '@/i18n';
import { dismissAvatar, endAvatar, isActive, startAvatar, toggleCam, toggleMic, useAvatarCall } from './avatarStore';
import '../../../css/avatar.css';
import { avatarPhoto } from './avatarPhoto';

const S = ({ children }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IconMic = () => <S><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></S>;
const IconMicOff = () => <S><path d="M15 10V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5M5 11a7 7 0 0 0 11.4 5.4M19 11c0 .9-.2 1.8-.5 2.6M12 18v3M4 4l16 16" /></S>;
const IconCam = () => <S><rect x="3" y="6" width="13" height="12" rx="2" /><path d="M16 10l5-3v10l-5-3z" /></S>;
const IconVoice = () => <S><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></S>;
const IconCamOff = () => <S><path d="M16 16v1a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2M11 6h4a1 1 0 0 1 1 1v3l5-3v10M3 3l18 18" /></S>;

const PLACE = { inicio: 'Dúvidas sobre o curso', aula: 'Aula' };

// A janela do avatar: o aluno move-a pelo cabeçalho e muda-lhe o tamanho pelo canto de cima à esquerda.
// A posição conta a partir do canto de baixo à direita (r, b). Fica guardada neste browser e nunca sai do ecrã.
// Duplo clique no cabeçalho repõe o lugar; duplo clique no canto repõe o tamanho.
const BOX_KEY = 'ta-avatar-janela';
const DEFAULT_BOX = { w: 380, h: 580, r: 16, b: 16 };
const MIN = { w: 300, h: 380 };
const GAP = 8; // margem mínima até às bordas do ecrã
// Área visível sem as barras de scroll (é a que conta para uma janela fixa)
const viewW = () => document.documentElement.clientWidth || window.innerWidth;
const viewH = () => document.documentElement.clientHeight || window.innerHeight;

function fit(box) {
    const vw = viewW();
    const vh = viewH();
    const w = Math.min(Math.max(box.w, MIN.w), Math.max(MIN.w, vw - 2 * GAP));
    const h = Math.min(Math.max(box.h, MIN.h), Math.max(MIN.h, vh - 2 * GAP));
    return {
        w: Math.round(w),
        h: Math.round(h),
        r: Math.round(Math.min(Math.max(box.r, GAP), Math.max(GAP, vw - w - GAP))),
        b: Math.round(Math.min(Math.max(box.b, GAP), Math.max(GAP, vh - h - GAP))),
    };
}
function readBox() {
    try {
        const v = JSON.parse(localStorage.getItem(BOX_KEY));
        return v && ['w', 'h'].every((k) => Number.isFinite(v[k])) ? { ...DEFAULT_BOX, ...v } : DEFAULT_BOX;
    } catch { return DEFAULT_BOX; }
}
function saveBox(v) {
    try { localStorage.setItem(BOX_KEY, JSON.stringify(v)); } catch { /* sem armazenamento: vale só nesta visita */ }
}

function useWindowBox() {
    const [box, setBox] = useState(() => fit(readBox()));
    // Se o browser ficar mais pequeno, a janela encolhe e volta para dentro do ecrã
    useEffect(() => {
        const onResize = () => setBox((v) => fit(v));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    const change = (next) => setBox((prev) => { const v = fit(typeof next === 'function' ? next(prev) : next); saveBox(v); return v; });
    return [box, change];
}

// Arrastar com o rato ou o dedo: devolve a deslocação desde o início
function drag(e, cls, onMove) {
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const html = document.documentElement.classList;
    html.add(cls);
    const move = (ev) => onMove(ev.clientX - sx, ev.clientY - sy);
    const up = () => {
        html.remove(cls);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
}

const ARROWS = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };

function ResizeCorner({ box, onChange }) {
    // Puxar para a esquerda e para cima faz crescer; o canto de baixo à direita fica no sítio
    const down = (e) => {
        const start = box;
        drag(e, 'ax-resizing', (dx, dy) => onChange({
            ...start,
            w: Math.min(start.w - dx, viewW() - start.r - GAP),
            h: Math.min(start.h - dy, viewH() - start.b - GAP),
        }));
    };
    const key = (e) => {
        const d = ARROWS[e.key];
        if (!d) return;
        e.preventDefault();
        onChange((v) => ({ ...v, w: v.w - d[0], h: v.h - d[1] }));
    };
    return (
        <button type="button" className="ax-rs" onPointerDown={down} onKeyDown={key} onDoubleClick={() => onChange((v) => ({ ...v, w: DEFAULT_BOX.w, h: DEFAULT_BOX.h }))}
            aria-label={t('Redimensionar a janela do avatar. Usa as setas do teclado.')} title={t('Arrastar para redimensionar. Duplo clique repõe o tamanho.')}>
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 11V1h10M1 6h5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
    );
}

// Cabeçalho que move a janela; a pega à direita faz o mesmo com o teclado
function MoveHeader({ box, onChange, children }) {
    const down = (e) => {
        if (e.target.closest('button:not(.ax-grip)')) return;
        const start = box;
        drag(e, 'ax-moving', (dx, dy) => onChange({ ...start, r: start.r - dx, b: start.b - dy }));
    };
    const key = (e) => {
        const d = ARROWS[e.key];
        if (!d) return;
        e.preventDefault();
        onChange((v) => ({ ...v, r: v.r - d[0], b: v.b - d[1] }));
    };
    const reset = () => onChange((v) => ({ ...v, r: DEFAULT_BOX.r, b: DEFAULT_BOX.b }));
    return (
        <header className="ax-head" onPointerDown={down} onDoubleClick={reset}>
            {children}
            <button type="button" className="ax-grip" onKeyDown={key} aria-label={t('Mover a janela do avatar. Usa as setas do teclado.')}
                title={t('Arrastar para mover. Duplo clique repõe o lugar.')}>
                <svg viewBox="0 0 12 12" aria-hidden="true">{[[3, 3], [9, 3], [3, 6], [9, 6], [3, 9], [9, 9]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" />)}</svg>
            </button>
        </header>
    );
}
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Video({ track, className, mirror }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.srcObject = track ? new MediaStream([track]) : null;
    }, [track]);
    return <video ref={ref} className={`${className} ${mirror ? 'mirror' : ''}`} autoPlay playsInline muted />;
}

// Tempo que falta; aos 0:00 a conversa acaba (o Tavus fecha a sala ao mesmo tempo)
function TimeLeft({ endsAt }) {
    const left = () => Math.max(0, Math.round((new Date(endsAt).getTime() - Date.now()) / 1000));
    const [secs, setSecs] = useState(left);
    useEffect(() => {
        const id = setInterval(() => {
            const s = left();
            setSecs(s);
            if (s <= 0) { clearInterval(id); endAvatar(); }
        }, 1000);
        return () => clearInterval(id);
    }, [endsAt]); // eslint-disable-line react-hooks/exhaustive-deps
    return <span className={`ax-time ${secs <= 120 ? 'low' : ''}`} ><span aria-hidden="true">{clock(secs)}</span><span className="sr-only">{t('Faltam :time', { time: clock(secs) })}</span></span>;
}

/** Os minutos do curso estão a acabar (2026-12-30): avisa a meio da conversa, a partir dos minutos que a Administração definiu. */
function MinutesLow({ endAt, warn }) {
    const left = () => Math.max(0, Math.ceil((new Date(endAt).getTime() - Date.now()) / 60000));
    const [mins, setMins] = useState(left);
    useEffect(() => {
        const id = setInterval(() => setMins(left()), 5000);
        return () => clearInterval(id);
    }, [endAt]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <p className="ax-low" role="status">
            {mins > 0 && mins <= warn ? (mins === 1 ? t('Resta 1 minuto de avatar neste curso.') : t('Restam :n minutos de avatar neste curso.', { n: mins })) : ''}
        </p>
    );
}

/** Só voz (2026-12-13): a foto do avatar ao centro, um anel quando ele fala e a legenda da última frase. */
function VoiceStage({ s }) {
    const live = s.status === 'live';
    const talking = live && s.speaking;
    return (
        <div className={`ax-voice ${talking ? 'talking' : ''}`}>
            <div className="ax-orb"><img src={avatarPhoto(s.photo, s.name)} alt="" /></div>
            {live && (
                <span className="ax-who" aria-hidden="true">
                    <span className="ax-wave"><i /><i /><i /><i /><i /></span>
                    {talking ? t(':name está a falar', { name: s.name || 'Alex' }) : t('A ouvir-te…')}
                </span>
            )}
            {live && s.caption && (
                <p className="ax-cap" aria-live="polite">{s.caption.who === 'user' ? `${t('Tu')}: ` : ''}{s.caption.text}</p>
            )}
        </div>
    );
}

/** A conversa: vídeo do avatar, a tua câmara, microfone, câmara e Terminar. Igual na janela e no painel da aula. */
export function AvatarCallView({ onClose }) {
    const s = useAvatarCall();
    const busy = isActive(s);
    const note = {
        starting: t('A preparar a conversa…'),
        waiting: t('O avatar está a chegar…'),
        ended: t('Conversa terminada.'),
        error: s.error,
    }[s.status];

    return (
        <div className="ax-call">
            <div className={`ax-stage ${s.voice ? 'ax-stage-voice' : ''}`}>
                {s.voice ? <VoiceStage s={s} /> : s.avatarVideo ? <Video track={s.avatarVideo} className="ax-avatar" /> : <img className="ax-avatar ax-poster" src={avatarPhoto(s.photo, s.name)} alt="" />}
                {note && (
                    <div className={`ax-note ${s.status}`} role="status">
                        {busy && <span className="ax-dot" aria-hidden="true" />}
                        <span>{note}</span>
                    </div>
                )}
                {!s.voice && s.selfVideo && s.cam && <Video track={s.selfVideo} className="ax-self" mirror />}
                {s.conv?.endsAt && s.status === 'live' && <TimeLeft endsAt={s.conv.endsAt} />}
            </div>
            {s.status === 'live' && s.conv?.minutesEndAt && s.conv.warn > 0 && <MinutesLow endAt={s.conv.minutesEndAt} warn={s.conv.warn} />}
            <div className="ax-bar">
                {busy ? (
                    <>
                        <button type="button" className={`ui-btn ui-btn-icon ${s.mic ? 'ui-btn-soft' : 'ui-btn-line'}`} aria-pressed={!s.mic}
                            aria-label={s.mic ? t('Desligar o microfone') : t('Ligar o microfone')} title={s.mic ? t('Desligar o microfone') : t('Ligar o microfone')}
                            disabled={s.status === 'starting'} onClick={toggleMic}>{s.mic ? <IconMic /> : <IconMicOff />}</button>
                        {!s.voice && <button type="button" className={`ui-btn ui-btn-icon ${s.cam ? 'ui-btn-soft' : 'ui-btn-line'}`} aria-pressed={s.cam}
                            aria-label={s.cam ? t('Desligar a câmara') : t('Ligar a câmara')} title={s.cam ? t('Desligar a câmara') : t('Ligar a câmara')}
                            disabled={s.status === 'starting'} onClick={toggleCam}>{s.cam ? <IconCam /> : <IconCamOff />}</button>}
                        <span className="ax-sp" />
                        <button type="button" className="ui-btn ui-btn-danger" onClick={endAvatar}>{t('Terminar')}</button>
                    </>
                ) : (
                    <>
                        <span className="ax-left">{s.status === 'ended' && s.left > 0 ? t('Ainda tens :n minutos de avatar incluídos no curso.', { n: s.left }) : ''}</span>
                        <span className="ax-sp" />
                        {onClose && <button type="button" className="ui-btn ui-btn-soft" onClick={onClose}>{t('Fechar')}</button>}
                    </>
                )}
            </div>
        </div>
    );
}

/**
 * Os modos da conversa lado a lado (opção B, 2026-12-13): um clique começa logo nesse modo. Mesma altura do botão
 * de antes, por isso as caixas do avatar não mudam de tamanho. (O Texto entra aqui quando houver o chat de dúvidas.)
 */
export function AvatarModes({ onPick, disabled = false, label }) {
    return (
        <div className="ax-modes" role="group" aria-label={label}>
            <button type="button" className="ax-mode ax-mode-main" disabled={disabled} onClick={() => onPick('video')} title={t('Conversa com vídeo e voz')}>
                <IconCam />{t('Vídeo')}
            </button>
            <button type="button" className="ax-mode" disabled={disabled} onClick={() => onPick('voz')} title={t('Conversa só por voz, sem vídeo')}>
                <IconVoice />{t('Voz')}
            </button>
        </div>
    );
}

/**
 * Botão para começar (Início, Avaliações e painel da aula). As conversas gastam os minutos de avatar do curso
 * (incluídos e comprados); acabados, a compra de um pacote de minutos para esse curso.
 */
// hint: a linha dos minutos que faltam por baixo do botão (as caixas do avatar das páginas não a mostram, 2026-11-28)
export function AvatarStart({ avatar, block = true, hint = true }) {
    const s = useAvatarCall();
    const left = s.left ?? avatar.left ?? 0;
    if (isActive(s)) {
        return <button type="button" className={`ui-btn ui-btn-line ${block ? 'ui-btn-block' : ''}`} disabled>{t('Conversa a decorrer')}</button>;
    }
    // Minutos de avatar do curso (2026-11-27; compra de minutos por curso a 2026-12-05)
    if (left <= 0) {
        return <AvatarBuy avatar={avatar} lead={t('Já usaste os :n minutos de avatar deste curso. Compra mais minutos para continuar a falar com o avatar.', { n: avatar.total ?? 30 })} />;
    }
    return (
        <>
            <AvatarModes label={t('Falar com :name', { name: avatar.name || 'Alex' })}
                onPick={(mode) => startAvatar({ place: avatar.place, lesson: avatar.lesson, course: avatar.courseSlug, name: avatar.name, photo: avatar.photo, mode })} />
            {hint && <p className="ax-hint">{t('Ainda tens :n de :total minutos de avatar neste curso.', { n: left, total: avatar.total ?? 30 })}</p>}
            {left <= (avatar.warn ?? 0) && <AvatarBuy avatar={avatar} soft lead={hint ? null : left === 1 ? t('Resta 1 minuto de avatar neste curso.') : t('Restam :n minutos de avatar neste curso.', { n: left })} />}
        </>
    );
}

// Conversas de avaliação, testes e roleplays: essas ficam sempre na aula, nunca nas caixas das páginas
const LESSON_ONLY = ['teste', 'roleplay', 'avaliacao'];

/**
 * Caixa do avatar no Início, em Os meus cursos, nos Documentos e na Equipa (2026-11-28): a conversa abre na janela
 * flutuante e, enquanto ela estiver aberta, a caixa do avatar fica oculta em todas essas páginas. Ao terminar, a
 * janela fecha e a caixa volta.
 */
export const avatarAway = (s) => s.status !== 'idle' && !LESSON_ONLY.includes(s.place);

/** A caixa de boas-vindas do Início (aluno sem cursos): também fica oculta durante a conversa. */
export function AvatarAway({ children }) {
    const s = useAvatarCall();
    return avatarAway(s) ? null : children;
}

const euro = (v) => new Intl.NumberFormat(document.documentElement.lang || 'pt-PT', { style: 'currency', currency: 'EUR' }).format(v);

/**
 * Compra de um pacote de minutos de avatar para o curso (avatar.shop): os minutos servem só nesse curso. Fica um pedido
 * à espera do pagamento; confirmado, os minutos entram. Quem ainda não tem NIF indica-o aqui (fica no perfil).
 */
// soft: ainda há minutos, mas poucos; o botão fica discreto, ao lado dos de começar a conversa
export function AvatarBuy({ avatar, lead, soft = false }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [nif, setNif] = useState('');
    const { auth: { user } = {}, errors = {}, payOnline } = usePage().props;
    const askNif = !user?.nif && !payOnline; // a pagar na plataforma, pede-se na página de compra
    const buy = (minutes) => router.post(`/plataforma/avatar/minutos/${encodeURIComponent(avatar.shop)}`, askNif ? { minutes, nif } : { minutes }, {
        preserveScroll: true,
        onStart: () => setBusy(true),
        onSuccess: () => setOpen(false),
        onFinish: () => setBusy(false),
    });

    if (!avatar.shop) return lead ? <p className="ax-hint">{lead}</p> : null;
    if (avatar.paying) {
        return <p className="ax-hint">{t('Tens uma referência Multibanco por pagar.')} <Link className="ui-link" href={`/compra/${avatar.paying}`}>{t('Ver a referência')}</Link></p>;
    }
    if (avatar.pending) {
        return <p className="ax-hint">{t('A tua compra de :n minutos de avatar aguarda a confirmação do pagamento.', { n: avatar.pending })}</p>;
    }
    return (
        <>
            {lead && <p className="ax-hint">{lead}</p>}
            {open ? (
                <div className="ax-packs" role="group" aria-label={t('Pacotes de minutos')}>
                    {askNif && (
                        <div className="ax-nif">
                            <label htmlFor="ax-nif">{t('O teu NIF, para a fatura')}</label>
                            <input id="ax-nif" className="ui-input" autoComplete="off" maxLength={30} value={nif} onChange={(e) => setNif(e.target.value)}
                                aria-invalid={errors.nif ? true : undefined} aria-describedby={errors.nif ? 'ax-nif-err' : undefined} />
                            {errors.nif && <span id="ax-nif-err" className="ui-err">{errors.nif}</span>}
                        </div>
                    )}
                    {(avatar.packs || []).map((p) => (
                        <button key={p.minutes} type="button" className="ax-pack" disabled={busy} onClick={() => buy(p.minutes)}>
                            <b>{t(':n minutos', { n: p.minutes })}</b><span>{euro(p.price)}</span>
                        </button>
                    ))}
                    <button type="button" className="ax-pack-x" onClick={() => setOpen(false)}>{t('Cancelar')}</button>
                </div>
            ) : (
                <button type="button" className={`ui-btn ${soft ? 'ui-btn-soft ui-btn-sm self-start' : 'ui-btn-accent'}`} onClick={() => setOpen(true)}>{t('Comprar minutos')}</button>
            )}
            {(open || !soft) && <p className="ax-hint">{open ? t('Preços com IVA incluído. Os minutos servem só neste curso.') : t('Os minutos comprados servem só neste curso.')}</p>}
        </>
    );
}

/**
 * Vive fora das páginas (app.jsx): o som do avatar e a janela flutuante, quando a conversa não está
 * dentro do painel da aula. Assim a conversa continua quando o aluno muda de página.
 */
export default function AvatarHost() {
    const s = useAvatarCall();
    const audio = useRef(null);
    const { auth } = usePage().props;
    const [box, setBox] = useWindowBox();

    useEffect(() => {
        if (audio.current) audio.current.srcObject = s.avatarAudio ? new MediaStream([s.avatarAudio]) : null;
    }, [s.avatarAudio]);

    // Ao sair da conta, a conversa termina
    useEffect(() => { if (!auth?.user && isActive(s)) endAvatar(); }, [auth?.user]); // eslint-disable-line react-hooks/exhaustive-deps

    const floating = s.status !== 'idle' && s.docked === 0;
    // Ao terminar a conversa, a janela flutuante fecha sozinha e a caixa do avatar volta às páginas (2026-11-28)
    useEffect(() => { if (floating && s.status === 'ended') dismissAvatar(); }, [floating, s.status]);
    return (
        <>
            <audio ref={audio} autoPlay />
            {floating && createPortal(
                <section className="ax-win" role="dialog" aria-label={t('Conversa com o avatar')}
                    style={{ '--ax-w': `${box.w}px`, '--ax-h': `${box.h}px`, '--ax-r': `${box.r}px`, '--ax-b': `${box.b}px` }}>
                    <ResizeCorner box={box} onChange={setBox} />
                    <MoveHeader box={box} onChange={setBox}>
                        <img src={avatarPhoto(s.photo, s.name)} alt="" />
                        <span><b>{s.name || (['teste', 'roleplay', 'avaliacao'].includes(s.place) ? t('Avatar') : 'Alex')}</b><small>{[s.place && PLACE[s.place] ? t(PLACE[s.place]) : '', s.voice ? t('Só voz') : ''].filter(Boolean).join(' · ')}</small></span>
                    </MoveHeader>
                    <AvatarCallView onClose={dismissAvatar} />
                </section>,
                document.body,
            )}
        </>
    );
}
