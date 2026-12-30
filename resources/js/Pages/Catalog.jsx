import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import '../../css/courses.css';

import { t } from '@/i18n';
import { tilt, untilt } from '@/Components/ui/tilt';
import { IconClose, useFocusTrap } from '@/Components/ui';
import { CatalogOpinions, avgText } from '@/Components/Opinions';
import { onBack } from '@/backButton';
import { countText } from '@/Components/CourseBuilder/format';
import { lastSearch } from '@/Components/TopSearch';

// Catálogo da plataforma, aberto a quem ainda não tem conta: separadores por área e aba lateral
// com o detalhe. Comprar pede sessão. A pesquisa é a lupa do topo (a do catálogo saiu a 2026-11-24).

const euro = (v) => (v > 0 ? v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' : t('Grátis'));
// Sem duração indicada não se mostra "0 min"
const dur = (m) => (!m ? null : m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`);
// Conta a abertura do curso para as estatísticas da Administração (sem bloquear nada se falhar)
const countView = (c, guest) => !guest && window.axios.post(`/plataforma/cursos/${encodeURIComponent(c.slug)}/visto`).catch(() => {});

// Opção A (2026-11-12): 5 por fila, inclinação 3D com reflexo a seguir o rato (Components/ui/tilt) e botão que sobe no hover

// Cursos que a pessoa já tem (owned: { id: progresso }): no lugar do preço, em que ponto vai
const ownedText = (pct) => (pct >= 100 ? t('✓ Concluído') : pct > 0 ? t('Já inscrito · :n%', { n: pct }) : t('Já inscrito'));

// Mantém o estado do Inertia no histórico ao mudar o ?curso= (link partilhável)
const setUrl = (search) => window.history.replaceState(window.history.state, '', location.pathname + search);

function Card({ c, i, owned, onOpen }) {
    return (
        <a className="cc-card" style={{ '--i': i }} href={`?curso=${encodeURIComponent(c.slug)}`} aria-haspopup="dialog"
            onClick={(e) => { e.preventDefault(); onOpen(c); }} onPointerMove={tilt} onPointerLeave={untilt}>
            <span className="cc-lift"><span className="cc-ph">
                <img src={c.image} alt="" loading="lazy" width="440" height="550" />
                <span className="cc-grad" aria-hidden="true" />
                <span className="cc-glare" aria-hidden="true" />
                <span className="cc-txt">
                    <span className="cc-mono">{c.areaName} · {t(c.level)}</span>
                    <span className="cc-ttl">{c.title}</span>
                    {c.rating?.avg != null && (
                        <span className="cc-rt" role="img" aria-label={t(':avg de 5 estrelas, :n opiniões', { avg: avgText(c.rating.avg), n: c.rating.count })}>
                            <span aria-hidden="true">★</span> {avgText(c.rating.avg)} <small>({c.rating.count})</small>
                        </span>
                    )}
                    <span className="cc-meta"><span>{[dur(c.minutes), countText(c.lessons, c.onlyLessons)].filter(Boolean).join(' · ')}</span><span className="cc-price">{owned !== undefined ? ownedText(owned) : euro(c.price)}</span></span>
                </span>
            </span></span>
        </a>
    );
}

const IconBell = (p) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
);

// Curso «Brevemente» (2026-12-17, opção B): fita na diagonal, sem preço; abre a caixa com «Avisa-me quando abrir»
function SoonCard({ c, i, onOpen }) {
    return (
        <a className="cc-card cc-soon" style={{ '--i': i }} href={`?curso=${encodeURIComponent(c.slug)}`} aria-haspopup="dialog"
            aria-label={t(':title, brevemente disponível', { title: c.title })}
            onClick={(e) => { e.preventDefault(); onOpen(c); }} onPointerMove={tilt} onPointerLeave={untilt}>
            <span className="cc-lift"><span className="cc-ph">
                <img src={c.image} alt="" loading="lazy" width="440" height="550" />
                <span className="cc-grad" aria-hidden="true" />
                <span className="cc-glare" aria-hidden="true" />
                <span className="cc-ribbon" aria-hidden="true">{t('Brevemente')}</span>
                <span className="cc-txt">
                    <span className="cc-mono">{c.areaName}</span>
                    <span className="cc-ttl">{c.title}</span>
                    <span className="cc-meta">
                        {c.notify
                            ? <span className="cc-bell cc-bell-on"><IconBell />{t('Vais ser avisado')}</span>
                            : c.expected ? <span>{t('Previsto para :when', { when: c.expected })}</span>
                            : <span className="cc-bell"><IconBell />{t('Avisa-me')}</span>}
                    </span>
                </span>
            </span></span>
        </a>
    );
}

// Rodapé do «Brevemente»: pedir ou cancelar o aviso (sem sessão: entrar e voltar a este curso)
function SoonAction({ c, guest }) {
    const [busy, setBusy] = useState(false);
    if (guest) {
        const to = (extra = '') => `/plataforma/cursos?curso=${encodeURIComponent(c.slug)}&entrar=1${extra}`;
        return (
            <>
                <a className="cc-cta" href={to()}><IconBell />{t('Entrar para ser avisado')}</a>
                <a className="cc-guest-new" href={to('&conta=nova')}>{t('Ainda não tenho conta')}</a>
            </>
        );
    }
    const send = (on) => router.post(`/plataforma/cursos/${encodeURIComponent(c.slug)}/aviso`, { on }, {
        preserveState: true,
        preserveScroll: true,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    });
    if (c.notify) {
        return (
            <>
                <p className="cc-soon-ok" role="status"><span aria-hidden="true">✓</span>{t('Vais receber um email quando o curso abrir.')}</p>
                <button className="cc-cta cc-cta-line" type="button" onClick={() => send(false)} disabled={busy}>{t('Já não quero ser avisado')}</button>
            </>
        );
    }
    return (
        <>
            <button className="cc-cta" type="button" onClick={() => send(true)} disabled={busy}><IconBell />{busy ? t('A guardar…') : t('Avisa-me quando abrir')}</button>
            <p className="cc-soon-note">{t('Só um email, no dia em que abrir. Podes cancelar quando quiseres.')}</p>
        </>
    );
}

function SoonDetail({ c, guest, onClose }) {
    const closeRef = useRef(null);
    const box = useRef(null);
    useFocusTrap(box);
    useEffect(() => {
        const tx = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
        return () => clearTimeout(tx);
    }, [c.id]);

    return (
        <>
            <div className="cc-scrim" onClick={onClose} />
            <aside ref={box} className="cc-drawer cc-drawer-soon" role="dialog" aria-modal="true" aria-labelledby="cc-d-title">
                <div className="cc-d-scroll">
                    <div className="cc-d-hero">
                        <img src={c.image} alt="" />
                        <span className="cc-tag cc-soon-tag">{t('Brevemente')}</span>
                        <button ref={closeRef} className="cc-x" type="button" onClick={onClose} aria-label={t('Fechar detalhes do curso')}><IconClose width={24} height={24} strokeWidth={1.6} /></button>
                    </div>
                    <div className="cc-d-body">
                        <div className="cc-d-head">
                            <span className="cc-mono">{c.areaName}</span>
                            <h2 id="cc-d-title">{c.title}</h2>
                        </div>
                        <p className="cc-short">{c.description || t('O formador está a preparar este curso. Pede um aviso e enviamos-te um email no dia em que abrir.')}</p>
                        <div className="cc-soon-facts">
                            {c.expected && <span>{t('Previsto para :when', { when: c.expected })}</span>}
                            <span>{t('Preço anunciado na abertura')}</span>
                            {c.instructor && <span>{t('Com :name', { name: c.instructor })}</span>}
                        </div>
                    </div>
                </div>
                <div className="cc-d-foot cc-soon-foot">
                    <SoonAction c={c} guest={guest} />
                </div>
            </aside>
        </>
    );
}

// Botão do rodapé do detalhe: ir para o curso, compra pendente ou comprar (simulado)
function FootAction({ c, owned, pending, paying = {}, guest }) {
    const [busy, setBusy] = useState(false);
    const [nif, setNif] = useState('');
    const { auth: { user } = {}, errors = {}, payOnline } = usePage().props;
    // Sem sessão: entrar (ou criar conta) e voltar a este curso para comprar
    if (guest) {
        const to = (extra = '') => `/plataforma/cursos?curso=${encodeURIComponent(c.slug)}&entrar=1${extra}`;
        return (
            <span className="cc-guest">
                <a className="cc-cta" href={to()}>{c.price > 0 ? t('Entrar para comprar') : t('Entrar para me inscrever')}<span aria-hidden="true">→</span></a>
                <a className="cc-guest-new" href={to('&conta=nova')}>{t('Ainda não tenho conta')}</a>
            </span>
        );
    }
    if (owned[c.id] !== undefined) {
        return <Link className="cc-cta" href={`/plataforma/meus-cursos?curso=${encodeURIComponent(c.slug)}`}>{t('Ir para o curso')}<span aria-hidden="true">→</span></Link>;
    }
    if (pending.includes(c.id)) return <span className="cc-cta cc-wait">{t('A aguardar autorização')}</span>;
    if (paying[c.id]) return <Link className="cc-cta" href={`/compra/${paying[c.id]}`}>{t('Ver a referência')}<span aria-hidden="true">→</span></Link>;
    // Comprar com valor pede o NIF (para a fatura) a quem ainda não o tem no perfil; fica guardado
    const askNif = c.price > 0 && !user?.nif && !payOnline; // a pagar na plataforma, pede-se na página de compra
    const buy = (e) => {
        e?.preventDefault();
        router.post(`/cursos/${encodeURIComponent(c.slug)}/comprar`, askNif ? { nif } : {}, {
            preserveState: true,
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
        });
    };
    const button = (
        <button className="cc-cta" type={askNif ? 'submit' : 'button'} onClick={askNif ? undefined : buy} disabled={busy}>
            {busy ? t('A registar…') : c.price > 0 ? t('Comprar curso') : t('Inscrever-me grátis')}<span aria-hidden="true">→</span>
        </button>
    );
    if (!askNif) return button;
    return (
        <form className="cc-nif" onSubmit={buy} noValidate>
            <label htmlFor="cc-nif">{t('O teu NIF, para a fatura')}</label>
            <input id="cc-nif" className="ui-input" autoComplete="off" maxLength={30} value={nif} onChange={(e) => setNif(e.target.value)}
                aria-invalid={errors.nif ? true : undefined} aria-describedby={errors.nif ? 'cc-nif-err' : undefined} />
            {errors.nif && <span id="cc-nif-err" className="ui-err">{errors.nif}</span>}
            {button}
        </form>
    );
}

function Detail({ c, owned, pending, paying, guest, onClose }) {
    const closeRef = useRef(null);
    const box = useRef(null);
    useFocusTrap(box); // o Tab fica dentro do detalhe (Esc fecha-o: ver Catalog)
    useEffect(() => {
        const tx = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
        return () => clearTimeout(tx);
    }, [c.id]);

    return (
        <>
            <div className="cc-scrim" onClick={onClose} />
            <aside ref={box} className="cc-drawer" role="dialog" aria-modal="true" aria-labelledby="cc-d-title">
                <div className="cc-d-scroll">
                    <div className="cc-d-hero">
                        <img src={c.image} alt="" />
                        <button ref={closeRef} className="cc-x" type="button" onClick={onClose} aria-label={t('Fechar detalhes do curso')}><IconClose width={24} height={24} strokeWidth={1.6} /></button>
                    </div>
                    <div className="cc-d-body">
                        <div className="cc-d-head">
                            <span className="cc-mono">{c.areaName} · {t(c.level)}</span>
                            <h2 id="cc-d-title">{c.title}</h2>
                        </div>
                        <div className="cc-stats">
                            {/* Com o tempo de estudo indicado pelo formador, separa-se do tempo dos vídeos (lote 13) */}
                            {c.studyHours ? <>
                                {c.videoMinutes > 0 && <span><small>{t('Vídeos')}</small><b>{dur(c.videoMinutes)}</b></span>}
                                <span><small>{t('Tempo de estudo')}</small><b>{t('cerca de :time', { time: dur(c.minutes) })}</b></span>
                            </> : <span><small>{t('Duração')}</small><b>{dur(c.minutes) ?? '—'}</b></span>}
                            <span><small>{c.onlyLessons ? t('Aulas') : t('Atividades')}</small><b>{c.lessons}</b></span>
                            <span><small>{t('Módulos')}</small><b>{(c.modules || []).length}</b></span>
                            {!(c.studyHours && c.videoMinutes > 0) && <span><small>{t('Formador')}</small><b>{c.instructor || t('A definir')}</b></span>}
                        </div>
                        {c.studyHours && c.videoMinutes > 0 && <p className="cc-by">{t('Formador')}: <b>{c.instructor || t('A definir')}</b></p>}
                        {c.description && <p className="cc-short">{c.description}</p>}
                        {c.prerequisites && <div className="cc-before"><h3>{t('O que precisas de saber antes')}</h3><p>{c.prerequisites}</p></div>}
                        {c.sample && !guest && !owned[c.id] !== undefined && (
                            <Link className="cc-sample" href={`/plataforma/cursos/${encodeURIComponent(c.slug)}/aulas/${c.sample}`}>{t('Ver aula de amostra grátis')} →</Link>
                        )}
                        <div className="cc-prog">
                            <b>{t('Programa')}</b>
                            <div className="cc-prog-box">
                                {(c.modules || []).length ? c.modules.map((m, n) => (
                                    <div className="cc-mod" key={n}>
                                        <h3><span>{String(n + 1).padStart(2, '0')}</span>{m.title}</h3>
                                        <ul>
                                            {(m.lessons || []).map((l, k) => (
                                                <li key={k}><span>{l.title}</span>{l.minutes > 0 && <em>{l.minutes} min</em>}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )) : <p style={{ margin: '14px 0' }}>{t('Programa em preparação.')}</p>}
                            </div>
                        </div>
                        <CatalogOpinions key={c.slug} slug={c.slug} rating={c.rating} />
                    </div>
                </div>
                <div className="cc-d-foot">
                    {owned[c.id] !== undefined
                        ? <span><small>{t('Progresso')}</small><b>{owned[c.id]}%</b></span>
                        : <span><small>{c.price > 0 ? t('Preço com IVA') : t('Preço')}</small><b>{euro(c.price)}</b></span>}
                    <FootAction c={c} owned={owned} pending={pending} paying={paying} guest={guest} />
                </div>
            </aside>
        </>
    );
}

export default function Catalog({ courses, areas, owned, pending, paying }) {
    const { flash, auth } = usePage().props;
    const guest = !auth?.user;
    const [area, setArea] = useState('all');
    const [detail, setDetail] = useState(null);
    const [notice, setNotice] = useState(null);
    const lastFocus = useRef(null);
    const pushed = useRef(false); // o curso aberto tem entrada própria no histórico
    const closing = useRef(false);
    const catalogPath = useRef(location.pathname);
    const tabsRef = useRef(null);
    const [bar, setBar] = useState(null);

    // Área ou curso vindos do link (/plataforma/cursos?area=slug ou ?curso=slug)
    useEffect(() => {
        const params = new URLSearchParams(location.search);
        if (courses.some((c) => c.area === params.get('area'))) setArea(params.get('area'));
        const c = courses.find((x) => x.slug === params.get('curso'));
        if (c) { setDetail(c); if (!c.soon) countView(c, guest); }
    }, []);

    // Aviso depois de uma compra (vem da sessão)
    useEffect(() => {
        if (!flash?.status) return;
        setNotice(flash.status);
        const tx = setTimeout(() => setNotice(null), 6000);
        return () => clearTimeout(tx);
    }, [flash]);

    const open = (c) => {
        lastFocus.current = document.activeElement;
        setDetail(c);
        // Entrada nova no histórico: o Voltar do browser fecha o curso e fica no catálogo
        window.history.pushState(window.history.state, '', `${location.pathname}?curso=${encodeURIComponent(c.slug)}`);
        pushed.current = true;
        if (!c.soon) countView(c, guest);
    };
    // O foco volta ao cartão que abriu o curso; vindo da pesquisa, à lupa
    const refocus = (slug) => {
        const el = lastFocus.current?.isConnected ? lastFocus.current
            : lastSearch.course === slug ? document.getElementById('ts-button')
            : document.querySelector(`.cc-card[href="?curso=${encodeURIComponent(slug)}"]`);
        lastFocus.current = null;
        lastSearch.course = null;
        el?.focus({ preventScroll: true });
    };
    const close = () => {
        const slug = detail?.slug;
        setDetail(null);
        if (pushed.current) { closing.current = true; window.history.back(); } else setUrl('');
        if (slug) refocus(slug);
    };

    // Voltar e Avançar entre o catálogo e um curso aberto: muda só a caixa. O Inertia não chega a ver este passo
    // (voltava a montar a página, perdendo a área escolhida e o sítio onde se estava).
    const sync = useRef(null);
    sync.current = (e) => {
        if (location.pathname !== catalogPath.current) return;
        e.stopImmediatePropagation();
        const slug = new URLSearchParams(location.search).get('curso');
        const c = closing.current ? null : courses.find((x) => x.slug === slug);
        if (closing.current && slug) setUrl(''); // a compra pode ter deixado outra entrada com o curso
        closing.current = false;
        pushed.current = !!c;
        setDetail(c ?? null);
        if (!c && detail) refocus(detail.slug);
    };
    useEffect(() => onBack((e) => sync.current(e)), []);

    // Esc fecha; com o detalhe aberto a página não faz scroll por trás
    useEffect(() => {
        const esc = (e) => {
            if (e.key !== 'Escape') return;
            if (detail) close();
        };
        addEventListener('keydown', esc);
        document.body.style.overflow = detail ? 'hidden' : '';
        return () => { removeEventListener('keydown', esc); document.body.style.overflow = ''; };
    }, [detail]);

    const inArea = courses.filter((c) => area === 'all' || c.area === area);
    // Os «Brevemente» ficam no fim, numa fila própria «A chegar»
    const shown = inArea.filter((c) => !c.soon);
    const soon = inArea.filter((c) => c.soon);
    // O detalhe aberto acompanha os dados novos depois de comprar
    const current = detail && (courses.find((c) => c.id === detail.id) ?? detail);

    // O traço amarelo vai para o separador escolhido
    useLayoutEffect(() => {
        const place = () => {
            const on = tabsRef.current?.querySelector('[aria-pressed="true"]');
            if (on) setBar({ x: on.offsetLeft, w: on.offsetWidth });
        };
        place();
        document.fonts?.ready.then(place);
        addEventListener('resize', place);
        return () => removeEventListener('resize', place);
    }, [area]);

    return (
        <StudentLayout title={t('Catálogo')}>
            <Head title={t('Catálogo')} />

            <div className="cc-app">
                <div className="cc">
                    <div className="cc-filters">
                        <nav className="cc-tabs" ref={tabsRef} aria-label={t('Filtrar por área')}>
                            <button className="cc-tab" type="button" aria-pressed={area === 'all'} onClick={() => setArea('all')}>{t('Todas')}</button>
                            {areas.map((a) => (
                                <button key={a.slug} className="cc-tab" type="button" aria-pressed={area === a.slug} onClick={() => setArea(a.slug)}>{a.name}</button>
                            ))}
                            {bar && <i className="cc-bar" aria-hidden="true" style={{ width: bar.w, transform: `translateX(${bar.x}px)` }} />}
                        </nav>
                    </div>

                    <div className="cc-grid" key={area}>
                        {shown.map((c, i) => <Card key={c.id} c={c} i={i} owned={owned[c.id]} onOpen={open} />)}
                        {soon.length > 0 && (
                            <>
                                <h2 className="cc-sep cc-mono">{t('A chegar · :n', { n: soon.length })}</h2>
                                {soon.map((c, i) => <SoonCard key={c.id} c={c} i={shown.length + i} onOpen={open} />)}
                            </>
                        )}
                    </div>
                    {shown.length > 0 && (
                        <p className="cc-total">{shown.length === 1 ? t('1 curso disponível') : t(':n cursos disponíveis', { n: shown.length })}</p>
                    )}
                    {!shown.length && !soon.length && (
                        <div className="cc-empty"><b>{t('Ainda não há cursos nesta área')}</b><span>{t('Escolhe «Todas» para ver o catálogo completo.')}</span></div>
                    )}
                </div>

                {current?.soon && <SoonDetail c={current} guest={guest} onClose={close} />}
                {current && !current.soon && <Detail c={current} owned={owned} pending={pending} paying={paying} guest={guest} onClose={close} />}
                {notice && <div className="cc-notice" role="status">{notice}</div>}
            </div>
        </StudentLayout>
    );
}
