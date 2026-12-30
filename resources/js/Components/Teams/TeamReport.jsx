import { useState } from 'react';
import { Chip, Kpi, Progress, Tabs, Td, Th } from './ui';

import { t } from '@/i18n';

// Um texto que comece por = + - @ (ou tab / mudança de linha) é lido pelo Excel como fórmula: um membro com o nome
// "=HYPERLINK(...)" corria no computador de quem abre o ficheiro. Leva um apóstrofo à frente. (O mesmo em App\Support\Csv.)
export const csvCell = (v) => {
    const s = String(v);
    return /^[=+\-@\t\r]/.test(s) && typeof v === 'string' ? `'${s}` : s;
};

export function exportTeamCsv(team, report, courseId) {
    const course = report.courses.find((c) => c.id === courseId)?.title ?? '';
    const yes = t('sim');
    const rows = [[t('Nome'), t('Email'), t('Responsável de equipa'), t('Curso'), t('Progresso %'), t('Nota quizzes %'), t('Última atividade'), t('Prazo'), t('Certificado')]];
    report.members.forEach((m) => {
        const s = m.courses[courseId] ?? {};
        rows.push([m.name, m.email, m.leader ? yes : '', course, s.progress ?? 0, s.score ?? '', m.invited ? t('nunca entrou') : s.last ?? '', s.due ? `${s.due}${s.late ? t(' (fora do prazo)') : ''}` : '', s.certificate ? yes : '']);
    });
    const csv = '﻿' + rows.map((r) => r.map((v) => `"${csvCell(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `equipa-${team.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
}

/** Precisa de atenção neste curso: a regra de TeamService::attentionReason (a mesma para o gestor e para o team leader). */
export const needsAttention = (m, s) => m.invited || s.late || s.stalled || s.notStarted;

// Progresso da equipa nos cursos da equipa: o que o gestor vê na página da equipa.
export default function TeamReport({ team, report, note }) {
    const [courseId, setCourseId] = useState(report.courses[0]?.id ?? null);
    const members = report.members;
    const stats = (m) => m.courses[courseId] ?? {};
    const course = report.courses.find((c) => c.id === courseId)?.title; // os números dizem a que curso se referem
    const n = members.length || 1;
    const avg = Math.round(members.reduce((a, m) => a + (stats(m).progress ?? 0), 0) / n);
    const certs = members.filter((m) => stats(m).certificate).length;
    const attention = members.filter((m) => needsAttention(m, stats(m))).length;

    const exportCsv = () => exportTeamCsv(team, report, courseId);

    return (
        <>
            <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <Kpi label={t('Lugares')} value={`${members.length} / ${team.seats}`} bar={(members.length / team.seats) * 100}
                    hint={t(':packs pack:v2 de 10 · :v3 livres', { packs: team.packs, v2: team.packs > 1 ? 's' : '', v3: Math.max(0, team.seats - members.length) })} />
                <Kpi label={t('Progresso médio')} value={`${avg}%`} hint={course} />
                <Kpi label={t('Certificados')} value={certs} hint={[t('de :length alunos', { length: members.length }), course].filter(Boolean).join(' · ')} />
                <Kpi label={t('Precisam de atenção')} value={attention} alert={attention > 0} hint={[course, t('atrasados, parados ou por começar')].filter(Boolean).join(' · ')} />
            </div>

            <div className="bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    {report.courses.length > 0
                        ? <Tabs label={t('Cursos da equipa')} items={report.courses.map((c) => [c.id, c.title])} value={courseId} onChange={setCourseId} />
                        : <p className="mb-4 text-muted">{t('A equipa ainda não tem cursos.')}</p>}
                    <button type="button" onClick={exportCsv} className="px-2 py-2 font-display text-[13px] font-semibold text-accent-ink hover:text-ink">
                        {t('⭳ Exportar (Excel)')}
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="bo-cards bo-cards-in bo-cards-two w-full border-collapse text-[15px]">
                        <thead>
                            <tr><Th>{t('Aluno')}</Th><Th>{t('Progresso')}</Th><Th>{t('Nota quizzes')}</Th><Th className="hidden md:table-cell">{t('Última atividade')}</Th><Th>{t('Certificado')}</Th></tr>
                        </thead>
                        <tbody>
                            {members.map((m) => {
                                const s = stats(m);
                                return (
                                    <tr key={m.id}>
                                        <Td className="c-main">
                                            <b className="block font-semibold">
                                                {m.name}
                                                {m.leader && <span className="ml-1.5 align-[1px]"><Chip tone="dark">{t('Responsável de equipa')}</Chip></span>}
                                            </b>
                                            <small className="text-[12.5px] text-muted">{m.email}</small>
                                        </Td>
                                        <Td l={t('Progresso')}><Progress value={s.progress ?? 0} /></Td>
                                        <Td l={t('Nota quizzes')}>{s.score == null ? <span className="text-muted">—</span> : <b className="font-display">{s.score}%</b>}</Td>
                                        <Td l={t('Última atividade')} className="hidden md:table-cell">
                                            {m.invited ? <Chip tone="bad">{t('Convite por aceitar')}</Chip>
                                                : s.late ? <Chip tone="bad">{t('Fora do prazo')} · {s.due}</Chip>
                                                : s.stalled ? <Chip tone="warn">{t('Parado ·')}{' '}{s.last}</Chip>
                                                : s.notStarted ? <Chip tone="warn">{t('Ainda não começou')}</Chip>
                                                : s.last ?? <span className="text-muted">{t('Ainda não começou')}</span>}
                                        </Td>
                                        <Td l={t('Certificado')}>{s.certificate ? <Chip tone="ok">{t('Emitido')}</Chip> : <span className="text-muted">—</span>}</Td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {note && <p className="mt-3.5 flex gap-2 text-[12.5px] text-muted">ⓘ {note}</p>}
            </div>
        </>
    );
}
