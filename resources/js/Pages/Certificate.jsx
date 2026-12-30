import { Head, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import Logo from '@/Components/Logo';
import { Button, Field, inputCls } from '@/Components/ui';

import { t } from '@/i18n';

// Confirmar um certificado (lote 12), aberta a qualquer pessoa: chega-se pelo QR do PDF, pelo «Copiar link» ou
// escrevendo o código. Mostra só o que está no PDF.
export default function Certificate({ code, certificate }) {
    return (
        <div className="min-h-screen bg-page px-4 pb-16 pt-8 text-ink sm:pt-14">
            <Head title={certificate ? t('Certificado válido') : t('Confirmar um certificado')}>
                <meta name="robots" content="noindex,nofollow" />
            </Head>
            <div className="mx-auto max-w-[560px]">
                <a href="/" aria-label={t('t.academy, ir para o início')} className="mb-9 inline-block"><Logo variant="stacked" className="h-16" label={false} /></a>
                <main>
                    {certificate ? <Valid c={certificate} /> : <Find key={code ?? ''} code={code} />}
                </main>
            </div>
        </div>
    );
}

function Valid({ c }) {
    return (
        <>
            <h1 className="flex items-center gap-3 font-display text-[28px] font-bold leading-tight">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-success text-white" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                </span>
                {t('Certificado válido')}
            </h1>
            <dl className="mt-6 divide-y divide-line bg-surface">
                {[[t('Nome'), c.name], [t('Curso'), c.course], [t('Emitido a'), c.date], [t('Código'), c.number]].map(([label, value]) => (
                    <div key={label} className="grid gap-x-4 gap-y-0.5 px-5 py-3.5 sm:grid-cols-[130px_minmax(0,1fr)]">
                        <dt className="text-sm text-muted sm:pt-0.5">{label}</dt>
                        <dd className="break-words font-semibold">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="mt-6 text-sm text-muted">{t('Certificado de conclusão emitido pela t.academy. Vê se o nome é o da pessoa que to mostrou.')}</p>
            <a href="/certificado" className="ui-link mt-3 inline-block text-sm">{t('Confirmar outro certificado')}</a>
        </>
    );
}

function Find({ code }) {
    const [value, setValue] = useState(code ?? '');
    const [error, setError] = useState(code ? t('Vê se escreveste o código como está no PDF. Se estiver certo, este certificado não existe ou foi apagado.') : null);
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    const submit = (e) => {
        e.preventDefault();
        const clean = value.replace(/\s+/g, '').toUpperCase();
        if (!/^[A-Z0-9-]{1,50}$/.test(clean)) {
            setError(clean ? t('O código só tem letras, números e traços.') : t('Escreve o código do certificado.'));
            input.current?.focus();
            return;
        }
        router.visit(`/certificado/${clean}`, { onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    };

    return (
        <>
            <h1 className="font-display text-[28px] font-bold leading-tight">{code ? t('Não encontrámos este certificado') : t('Confirmar um certificado')}</h1>
            <form onSubmit={submit} noValidate className="mt-6">
                <Field id="cert-code" label={t('Código do certificado')} hint={t('Está no fundo do PDF e começa por TA.')} error={error}>
                    <input id="cert-code" ref={input} className={inputCls} value={value} maxLength={60} autoComplete="off" autoCapitalize="characters" spellCheck="false"
                        placeholder="TA-2026-XXXXXX" onChange={(e) => { setValue(e.target.value); setError(null); }} />
                </Field>
                <Button type="submit" variant="accent" className="mt-4" disabled={busy}>{busy ? t('A confirmar…') : t('Confirmar')}</Button>
            </form>
        </>
    );
}
