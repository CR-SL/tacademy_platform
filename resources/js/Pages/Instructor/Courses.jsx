import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { Chip, FlashToast, Kpi, btnClass, useConfirm } from '@/Components/ui';
import AttendanceDrawer from '@/Components/CourseBuilder/AttendanceDrawer';
import SoonDrawer from '@/Components/CourseBuilder/SoonDrawer';
import StudentLayout from '@/Layouts/StudentLayout';
import { draftNotice, formatMinutes, levelLabels } from '@/Components/CourseBuilder/format';

import { t } from '@/i18n';

const quietBtn = 'py-1.5 font-display text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-live-ink';

// "Os meus cursos" (formador) / "Gerir cursos" (admin): lista, estado e atalho para o editor.
export default function Courses({ courses, isAdmin, canSoon, categories = [], library = [] }) {
    const [soonOpen, setSoonOpen] = useState(false);
    // A tarefa "Confirmar presença" do Início abre logo a gaveta do curso (?presenca=ulid)
    const [attendance, setAttendance] = useState(() => {
        const wanted = new URLSearchParams(window.location.search).get('presenca');
        return (wanted && courses.find((c) => c.ulid === wanted)) || null;
    });
    const [confirm, confirmDialog] = useConfirm();

    const published = courses.filter((c) => c.status === 'published');
    const students = courses.reduce((a, c) => a + c.students, 0); // todos: num rascunho quem está inscrito continua a ter acesso
    const withRate = published.filter((c) => c.completion !== null);
    const completion = withRate.length ? Math.round(withRate.reduce((a, c) => a + c.completion, 0) / withRate.length) : null;

    const unpublish = async (c) => {
        const ask = c.status === 'soon'
            ? { title: t('Tirar “:title” do catálogo?', { title: c.title }), body: t('O cartão Brevemente sai do catálogo. Quem pediu aviso continua na lista e recebe o email quando publicares o curso.'), action: t('Tirar do catálogo') }
            : { title: t('Passar “:title” a rascunho?', { title: c.title }), body: draftNotice(c.students), action: t('Passar a rascunho') };
        if (await confirm(ask)) {
            router.post(`/formador/cursos/${c.ulid}/rascunho`, {}, { preserveScroll: true });
        }
    };
    const remove = async (c) => {
        if (await confirm({ title: t('Apagar o rascunho “:title”?', { title: c.title }), body: t('Isto não se pode desfazer.'), action: t('Apagar o rascunho'), danger: true })) router.delete(`/formador/cursos/${c.ulid}`, { preserveScroll: true });
    };

    return (
        <StudentLayout>
            <Head title={isAdmin ? t('Gerir cursos') : t('Os meus cursos')} />

            <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
                <div>
                    <h1 className="font-display text-[clamp(30px,3.4vw,44px)] font-bold leading-none tracking-[-0.01em]">
                        {isAdmin ? t('Todos os cursos') : t('Os meus cursos')}
                    </h1>
                    <p className="mt-2 text-muted">
                        {isAdmin ? t('Cursos de todos os formadores. O admin pode editar qualquer um.') : t('Cria, edita e publica os teus cursos.')}
                    </p>
                </div>
                <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
                    {/* «Brevemente» à parte, para não se misturar com a criação do curso (2026-12-17) */}
                    {canSoon && (
                        <button type="button" onClick={() => setSoonOpen(true)} className="ui-btn ui-btn-line flex-1 sm:flex-none">
                            {t('+ Brevemente')}
                        </button>
                    )}
                    <Link
                        href="/formador/cursos/novo"
                        className="ui-btn ui-btn-accent flex-1 sm:flex-none"
                    >
                        {t('+ Criar curso')}
                    </Link>
                </div>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <Kpi label={t('Publicados')} value={published.length} />
                <Kpi label={t('Rascunhos')} value={courses.filter((c) => c.status === 'draft').length} />
                <Kpi label={t('Alunos inscritos')} value={students} />
                <Kpi label={t('Conclusão média')} value={completion === null ? '—' : `${completion}%`} />
            </div>

            {courses.length === 0 ? (
                <div className="bg-surface px-6 py-14 text-center">
                    <p className="font-display text-xl font-bold">{t('Ainda não criaste nenhum curso.')}</p>
                    <p className="mt-1 text-muted">{t('Começa pelo título. O resto vais preenchendo, e fica tudo guardado sozinho.')}</p>
                    <Link href="/formador/cursos/novo" className="ui-btn mt-5">
                        {t('Criar o primeiro curso →')}
                    </Link>
                </div>
            ) : (
                <div className="grid gap-3">
                    {courses.map((c) => (
                        <div key={c.ulid} className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-x-4 gap-y-3 bg-surface p-4 lg:grid-cols-[96px_minmax(0,1fr)_auto_auto_auto] lg:items-center lg:gap-5 lg:p-3 lg:pr-5">
                            <div
                                className="row-span-2 h-[72px] w-[72px] bg-surface2 bg-cover bg-center lg:row-span-1 lg:h-[68px] lg:w-24"
                                style={c.image ? { backgroundImage: `url("${c.image}")` } : undefined}
                            />
                            <div className="min-w-0">
                                <h3 className="font-display text-[17px] font-semibold leading-snug lg:truncate">{c.title}</h3>
                                <p className="text-[13px] text-muted">
                                    {[c.area, levelLabels[c.level], c.minutes ? formatMinutes(c.minutes) : null].filter(Boolean).join(' · ')}
                                    {isAdmin && c.author && <> · <b className="text-ink">{c.author}</b></>}
                                    {c.updated && <span className="hidden md:inline">{' '}{t('· alterado')}{' '}{c.updated}</span>}
                                </p>
                            </div>
                            <span className="col-start-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 justify-self-start lg:col-start-auto">
                                {c.status === 'soon' ? (
                                    <span className="flex flex-wrap items-center gap-1.5">
                                        <Chip tone="warn">{t('Brevemente')}</Chip>
                                        <small className="text-[12.5px] text-muted">{c.waiting === 1 ? t('1 à espera') : t(':n à espera', { n: c.waiting })}</small>
                                    </span>
                                ) : (
                                    <Chip tone={c.status === 'published' ? 'ok' : 'mut'}>{c.status === 'published' ? t('Publicado') : t('Rascunho')}</Chip>
                                )}
                                {/* Em cartão (telemóvel e tablet) os alunos ficam aqui; em linha têm a sua coluna */}
                                {c.status !== 'soon' && <small className="text-[13px] text-muted lg:hidden">{c.students === 0 ? t('Sem alunos') : c.students === 1 ? t('1 aluno') : t(':n alunos', { n: c.students })}</small>}
                            </span>
                            <div className="hidden text-right font-display text-lg font-bold lg:block">
                                {c.students}
                                <small className="block font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted">{t('Alunos')}</small>
                            </div>
                            <div className="col-span-2 flex flex-wrap gap-2 max-lg:[&_.ui-btn]:h-11 max-sm:[&_.ui-btn]:flex-1 [&_.ui-btn]:whitespace-nowrap lg:col-span-1">
                                <Link href={`/formador/cursos/${c.ulid}/editar`} className={btnClass('soft', 'sm', 'max-lg:!bg-ink max-lg:!text-on-ink')}>
                                    {t('Editar')}
                                </Link>
                                {/* Abre o curso como o aluno o vê, em modo de pré-visualização (não conta progresso) */}
                                <Link href={`/plataforma/cursos/${c.slug}`} className={btnClass('soft', 'sm')}>
                                    {t('Ver como aluno')}
                                </Link>
                                {c.attendance && c.students > 0 && (
                                    <button type="button" onClick={() => setAttendance(c)} className={btnClass('soft', 'sm')}>
                                        {t('Alunos · Presença')}
                                    </button>
                                )}
                                {/* O que tira ou apaga fica à parte dos outros botões (2026-12-28) */}
                                <span className="flex min-h-[44px] items-center max-sm:basis-full max-sm:justify-center sm:ml-auto lg:ml-1 lg:min-h-0 lg:border-l lg:border-line lg:pl-3">
                                    {c.status === 'published' || c.status === 'soon' ? (
                                        <button type="button" onClick={() => unpublish(c)} className={quietBtn}>
                                            {c.status === 'soon' ? t('Tirar do catálogo') : t('Passar a rascunho')}
                                        </button>
                                    ) : c.students > 0 ? (
                                        <small className="text-[12.5px] text-muted">{t('Com alunos, não se apaga')}</small>
                                    ) : (
                                        <button type="button" onClick={() => remove(c)} className={quietBtn}>
                                            {t('Apagar')}
                                        </button>
                                    )}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {soonOpen && <SoonDrawer categories={categories} library={library} onClose={() => setSoonOpen(false)} />}
            {attendance && <AttendanceDrawer course={attendance} onClose={() => setAttendance(null)} />}
            <FlashToast />
            {confirmDialog}
        </StudentLayout>
    );
}

