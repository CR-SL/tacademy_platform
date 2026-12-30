import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Logo from '@/Components/Logo';
import { Button } from '@/Components/ui';
import useTheme from '@/hooks/useTheme';
import { getLocale, intlLocale, t } from '@/i18n';
import '../../css/checkout.css';

// Página de compra (easypay, 2026-12-30): só o que é preciso para pagar, sem a navegação da plataforma.
// O formulário é da easypay (dentro de um iframe): os dados do cartão nunca passam por nós. O que ele diz no fim serve
// só para ir perguntar ao servidor, que confirma com a easypay antes de dar o acesso.
const euro = (n) => new Intl.NumberFormat(intlLocale(), { style: 'currency', currency: 'EUR' }).format(n);

const ICONS = {
    ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
    no: <path d="M12 7v6M12 17v.01" />,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    spin: <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />,
};

function State({ icon, tone = '', title, children, actions }) {
    const h = useRef(null);
    useEffect(() => { h.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [title]);
    return (
        <div className="co-state">
            <span className={`co-ic ${tone}`} aria-hidden="true"><svg viewBox="0 0 24 24" className={icon === 'spin' ? 'co-spin' : ''}>{ICONS[icon]}</svg></span>
            <h1 ref={h} tabIndex={-1}>{title}</h1>
            {children}
            {actions && <div className="co-acts">{actions}</div>}
        </div>
    );
}

function Copy({ value, label }) {
    const [done, setDone] = useState(false);
    return (
        <button type="button" aria-label={t('Copiar :what', { what: label.toLowerCase() })}
            onClick={() => navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }).catch(() => {})}>
            <span aria-live="polite">{done ? t('Copiado') : t('Copiar')}</span>
        </button>
    );
}

function Rows({ rows, big }) {
    return (
        <dl className={`co-dl${big ? ' big' : ''}`}>
            {rows.map(([label, value, copy]) => <div key={label}><dt>{label}</dt><dd>{value}{copy && <Copy value={copy} label={label} />}</dd></div>)}
        </dl>
    );
}

function NifRow({ ulid }) {
    const { auth: { user }, errors = {} } = usePage().props;
    const [open, setOpen] = useState(!user.nif);
    const [nif, setNif] = useState(user.nif ?? '');
    const [busy, setBusy] = useState(false);
    if (!open) {
        return (
            <div className="co-nif">
                <div><span>{t('Fatura para')}</span> <b>{user.name}</b> <span>· NIF {user.nif}</span></div>
                <button type="button" className="co-lnk" onClick={() => setOpen(true)}>{t('Alterar')}</button>
            </div>
        );
    }
    const save = (e) => {
        e.preventDefault();
        router.put(`/compra/${ulid}/nif`, { nif }, {
            preserveScroll: true, preserveState: true,
            onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: () => setOpen(false),
        });
    };
    return (
        <form className="co-nif-form" onSubmit={save} noValidate>
            <label htmlFor="co-nif">{t('O teu NIF, para a fatura')}</label>
            <div>
                <input id="co-nif" className="ui-input" autoComplete="off" maxLength={30} value={nif} onChange={(e) => setNif(e.target.value)}
                    aria-invalid={errors.nif ? true : undefined} aria-describedby={errors.nif ? 'co-nif-err' : undefined} />
                <Button type="submit" disabled={busy}>{user.nif ? t('Guardar') : t('Continuar')}</Button>
            </div>
            {errors.nif && <span id="co-nif-err" className="ui-err">{errors.nif}</span>}
        </form>
    );
}

// As cores e a letra do formulário da easypay, tiradas do tema da plataforma
function look() {
    const css = getComputedStyle(document.documentElement);
    const c = (name) => css.getPropertyValue(`--color-${name}`).trim();
    return {
        backgroundColor: c('raised'), accentColor: c('accent'), errorColor: c('live-ink'), inputBorderColor: c('field'), inputBorderRadius: 4,
        inputFloatingLabel: false, buttonBackgroundColor: c('accent'), buttonTextColor: c('on-accent'), buttonBoxShadow: false,
        linkColor: c('accent-ink'), stepperTextColor: c('on-accent'), fontFamily: 'Manrope, Arial, sans-serif',
    };
}

/** O formulário da easypay. Abre um novo sempre que `round` muda (outra tentativa). */
function PayForm({ ulid, test, round, dark, onDone, onState, onExpired }) {
    const [problem, setProblem] = useState(null);
    const [ready, setReady] = useState(false);
    const [again, setAgain] = useState(0);

    useEffect(() => {
        let gone = false;
        let instance = null;
        setProblem(null);
        setReady(false);
        (async () => {
            try {
                const [{ data }, { startCheckout }] = await Promise.all([window.axios.post(`/compra/${ulid}/sessao`), import('@easypaypt/checkout-sdk')]);
                if (gone) return;
                if (!data.manifest) { onState(data); return; } // afinal já está paga
                instance = startCheckout(data.manifest, {
                    id: 'co-easypay', testing: test, display: 'inline', hideDetails: true, hideCartButton: true,
                    language: getLocale() === 'en' ? 'en' : 'pt_PT', ...look(),
                    onSuccess: () => onDone(),
                    onError: (e) => {
                        if (e?.code === 'checkout-expired') onExpired();
                        else if (e?.code === 'already-paid') onDone();
                        else setProblem(t('Não foi possível abrir o pagamento. Tenta outra vez daqui a pouco.'));
                    },
                });
                setReady(true);
            } catch (e) {
                if (!gone) setProblem(e?.response?.data?.message || t('Não foi possível abrir o pagamento. Tenta outra vez daqui a pouco.'));
            }
        })();
        return () => { gone = true; try { instance?.unmount(); } catch { /* já não está na página */ } };
    }, [ulid, round, again, dark]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="co-pay">
            {problem && <div className="co-problem" role="alert"><p>{problem}</p><Button variant="soft" size="sm" onClick={() => setAgain((n) => n + 1)}>{t('Tentar outra vez')}</Button></div>}
            {!problem && !ready && <p className="co-loading" role="status">{t('A abrir o pagamento…')}</p>}
            <div id="co-easypay" hidden={!!problem} />
        </div>
    );
}

export default function Checkout({ purchase: p, packMinutes }) {
    const { auth: { user } } = usePage().props;
    const { theme } = useTheme();
    const [s, setS] = useState(p);
    const [step, setStep] = useState(null); // form: pagar de novo · wait: à espera da confirmação · expired
    const [round, setRound] = useState(0);
    const [slow, setSlow] = useState(false);
    const minutes = p.kind === 'minutos';
    const home = minutes ? `/plataforma/meus-cursos?curso=${encodeURIComponent(p.slug ?? '')}` : `/plataforma/cursos?curso=${encodeURIComponent(p.slug ?? '')}`;
    const mine = `/plataforma/meus-cursos?curso=${encodeURIComponent(p.slug ?? '')}`;

    const pay = () => { setStep('form'); setRound((n) => n + 1); };
    const take = useCallback((next) => { setS((old) => ({ ...old, ...next })); if (next.status !== 'aberto') setStep(null); }, []);

    // Depois de pagar: pergunta ao servidor até haver uma resposta (o MB WAY pode demorar uns minutos)
    const waiting = step === 'wait' || (step === null && s.status === 'aberto' && s.method === 'MBW');
    useEffect(() => {
        if (!waiting) return undefined;
        let timer;
        let gone = false;
        const from = Date.now();
        setSlow(false);
        const ask = async () => {
            try {
                const { data } = await window.axios.get(`/compra/${p.ulid}/estado`);
                if (gone) return;
                if (data.status !== 'aberto') { take(data); return; }
                setS((old) => ({ ...old, ...data }));
            } catch { /* tenta outra vez */ }
            if (gone) return;
            const spent = Date.now() - from;
            if (spent > 90000) setSlow(true);
            if (spent < 600000) timer = setTimeout(ask, spent < 60000 ? 3000 : 10000);
        };
        ask();
        return () => { gone = true; clearTimeout(timer); };
    }, [waiting, p.ulid, take]);

    let view;
    if (waiting) {
        const phone = s.method === 'MBW';
        view = (
            <State icon="spin" title={phone ? t('Confirma no teu telemóvel') : t('A confirmar o pagamento')}
                actions={<Button variant="soft" size="lg" onClick={pay}>{t('Pagar de outra forma')}</Button>}>
                <p>{phone
                    ? t('Enviámos um pedido de :amount para a tua app MB WAY. Assim que o aceitares, esta página avança sozinha.', { amount: euro(p.amount) })
                    : t('Esta página avança sozinha assim que o pagamento for confirmado.')}</p>
                {slow && <p>{t('Está a demorar mais do que o normal. Podes fechar esta página: se o pagamento já foi feito, recebes um email assim que for confirmado.')}</p>}
            </State>
        );
    } else if (step !== 'form' && s.status === 'pago') {
        view = (
            <State icon="ok" tone="ok" title={minutes ? t('Já tens mais :n minutos', { n: p.minutes }) : t('O curso já é teu')}
                actions={<Button variant="accent" size="lg" href={mine}>{minutes ? t('Voltar ao curso') : t('Começar o curso')}</Button>}>
                <p>{t('Pagamento confirmado.')} {minutes ? t('Podes voltar a falar com o avatar neste curso.') : t('Já está em Os meus cursos. Podes começar quando quiseres.')}</p>
                <Rows rows={[[t('Compra'), p.title], [t('Valor pago'), euro(p.amount)], ...(s.methodName ? [[t('Pago com'), s.methodName]] : []), ...(s.order ? [[t('Pedido'), `#${s.order}`]] : [])]} />
                <p className="co-small">{t('Enviámos o resumo para :email.', { email: user.email })}</p>
            </State>
        );
    } else if (step !== 'form' && s.status === 'referencia') {
        view = (
            <State icon="clock" title={t('Falta só pagares a referência')}
                actions={<><Button variant="accent" size="lg" href={home}>{t('Voltar ao curso')}</Button><Button variant="soft" size="lg" onClick={pay}>{t('Pagar de outra forma')}</Button></>}>
                <p>{t('Usa estes dados no multibanco ou na app do teu banco, em Pagamento de serviços.')}</p>
                <Rows big rows={[[t('Entidade'), s.entity, s.entity], [t('Referência'), String(s.reference).replace(/(\d{3})(?=\d)/g, '$1 '), String(s.reference)], [t('Valor'), euro(p.amount), p.amount.toFixed(2).replace('.', ',')]]} />
                {s.until && <p><b>{t('Paga até :date.', { date: s.until })}</b></p>}
                <p>{minutes ? t('Quando o pagamento for confirmado, os minutos entram e recebes um email.') : t('Quando o pagamento for confirmado, o curso abre e recebes um email.')} {t('Podes fechar esta página e voltar mais tarde.')}</p>
            </State>
        );
    } else if (step !== 'form' && s.status === 'rever') {
        view = (
            <State icon="clock" title={t('Estamos a confirmar o teu pagamento')} actions={<Button variant="accent" size="lg" href="/plataforma/contactos">{t('Falar connosco')}</Button>}>
                <p>{t('Recebemos o pagamento, mas há um dado que a nossa equipa tem de confirmar. Entramos em contacto contigo por email. Não precisas de pagar outra vez.')}</p>
            </State>
        );
    } else if (step !== 'form' && s.status === 'falhou') {
        view = (
            <State icon="no" tone="no" title={t('O pagamento não foi aceite')}
                actions={<><Button variant="accent" size="lg" onClick={pay}>{t('Tentar outra vez')}</Button><Button variant="soft" size="lg" href="/plataforma/contactos">{t('Falar connosco')}</Button></>}>
                <p>{t('A compra não ficou feita. Pode ser falta de saldo, um limite do cartão ou um pedido recusado no telemóvel. Tenta outra vez ou escolhe outra forma de pagar.')}</p>
            </State>
        );
    } else if (step === 'expired' || (step !== 'form' && s.status === 'expirou')) {
        view = (
            <State icon="clock" title={t('O tempo para pagar acabou')} actions={<Button variant="accent" size="lg" onClick={pay}>{t('Voltar a pagar')}</Button>}>
                <p>{t('Não te foi cobrado nada. É só começar outra vez.')}</p>
            </State>
        );
    } else {
        view = (
            <>
                <h1>{t('Finalizar compra')}</h1>
                <div className="co-grid">
                    <aside className="co-sum" aria-label={t('Resumo da compra')}>
                        {p.image && <img src={p.image} alt="" />}
                        <div>
                            <h2>{p.title}</h2>
                            <ul>
                                {minutes ? <><li>{t('Para o curso :course', { course: p.course })}</li><li>{t('Servem só neste curso')}</li></> : <>
                                    <li>{t('Acesso completo ao curso')}</li>
                                    {p.avatar && <li>{t(':n minutos de avatar incluídos', { n: packMinutes })}</li>}
                                    {p.certificate && <li>{t('Certificado t.academy no fim')}</li>}
                                </>}
                            </ul>
                            <p className="co-total"><span>{t('Total com IVA')}</span><b>{euro(p.amount)}</b></p>
                        </div>
                    </aside>
                    <div className="min-w-0">
                        <NifRow ulid={p.ulid} />
                        {user.nif && (
                            <section aria-labelledby="co-how">
                                <h2 id="co-how" className="co-how">{t('Como queres pagar?')}</h2>
                                <PayForm ulid={p.ulid} test={p.test} round={round} dark={theme === 'dark'} onState={take}
                                    onDone={() => setStep('wait')} onExpired={() => setStep('expired')} />
                            </section>
                        )}
                        <p className="co-small">{t('Pagamento seguro feito pela easypay. A t.academy não vê nem guarda os dados do teu cartão.')}</p>
                    </div>
                </div>
            </>
        );
    }

    return (
        <div className="co-page">
            <Head title={t('Finalizar compra')} />
            {p.test && <p className="co-test">{t('Modo de teste: usa só os dados de teste da easypay. Não é cobrado dinheiro a sério.')}</p>}
            <header className="co-top">
                <Link href="/dashboard" aria-label={t('Início')}><Logo variant="stacked" className="h-[48px]" label={false} /></Link>
                <Link className="co-lnk" href={home}>← {t('Voltar ao curso')}</Link>
            </header>
            <main className="co-main">{view}</main>
        </div>
    );
}
