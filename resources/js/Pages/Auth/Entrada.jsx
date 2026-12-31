import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Field } from '@/Components/ui';
import Logo, { STACKED } from '@/Components/Logo';

import { t } from '@/i18n';
import LanguageToggle from '@/Components/LanguageToggle';

// Entrada da plataforma. Intro "Escrito com encaixe" (marca t.academy, 2026-11-29): um cursor de bloco
// âmbar escreve o logótipo vertical célula a célula (t / a c a / d e m y), o ponto cai no fim, e o
// logótipo encolhe e voa para o canto, para o lugar exato do logótipo da barra da plataforma (48 px).

// As células do logótipo vertical [coluna, linha] pela ordem da escrita; o ponto cai no fim
const ORDER = [[2, 0], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2]];
const DOT = [3, 0];
const SVG = STACKED.replace('role="img"', 'aria-hidden="true"');
const SEEN = 'ta-intro-seen';

const COPY = {
    entrar: { title: 'Bem-vindo de volta', sub: 'Entra para continuar a aula onde ficaste.', url: '/login', head: 'Entrar' },
    criar: { title: 'Criar conta', sub: 'Cria a tua conta para comprar cursos e acompanhar o teu progresso.', url: '/register', head: 'Criar conta' },
};

// A intro passa só na primeira visita em cada browser (D10, 2026-12-30; antes era uma vez por sessão); não passa depois de um erro de
// login ou de uma mensagem como "Sessão terminada", nem com "reduzir movimento" no sistema.
function shouldPlayIntro(hasMessages) {
    if (typeof window === 'undefined' || hasMessages) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    try { return !window.localStorage.getItem(SEEN); } catch { return false; }
}

function Cell({ col, row, className = '' }) {
    return (
        <span className={`en-cell ${className}`} style={{ '--c': col, '--r': row }}>
            <span className="en-cell-art" dangerouslySetInnerHTML={{ __html: SVG }} />
        </span>
    );
}

/**
 * Intro: escrever → o ponto cai → fica inteiro → encaixa no canto.
 * `target` é o lugar do logótipo na barra do topo; `onLeave` faz entrar a página, `onDone` tira a intro.
 */
function Intro({ target, onLeave, onDone }) {
    const logoRef = useRef(null);
    const cursorRef = useRef(null);
    const wholeRef = useRef(null);
    const doneRef = useRef(false);
    const timers = useRef([]);
    const anims = useRef([]);

    const leave = () => {
        if (doneRef.current) return;
        doneRef.current = true;
        timers.current.forEach(clearTimeout);
        const logo = logoRef.current;
        logo.querySelectorAll('.en-cell').forEach((c) => c.classList.add('is-on'));
        cursorRef.current.style.opacity = 0;
        anims.current.forEach((a) => a.finish());
        wholeRef.current.style.opacity = 1;

        onLeave();
        const to = target.current?.getBoundingClientRect();
        if (!to || !to.width) { onDone(); return; }
        const from = logo.getBoundingClientRect();
        const fly = logo.animate([
            { transform: 'none' },
            { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})` },
        ], { duration: 820, easing: 'cubic-bezier(.7, 0, .2, 1)', fill: 'forwards' });
        let landed = false;
        const land = () => { if (!landed) { landed = true; onDone(); } };
        fly.finished.then(land).catch(land);
        setTimeout(land, 820 + 500); // se o browser atrasar a animação, a página fica pronta na mesma
    };

    useEffect(() => {
        const logo = logoRef.current;
        const cursor = cursorRef.current;
        const cells = [...logo.querySelectorAll('.en-cell:not(.en-dot)')];
        const dot = logo.querySelector('.en-dot');
        const at = (ms, fn) => timers.current.push(setTimeout(fn, ms));
        const moveCursor = ([c, r]) => { cursor.style.setProperty('--c', c); cursor.style.setProperty('--r', r); };

        // 1 · O cursor aparece no lugar do t e pisca um instante
        moveCursor(ORDER[0]);
        at(150, () => { cursor.style.opacity = 1; cursor.classList.add('is-blink'); });
        // 2 · Escreve célula a célula: a letra aparece onde o cursor estava e o cursor avança
        const T0 = 650;
        const STEP = 140;
        ORDER.forEach((_, i) => at(T0 + i * STEP, () => {
            cursor.classList.remove('is-blink');
            cells[i].classList.add('is-on');
            const next = ORDER[i + 1];
            if (next) moveCursor(next);
            else { moveCursor(DOT); cursor.classList.add('is-blink'); }
        }));
        // 3 · O ponto cai do alto para o degrau dele; o cursor sai
        const TD = T0 + ORDER.length * STEP + 320;
        at(TD, () => {
            cursor.style.opacity = 0;
            cursor.classList.remove('is-blink');
            dot.classList.add('is-on');
            anims.current.push(dot.animate([
                { transform: 'translateY(-240%)' }, { transform: 'translateY(8%)', offset: 0.72 }, { transform: 'none' },
            ], { duration: 520, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'both' }));
        });
        // 4 · Fica inteiro (as juntas desaparecem) e respira
        at(TD + 520, () => {
            anims.current.push(wholeRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'forwards' }));
            anims.current.push(logo.animate([{ scale: 1 }, { scale: 1.03, offset: 0.4 }, { scale: 1 }], { duration: 520, easing: 'cubic-bezier(.16, 1, .3, 1)' }));
        });
        // 5 · Encaixe no canto
        at(TD + 1250, leave);

        const key = (e) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); leave(); } };
        window.addEventListener('keydown', key);
        return () => {
            timers.current.forEach(clearTimeout);
            window.removeEventListener('keydown', key);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="en-intro" aria-hidden="true">
            <div ref={logoRef} className="en-stair">
                {ORDER.map(([c, r]) => <Cell key={`${c}${r}`} col={c} row={r} />)}
                <Cell col={DOT[0]} row={DOT[1]} className="en-dot" />
                <span ref={wholeRef} className="en-whole" dangerouslySetInnerHTML={{ __html: SVG }} />
                <span ref={cursorRef} className="en-cursor" />
            </div>
            <button type="button" className="en-skip" onClick={leave} tabIndex={-1}>{t('Saltar')}</button>
        </div>
    );
}


function LoginForm({ canResetPassword }) {
    const { data, setData, post, processing, errors, reset } = useForm({ email: '', password: '', remember: true });
    const [show, setShow] = useState(false);
    const submit = (e) => {
        e.preventDefault();
        post(route('login'), { onFinish: () => reset('password') });
    };
    return (
        <form onSubmit={submit} className="en-form" noValidate>
            <Field id="email" label={t('Email')} error={errors.email}>
                <input id="email" type="email" className="ui-input" autoComplete="email" placeholder={t('nome@oficina.pt')} value={data.email} onChange={(e) => setData('email', e.target.value)} />
            </Field>
            <div className="en-pw-row">
                <label htmlFor="password" className="ui-label">{t('Palavra-passe')}</label>
                {canResetPassword && <a href={route('password.request')} className="en-link">{t('Esqueceste-te?')}</a>}
            </div>
            <Field id="password" error={errors.password} className="en-pw-field">
                <div className="en-pw">
                    <input id="password" type={show ? 'text' : 'password'} className="ui-input" autoComplete="current-password" value={data.password} onChange={(e) => setData('password', e.target.value)} aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? 'password-err' : undefined} />
                    <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="password">{show ? t('Esconder') : t('Mostrar')}</button>
                </div>
            </Field>
            <label className="en-check">
                <input type="checkbox" className="ui-check" checked={data.remember} onChange={(e) => setData('remember', e.target.checked)} />
                {t('Manter a sessão iniciada neste dispositivo')}
            </label>
            <Button type="submit" variant="accent" size="lg" block disabled={processing}>{processing ? t('A entrar…') : t('Entrar')}</Button>
        </form>
    );
}

function RegisterForm() {
    const { data, setData, post, processing, errors, reset } = useForm({ name: '', email: '', phone: '', nif: '', password: '', password_confirmation: '', website: '' });
    const [show, setShow] = useState(false);
    const submit = (e) => {
        e.preventDefault();
        post(route('register'), { onFinish: () => reset('password', 'password_confirmation') });
    };
    return (
        <form onSubmit={submit} className="en-form" noValidate>
            <Field id="name" label={t('Nome')} error={errors.name}>
                <input id="name" className="ui-input" autoComplete="name" placeholder={t('Nome e apelido')} value={data.name} onChange={(e) => setData('name', e.target.value)} />
            </Field>
            <Field id="email" label={t('Email')} error={errors.email}>
                <input id="email" type="email" className="ui-input" autoComplete="email" placeholder={t('nome@oficina.pt')} value={data.email} onChange={(e) => setData('email', e.target.value)} />
            </Field>
            <div className="en-pair">
                <Field id="phone" label={t('Telefone (opcional)')} hint={t('Só para te contactarmos sobre os teus cursos.')} error={errors.phone}>
                    <input id="phone" type="tel" className="ui-input" autoComplete="tel" inputMode="tel" maxLength={30} value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                </Field>
                <Field id="nif" label={t('NIF (opcional)')} error={errors.nif}>
                    <input id="nif" className="ui-input" autoComplete="off" maxLength={30} value={data.nif} onChange={(e) => setData('nif', e.target.value)} />
                </Field>
            </div>
            <Field id="password" label={t('Palavra-passe')} hint={t('Pelo menos 10 carateres.')} error={errors.password}>
                <div className="en-pw">
                    <input id="password" type={show ? 'text' : 'password'} className="ui-input" autoComplete="new-password" value={data.password} onChange={(e) => setData('password', e.target.value)} aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? 'password-err' : 'password-hint'} />
                    <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-controls="password">{show ? t('Esconder') : t('Mostrar')}</button>
                </div>
            </Field>
            {/* O "Mostrar" de cima mostra os dois campos */}
            <Field id="password_confirmation" label={t('Confirmar palavra-passe')} error={errors.password_confirmation}>
                <input id="password_confirmation" type={show ? 'text' : 'password'} className="ui-input" autoComplete="new-password" value={data.password_confirmation} onChange={(e) => setData('password_confirmation', e.target.value)} />
            </Field>
            {/* Armadilha para robôs: invisível para pessoas */}
            <div className="hidden" aria-hidden="true">
                <input name="website" tabIndex={-1} autoComplete="off" value={data.website} onChange={(e) => setData('website', e.target.value)} />
            </div>
            <Button type="submit" variant="accent" size="lg" block disabled={processing}>{processing ? t('A criar a conta…') : t('Criar conta')}</Button>
        </form>
    );
}


export default function Entrada({ mode: startMode = 'entrar', status, canResetPassword = true }) {
    const { errors } = usePage().props;
    const [mode, setMode] = useState(startMode === 'criar' ? 'criar' : 'entrar');
    const [intro] = useState(() => shouldPlayIntro(Boolean(status) || Object.keys(errors ?? {}).length > 0));
    const [phase, setPhase] = useState(intro ? 'intro' : 'ready'); // intro → landing → ready
    const slotRef = useRef(null);
    const tabsRef = useRef(null);
    const c = { ...COPY[mode], title: t(COPY[mode].title), sub: t(COPY[mode].sub), head: t(COPY[mode].head) };

    useEffect(() => {
        if (intro) try { window.localStorage.setItem(SEEN, '1'); } catch { /* */ }
    }, [intro]);

    // O separador ativo fica no endereço (/login ou /register), sem recarregar
    const pick = (m, focus) => {
        setMode(m);
        try { window.history.replaceState(window.history.state, '', COPY[m].url); } catch { /* */ }
        if (focus) tabsRef.current?.querySelector(`[data-tab="${m}"]`)?.focus();
    };

    useLayoutEffect(() => {
        if (phase === 'ready') document.getElementById('email')?.focus({ preventScroll: true });
    }, [phase]);

    return (
        // A entrada fica sempre em claro, da intro ao formulário (decisão de 2026-11-08)
        <div data-theme="light" className={`en-page ${phase !== 'ready' ? 'en-pre' : ''} ${phase === 'landing' ? 'en-landing' : ''}`}>
            <Head title={c.head} />
            {phase !== 'ready' && <Intro target={slotRef} onLeave={() => setPhase('landing')} onDone={() => setPhase('ready')} />}

            {/* O logótipo fica no mesmo sítio e tamanho do da barra da plataforma (vertical, 48 px) */}
            <div className="en-top">
                <span ref={slotRef} className="en-slot"><Logo variant="stacked" className="en-slot-logo" /></span>
                <LanguageToggle />
            </div>

            <main className="en-col">
                {status && <p className="en-status" role="status">{status}</p>}

                <div ref={tabsRef} className="en-tabs" role="tablist" aria-label={t('Entrar ou criar conta')}
                    onKeyDown={(e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) pick(mode === 'entrar' ? 'criar' : 'entrar', true); }}>
                    {['entrar', 'criar'].map((m) => (
                        <button key={m} type="button" role="tab" data-tab={m} id={`tab-${m}`} aria-selected={mode === m} aria-controls="en-panel" tabIndex={mode === m ? 0 : -1} onClick={() => pick(m)}>
                            {t(COPY[m].head)}
                        </button>
                    ))}
                </div>

                <section id="en-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} className="en-panel">
                    <h1 className="en-title">{c.title}</h1>
                    <p className="en-sub">{c.sub}</p>
                    {mode === 'entrar' ? <LoginForm key="entrar" canResetPassword={canResetPassword} /> : <RegisterForm key="criar" />}
                </section>

                <div className="en-more">
                    <div className="en-company">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16" /><path d="M15 9h4a1 1 0 0 1 1 1v11" /><path d="M8 8h3M8 12h3M8 16h3M3 21h18" /></svg>
                        <div>
                            <b>{t('Foste convidado pela tua empresa?')}</b>
                            <p>{t('Não precisas de criar conta. Abre o email que recebeste e define a tua palavra-passe.')}</p>
                            <a href={route('password.request', { convite: 1 })} className="en-link">{t('Não recebi o email')}</a>
                        </div>
                    </div>
                    {/* Catálogo aberto a quem ainda não tem conta; comprar pede sessão */}
                    <Link href="/plataforma/cursos" className="en-catalog">
                        <span><b>{t('Ver os cursos sem conta')}</b><small>{t('Espreita o catálogo e os preços antes de te registares.')}</small></span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    </Link>
                </div>
            </main>

            <footer className="en-foot">© t.academy · <Link href="/plataforma/contactos" className="underline underline-offset-4">{t('Contactos')}</Link></footer>
        </div>
    );
}
