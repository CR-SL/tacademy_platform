import { Head, Link } from '@inertiajs/react';
import { useCallback, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import LearnerSheet from '@/Components/Instructor/LearnerSheet';
import { Chip, Kpi, Pills } from '@/Components/ui';

import { t } from '@/i18n';

// Avaliações do formador (opção D da navegação): resultados dos quizzes dos alunos dos seus cursos.
// Cada resultado abre a ficha do aluno e cada curso a lista dos seus alunos (lote 11).
export default function Assessments({ rows, byCourse }) {
    const wanted = new URLSearchParams(window.location.search).get('resultado');
    const attention = rows.filter((r) => !r.passed);
    const [tab, setTab] = useState(() => (wanted && rows.find((r) => r.key === wanted)?.passed ? 'todas' : 'atencao'));
    const [open, setOpen] = useState(() => rows.find((r) => r.key === wanted && r.studentUlid) ?? null);
    const close = useCallback(() => setOpen(null), []);
    const list = tab === 'atencao' ? attention : rows;
    const average = rows.length ? Math.round(rows.reduce((n, r) => n + r.best, 0) / rows.length) : null;

    return (
        <StudentLayout title={t('Avaliações')}>
            <Head title={t('Avaliações')} />

            <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <Kpi label={t('Resultados')} value={rows.length} />
                <Kpi label={t('Ainda não passaram')} value={attention.length} alert={attention.length > 0} />
                <Kpi label={t('Sem tentativas')} value={rows.filter((r) => r.out).length} />
                <Kpi label={t('Média das melhores notas')} value={average === null ? '—' : `${average}%`} />
            </div>

            <Pills
                className="mb-4"
                label={t('Mostrar')}
                value={tab}
                onChange={setTab}
                items={[['atencao', t('Precisam de atenção'), attention.length], ['todas', t('Todas'), rows.length], ['curso', t('Por curso'), byCourse.length]]}
            />

            {tab === 'curso' ? (
                byCourse.length ? (
                    <div className="grid gap-3">
                        {byCourse.map((c) => (
                            <Link key={c.ulid} href={`/formador/cursos/${c.ulid}/alunos`} className="ln-res">
                                <span className="min-w-0">
                                    <b className="block truncate">{c.title}</b>
                                    <small>
                                        {c.students === 1 ? t('1 aluno fez quizzes') : t(':n alunos fizeram quizzes', { n: c.students })}
                                        {c.notPassed > 0 && ` · ${c.notPassed === 1 ? t('1 resultado por passar') : t(':n resultados por passar', { n: c.notPassed })}`}
                                    </small>
                                </span>
                                <span />
                                <span className="ln-res-n"><b>{c.average}%</b><small>{t('média das melhores notas')}</small></span>
                                <Go />
                            </Link>
                        ))}
                    </div>
                ) : <Empty />
            ) : list.length ? (
                <div className="grid gap-3">
                    {list.map((r) => (
                        <button key={r.key} type="button" className="ln-res" disabled={!r.studentUlid} onClick={() => setOpen(r)}>
                            <span className="min-w-0">
                                <b className="block truncate">{r.student}</b>
                                <small>{r.quiz} · {r.course} · {r.when}</small>
                            </span>
                            <span className="justify-self-start">
                                {r.passed
                                    ? <Chip tone="ok">{t('Passou')}</Chip>
                                    : <Chip tone={r.out ? 'bad' : 'warn'}>{r.out ? t('Sem tentativas') : t('Tentativa :n de :max', { n: r.attempts, max: r.max })}</Chip>}
                            </span>
                            <span className="ln-res-n">
                                <b>{r.best}%</b>
                                <small>{r.attempts > 1 ? t('Melhor nota · última :n%', { n: r.last }) : t('Única tentativa')}{' · '}{t('mínimo :min%', { min: r.minimum })}</small>
                            </span>
                            <Go />
                        </button>
                    ))}
                </div>
            ) : tab === 'atencao' && rows.length ? (
                <div className="bg-surface px-6 py-12 text-center">
                    <p className="font-display text-xl font-bold">{t('Está tudo em dia')}</p>
                    <p className="mt-1 text-muted">{t('Todos os alunos que fizeram quizzes já passaram.')}</p>
                </div>
            ) : <Empty />}

            {open && <LearnerSheet course={open.courseUlid} student={open.studentUlid} name={open.student} mark={open.quizId} onClose={close} />}
        </StudentLayout>
    );
}

const Go = () => <svg className="ln-res-go" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>;

function Empty() {
    return (
        <div className="bg-surface px-6 py-12 text-center">
            <p className="font-display text-xl font-bold">{t('Ainda não há resultados')}</p>
            <p className="mt-1 text-muted">{t('Quando os teus alunos fizerem os quizzes, as notas aparecem aqui.')}</p>
        </div>
    );
}
