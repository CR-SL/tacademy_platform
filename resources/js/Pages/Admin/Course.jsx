import { Head, Link, router } from '@inertiajs/react';
import StudentLayout, { initials } from '@/Layouts/StudentLayout';
import { Button, Chip, FlashToast, Kpi, Progress, useConfirm } from '@/Components/ui';
import AdminMenu from '@/Components/Admin/AdminMenu';
import { Columns, fmtEuro, fmtInt, fmtPct, HBars } from '@/Components/Admin/Charts';
import { draftNotice } from '@/Components/CourseBuilder/format';
import { t } from '@/i18n';

// Administração › um curso: cliques, compras, percurso e alunos, com atalhos para o editor e o catálogo.
export default function Course({ course, stats: s, days, sections }) {
    const back = sections.includes('catalogo') ? 'catalogo' : sections[0]; // a secção de onde se chega
    const [confirm, confirmDialog] = useConfirm();
    const unpublish = async () => {
        if (await confirm({ title: t('Passar “:title” a rascunho?', { title: course.title }), body: draftNotice(s.enrolled), action: t('Passar a rascunho') })) {
            router.post(`/formador/cursos/${course.ulid}/rascunho`, {}, { preserveScroll: true });
        }
    };

    return (
        <StudentLayout>
            <Head title={`${course.title} · ${t('Administração')}`} />
            <div className="bo-shell">
                <AdminMenu section={back} sections={sections} inside />
                <div className="bo-main">
                <Link href={`/administracao/${back}`} className="ui-link mb-3 inline-block text-[13px]">{back === 'catalogo' ? t('← Catálogo') : t('← Administração')}</Link>
                <div className="bo-hero">
                    <img src={course.image} alt="" />
                    <div style={{ minWidth: 0 }}>
                        <span className="pn-lab">{[course.area, course.free ? t('Grátis') : fmtEuro(course.price), course.instructor].filter(Boolean).join(' · ')}</span>
                        <h1>{course.title}</h1>
                        {course.status === 'published' ? <Chip tone="ok">{t('Publicado')}</Chip> : course.status === 'soon' ? <Chip tone="warn">{t('Brevemente')}</Chip> : <Chip>{t('Rascunho')}</Chip>}
                    </div>
                    <div className="acts">
                        {course.canEdit && <Button size="sm" href={`/formador/cursos/${course.ulid}/editar`}>{t('Editar no editor')}</Button>}
                        {course.status === 'published' && <Button variant="soft" size="sm" href={`/plataforma/cursos?curso=${course.slug}`}>{t('Ver no catálogo')}</Button>}
                        {course.canEdit && course.status === 'published' && (
                            <button type="button" onClick={unpublish} className="ml-1 border-l border-line py-1.5 pl-3 font-display text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-live-ink">{t('Passar a rascunho')}</button>
                        )}
                    </div>
                </div>

                <div className="bo-kpis bo-kpis5">
                    <Kpi label={t('Cliques · :days dias', { days })} value={fmtInt(s.views)} hint={t('aberturas no catálogo')} />
                    <Kpi label={t('Compras · :days dias', { days })} value={fmtInt(s.sales)} hint={s.views ? t(':pct dos :n cliques', { pct: fmtPct(s.sales, s.views), n: fmtInt(s.views) }) : t(':n no total', { n: s.allSales })} />
                    <Kpi label={t('Receita · :days dias', { days })} value={fmtEuro(s.revenue)} hint={t('compras pessoais')} />
                    <Kpi label={t('Inscritos')} value={fmtInt(s.enrolled)} hint={t(':n já começaram', { n: s.started })} />
                    <Kpi label={t('Concluíram')} value={fmtPct(s.done, s.enrolled)} hint={t(':n de :total inscritos · desde sempre', { n: s.done, total: s.enrolled })} />
                </div>

                <div className="bo-row bo-row2">
                    <section className="ui-box">
                        <div className="ui-box-h"><span className="pn-lab">{t('Cliques por dia · :days dias', { days })}</span></div>
                        <div className="ui-box-b"><Columns data={s.byDay.map((d) => ({ label: d.label, value: d.value, tip: d.date }))} unit={` ${t('cliques')}`} caption={t('Cliques por dia')} /></div>
                    </section>
                    <section className="ui-box">
                        <div className="ui-box-h"><span className="pn-lab">{t('Percurso neste curso')}</span></div>
                        <div className="ui-box-b">
                            <HBars caption={t('Percurso neste curso')} rows={[
                                { name: t('Viram no catálogo'), value: s.views, tip: t('últimos :days dias', { days }) },
                                { name: t('Inscreveram-se'), value: s.enrolled, tip: t('desde sempre') },
                                { name: t('Começaram'), value: s.started, tip: t('desde sempre') },
                                { name: t('Concluíram'), value: s.done, tip: t('desde sempre') },
                            ]} />
                            <p className="bo-note">{t('Cliques dos últimos :days dias; inscrições e conclusões desde sempre.', { days })}</p>
                        </div>
                    </section>
                </div>

                <section className="ui-box" style={{ marginTop: 12 }}>
                    <div className="ui-box-h"><span className="pn-lab">{t('Alunos · :n', { n: s.enrolled })}</span></div>
                    <div className="overflow-x-auto px-3 py-1">
                        {s.students.length ? (
                            <table className="bo-table bo-cards">
                                <thead><tr><th>{t('Aluno')}</th><th>{t('Empresa')}</th><th>{t('Inscrição')}</th><th style={{ width: '30%' }}>{t('Progresso')}</th><th>{t('Última atividade')}</th></tr></thead>
                                <tbody>{s.students.map((u) => (
                                    <tr key={u.email}>
                                        <td className="c-main"><div className="bo-who"><span className="bo-av">{initials(u.name)}</span><span style={{ minWidth: 0 }}><b>{u.name}</b><small>{u.email}</small></span></div></td>
                                        <td data-l={t('Empresa')}>{u.company ?? <span className="text-muted">{t('Compra pessoal')}</span>}</td>
                                        <td className="text-muted" data-l={t('Inscrição')}>{u.enrolled}</td>
                                        <td data-l={t('Progresso')}><Progress value={u.progress} /></td>
                                        <td className="text-muted" data-l={t('Última atividade')}>{u.last ?? t('Ainda não começou')}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        ) : <p className="bo-empty px-3">{t('Ainda ninguém se inscreveu neste curso. Os alunos aparecem aqui quando uma compra é autorizada ou uma equipa recebe o curso.')}</p>}
                    </div>
                </section>
                </div>
            </div>
            {confirmDialog}
            <FlashToast />
        </StudentLayout>
    );
}
