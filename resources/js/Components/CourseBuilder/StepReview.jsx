import { usePage } from '@inertiajs/react';
import { Panel } from './ui';
import { countText, formatEuro, formatMinutes, levelLabels } from './format';
import { checklist, lessonCount, onlyLessons, recommendations, totalMinutes } from './model';

import { t } from '@/i18n';

// Passo 5 · Rever e publicar: o cartão do catálogo e o que ainda falta.
export default function StepReview({ c, categories, shortMax, videos, goTo, onPublish, onUnpublish, update, publishing, error, onPreview, hasChanges, onPublishChanges, students = 0, onDo }) {
    // Sem permissão para publicar (Administração › Permissões), o curso fica em rascunho até alguém o publicar
    const { can } = usePage().props;
    const canPublish = can?.['cursos.publicar'] || can?.['cursos.todos'];
    const items = checklist(c, shortMax, videos);
    const ready = items.every((i) => i[2]);
    const area = categories.find((x) => x.id === c.category_id)?.name;
    const ai = c.modules.some((m) => m.lessons.some((l) => (l.parts ?? []).includes('avatar') || l.evaluation === 'avatar'));
    const published = c.status === 'published';
    const soon = c.status === 'soon';
    const held = !published && students > 0; // fora do catálogo, mas com inscritos (lote 13)
    const better = recommendations(c);
    const minutes = Number(c.study_hours) ? Number(c.study_hours) * 60 : totalMinutes(c); // o mesmo número do catálogo

    return (
        <Panel
            title={published ? t('Curso publicado') : soon ? t('Brevemente no catálogo') : t('Rever e publicar')}
            sub={published
                ? t('Este curso está no catálogo. As alterações só chegam aos alunos quando carregares em Publicar alterações.')
                : soon
                    ? t('O cartão está no catálogo com a fita «Brevemente». Quando o curso estiver pronto, publica-o: quem pediu aviso recebe um email.')
                    : held ? (students === 1 ? t('Este curso está fora do catálogo, mas tem 1 inscrito. O que mudares só lhe chega quando carregares em Enviar aos inscritos.') : t('Este curso está fora do catálogo, mas tem :n inscritos. O que mudares só lhes chega quando carregares em Enviar aos inscritos.', { n: students }))
                    : t('Assim fica o cartão no catálogo. Ao publicar, o curso fica logo visível para os alunos.')}
        >
            <div className="grid items-start gap-7 md:grid-cols-[300px_1fr]">
                <div data-guide="review-card" className="relative aspect-[4/5] max-w-[300px] overflow-hidden bg-carbon text-white">
                    {c.thumbnail_url && <img src={c.thumbnail_url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent from-[26%] via-black/70 via-[56%] to-black/90" />
                    {soon ? (
                        <span className="absolute right-[-46px] top-[26px] w-[190px] rotate-[38deg] bg-accent py-1.5 text-center font-mono text-[12px] font-semibold uppercase tracking-[0.14em] text-on-accent shadow-[0_6px_16px_-6px_rgba(0,0,0,.45)]">
                            {t('Brevemente')}
                        </span>
                    ) : (
                        <span className="absolute right-3.5 top-3.5 rounded-full bg-accent px-3 py-1 font-display text-[13px] font-bold text-on-accent">
                            {c.is_free ? t('Grátis') : formatEuro(c.price)}
                        </span>
                    )}
                    <div className="absolute inset-x-[18px] bottom-[18px]">
                        <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-white/90">
                            {area ?? t('Área')} · {levelLabels[c.level] ?? t('Nível')}
                        </span>
                        <h3 className="mb-1 mt-1.5 font-display text-[21px] font-semibold leading-[1.15]">{c.title || t('Título do curso')}</h3>
                        <p className="text-[13px] text-white/80">{formatMinutes(minutes)} · {countText(lessonCount(c), onlyLessons(c))}</p>
                    </div>
                </div>

                <div>
                    <div className="mb-5 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
                        <Fact label={Number(c.study_hours) ? t('Tempo de estudo') : t('Duração')} value={formatMinutes(minutes)} />
                        <Fact label={t('Módulos')} value={c.modules.length} />
                        <Fact label={t('Acesso')} value={c.access_months ? t(':n meses', { n: c.access_months }) : t('Vitalício')} />
                        <Fact label={t('Prazo')} value={c.deadline_days ? (c.deadline_days === 180 ? t('6 meses') : t(':n dias', { n: c.deadline_days })) : t('Sem prazo')} />
                        <Fact label={t('Certificado')} value={c.certificate_enabled ? (c.requires_attendance ? t('Sim · com aula presencial') : t('Sim')) : t('Não')} />
                    </div>
                    {ai && (
                        <p className="mb-4">
                            <span className="rounded-full bg-accent px-2 py-1 font-mono text-[12px] font-semibold uppercase tracking-[0.08em] text-on-accent">{t('✦ Inclui aula com IA')}</span>
                        </p>
                    )}

                    <span className="font-display text-[13px] font-semibold uppercase tracking-[0.04em]">
                        {published ? t('Verificação') : t('Antes de publicar')}
                    </span>
                    <ul data-guide="review-list" className="mb-5 mt-1">
                        {items.map(([text, step, ok]) => (
                            <li key={text} className={`flex items-center gap-2.5 border-b border-line py-2.5 ${ok ? '' : 'text-muted'}`}>
                                <i className={`flex h-5 w-5 flex-none items-center justify-center text-xs font-bold not-italic ${ok ? 'bg-success/10 text-success-ink' : 'bg-live/10 text-live-ink'}`}>
                                    {ok ? '✓' : '!'}
                                </i>
                                {text}
                                {!ok && (
                                    <button type="button" onClick={() => goTo(step)} className="ml-auto font-display text-[13px] font-semibold text-accent-ink hover:text-ink">
                                        {t('Corrigir →')}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>

                    {/* Recomendado: avisa, nunca impede de publicar */}
                    <span className="font-display text-[13px] font-semibold uppercase tracking-[0.04em]">{t('Recomendado')}</span>
                    {better.length > 0 && <span className="ml-2 text-[13px] text-muted">{t('podes publicar sem isto')}</span>}
                    <ul className="mb-5 mt-1">
                        {!better.length && (
                            <li className="flex items-center gap-2.5 border-b border-line py-2.5">
                                <i aria-hidden="true" className="flex h-5 w-5 flex-none items-center justify-center bg-success/10 text-xs font-bold not-italic text-success-ink">✓</i>{t('Está tudo feito')}
                            </li>
                        )}
                        {better.map((r) => (
                            <li key={r.id} className="flex items-start gap-2.5 border-b border-line py-2.5">
                                <i aria-hidden="true" className="flex h-5 w-5 flex-none items-center justify-center text-xs not-italic text-accent-ink">○</i>
                                <span className="min-w-0">{r.text}<small className="block text-[13px] text-muted">{r.why}</small></span>
                                <button type="button" onClick={() => onDo(r)} aria-label={t('Fazer: :what', { what: r.text })} className="ml-auto flex-none font-display text-[13px] font-semibold text-accent-ink hover:text-ink">
                                    {t('Fazer →')}
                                </button>
                            </li>
                        ))}
                    </ul>

                    {error && <p role="alert" className="mb-3 text-sm text-live-ink">{error}</p>}

                    <div data-guide="review-actions" className="flex flex-wrap gap-2.5">
                        {c.ulid && c.slug && (
                            <a
                                href={`/plataforma/cursos/${c.slug}`}
                                target="_blank"
                                rel="noopener"
                                onClick={onPreview}
                                className="ui-btn ui-btn-line"
                            >
                                {t('Pré-visualizar como aluno')}
                            </a>
                        )}
                        {held && hasChanges && (
                            <button type="button" onClick={onPublishChanges} disabled={publishing} className="ui-btn">{t('Enviar aos inscritos')}</button>
                        )}
                        {published ? (
                            hasChanges && (
                                <button type="button" onClick={onPublishChanges} disabled={publishing} className="ui-btn ui-btn-accent">
                                    {t('Publicar alterações')}
                                </button>
                            )
                        ) : !canPublish ? (
                            <p className="text-[13.5px] text-muted">{t('O teu perfil não publica cursos. Quando estiver pronto, pede a um admin para o publicar.')}</p>
                        ) : (
                            <button
                                type="button"
                                onClick={onPublish}
                                disabled={!ready || publishing}
                                title={ready ? undefined : t('Completa os pontos em falta')}
                                className="ui-btn ui-btn-accent"
                            >
                                {publishing ? t('A publicar…') : t('Publicar curso ▶')}
                            </button>
                        )}
                    </div>
                    {published && (
                        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                            <p className="text-[13px] text-muted">{t('Para tirar o curso do catálogo. Quem já está inscrito continua a ter acesso.')}</p>
                            <button type="button" onClick={onUnpublish} className="ui-btn ui-btn-sm ui-btn-soft">
                                {t('Passar a rascunho')}
                            </button>
                        </div>
                    )}
                </div>
            </div>
            {soon && <SoonBox c={c} update={update} onUnpublish={onUnpublish} />}
        </Panel>
    );
}

// «Brevemente» (2026-12-17): o curso foi criado no botão «+ Brevemente» de Os meus cursos e já está no catálogo.
// Aqui o formador muda o mês previsto, vê quantos estão à espera e pode tirá-lo do catálogo.
function SoonBox({ c, update, onUnpublish }) {
    const now = new Date();
    const min = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    return (
        <section className="mt-7 grid gap-5 border-t border-line pt-6 md:grid-cols-[1fr_auto]" aria-labelledby="soon-title">
            <div>
                <span className="inline-block -rotate-3 bg-accent px-2.5 py-0.5 font-mono text-[12px] font-semibold uppercase tracking-[0.14em] text-on-accent">{t('Brevemente')}</span>
                <h3 id="soon-title" className="mt-2.5 font-display text-[18px] font-semibold">{t('Este curso está no catálogo como Brevemente')}</h3>
                <p className="mt-1 max-w-[60ch] text-[14px] text-muted">
                    {c.waiting === 1 ? t('1 pessoa pediu aviso. Recebe um email quando publicares o curso.') : t(':n pessoas pediram aviso. Recebem um email quando publicares o curso.', { n: c.waiting ?? 0 })}
                </p>
            </div>
            <div className="flex flex-col gap-2.5 md:w-[240px]">
                <label className="text-[13px]" htmlFor="soon-month">
                    {t('Previsto para (opcional)')}
                    <input id="soon-month" type="month" min={min} className="ui-input mt-1 w-full"
                        value={c.expected_month ?? ''} onChange={(e) => update((d) => { d.expected_month = e.target.value; })} />
                </label>
                <button type="button" onClick={onUnpublish} className="ui-btn ui-btn-soft justify-center">{t('Tirar do catálogo')}</button>
            </div>
        </section>
    );
}

function Fact({ label, value }) {
    return (
        <div className="bg-page p-3">
            <small className="block font-mono text-[12px] uppercase tracking-[0.08em] text-muted">{label}</small>
            <b className="font-display text-[17px]">{value}</b>
        </div>
    );
}
