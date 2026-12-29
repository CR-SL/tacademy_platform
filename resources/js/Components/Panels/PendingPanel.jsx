import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { IconTri } from '@/Components/Panels/icons';

import { t } from '@/i18n';

// Caixa "Pendentes" do Início de trabalho: a lista de tarefas de cada um
export default function PendingPanel({ pending }) {
    const [open, setOpen] = useState(0);
    if (!pending.length) return <p className="pn-empty">{t('Não tens nada por fazer agora.')}</p>;

    return pending.map((p, i) => (
        <div key={`${p.kind}-${p.url}`} className="pn-pend">
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <span><span className="pn-lab">{t(p.kind)} · {p.course}</span><b>{p.title}</b></span>
                <IconTri />
            </button>
            {open === i && (
                <div className="pn-pend-c">
                    {p.text}
                    <br />
                    <Link href={p.url} className="ui-btn">{p.cta}</Link>
                </div>
            )}
        </div>
    ));
}

// Caixa "Pendentes" do Início do aluno (lote 8): os três primeiros lado a lado, que passam para baixo conforme a
// largura da caixa. "Ver todos", no cabeçalho, mostra os restantes com os pormenores.
export const PENDING_FIRST = 3;
// details: o pormenor de cada um está sempre à vista (Início do formador)
export function PendingCards({ pending, all, details = false }) {
    if (!pending.length) return <p className="pn-empty">{t('Não tens nada por fazer agora.')}</p>;

    return (
        <ul className="pn-todo" id="pn-todo">
            {(all ? pending : pending.slice(0, PENDING_FIRST)).map((p) => (
                <li key={`${p.kind}-${p.title}-${p.url}`}>
                    <span className="pn-lab">{t(p.kind)}</span>
                    <b>{p.title}</b>
                    <span>{p.course}</span>
                    {(all || details) && <span>{p.text}</span>}
                    <Link href={p.url} className="ui-btn ui-btn-sm">{p.cta}</Link>
                </li>
            ))}
        </ul>
    );
}

export function PendingAll({ pending, all, onToggle }) {
    if (pending.length <= PENDING_FIRST) return null;
    return (
        <button type="button" className="ui-link pn-all" aria-expanded={all} aria-controls="pn-todo" onClick={onToggle}>
            {all ? t('Ver menos') : t('Ver todos (:n)', { n: pending.length })}
        </button>
    );
}
