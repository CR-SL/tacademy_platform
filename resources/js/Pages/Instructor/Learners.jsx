import { Head } from '@inertiajs/react';
import { useCallback, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import LearnerSheet, { AttendanceBox, LearnerState, saveAttendance } from '@/Components/Instructor/LearnerSheet';
import { PageHead, Td, Th } from '@/Components/Teams/ui';
import { Progress } from '@/Components/ui';
import ListTools, { fold } from '@/Components/ui/ListTools';

import { t } from '@/i18n';

const TESTS = { todos: () => true, ajuda: (s) => s.help, presenca: (s) => s.waiting, fim: (s) => s.state === 'done' };

// Alunos de um curso (lote 11): quem precisa de ajuda aparece primeiro. As tarefas do Início abrem esta página já com
// o filtro (?mostrar=ajuda) ou com a ficha de um aluno (?aluno=ulid&teste=id).
export default function Learners({ course, students }) {
    const [rows, setRows] = useState(students);
    const [query] = useState(() => new URLSearchParams(window.location.search));
    const [filter, setFilter] = useState(() => (TESTS[query.get('mostrar')] ? query.get('mostrar') : 'todos'));
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(() => {
        const s = students.find((x) => x.ulid === query.get('aluno'));
        return s ? { ...s, mark: query.get('teste') } : null;
    });
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(null);

    const count = (k) => rows.filter(TESTS[k]).length;
    const list = rows.filter((s) => TESTS[filter](s) && fold(`${s.name} ${s.company ?? ''}`).includes(fold(q.trim())));
    const update = useCallback((row) => setRows((all) => all.map((x) => (x.ulid === row.ulid ? row : x))), []);
    const close = useCallback(() => setOpen(null), []);

    const attend = async (s, attended) => {
        setBusy(s.ulid);
        setError(null);
        try {
            update(await saveAttendance(course.ulid, s.ulid, attended));
        } catch {
            setError(t('Não foi possível guardar a presença de :name.', { name: s.name }));
        } finally {
            setBusy(null);
        }
    };

    return (
        <StudentLayout>
            <Head title={t('Alunos · :title', { title: course.title })} />
            <PageHead
                back={{ href: '/formador/cursos', label: t('← Os meus cursos') }}
                title={course.title}
                sub={[rows.length === 1 ? t('1 aluno') : t(':n alunos', { n: rows.length }), course.attendance && t('o certificado pede presença na aula presencial')].filter(Boolean).join(' · ')}
            />

            {rows.length === 0 ? (
                <p className="bg-surface px-6 py-12 text-center text-muted">{t('O curso ainda não tem alunos.')}</p>
            ) : (
                <>
                    <ListTools
                        filter={filter}
                        onFilter={setFilter}
                        filters={[
                            ['todos', t('Todos'), rows.length],
                            ['ajuda', t('Precisam de ajuda'), count('ajuda')],
                            ...(course.attendance ? [['presenca', t('Falta a presença'), count('presenca')]] : []),
                            ['fim', t('Concluíram'), count('fim')],
                        ]}
                        query={q}
                        onQuery={setQ}
                        placeholder={t('Procurar aluno')}
                    />
                    {error && <p role="alert" className="mb-3 text-[14px] text-live-ink">{error}</p>}
                    {list.length === 0 ? <p className="bg-surface px-6 py-12 text-center text-muted">{t('Nenhum aluno aqui.')}</p> : (
                        <div className="ui-box">
                            <table className="ln-table bo-cards w-full border-collapse text-[15px]">
                                <thead>
                                    <tr>
                                        <Th className="!pl-[18px]">{t('Aluno')}</Th><Th>{t('Estado')}</Th><Th>{t('Progresso')}</Th><Th>{t('Nota dos testes')}</Th><Th>{t('Última atividade')}</Th>
                                        {course.attendance && <Th>{t('Aula presencial')}</Th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {list.map((s) => (
                                        <tr key={s.ulid} onClick={() => setOpen(s)}>
                                            <Td className="c-main min-[901px]:!pl-[18px]">
                                                <button type="button" className="ln-name" onClick={(e) => { e.stopPropagation(); setOpen(s); }}>{s.name}</button>
                                                <small className="block text-[12.5px] text-muted">{s.company ?? t('Particular')}</small>
                                            </Td>
                                            <Td className="c-chip"><LearnerState state={s.state} /></Td>
                                            <Td l={t('Progresso')}><Progress value={s.progress} /></Td>
                                            <Td l={t('Nota dos testes')}>{s.score === null ? <span className="text-muted">—</span> : <b>{s.score}%</b>}</Td>
                                            <Td l={t('Última atividade')}>{s.last ?? <span className="text-muted">—</span>}</Td>
                                            {course.attendance && (
                                                <Td l={t('Aula presencial')}>
                                                    <span className="inline-block" onClick={(e) => e.stopPropagation()}>
                                                        <AttendanceBox student={s} disabled={busy === s.ulid} onChange={(v) => attend(s, v)} />
                                                    </span>
                                                </Td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}

            {open && <LearnerSheet course={course.ulid} student={open.ulid} name={open.name} mark={open.mark} onClose={close} onChange={update} />}
        </StudentLayout>
    );
}
