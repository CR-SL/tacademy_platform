import { useRef, useState } from 'react';
import { Button, btnClass, Drawer, Field, inputCls, Toast, useConfirm } from '@/Components/ui';

import { t } from '@/i18n';

const url = (c) => `/administracao/certificados/${c.id}`;
const problem = (e) => Object.values(e.response?.data?.errors ?? {})[0]?.[0] ?? e.response?.data?.message ?? t('Não foi possível. Tenta outra vez.');

// Administração › Certificados (lote 12): encontrar o certificado de alguém pelo email ou pelo código, também de quem
// apagou a conta e escolheu guardá-los. O email vai no corpo do pedido (não no endereço).
export default function Certificates() {
    const [q, setQ] = useState('');
    const [found, setFound] = useState(null); // { email, certificates }
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null); // 'search' | id do certificado
    const [renaming, setRenaming] = useState(null);
    const [message, setMessage] = useState(null);
    const timer = useRef(null);
    const [confirm, confirmDialog] = useConfirm();

    const say = (m) => {
        setMessage(m);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setMessage(null), 4500);
    };
    const search = async (e) => {
        e.preventDefault();
        if (!q.trim()) { setError(t('Escreve o email ou o código.')); return; }
        setBusy('search'); setError(null);
        try {
            setFound((await window.axios.post('/administracao/certificados/procurar', { q: q.trim() })).data);
        } catch (err) {
            setError(problem(err)); setFound(null);
        } finally { setBusy(null); }
    };
    const run = async (c, action, done) => {
        setBusy(c.id);
        try { await action(); done(); } catch (err) { say(problem(err)); } finally { setBusy(null); }
    };
    const send = async (c) => {
        if (!(await confirm({ title: t('Enviar o certificado por email?'), body: t('Vai para :email, com o PDF em anexo.', { email: found.email }), action: t('Enviar PDF') }))) return;
        run(c, () => window.axios.post(`${url(c)}/enviar`, { email: found.email }), () => say(t('PDF enviado para :email.', { email: found.email })));
    };
    const erase = async (c) => {
        if (!(await confirm({
            title: t('Apagar este certificado?'), danger: true, action: t('Apagar de vez'),
            body: t('Só se a pessoa o pediu. O certificado de :name deixa de se poder confirmar e não há segunda via. Isto não se pode desfazer.', { name: c.name }),
        }))) return;
        run(c, () => window.axios.delete(url(c)), () => {
            setFound((f) => ({ ...f, certificates: f.certificates.filter((x) => x.id !== c.id) }));
            say(t('Certificado apagado.'));
        });
    };
    const renamed = (c) => {
        setFound((f) => ({ ...f, certificates: f.certificates.map((x) => (x.id === c.id ? c : x)) }));
        setRenaming(null);
        say(t('Nome corrigido no certificado.'));
    };

    return (
        <>
            <h1 className="pn-sr">{t('Certificados')}</h1>
            <form onSubmit={search} noValidate className="max-w-[640px]">
                <Field id="cert-q" label={t('Email da pessoa ou código do certificado')} hint={t('Também encontra os de quem apagou a conta e os quis guardar.')} error={error}>
                    <input id="cert-q" className={inputCls} value={q} maxLength={150} autoComplete="off" spellCheck="false" onChange={(e) => { setQ(e.target.value); setError(null); }} />
                </Field>
                <Button type="submit" variant="accent" className="mt-3" disabled={busy === 'search'}>{busy === 'search' ? t('A procurar…') : t('Procurar')}</Button>
            </form>

            <div aria-live="polite" className="mt-7">
                {found && found.certificates.length === 0 && (
                    <div className="bg-surface px-6 py-10 text-center">
                        <p className="font-display text-lg font-bold">{t('Nenhum certificado encontrado')}</p>
                        <p className="mt-1 text-muted">{found.email ? t('Vê se é o email que a pessoa usava na plataforma. Se ela apagou tudo, já não há certificado.') : t('Vê se o código está escrito como no PDF.')}</p>
                    </div>
                )}
                {found?.certificates.length > 0 && (
                    <div className="grid gap-3">
                        {found.certificates.map((c) => (
                            <div key={c.id} className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-x-4 gap-y-3 bg-surface p-3 sm:grid-cols-[96px_minmax(0,1fr)]">
                                <div className="h-14 w-14 bg-surface2 bg-cover bg-center sm:h-[68px] sm:w-24" style={{ backgroundImage: `url("${c.image}")` }} />
                                <div className="min-w-0">
                                    <h2 className="break-words font-display text-[17px] font-semibold">{c.name}</h2>
                                    <p className="text-[13px] text-muted">{c.course} · {c.date} · <b className="whitespace-nowrap text-ink">{c.number}</b></p>
                                    {c.erased && <p className="text-[13px] text-muted">{t('Conta apagada a :date', { date: c.erased })}</p>}
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {found.email && <Button size="sm" variant="accent" disabled={busy === c.id} onClick={() => send(c)}>{t('Enviar PDF por email')}</Button>}
                                        <a href={`/plataforma/certificados/${c.number}/pdf`} className={btnClass('soft', 'sm')}>{t('Descarregar PDF')}</a>
                                        <Button size="sm" variant="soft" onClick={() => setRenaming(c)}>{t('Corrigir o nome')}</Button>
                                        {c.erased && <Button size="sm" variant="soft" disabled={busy === c.id} onClick={() => erase(c)}>{t('Apagar a pedido')}</Button>}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {found?.certificates.length > 0 && !found.email && (
                    <p className="mt-3 max-w-[70ch] text-[13px] text-muted">{t('Procuraste pelo código. Para enviar por email, procura pelo email da pessoa: assim a plataforma confirma que é o dela.')}</p>
                )}
            </div>

            {renaming && <Rename c={renaming} onClose={() => setRenaming(null)} onDone={renamed} />}
            {confirmDialog}
            <Toast message={message} />
        </>
    );
}

function Rename({ c, onClose, onDone }) {
    const [name, setName] = useState(c.name ?? '');
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try { onDone((await window.axios.patch(url(c), { name })).data); } catch (err) { setError(problem(err)); setBusy(false); }
    };
    return (
        <Drawer title={t('Corrigir o nome')} sub={`${c.course} · ${c.number}`} onClose={onClose} width="w-[min(480px,100%)]"
            footer={<Button type="submit" form="cert-rename" variant="accent" disabled={busy || !name.trim()}>{busy ? t('A guardar…') : t('Guardar')}</Button>}>
            <form id="cert-rename" onSubmit={save}>
                <Field id="cert-name" label={t('Nome no certificado')} hint={t('Muda no PDF e na página de confirmação. O nome da conta fica igual.')} error={error}>
                    <input id="cert-name" className={inputCls} value={name} maxLength={150} onChange={(e) => { setName(e.target.value); setError(null); }} />
                </Field>
            </form>
        </Drawer>
    );
}
