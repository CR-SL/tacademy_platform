import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import { FlashToast, PageHead, Tabs } from '@/Components/Teams/ui';
import { useConfirm } from '@/Components/ui';
import { Stars } from '@/Components/Opinions';
import '../../../css/courses.css';

import { t } from '@/i18n';

// Opiniões (2026-12-05): a equipa t.academy aprova as opiniões dos alunos e as respostas dos formadores
// antes de aparecerem no catálogo. Também pode retirar uma opinião já publicada.

function Actions({ r, what }) {
    const [busy, setBusy] = useState(false);
    const decide = (approve) => router.patch(`/gestao/opinioes/${r.id}`, { what, approve }, {
        preserveScroll: true,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
    });
    return (
        <div className="flex flex-wrap gap-2">
            <button type="button" className="ui-btn ui-btn-sm ui-btn-accent" disabled={busy} onClick={() => decide(true)}>{t('Publicar')}</button>
            <button type="button" className="ui-btn ui-btn-sm ui-btn-soft" disabled={busy} onClick={() => decide(false)}>{t('Recusar')}</button>
        </div>
    );
}

function CourseLink({ r }) {
    return <Link href={`/plataforma/cursos?curso=${encodeURIComponent(r.courseSlug)}`} className="ui-link">{r.course}</Link>;
}

function Opinion({ r, children, compact = false }) {
    return (
        <article className="flex flex-col gap-3 bg-surface px-5 py-4 md:flex-row md:items-start md:justify-between md:gap-8">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                    <Stars value={r.rating} size={15} />
                    <b className="text-[14px] text-ink">{r.name}</b>
                    <span>{t('aparece como «:name»', { name: r.publicName })}</span>
                    <span>· {r.date}</span>
                </div>
                <p className="mt-1 text-[13px] text-muted"><CourseLink r={r} />{r.instructor && <> · {t('Formador')}: {r.instructor}</>}</p>
                {!compact && (r.comment
                    ? <p className="mt-2 whitespace-pre-line text-[15px]">{r.comment}</p>
                    : <p className="mt-2 text-[14px] italic text-muted">{t('Só as estrelas, sem comentário.')}</p>)}
                {compact && r.comment && <p className="mt-2 line-clamp-2 whitespace-pre-line text-[14px]">{r.comment}</p>}
            </div>
            {children && <div className="shrink-0">{children}</div>}
        </article>
    );
}

function Reply({ r }) {
    return (
        <article className="flex flex-col gap-3 bg-surface px-5 py-4 md:flex-row md:items-start md:justify-between md:gap-8">
            <div className="min-w-0 flex-1">
                <p className="text-[13px] text-muted"><CourseLink r={r} /> · {r.replyDate}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                    <Stars value={r.rating} size={13} /><span>{r.publicName}</span>
                </div>
                {r.comment && <p className="mt-1 line-clamp-3 whitespace-pre-line text-[14px] text-muted">«{r.comment}»</p>}
                <div className="mt-3 border-l-[3px] border-accent bg-page px-3 py-2">
                    <b className="block text-[12.5px]">{t('Resposta de :name', { name: r.instructor || t('formador') })}</b>
                    <p className="mt-0.5 whitespace-pre-line text-[15px]">{r.reply}</p>
                </div>
            </div>
            <div className="shrink-0"><Actions r={r} what="reply" /></div>
        </article>
    );
}

export default function Opinions({ opinions, replies, published }) {
    const waiting = opinions.length + replies.length;
    const [tab, setTab] = useState(waiting ? 'rever' : 'publicadas');
    const [confirm, confirmDialog] = useConfirm();

    const withdraw = async (r) => {
        if (!(await confirm({
            title: t('Retirar esta opinião do catálogo?'),
            body: t('Deixa de aparecer no catálogo. O aluno vê que não foi publicada e pode escrever outra.'),
            action: t('Retirar'),
            danger: true,
        }))) return;
        router.patch(`/gestao/opinioes/${r.id}`, { what: 'opinion', approve: false }, { preserveScroll: true });
    };

    return (
        <StudentLayout>
            <Head title={t('Opiniões')} />
            <PageHead title={t('Opiniões')} sub={t('Opiniões dos alunos sobre os cursos e respostas dos formadores. Só aparecem no catálogo depois de publicadas aqui.')} />

            <Tabs label={t('Ver')} value={tab} onChange={setTab} items={[['rever', t('Por rever'), waiting], ['publicadas', t('Publicadas'), published.length]]} />

            {tab === 'rever' ? (
                waiting ? (
                    <div className="flex flex-col gap-8">
                        {opinions.length > 0 && (
                            <section aria-labelledby="op-new">
                                <h2 id="op-new" className="pn-lab mb-2.5">{opinions.length === 1 ? t('1 opinião nova') : t(':n opiniões novas', { n: opinions.length })}</h2>
                                <div className="flex flex-col gap-2">
                                    {opinions.map((r) => <Opinion key={r.id} r={r}><Actions r={r} what="opinion" /></Opinion>)}
                                </div>
                            </section>
                        )}
                        {replies.length > 0 && (
                            <section aria-labelledby="op-rep">
                                <h2 id="op-rep" className="pn-lab mb-2.5">{replies.length === 1 ? t('1 resposta de formador') : t(':n respostas de formadores', { n: replies.length })}</h2>
                                <div className="flex flex-col gap-2">
                                    {replies.map((r) => <Reply key={r.id} r={r} />)}
                                </div>
                            </section>
                        )}
                    </div>
                ) : <p className="bg-surface px-4 py-10 text-center text-muted">{t('Não há nada por rever. Os alunos dão a opinião quando terminam um curso e os formadores podem responder: chega tudo aqui antes de ir para o catálogo.')}</p>
            ) : published.length ? (
                <div className="flex flex-col gap-2">
                    {published.map((r) => (
                        <Opinion key={r.id} r={r} compact>
                            <button type="button" className="ui-btn ui-btn-sm ui-btn-line" onClick={() => withdraw(r)}>{t('Retirar')}</button>
                        </Opinion>
                    ))}
                    {published.length >= 50 && <p className="text-[12.5px] text-muted">{t('Mostra as 50 mais recentes.')}</p>}
                </div>
            ) : <p className="bg-surface px-4 py-10 text-center text-muted">{t('Ainda não há opiniões publicadas. Aparecem aqui, e no catálogo, depois de as publicares em «Por rever».')}</p>}

            {confirmDialog}
            <FlashToast />
        </StudentLayout>
    );
}
