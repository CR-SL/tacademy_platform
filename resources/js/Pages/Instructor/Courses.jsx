import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { Chip, FlashToast, Kpi, btnClass, useConfirm } from '@/Components/ui';
import Dropdown from '@/Components/Dropdown';
import ListTools, { fold } from '@/Components/ui/ListTools';
import SoonDrawer from '@/Components/CourseBuilder/SoonDrawer';
import StudentLayout from '@/Layouts/StudentLayout';
import { draftNotice, formatMinutes, levelLabels } from '@/Components/CourseBuilder/format';

import { t } from '@/i18n';

// Curso alterado há menos tempo, nome ou número de alunos
const SORTS = {
    recentes: (a, b) => b.updatedAt - a.updatedAt,
    nome: (a, b) => a.title.localeCompare(b.title, 'pt', { numeric: true }),
    alunos: (a, b) => b.students - a.students || b.updatedAt - a.updatedAt,
};

// "Os meus cursos" (formador) / "Gerir cursos" (admin): lista, estado e atalho para o editor.
export default function Courses({ courses, people, isAdmin, canSoon, categories = [], library = [] }) {
    const [soonOpen, setSoonOpen] = useState(false);
    const [filter, setFilter] = useState('todos');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState('recentes');
    const [confirm, confirmDialog] = useConfirm();

    const published = courses.filter((c) => c.status === 'published');
    const enrolled = courses.reduce((a, c) => a + c.students, 0); // todos: num rascunho quem está inscrito continua a ter acesso
    const withRate = published.filter((c) => c.completion !== null);
    const completion = withRate.length ? Math.round(withRate.reduce((a, c) => a + c.completion, 0) / withRate.length) : null;

    const byStatus = (st) => courses.filter((c) => c.status === st).length;
    const list = courses
        .filter((c) => (filter === 'todos' || c.status === filter) && fold([c.title, c.area, isAdmin && c.author].filter(Boolean).join(' ')).includes(fold(q.trim())))
        .sort(SORTS[sort]);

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

    const duplicate = (c) => {
        setFilter('todos');
        setQ('');
        setSort('recentes'); // a cópia aparece no topo
        router.post(`/formador/cursos/${c.ulid}/duplicar`);
    };

    return (
        <StudentLayout title={isAdmin ? t('Gerir cursos') : t('Os meus cursos')}>
            <Head title={isAdmin ? t('Gerir cursos') : t('Os meus cursos')} />

            <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <Kpi label={t('Publicados')} value={published.length} />
                <Kpi label={t('Rascunhos')} value={courses.filter((c) => c.status === 'draft').length} />
                {/* Pessoas e inscrições: quem está em dois cursos conta uma vez como aluno e duas como inscrição (lote 11) */}
                <Kpi label={t('Alunos')} value={people} hint={enrolled === 1 ? t('1 inscrição') : t(':n inscrições', { n: enrolled })} />
                <Kpi label={t('Conclusão média')} value={completion === null ? '—' : `${completion}%`} />
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="pn-lab">{isAdmin ? t('Todos os cursos') : t('Os meus cursos')} · {courses.length}</h2>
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

            {courses.length === 0 ? (
                <div className="bg-surface px-6 py-14 text-center">
                    <p className="font-display text-xl font-bold">{t('Ainda não criaste nenhum curso.')}</p>
                    <p className="mt-1 text-muted">{t('Começa pelo título. O resto vais preenchendo, e fica tudo guardado sozinho.')}</p>
                    <Link href="/formador/cursos/novo" className="ui-btn mt-5">
                        {t('Criar o primeiro curso →')}
                    </Link>
                </div>
            ) : (
                <>
                <ListTools
                    filter={filter}
                    onFilter={setFilter}
                    filters={[['todos', t('Todos'), courses.length], ['published', t('Publicados'), published.length], ['draft', t('Rascunhos'), byStatus('draft')], ['soon', t('Brevemente'), byStatus('soon')]]}
                    query={q}
                    onQuery={setQ}
                    placeholder={t('Procurar curso')}
                    sort={{ value: sort, onChange: setSort, items: [['recentes', t('Mais recentes')], ['nome', t('Nome, A a Z')], ['alunos', t('Mais alunos')]] }}
                />
                {list.length === 0 && <p className="bg-surface px-6 py-12 text-center text-muted">{t('Nenhum curso encontrado.')}</p>}
                <div className="grid gap-3">
                    {list.map((c) => (
                        <div key={c.ulid} className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-x-4 gap-y-3 bg-surface p-4 lg:grid-cols-[96px_minmax(0,1fr)_auto_auto] lg:items-center lg:gap-5 lg:p-3 lg:pr-5">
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
                                    {c.help > 0 && <><span className="max-md:hidden"> · </span><span className="font-semibold text-live-ink max-md:block">{c.help === 1 ? t('1 aluno precisa de ajuda') : t(':n alunos precisam de ajuda', { n: c.help })}</span></>}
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
                            </span>
                            <div className="col-span-2 flex items-center gap-2 max-lg:[&_.ui-btn:not(.ui-btn-icon)]:flex-1 max-lg:[&_.ui-btn]:h-11 [&_.ui-btn]:whitespace-nowrap lg:col-span-1">
                                {c.students > 0
                                    ? <Link href={`/formador/cursos/${c.ulid}/alunos`} className={btnClass('soft', 'sm')}>{t('Alunos · :n', { n: c.students })}</Link>
                                    : c.status !== 'soon' && <small className="px-2.5 text-[13px] text-muted max-lg:flex-1">{t('Sem alunos')}</small>}
                                <Link href={`/formador/cursos/${c.ulid}/editar`} className={btnClass('soft', 'sm')}>
                                    {t('Editar')}
                                </Link>
                                <CourseMenu c={c} onDuplicate={() => duplicate(c)} onUnpublish={() => unpublish(c)} onRemove={() => remove(c)} />
                            </div>
                        </div>
                    ))}
                </div>
                </>
            )}

            {soonOpen && <SoonDrawer categories={categories} library={library} onClose={() => setSoonOpen(false)} />}
            <FlashToast />
            {confirmDialog}
        </StudentLayout>
    );
}


// O que se usa menos fica no menu "⋯" (lote 11): ver como aluno, duplicar e, no fim, o que tira ou apaga
function CourseMenu({ c, onDuplicate, onUnpublish, onRemove }) {
    const label = t('Mais opções de :title', { title: c.title });
    return (
        <Dropdown>
            <Dropdown.Trigger>
                <button type="button" aria-label={label} title={t('Mais opções')} className={btnClass('soft', 'sm', 'ui-btn-icon max-lg:!w-11')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
                </button>
            </Dropdown.Trigger>
            <Dropdown.Content>
                {/* Abre o curso como o aluno o vê, em modo de pré-visualização (não conta progresso) */}
                <Dropdown.Link href={`/plataforma/cursos/${c.slug}`} className="!py-2.5 !text-[14.5px] max-sm:!py-3">{t('Ver como aluno')}</Dropdown.Link>
                {c.status !== 'soon' && <Dropdown.Item onClick={onDuplicate}>{t('Duplicar')}</Dropdown.Item>}
                {c.status === 'published' || c.status === 'soon' ? (
                    <Dropdown.Item className="border-t border-line !text-live-ink" onClick={onUnpublish}>{c.status === 'soon' ? t('Tirar do catálogo') : t('Passar a rascunho')}</Dropdown.Item>
                ) : c.students > 0 ? (
                    <p className="border-t border-line px-4 py-2.5 text-[12.5px] text-muted">{t('Com alunos, não se apaga')}</p>
                ) : (
                    <Dropdown.Item className="border-t border-line !text-live-ink" onClick={onRemove}>{t('Apagar')}</Dropdown.Item>
                )}
            </Dropdown.Content>
        </Dropdown>
    );
}
