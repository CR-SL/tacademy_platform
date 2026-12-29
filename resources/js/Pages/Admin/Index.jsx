import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StudentLayout, { initials } from '@/Layouts/StudentLayout';
import { Box, Button, Chip, Drawer, Field, FlashToast, inputCls, Kpi, Pills, useConfirm } from '@/Components/ui';
import { Columns, Completion, fmtEuro, fmtInt, fmtPct, HBars } from '@/Components/Admin/Charts';
import ActivityLog from '@/Components/Admin/ActivityLog';
import AdminMenu from '@/Components/Admin/AdminMenu';
import { PickBox, PickHead, usePick } from '@/Components/ui/pick';
import { useFocusTrap } from '@/Components/ui';
import { plural } from '@/Components/CourseBuilder/format';
import { t } from '@/i18n';

// Administração: menu lateral com estatísticas, catálogo, pessoas e permissões.
// Cada secção chega do servidor com os seus dados; o menu só mostra o que a pessoa pode ver.

const courseUrl = (ulid) => `/administracao/cursos/${ulid}`;

export default function Index({ section, sections, days, data }) {
    const Section = { geral: Overview, vendas: Sales, cliques: Clicks, conclusao: CompletionSection, catalogo: Catalog, 'formador-ia': AvatarSection, pessoas: People, permissoes: Permissions, registo: ActivityLog }[section];

    return (
        <StudentLayout>
            <Head title={t('Administração')} />
            <div className="bo-shell">
                <AdminMenu section={section} sections={sections} />
                <section className="bo-main"><Section data={data} days={days} /></section>
            </div>
            <FlashToast />
        </StudentLayout>
    );
}

function Head2({ title, sub, children }) {
    return (
        <div className="bo-head">
            <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
            {children && <div className="flex flex-wrap gap-2">{children}</div>}
        </div>
    );
}

const PAY_NOTE = 'Compras a título pessoal pagas ou autorizadas. O pagamento pela plataforma ainda é simulado; as compras de empresas combinam-se à parte.';

/* ---------- Visão geral ---------- */
function Overview({ data, days }) {
    const { overview: o, attention, months, catalog, completion } = data;
    const topViews = [...catalog].filter((c) => c.views).sort((a, b) => b.views - a.views).slice(0, 6);

    return (
        <>
            <Head2 title={t('Visão geral')} sub={t('Últimos :days dias.', { days })} />
            <div className="bo-kpis">
                <Kpi label={t('Receita')} value={fmtEuro(o.revenue)} hint={t(':n compras pessoais', { n: o.sales })} />
                <Kpi label={t('Compras de empresas')} value={fmtInt(o.companySales)} hint={t('pedidos pagos ou com equipa criada')} />
                <Kpi label={t('Cliques no catálogo')} value={fmtInt(o.views)} hint={t('cursos abertos no catálogo')} />
                <Kpi label={t('Cursos concluídos')} value={t(':done de :total', { done: o.done, total: o.enrolled })} hint={o.enrolled ? t(':pct das inscrições · desde sempre', { pct: fmtPct(o.done, o.enrolled) }) : null} />
            </div>
            <div className="bo-row">
                <Box title={t('Compras por mês')}><Columns data={months} unit={` ${t('compras')}`} caption={t('Compras por mês')} /></Box>
                <Box title={t('A precisar de atenção')}>
                    {attention.length ? attention.map((a, i) => (
                        <Link key={i} href={a.url} className="bo-att"><i /><span><b>{a.title}</b><small>{a.text}</small></span></Link>
                    )) : <p className="bo-empty">{t('Nada a pedir atenção. Está tudo em dia.')}</p>}
                </Box>
            </div>
            <div className="bo-row">
                <Box title={t('Conclusão por curso · desde sempre')}><Completion rows={completion} linkTo={(r) => courseUrl(r.ulid)} /></Box>
                <Box title={t('Cursos mais vistos · :days dias', { days })}>
                    <HBars rows={topViews.map((c) => ({ name: c.title, value: c.views, href: courseUrl(c.ulid), tip: t(':views cliques · :sales compras', { views: fmtInt(c.views), sales: c.sales }) }))} caption={t('Cursos mais vistos')} />
                </Box>
            </div>
        </>
    );
}

/* ---------- Vendas ---------- */
function Sales({ data, days }) {
    const { overview: o, months, byCourse } = data;
    return (
        <>
            <Head2 title={t('Vendas')} sub={t(PAY_NOTE)} />
            <div className="bo-kpis">
                <Kpi label={t('Receita · :days dias', { days })} value={fmtEuro(o.revenue)} />
                <Kpi label={t('Compras pessoais')} value={fmtInt(o.sales)} />
                <Kpi label={t('Compras de empresas')} value={fmtInt(o.companySales)} />
                <Kpi label={t('Pessoas novas')} value={fmtInt(o.newUsers)} hint={t('contas criadas no período')} />
            </div>
            <div className="bo-row">
                <Box title={t('Compras por mês')}><Columns data={months} unit={` ${t('compras')}`} caption={t('Compras por mês')} /></Box>
                <Box title={t('Receita por curso · :days dias', { days })}>
                    <HBars rows={byCourse.map((c) => ({ name: c.title, value: c.revenue, href: c.ulid ? courseUrl(c.ulid) : undefined, tip: t(':n compras', { n: c.sales }) }))} format={fmtEuro} caption={t('Receita por curso')} empty={t('As compras aparecem aqui depois de pagas ou autorizadas em Pedidos.')} />
                </Box>
            </div>
            <p className="bo-note">{t('As faturas chegam mais tarde no desenvolvimento.')}</p>
        </>
    );
}

/* ---------- Cliques ---------- */
function Clicks({ data, days }) {
    const rows = [...data.catalog].filter((c) => c.status === 'published').sort((a, b) => b.views - a.views);
    return (
        <>
            <Head2 title={t('Cliques no catálogo')} sub={t('Quantas vezes cada curso foi aberto no catálogo nos últimos :days dias, e quantas compras houve.', { days })} />
            <Box title={t('Cliques e compras por curso')} pad={false}>
                <div className="overflow-x-auto px-3 py-1">
                    <table className="bo-table bo-cards">
                        <thead><tr><th>{t('Curso')}</th><th className="num">{t('Cliques')}</th><th className="num">{t('Compras')}</th><th className="num">{t('Conversão')}</th></tr></thead>
                        <tbody>{rows.map((c) => (
                            <tr key={c.ulid}>
                                <td className="c-main"><Link href={courseUrl(c.ulid)} className="font-semibold hover:underline">{c.title}</Link></td>
                                <td className="num" data-l={t('Cliques')}>{fmtInt(c.views)}</td>
                                <td className="num" data-l={t('Compras')}>{fmtInt(c.sales)}</td>
                                <td className="num" data-l={t('Conversão')}>{c.views ? fmtPct(c.sales, c.views) : '—'}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </Box>
            <p className="bo-note">{t('Conversão: compras pessoais a dividir pelos cliques, nos mesmos :days dias.', { days })}</p>
            <p className="bo-note">{t('A contagem começou quando esta página foi criada. Abrir o mesmo curso várias vezes seguidas conta uma vez a cada 30 minutos.')}</p>
        </>
    );
}

/* ---------- Conclusão ---------- */
function CompletionSection({ data }) {
    return (
        <>
            <Head2 title={t('Conclusão dos cursos')} sub={t('Em cada curso: quem concluiu, quem está a meio e quem ainda não começou.')} />
            <Box title={t('Conclusão por curso · desde sempre')}><Completion rows={data.completion} linkTo={(r) => courseUrl(r.ulid)} /></Box>
        </>
    );
}

/* ---------- Catálogo ---------- */
function Catalog({ data }) {
    return (
        <>
            <Head2 title={t('Catálogo')} sub={t('Todos os cursos, de todos os formadores. Abre um curso para ver os números ou edita-o no editor.')}>
                <Button variant="accent" href="/formador/cursos/novo">{t('Criar curso')}</Button>
            </Head2>
            <Box title={t(':n cursos', { n: data.catalog.length })} pad={false}>
                <div className="overflow-x-auto px-3 py-1">
                    <table className="bo-table bo-cards bo-cards-img">
                        <thead><tr><th /><th>{t('Curso')}</th><th>{t('Estado')}</th><th className="num">{t('Preço')}</th><th className="num">{t('Inscritos')}</th><th className="num">{t('Cliques')}</th><th /></tr></thead>
                        <tbody>{data.catalog.map((c) => (
                            <tr key={c.ulid}>
                                <td className="c-img"><img src={c.image} alt="" /></td>
                                <td className="c-main"><Link href={courseUrl(c.ulid)} className="font-semibold hover:underline">{c.title}</Link><br /><small className="text-muted">{[c.area, c.instructor].filter(Boolean).join(' · ')}</small></td>
                                <td className="c-chip">{c.status === 'published' ? <Chip tone="ok">{t('Publicado')}</Chip> : c.status === 'soon' ? <Chip tone="warn">{t('Brevemente')}</Chip> : <Chip>{t('Rascunho')}</Chip>}</td>
                                <td className="num" data-l={t('Preço')}>{c.free ? t('Grátis') : fmtEuro(c.price)}</td>
                                <td className="num" data-l={t('Inscritos')}>{fmtInt(c.enrolled)}</td>
                                <td className="num" data-l={t('Cliques')}>{fmtInt(c.views)}</td>
                                <td className="num c-acts"><Button variant="soft" size="sm" href={`/formador/cursos/${c.ulid}/editar`}>{t('Editar')}</Button></td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </Box>
            {data.areas && <Areas areas={data.areas} />}
        </>
    );
}

/* ---------- Formador IA (avatar) ---------- */
function AvatarSection({ data }) {
    const [busy, setBusy] = useState(null);
    const [confirm, confirmDialog] = useConfirm();
    const on = data.courses.filter((c) => c.enabled);

    const set = async (c, blocked) => {
        if (blocked && !(await confirm({
            title: t('Desligar o avatar em “:title”?', { title: c.title }),
            body: t('Os alunos deixam de falar com o avatar neste curso e o formador já não o pode voltar a ligar, até o desbloqueares.'),
            action: t('Desligar e bloquear'),
            danger: true,
        }))) return;
        setBusy(c.ulid);
        router.put(`/administracao/formador-ia/${c.ulid}`, { blocked }, { preserveScroll: true, onFinish: () => setBusy(null) });
    };

    return (
        <>
            <Head2 title={t('Formador IA')} sub={t('Os cursos com o avatar. O formador liga-o no editor; aqui podes desligá-lo e bloqueá-lo, por exemplo por causa dos custos.')} />
            <Box title={t(':n cursos com o avatar ligado', { n: on.length })} pad={false}>
                {data.courses.length ? (
                    <div className="overflow-x-auto px-3 py-1">
                        <table className="bo-table bo-cards">
                            <thead><tr><th>{t('Curso')}</th><th>{t('Avatar')}</th><th className="num">{t('Conversas (30 dias)')}</th><th className="num">{t('Minutos')}</th><th /></tr></thead>
                            <tbody>{data.courses.map((c) => (
                                <tr key={c.ulid}>
                                    <td className="c-main">
                                        <b className="font-semibold">{c.title}</b><br />
                                        <small className="text-muted">{[c.instructor, c.status === 'published' ? t('Publicado') : c.status === 'soon' ? t('Brevemente') : t('Rascunho'), c.ownPal ? t('Avatar próprio') : t('Avatar geral')].filter(Boolean).join(' · ')}</small>
                                    </td>
                                    <td className="c-chip">{c.blocked ? <Chip tone="bad">{t('Bloqueado')}</Chip> : <Chip tone="ok">{t('Ativo')}</Chip>}</td>
                                    <td className="num" data-l={t('Conversas (30 dias)')}>{fmtInt(c.talks)}</td>
                                    <td className="num" data-l={t('Minutos')}>{fmtInt(c.minutes)}</td>
                                    <td className="num c-acts" style={{ whiteSpace: 'nowrap' }}>
                                        {c.canEdit && <><Button variant="soft" size="sm" href={`/formador/cursos/${c.ulid}/editar`}>{t('Editar')}</Button> </>}
                                        {c.blocked
                                            ? <Button variant="line" size="sm" disabled={busy === c.ulid} aria-label={t('Desbloquear o avatar em “:title”', { title: c.title })} onClick={() => set(c, false)}>{t('Desbloquear')}</Button>
                                            : <Button variant="line" size="sm" disabled={busy === c.ulid} aria-label={t('Desligar e bloquear o avatar em “:title”', { title: c.title })} onClick={() => set(c, true)}>{t('Desligar e bloquear')}</Button>}
                                    </td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <p className="ui-box-b text-muted">{t('Nenhum curso tem o avatar ligado. O formador liga-o no editor do curso, no passo «Avatar de ajuda».')}</p>}
            </Box>
            <p className="bo-note">{t('Desbloquear não volta a ligar o avatar: o curso sai desta lista e fica sem ele até o formador o ligar no editor.')}</p>
            {confirmDialog}
        </>
    );
}

/* ---------- Áreas (categorias dos cursos) ---------- */
function Areas({ areas }) {
    const { errors } = usePage().props;
    const add = useForm({ name: '' });
    const [editing, setEditing] = useState(null);
    const edit = useForm({ name: '' });
    const [confirm, confirmDialog] = useConfirm();

    const remove = async (a) => {
        if (await confirm({ title: t('Apagar a área “:name”?', { name: a.name }), body: t('Só se apaga uma área sem cursos.'), action: t('Apagar'), danger: true })) {
            router.delete(`/administracao/areas/${a.id}`, { preserveScroll: true });
        }
    };

    return (
        <section className="ui-box" style={{ marginTop: 12 }}>
            <div className="ui-box-h"><span className="pn-lab">{t('Áreas')}</span></div>
            <div className="ui-box-b">
                <form className="mb-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add.post('/administracao/areas', { preserveScroll: true, onSuccess: () => add.reset() }); }}>
                    <input className={inputCls} style={{ maxWidth: 320 }} value={add.data.name} maxLength={100} placeholder={t('Nome da área nova')} aria-label={t('Nome da área nova')} onChange={(e) => add.setData('name', e.target.value)} />
                    <Button variant="soft" type="submit" disabled={add.processing || !add.data.name.trim()}>{t('Criar área')}</Button>
                </form>
                {(add.errors.name || errors.area) && <p className="ui-err mb-2">{add.errors.name || errors.area}</p>}
                <table className="bo-table bo-cards bo-cards-in">
                    <thead><tr><th>{t('Área')}</th><th className="num">{t('Cursos')}</th><th /></tr></thead>
                    <tbody>{areas.map((a) => (
                        <tr key={a.id}>
                            <td className="c-main">
                                {editing === a.id ? (
                                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); edit.put(`/administracao/areas/${a.id}`, { preserveScroll: true, onSuccess: () => setEditing(null) }); }}>
                                        <input className={inputCls} value={edit.data.name} maxLength={100} aria-label={t('Nome da área')} autoFocus onChange={(e) => edit.setData('name', e.target.value)} />
                                        <Button size="sm" type="submit" disabled={edit.processing}>{t('Guardar')}</Button>
                                        <Button size="sm" variant="soft" onClick={() => setEditing(null)}>{t('Cancelar')}</Button>
                                    </form>
                                ) : <b className="font-semibold">{a.name}</b>}
                                {editing === a.id && edit.errors.name && <p className="ui-err mt-1">{edit.errors.name}</p>}
                            </td>
                            <td className="num" data-l={t('Cursos')}>{a.courses_count}</td>
                            <td className="num c-acts" style={{ whiteSpace: 'nowrap' }}>
                                {editing !== a.id && <Button variant="soft" size="sm" onClick={() => { setEditing(a.id); edit.setData('name', a.name); edit.clearErrors(); }}>{t('Mudar o nome')}</Button>}
                                {!a.courses_count && editing !== a.id && <> <Button variant="line" size="sm" onClick={() => remove(a)}>{t('Apagar')}</Button></>}
                            </td>
                        </tr>
                    ))}</tbody>
                </table>
                <p className="bo-note">{t('O nome aparece no catálogo e nos cursos. Uma área com cursos não se apaga.')}</p>
            </div>
            {confirmDialog}
        </section>
    );
}

/* ---------- Pessoas ---------- */
/** "Mudar perfil", na linha dos títulos quando há pessoas escolhidas. O menu abre fora da tabela, que o cortava. */
function RoleMenu({ roles, onPick }) {
    const [at, setAt] = useState(null);
    const btnRef = useRef(null);
    const menuRef = useRef(null);
    const close = () => setAt(null);
    useFocusTrap(menuRef, { onEscape: close, active: !!at });
    useEffect(() => {
        if (!at) return undefined;
        const outside = (e) => { if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) close(); };
        document.addEventListener('pointerdown', outside);
        window.addEventListener('scroll', close, true);
        return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('scroll', close, true); };
    }, [at]);

    return (
        <>
            <button ref={btnRef} type="button" className="pk-act" aria-expanded={!!at} onClick={() => {
                const r = btnRef.current.getBoundingClientRect();
                setAt(at ? null : { left: r.left, top: r.bottom + 8 });
            }}>
                {t('Mudar perfil')}
                <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" /></svg>
            </button>
            {at && createPortal(
                <span ref={menuRef} className="pk-menu" style={at} role="group" aria-label={t('Perfil novo')}>
                    {roles.map((r) => <button key={r.key} type="button" onClick={() => { close(); onPick(r); }}>{r.name}</button>)}
                </span>,
                document.body,
            )}
        </>
    );
}

/** Título de coluna que ordena a lista. */
function SortTh({ id, sort, dir, onSort, children }) {
    const on = sort === id;
    return (
        <th aria-sort={on ? (dir === 'desc' ? 'descending' : 'ascending') : undefined}>
            <button type="button" className={`bo-sort ${on ? 'is-on' : ''}`} onClick={() => onSort(id, on && dir !== 'desc' ? 'desc' : 'asc')}>
                {children}<span aria-hidden="true">{on ? (dir === 'desc' ? '↓' : '↑') : '↕'}</span>
            </button>
        </th>
    );
}

function People({ data }) {
    const { users, counts, roles, filters } = data;
    const [editing, setEditing] = useState(null); // null | 'new' | user
    const [q, setQ] = useState(filters.q ?? '');
    const [confirm, confirmDialog] = useConfirm();
    const roleName = Object.fromEntries(roles.map((r) => [r.key, r.name]));
    const go = (patch) => router.get('/administracao/pessoas', { ...filters, ...patch, page: undefined }, { preserveState: true, preserveScroll: true, replace: true });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const sort = filters.ordem ?? 'nome';
    const dir = filters.sentido ?? 'asc';
    const setSort = (id, d) => go({ ordem: id === 'nome' ? undefined : id, sentido: d === 'desc' ? 'desc' : undefined });

    // Escolher várias: nunca a própria conta, as desativadas nem (para quem não é admin) as de admin
    const isAdmin = usePage().props.auth.role === 'admin';
    const pickable = useMemo(() => users.data.filter((u) => !u.me && !u.disabled && (isAdmin || u.role !== 'admin')).map((u) => u.ulid), [users.data, isAdmin]);
    const pick = usePick(pickable);
    // O team leader trata-se em Equipas (um por equipa)
    const bulkRoles = roles.filter((r) => r.key !== 'team_leader' && (isAdmin || r.key !== 'admin'));
    const changeRoles = async (role) => {
        const people = users.data.filter((u) => pick.has(u.ulid));
        const ok = await confirm({
            title: plural(people.length, t('Mudar o perfil de 1 pessoa para :role?', { role: role.name }), t('Mudar o perfil de :n pessoas para :role?', { n: people.length, role: role.name })),
            list: people.map((u) => ({ key: u.ulid, title: u.name, note: u.role === role.key ? t('Já tem este perfil') : `${roleName[u.role] ?? u.role} → ${role.name}` })),
            body: t('Passam logo a ver e a poder fazer o que esse perfil permite. A mudança fica no Registo de atividade.'),
            action: t('Mudar perfil'),
        });
        if (ok) router.post('/administracao/pessoas/perfil', { people: people.map((u) => u.ulid), role: role.key }, { preserveScroll: true, onSuccess: pick.clear });
    };

    const deactivate = async (u) => {
        if (await confirm({ title: t('Desativar a conta de :name?', { name: u.name }), body: t('A pessoa deixa de conseguir entrar. Os cursos, notas e certificados ficam guardados e podes reativar a conta quando quiseres.'), action: t('Desativar'), danger: true })) {
            router.delete(`/administracao/pessoas/${u.ulid}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head2 title={t('Pessoas')} sub={t('Contas e perfis. Adicionar uma pessoa envia-lhe um convite por email. A empresa de cada pessoa trata-se em Equipas.')}>
                <Button variant="primary" onClick={() => setEditing('new')}>{t('Adicionar pessoa')}</Button>
            </Head2>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <Pills label={t('Filtrar por perfil')} value={filters.perfil ?? 'todos'} onChange={(v) => go({ perfil: v === 'todos' ? undefined : v })}
                    items={[['todos', t('Todos'), total], ...roles.map((r) => [r.key, r.name, counts[r.key] ?? 0])]} />
                <form className="flex flex-1 justify-end gap-2" style={{ minWidth: 260 }} onSubmit={(e) => { e.preventDefault(); go({ q: q || undefined }); }}>
                    <input type="search" className={inputCls} style={{ maxWidth: 300 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Procurar por nome ou email')} aria-label={t('Procurar pessoa')} />
                    <Button variant="soft" type="submit">{t('Procurar')}</Button>
                </form>
            </div>
            <div className="mb-3">
                <Pills label={t('Estado')} value={filters.filtro ?? 'todas'} onChange={(v) => go({ filtro: v === 'todas' ? undefined : v })}
                    items={[['todas', t('Todas')], ['nunca', t('Nunca entraram')], ['desativadas', t('Desativadas')]]} />
            </div>
            {/* No telemóvel os títulos da tabela não se veem: a ordem escolhe-se aqui */}
            <select className="rq-state bo-sort-m" aria-label={t('Ordenar por')} value={`${sort}-${dir}`} onChange={(e) => setSort(...e.target.value.split('-'))}>
                <option value="nome-asc">{t('Nome, de A a Z')}</option>
                <option value="nome-desc">{t('Nome, de Z a A')}</option>
                <option value="perfil-asc">{t('Perfil')}</option>
                {sort === 'perfil' && dir === 'desc' && <option value="perfil-desc">{t('Perfil, ao contrário')}</option>}
                <option value="atividade-desc">{t('Atividade mais recente')}</option>
                <option value="atividade-asc">{t('Atividade mais antiga')}</option>
            </select>
            <Box title={t(':n pessoas', { n: users.total })} pad={false}>
                <div className="overflow-x-auto px-3 py-1">
                    {users.data.length ? (
                        <table className="bo-table bo-cards">
                            <thead><tr className={pick.list.length ? 'pk-head' : undefined}>
                                {pick.list.length ? (
                                    <th>
                                        <PickHead count={pick.list.length === 1 ? t('1 escolhida') : t(':n escolhidas', { n: pick.list.length })} onClear={pick.clear}>
                                            <RoleMenu roles={bulkRoles} onPick={changeRoles} />
                                        </PickHead>
                                    </th>
                                ) : <SortTh id="nome" sort={sort} dir={dir} onSort={setSort}>{t('Pessoa')}</SortTh>}
                                <SortTh id="perfil" sort={sort} dir={dir} onSort={setSort}>{t('Perfil')}</SortTh>
                                <th>{t('Empresa')}</th><th className="num">{t('Cursos')}</th>
                                <SortTh id="atividade" sort={sort} dir={dir} onSort={setSort}>{t('Última atividade')}</SortTh><th />
                            </tr></thead>
                            <tbody>{users.data.map((u) => (
                                <tr key={u.id} className={u.disabled ? 'bo-dim' : pick.has(u.ulid) ? 'pk-on' : ''}>
                                    <td className="c-main"><div className="bo-who">{pickable.includes(u.ulid)
                                        ? <PickBox pick={pick} id={u.ulid} label={t('Escolher :name', { name: u.name })}><span className="bo-av">{initials(u.name)}</span></PickBox>
                                        : <span className="bo-av">{initials(u.name)}</span>}<span style={{ minWidth: 0 }}><b>{u.name}{u.me && <> <Chip>{t('Tu')}</Chip></>}</b><small>{u.email}</small></span></div></td>
                                    <td className="c-chip"><Chip tone={u.role === 'admin' ? 'dark' : 'mut'}>{roleName[u.role] ?? u.role}</Chip>{u.erased ? <> <Chip tone="bad">{t('Apagada')}</Chip></> : u.disabled && <> <Chip tone="bad">{t('Desativada')}</Chip></>}</td>
                                    <td data-l={t('Empresa')}>{u.company ?? <span className="text-muted">—</span>}</td>
                                    <td className="num" data-l={t('Cursos')}>{u.courses}</td>
                                    <td className="text-muted" data-l={t('Última atividade')}>{u.last ?? t('nunca entrou')}</td>
                                    <td className="num c-acts" style={{ whiteSpace: 'nowrap' }}>
                                        {u.erased ? (
                                            <span className="text-muted">{t('Apagada pela pessoa')}</span>
                                        ) : u.disabled ? (
                                            <Button variant="soft" size="sm" aria-label={t('Reativar a conta de :name', { name: u.name })} onClick={() => router.post(`/administracao/pessoas/${u.id}/reativar`, {}, { preserveScroll: true })}>{t('Reativar')}</Button>
                                        ) : (
                                            <>
                                                <Button variant="soft" size="sm" aria-label={t('Editar a conta de :name', { name: u.name })} onClick={() => setEditing(u)}>{t('Editar')}</Button>
                                                {!u.me && <button type="button" className="bo-quiet" aria-label={t('Desativar a conta de :name', { name: u.name })} onClick={() => deactivate(u)}>{t('Desativar')}</button>}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}</tbody>
                        </table>
                    ) : <p className="bo-empty px-3">{t('Ninguém com estes filtros.')}</p>}
                </div>
            </Box>
            {users.last_page > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                    {users.links.filter((l) => l.url && !isNaN(Number(l.label))).map((l) => (
                        <Link key={l.label} href={l.url} preserveScroll className={`ui-btn ui-btn-sm ${l.active ? '' : 'ui-btn-soft'}`}>{l.label}</Link>
                    ))}
                </div>
            )}
            {confirmDialog}
            {editing && <PersonDrawer user={editing === 'new' ? null : editing} roles={roles} onClose={() => setEditing(null)} />}
        </>
    );
}

function PersonDrawer({ user, roles, onClose }) {
    const isNew = !user;
    const form = useForm({ name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'aluno' });
    const submit = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (isNew) form.post('/administracao/pessoas', opts);
        else form.put(`/administracao/pessoas/${user.ulid}`, opts);
    };

    return (
        <Drawer title={isNew ? t('Adicionar pessoa') : user.name} sub={isNew ? t('Pessoas') : user.email} onClose={onClose} width="w-[min(520px,100%)]"
            footer={<><span className="flex-1" /><Button variant="soft" onClick={onClose}>{t('Cancelar')}</Button><Button variant="accent" type="submit" form="person-form" disabled={form.processing}>{isNew ? t('Adicionar e enviar convite') : t('Guardar')}</Button></>}>
            <form id="person-form" onSubmit={submit} className="flex flex-col gap-4">
                <Field id="p-name" label={t('Nome')} error={form.errors.name}>
                    <input id="p-name" className={inputCls} value={form.data.name} maxLength={150} placeholder={t('Nome e apelido')} onChange={(e) => form.setData('name', e.target.value)} />
                </Field>
                <Field id="p-email" label={t('Email')} error={form.errors.email} hint={isNew ? t('Recebe um email para definir a palavra-passe.') : undefined}>
                    <input id="p-email" type="email" className={inputCls} value={form.data.email} maxLength={150} placeholder={t('nome@oficina.pt')} onChange={(e) => form.setData('email', e.target.value)} />
                </Field>
                <fieldset>
                    <legend className="ui-label mb-1.5">{t('Perfil')}</legend>
                    <div className="bo-roles">
                        {roles.map((r) => (
                            <label key={r.key}>
                                <input type="radio" name="role" value={r.key} checked={form.data.role === r.key} onChange={() => form.setData('role', r.key)} disabled={user?.me} />
                                <span><b>{r.name}</b><small>{r.about}</small></span>
                            </label>
                        ))}
                    </div>
                    {form.errors.role && <p className="ui-err mt-1.5">{form.errors.role}</p>}
                    <p className="ui-hint mt-1.5">{user?.me ? t('Não podes mudar o teu próprio perfil.') : t('O que cada perfil pode fazer define-se em Permissões.')}</p>
                </fieldset>
            </form>
        </Drawer>
    );
}

/* ---------- Permissões ---------- */
function Permissions({ data }) {
    const { roles, permissions, granted, counts } = data;
    // As mudanças juntam-se aqui e só valem com "Guardar alterações" (D5, lote 9)
    const [mine, setMine] = useState(granted);
    useEffect(() => setMine(granted), [granted]);
    const [busy, setBusy] = useState(false);
    const [confirm, confirmDialog] = useConfirm();
    const had = (role, key) => (granted[role] ?? []).includes(key);
    const has = (role, key) => (mine[role] ?? []).includes(key);
    const toggle = (role, key) => setMine((m) => {
        const now = m[role] ?? [];
        return { ...m, [role]: now.includes(key) ? now.filter((k) => k !== key) : [...now, key] };
    });

    const changes = roles.filter((r) => r.key !== 'admin')
        .flatMap((r) => permissions.filter((p) => had(r.key, p.key) !== has(r.key, p.key)).map((p) => ({ role: r, permission: p, on: has(r.key, p.key) })));
    const changed = [...new Set(changes.map((c) => c.role.key))];
    const affected = changed.reduce((n, key) => n + (counts[key] ?? 0), 0);
    const peopleText = (n) => plural(n, t('Afeta 1 pessoa'), t('Afeta :n pessoas', { n }));

    const save = async () => {
        const ok = await confirm({
            title: plural(changes.length, t('Guardar esta mudança?'), t('Guardar estas :n mudanças?', { n: changes.length })),
            list: changes.map((c) => ({
                key: `${c.role.key}-${c.permission.key}`,
                title: c.on ? t(':role ganha «:permission»', { role: c.role.name, permission: c.permission.label }) : t(':role perde «:permission»', { role: c.role.name, permission: c.permission.label }),
                note: peopleText(counts[c.role.key] ?? 0),
            })),
            body: t('Vale logo para estas pessoas e fica no Registo de atividade.'),
            action: t('Guardar'),
        });
        if (!ok) return;
        router.put('/administracao/permissoes', { changes: Object.fromEntries(changed.map((key) => [key, mine[key] ?? []])) }, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
        });
    };

    // Avisar antes de sair com mudanças por guardar
    const pending = changes.length > 0;
    const leaving = useRef(false);
    useEffect(() => {
        if (!pending) return undefined;
        const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        const off = router.on('before', (e) => {
            const { visit } = e.detail;
            if (visit.method !== 'get' || leaving.current) return;
            e.preventDefault();
            confirm({ title: t('Sair sem guardar?'), body: t('As mudanças nas permissões ainda não foram guardadas e perdem-se.'), action: t('Sair sem guardar'), danger: true }).then((yes) => {
                if (!yes) return;
                leaving.current = true;
                router.visit(visit.url);
            });
        });
        return () => { window.removeEventListener('beforeunload', warn); off(); };
    }, [pending, confirm]);

    return (
        <>
            <Head2 title={t('Permissões')} sub={t('O que cada perfil pode fazer na plataforma. As mudanças só valem depois de guardares.')} />
            <Box title={t('Perfis e permissões')} pad={false}>
                <div className="overflow-x-auto px-3 py-1">
                    <table className="bo-table bo-cards bo-matrix">
                        <thead><tr><th>{t('O que pode fazer')}</th>{roles.map((r) => <th key={r.key}>{r.name}</th>)}</tr></thead>
                        <tbody>{permissions.map((p) => (
                            <tr key={p.key}>
                                <td className="c-main">{p.label}</td>
                                {roles.map((r) => {
                                    const on = has(r.key, p.key);
                                    return (
                                        <td key={r.key} data-l={r.name}>
                                            <button type="button" className={`bo-tick ${r.key !== 'admin' && on !== had(r.key, p.key) ? 'is-new' : ''}`} aria-pressed={on} disabled={r.key === 'admin' || busy}
                                                aria-label={`${r.name}: ${p.label}`} onClick={() => toggle(r.key, p.key)}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 12h10'} /></svg>
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </Box>
            <p className="bo-note">{t('Círculo cheio com visto: pode. Só o contorno com um traço: não pode. O admin tem sempre todas as permissões. Ver o catálogo, comprar e fazer cursos está sempre ao alcance de todos.')}</p>
            {pending && (
                <div className="bo-save">
                    <p aria-live="polite"><b>{plural(changes.length, t('1 mudança por guardar'), t(':n mudanças por guardar', { n: changes.length }))}</b><small>{peopleText(affected)}</small></p>
                    <Button variant="soft" disabled={busy} onClick={() => setMine(granted)}>{t('Desfazer')}</Button>
                    <Button variant="accent" disabled={busy} onClick={save}>{busy ? t('A guardar…') : t('Guardar alterações')}</Button>
                </div>
            )}
            {confirmDialog}
        </>
    );
}
