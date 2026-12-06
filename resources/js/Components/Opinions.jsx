import { router } from '@inertiajs/react';
import { useEffect, useId, useState } from 'react';
import { t } from '@/i18n';

// Opiniões dos cursos (2026-12-05): estrelas + comentário no fim do curso (cartão A na caixa do curso em
// Os meus cursos), média e comentários no catálogo, resposta do formador no próprio comentário.
// A equipa t.academy aprova as opiniões e as respostas antes de aparecerem.

export const MAX = 1000;
export const starLabels = () => ['', t('Fraco'), t('Razoável'), t('Bom'), t('Muito bom'), t('Excelente')];
export const avgText = (n) => n.toLocaleString(document.documentElement.lang === 'en' ? 'en' : 'pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const Star = ({ on }) => (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={on ? 'op-on' : undefined}>
        <path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" />
    </svg>
);

/** Estrelas só de leitura (média arredondada à meia estrela não: arredonda à unidade). */
export function Stars({ value, size = 14, label = true }) {
    const n = Math.round(value);
    return (
        <span className="op-stars" style={{ '--op-s': `${size}px` }} {...(label ? { role: 'img', 'aria-label': t(':n de 5 estrelas', { n: avgText(value).replace(/[.,]0$/, '') }) } : { 'aria-hidden': true })}>
            {[1, 2, 3, 4, 5].map((i) => <Star key={i} on={i <= n} />)}
        </span>
    );
}

/** Escolher de 1 a 5 estrelas: botões de rádio (setas do teclado), com pré-visualização ao passar o rato. */
function StarInput({ value, onChange }) {
    const [hover, setHover] = useState(0);
    const name = useId();
    const shown = hover || value;
    const labels = starLabels();
    return (
        <div className="op-rate-wrap">
            <fieldset className="op-rate" onMouseLeave={() => setHover(0)}>
                <legend className="sr-only">{t('Quantas estrelas dás a este curso?')}</legend>
                {[1, 2, 3, 4, 5].map((i) => (
                    <label key={i} onMouseEnter={() => setHover(i)}>
                        <input type="radio" name={name} value={i} checked={value === i} onChange={() => onChange(i)} className="sr-only" />
                        <span className="sr-only">{t(':n de 5 estrelas', { n: i })} · {labels[i]}</span>
                        <Star on={i <= shown} />
                    </label>
                ))}
            </fieldset>
            <span className="op-rlabel" aria-hidden="true">{labels[shown] || ''}</span>
        </div>
    );
}

/**
 * Cartão «Como correu o curso?» na caixa do curso (Os meus cursos), com o curso concluído.
 * opinion = { canGive, mine: { rating, comment, status } | null }
 */
export function OpinionCard({ slug, opinion }) {
    const mine = opinion.mine;
    const [editing, setEditing] = useState(!mine);
    const [rating, setRating] = useState(mine?.rating ?? 0);
    const [comment, setComment] = useState(mine?.comment ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const errId = useId();

    // Depois de enviar, a caixa recarrega com a opinião guardada
    useEffect(() => { setEditing(!mine); setRating(mine?.rating ?? 0); setComment(mine?.comment ?? ''); }, [mine?.status, mine?.rating, mine?.comment]);

    const send = (e) => {
        e.preventDefault();
        if (!rating) { setError(t('Escolhe de 1 a 5 estrelas.')); return; }
        router.post(`/plataforma/cursos/${encodeURIComponent(slug)}/opiniao`, { rating, comment }, {
            only: ['detail', 'flash'],
            preserveState: true,
            preserveScroll: true,
            onStart: () => { setBusy(true); setError(null); },
            onError: (errs) => setError(errs.rating || errs.comment || t('Não foi possível enviar. Tenta outra vez.')),
            onFinish: () => setBusy(false),
        });
    };

    if (mine && !editing) {
        const head = {
            pending: [t('Obrigado!'), t('A tua opinião está a ser revista'), t('A equipa t.academy publica-a no catálogo depois de a ver.')],
            approved: [t('Publicada'), t('A tua opinião está no catálogo'), t('Aparece como «:name».', { name: opinion.publicName })],
            rejected: [t('Não publicada'), t('A tua opinião não foi publicada'), t('A equipa t.academy não a publicou. Podes escrever outra.')],
        }[mine.status] ?? [];
        return (
            <section className={`op-card ${mine.status === 'rejected' ? 'op-card-off' : ''}`} aria-label={t('A tua opinião sobre o curso')}>
                <span className="op-eyebrow">{head[0]}</span>
                <h3>{head[1]}</h3>
                <div className="op-mine">
                    <Stars value={mine.rating} size={18} />
                    <p>{mine.comment ? `«${mine.comment.length > 140 ? `${mine.comment.slice(0, 140)}…` : mine.comment}»` : t('Sem comentário')}</p>
                </div>
                <div className="op-row">
                    <span className="op-hint">{head[2]}</span>
                    {opinion.canGive && (
                        <button type="button" className="op-link" onClick={() => setEditing(true)}>
                            {mine.status === 'rejected' ? t('Escrever outra') : t('Editar')}
                        </button>
                    )}
                </div>
            </section>
        );
    }

    return (
        <form className="op-card" onSubmit={send} aria-label={t('A tua opinião sobre o curso')}>
            <span className="op-eyebrow">{t('Curso concluído')}</span>
            <h3>{t('Como correu o curso?')}</h3>
            <p className="op-lead">{t('A tua opinião ajuda outros técnicos a escolher e o formador a melhorar.')}</p>
            <StarInput value={rating} onChange={(v) => { setRating(v); setError(null); }} />
            {rating > 0 && (
                <>
                    <label className="sr-only" htmlFor={`${errId}-c`}>{t('Comentário (opcional)')}</label>
                    <textarea id={`${errId}-c`} className="op-text" maxLength={MAX} rows={3} value={comment} onChange={(e) => setComment(e.target.value)}
                        placeholder={t('O que correu bem? O que mudavas? (opcional)')} aria-describedby={error ? errId : undefined} />
                </>
            )}
            {error && <p id={errId} className="op-err" role="alert">{error}</p>}
            <div className="op-row">
                <span className="op-hint">{rating > 0 ? t('A equipa t.academy revê antes de publicar. Aparece como «:name».', { name: opinion.publicName }) : t('Escolhe as estrelas para continuar.')}</span>
                <span className="op-acts">
                    {mine && <button type="button" className="op-link" onClick={() => setEditing(false)}>{t('Cancelar')}</button>}
                    <button type="submit" className="ui-btn ui-btn-accent ui-btn-sm" disabled={busy || !rating}>{busy ? t('A enviar…') : t('Enviar')}</button>
                </span>
            </div>
        </form>
    );
}

/** Resposta do formador a um comentário (só no seu curso): fica por aprovar até a equipa t.academy a ver. */
function ReplyBox({ item, onSaved }) {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState(item.reply ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const id = useId();

    const save = (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        window.axios.post(`/formador/opinioes/${item.id}/resposta`, { reply: text })
            .then(({ data }) => { onSaved(data); setOpen(false); })
            .catch((err) => setError(err.response?.data?.errors?.reply?.[0] ?? t('Não foi possível enviar. Tenta outra vez.')))
            .finally(() => setBusy(false));
    };

    if (!open) {
        const state = { pending: t('A tua resposta está a ser revista'), rejected: t('A tua resposta não foi publicada') }[item.replyStatus];
        return (
            <div className="op-reply-acts">
                {state && <span className={`op-tag ${item.replyStatus === 'rejected' ? 'op-tag-off' : ''}`}>{state}</span>}
                <button type="button" className="op-link" onClick={() => { setText(item.reply ?? ''); setOpen(true); }}>
                    {item.reply ? t('Editar a resposta') : t('Responder')}
                </button>
            </div>
        );
    }
    return (
        <form className="op-reply-form" onSubmit={save}>
            <label className="sr-only" htmlFor={id}>{t('A tua resposta')}</label>
            <textarea id={id} className="ui-input" rows={3} maxLength={MAX} value={text} autoFocus onChange={(e) => setText(e.target.value)}
                placeholder={t('Agradece, esclarece ou conta o que vais melhorar.')} />
            {error && <p className="op-err" role="alert">{error}</p>}
            <div className="op-row">
                <span className="op-hint">{t('A equipa t.academy revê a resposta antes de a publicar.')}</span>
                <span className="op-acts">
                    <button type="button" className="op-link" onClick={() => setOpen(false)}>{t('Cancelar')}</button>
                    <button type="submit" className="ui-btn ui-btn-sm" disabled={busy || (!text.trim() && !item.reply)}>
                        {busy ? t('A enviar…') : text.trim() ? t('Enviar resposta') : t('Apagar a resposta')}
                    </button>
                </span>
            </div>
        </form>
    );
}

/** Secção «Opiniões dos alunos» na caixa do curso do catálogo (carrega ao abrir). */
export function CatalogOpinions({ slug, rating }) {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let alive = true;
        setData(null);
        setFailed(false);
        window.axios.get(`/plataforma/cursos/${encodeURIComponent(slug)}/opinioes`)
            .then(({ data: d }) => alive && setData(d))
            .catch(() => alive && setFailed(true));
        return () => { alive = false; };
    }, [slug]);

    // Sem opiniões publicadas e sem nada para o formador responder: a secção não aparece
    if (!data && !failed) return rating?.count ? <div className="cc-prog"><b>{t('Opiniões dos alunos')}</b><p className="op-hint" role="status">{t('A carregar…')}</p></div> : null;
    if (failed || !data.count) return null;

    const update = (id, patch) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    const top = Math.max(...data.dist.map((d) => d.count), 1);

    return (
        <section className="cc-prog op-cat" aria-labelledby="op-cat-title">
            <b id="op-cat-title">{t('Opiniões dos alunos')}</b>
            {data.avg !== null ? (
                <div className="op-sum">
                    <div className="op-avg">
                        <b>{avgText(data.avg)}</b>
                        <Stars value={data.avg} size={15} />
                        <small>{data.count === 1 ? t('1 opinião') : t(':n opiniões', { n: data.count })}</small>
                    </div>
                    <ul className="op-dist" aria-label={t('Opiniões por número de estrelas')}>
                        {data.dist.map((d) => (
                            <li key={d.stars}>
                                <span>{d.stars}★</span>
                                <span className="op-bar"><i style={{ width: `${(d.count / top) * 100}%` }} /></span>
                                <span>{d.count}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <p className="op-few">{t('Ainda há poucas opiniões para mostrar a média.')}</p>
            )}
            <ul className="op-list">
                {data.items.map((r) => (
                    <li key={r.id} className="op-rev">
                        <header>
                            <span className="op-av" aria-hidden="true">{r.name.slice(0, 1)}</span>
                            <span><b>{r.name}</b><small>{r.date}</small></span>
                            <Stars value={r.rating} size={13} />
                        </header>
                        {r.comment && <p>{r.comment}</p>}
                        {r.reply && (!data.canReply || r.replyStatus === 'approved') && (
                            <div className="op-answer">
                                <b>{t('Resposta de :name', { name: data.instructor || t('formador') })}</b>
                                <p>{r.reply}</p>
                            </div>
                        )}
                        {data.canReply && r.reply && r.replyStatus !== 'approved' && (
                            <div className="op-answer op-answer-wait"><b>{t('A tua resposta')}</b><p>{r.reply}</p></div>
                        )}
                        {data.canReply && <ReplyBox item={r} onSaved={(p) => update(r.id, p)} />}
                    </li>
                ))}
            </ul>
        </section>
    );
}
