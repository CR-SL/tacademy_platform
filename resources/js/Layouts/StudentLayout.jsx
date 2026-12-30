import { Link, usePage } from '@inertiajs/react';
import Logo from '@/Components/Logo';
import Dropdown from '@/Components/Dropdown';
import { useEffect, useRef, useState } from 'react';
import useTheme from '@/hooks/useTheme';
import { useFocusTrap } from '@/Components/ui';
import {
    IconX, IconAdmin, IconBook, IconCatalog, IconCert, IconCreate, IconDoc, IconHome, IconInbox, IconMoon, IconMore, IconStar, IconSun, IconTeam, IconTest, IconUser,
} from '@/Components/Panels/icons';

import { t } from '@/i18n';
import LanguageToggle from '@/Components/LanguageToggle';
import TopSearch from '@/Components/TopSearch';

// Navegação da plataforma (a aparência decidida a 2026-11-04): logótipo e opções à esquerda.
const baseNav = () => [
    { key: 'home', label: t('Início'), href: '/dashboard', Icon: IconHome, count: 'home', countLabel: [t('mensagem por ler'), t('mensagens por ler')] },
    catalogItem(),
    { key: 'mine', label: t('Os meus cursos'), short: t('Cursos'), href: '/plataforma/meus-cursos', Icon: IconBook, count: 'mine', countLabel: [t('curso atribuído por começar'), t('cursos atribuídos por começar')] },
    { key: 'docs', label: t('Documentos'), href: '/plataforma/documentos', Icon: IconDoc },
    { key: 'tests', label: t('Avaliações'), href: '/plataforma/avaliacoes', Icon: IconTest },
    { key: 'certs', label: t('Certificados'), href: '/plataforma/certificados', Icon: IconCert },
];
const catalogItem = () => ({ key: 'catalog', label: t('Catálogo'), href: '/plataforma/cursos', Icon: IconCatalog, exact: true });
// Quem ainda não tem conta: só o catálogo e os contactos (comprar pede sessão)
const guestNav = () => [
    catalogItem(),
    { key: 'contacts', label: t('Contactos'), href: '/plataforma/contactos', Icon: IconInbox, exact: true },
];
const requestsItem = () => ({ key: 'requests', label: t('Pedidos'), href: '/gestao/pedidos', Icon: IconInbox, badge: true });
const opinionsItem = () => ({ key: 'opinions', label: t('Opiniões'), href: '/gestao/opinioes', Icon: IconStar, count: 'opinions', countLabel: [t('opinião por rever'), t('opiniões por rever')] });
const teamsItem = () => ({ key: 'teams', label: t('Equipas'), href: '/gestao/equipas', Icon: IconTeam });

// Função: traduz quando a navegação é montada (ao nível do ficheiro ficava sempre em português)
const builderCount = () => [t('presença na aula presencial por confirmar'), t('presenças na aula presencial por confirmar')];

// Formador, gestor de cursos e admin: só o seu trabalho, sem a parte do aluno (opção D, 2026-11-09)
function workNav(can = {}) {
    const items = [];
    if (can.estatisticas || can.pessoas || can['cursos.avatar.gerir']) items.push({ key: 'admin', label: t('Administração'), short: t('Admin'), href: '/administracao', Icon: IconAdmin });
    if (can['cursos.criar'] && !can['cursos.todos']) {
        items.push(
            { key: 'builder', label: t('Os meus cursos'), short: t('Cursos'), href: '/formador/cursos', Icon: IconBook, count: 'builder', countLabel: builderCount() },
            { key: 'f-tests', label: t('Avaliações'), href: '/formador/avaliacoes', Icon: IconTest, count: 'ftests', countLabel: [t('aluno ainda não passou'), t('alunos ainda não passaram')] },
        );
    }
    if (can.pedidos) items.push(requestsItem());
    if (can.equipas) items.push(teamsItem());
    if (can.opinioes) items.push(opinionsItem());
    if (can['cursos.todos']) items.push({ key: 'builder', label: t('Gerir cursos'), short: t('Cursos'), href: '/formador/cursos', Icon: IconCreate, count: 'builder', countLabel: builderCount() });
    // Início (o mesmo de todos, com as caixas das suas permissões) e, ao lado, o Catálogo
    if (items.length) items.unshift({ key: 'home', label: t('Início'), href: '/dashboard', exact: true, Icon: IconHome, count: 'home', countLabel: [t('mensagem por ler'), t('mensagens por ler')] }, catalogItem());
    return items;
}

// Cada pessoa vê as opções das permissões do seu perfil (Administração › Permissões)
function navFor(can = {}, role, worksOnly = false, guest = false) {
    if (guest) return guestNav();
    // Sem nenhuma opção de trabalho (permissões retiradas), volta à barra do aluno
    const work = worksOnly ? workNav(can) : [];
    if (work.length) return work;
    const items = [...baseNav()];
    // Equipa do team leader (a da sua empresa); quem gere todas as equipas usa a da gestão
    if (can.equipa && !can.equipas) items.push({ key: 'team', label: t('Equipas'), href: '/equipa', Icon: IconTeam, count: 'team', countLabel: [t('pessoa precisa de atenção'), t('pessoas precisam de atenção')] });
    if (can.pedidos) items.push(requestsItem());
    if (can.equipas) items.push(teamsItem());
    if (can.opinioes) items.push(opinionsItem());
    if (can['cursos.todos']) items.push({ key: 'builder', label: t('Gerir cursos'), short: t('Gerir'), href: '/formador/cursos', Icon: IconCreate, tag: role === 'admin' ? t('Admin') : undefined, count: 'builder', countLabel: builderCount() });
    else if (can['cursos.criar']) items.push({ key: 'builder', label: t('Criar cursos'), short: t('Criar'), href: '/formador/cursos', Icon: IconCreate, tag: t('Formador'), count: 'builder', countLabel: builderCount() });
    if (can.estatisticas || can.pessoas || can['cursos.avatar.gerir']) items.push({ key: 'admin', label: t('Administração'), short: t('Admin'), href: '/administracao', Icon: IconAdmin });
    return items;
}

// Número amarelo na navegação, com o significado escondido para leitores de ecrã ("3 mensagens por ler")
function Count({ n, label }) {
    if (!n) return null;
    return (
        <span className="pn-count">
            {n > 99 ? '99+' : n}
            {label && <span className="pn-sr"> {n === 1 ? label[0] : label[1]}</span>}
        </span>
    );
}

// Sino do Gestor de Cursos/admin: pedidos novos
function Bell({ inbox }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
    }, [open]);

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                aria-label={t('Notificações:v1', { v1: inbox.count ? t(': :count pedidos novos', { count: inbox.count }) : '' })}
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
                className="pn-icon relative"
            >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
                </svg>
                {inbox.count > 0 && <span className="pn-count absolute -right-1 -top-1" style={{ margin: 0 }}>{inbox.count > 99 ? '99+' : inbox.count}</span>}
            </button>
            {open && (
                <div className="absolute right-0 top-12 z-40 w-[320px] max-w-[calc(100vw-32px)] bg-surface shadow-[0_14px_40px_rgba(0,0,0,.18)]">
                    <p className="border-b border-line px-4 py-3 text-sm font-bold">{t('Pedidos novos')}</p>
                    {inbox.items.length ? inbox.items.map((r) => (
                        <Link key={r.id} href={`/gestao/pedidos?pedido=${r.id}`} onClick={() => setOpen(false)} className="block border-b border-line px-4 py-3 text-sm hover:bg-page">
                            <b>#{r.id}</b> · {r.kind}
                            <small className="block text-xs text-muted">{r.who} · {r.ago}</small>
                        </Link>
                    )) : <p className="px-4 py-6 text-center text-sm text-muted">{t('Sem pedidos novos.')}</p>}
                    <Link href="/gestao/pedidos" onClick={() => setOpen(false)} className="block px-4 py-3 text-center text-[13px] font-semibold underline underline-offset-4">
                        {t('Ver todos os pedidos')}
                    </Link>
                </div>
            )}
        </div>
    );
}

export function initials(name = '') {
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase();
}

// Opções da navegação e qual está ativa (a barra de cima e a de baixo usam as mesmas).
// activeKey: para páginas que não têm "access" (ex.: a aula diz que é "Os meus cursos")
function usePlatformNav(activeKey) {
    const { auth, access, can } = usePage().props;
    const currentUrl = usePage().url;
    const guest = !auth?.user;
    const navItems = navFor(can, auth?.role, auth?.worksOnly, guest);

    const isActive = ({ href, exact }) => {
        const path = currentUrl.split('?')[0];
        return path === href || (!exact && path.startsWith(`${href}/`));
    };
    // Páginas de um curso: contam como "Os meus cursos" para quem está inscrito e como "Catálogo" para os outros
    const inCourse = currentUrl.startsWith('/plataforma/cursos/');
    const enrolled = access?.mode === 'enrolled';
    const active = (item) => (activeKey ? item.key === activeKey : isActive(item)
        || (inCourse && item.key === (enrolled ? 'mine' : 'catalog')));

    // No telemóvel cabem 5 opções em baixo; com mais, ficam 4 e as outras passam para "Mais" (rest)
    const rank = (i) => (PRIMARY.includes(i.key) ? PRIMARY.indexOf(i.key) : PRIMARY.length);
    const main = navItems.length > 5 ? [...navItems].sort((a, b) => rank(a) - rank(b)).slice(0, 4) : navItems;
    const rest = navItems.filter((i) => !main.includes(i));

    return { navItems, active, guest, rest };
}

// Atalho do teclado: escondido até receber o foco (1.º Tab), salta a navegação e leva ao conteúdo (lote 10, 2026-12-29)
function SkipLink() {
    const skip = (e) => {
        e.preventDefault();
        // Na Administração salta também o menu lateral
        const target = document.querySelector('.bo-main') ?? document.querySelector('main');
        if (!target) return;
        target.tabIndex = -1;
        target.focus();
    };
    return <a href="#conteudo" className="pn-skip" onClick={skip}>{t('Saltar para o conteúdo')}</a>;
}

// Barra de cima da plataforma (também na página da aula, 2026-11-16)
export function PlatformNav({ navTools, activeKey, className = '' }) {
    const { auth, staffInbox, navCounts } = usePage().props;
    const { navItems, active, guest } = usePlatformNav(activeKey);
    const user = auth?.user ?? {};
    const { theme, toggle } = useTheme();
    const dark = theme === 'dark';

    return (
            <header className={`pn-nav ${className}`}>
                <SkipLink />
                <Link href={auth?.home ?? '/dashboard'} className="pn-logo" aria-label={t('t.academy, início')}>
                    <Logo variant="stacked" className="pn-logo-full" label={false} />
                    {/* No telemóvel só o símbolo da escada (marca t.academy, opção A, 2026-11-29) */}
                    <Logo variant="mark" className="pn-logo-mark" label={false} />
                </Link>
                <nav className="pn-nav-links" aria-label={t('Principal')}>
                    {navItems.map((item) => (
                        <Link key={item.key} href={item.href} className={active(item) ? 'pn-on' : undefined} aria-current={active(item) ? 'page' : undefined}>
                            {item.label}
                            {item.badge && <Count n={staffInbox?.count} label={[t('pedido novo'), t('pedidos novos')]} />}
                            {item.count && <Count n={navCounts?.[item.count]} label={item.countLabel} />}
                            {item.tag && <span className="pn-tag">{item.tag}</span>}
                        </Link>
                    ))}
                </nav>
                <div className="pn-nav-end">
                    <TopSearch />
                    {navTools}
                    {staffInbox && <Bell inbox={staffInbox} />}
                    {/* Língua: no menu da conta e nas Definições; quem não tem conta muda-a aqui */}
                    {guest && <LanguageToggle />}
                    <button type="button" className="pn-icon" onClick={toggle} aria-label={dark ? t('Mudar para tema claro') : t('Mudar para tema escuro')} title={dark ? t('Tema claro') : t('Tema escuro')}>
                        {dark ? <IconSun /> : <IconMoon />}
                    </button>
                    {/* Sem sessão, "Entrar" no lugar do menu da conta (2026-12-28) */}
                    {guest && <Link href="/login" className="ui-btn ui-btn-sm pn-enter">{t('Entrar')}</Link>}
                    {!guest && (
                        <Dropdown>
                            <Dropdown.Trigger>
                                <button type="button" aria-label={t('Menu da conta')} className="pn-account"><IconUser /></button>
                            </Dropdown.Trigger>
                            <Dropdown.Content>
                                <div className="border-b border-line px-4 py-3">
                                    <p className="truncate text-sm font-bold text-ink">{user.name ?? t('Aluno')}</p>
                                    <p className="truncate text-xs text-muted">{user.email}</p>
                                </div>
                                <Dropdown.Link href="/definicoes">{t('Definições')}</Dropdown.Link>
                                <Dropdown.Link href="/plataforma/manual">{t('Manual da plataforma')}</Dropdown.Link>
                                <Dropdown.Link href="/plataforma/contactos">{t('Contactos')}</Dropdown.Link>
                                <div className="pn-lang-row"><span aria-hidden="true">{t('Língua')}</span><LanguageToggle /></div>
                                <Dropdown.Link href="/logout" method="post" as="button">{t('Terminar sessão')}</Dropdown.Link>
                            </Dropdown.Content>
                        </Dropdown>
                    )}
                </div>
            </header>
    );
}

// Barra de baixo (janelas estreitas): a mesma navegação da barra de cima. No telemóvel cabem 5 opções; com mais,
// ficam as 4 que mais importam a cada perfil e "Mais" abre as outras (2026-12-28). No tablet aparecem todas.
const PRIMARY = ['home', 'admin', 'requests', 'teams', 'team', 'builder', 'mine', 'catalog', 'tests', 'f-tests', 'opinions', 'docs', 'certs'];

function BottomNav() {
    const { staffInbox, navCounts } = usePage().props;
    const { navItems, active, rest } = usePlatformNav();
    const [open, setOpen] = useState(false);
    const waiting = (i) => (i.badge ? staffInbox?.count : i.count ? navCounts?.[i.count] : 0) || 0;
    const count = (i) => <Count n={waiting(i)} label={i.badge ? [t('pedido novo'), t('pedidos novos')] : i.countLabel} />;

    return (
        <>
            {open && <MoreSheet items={rest} active={active} count={count} onClose={() => setOpen(false)} />}
            <nav className="pn-tabbar" aria-label={t('Principal')}>
                {navItems.map((item) => {
                    const { key, label, short, href, Icon } = item;
                    return (
                        // Sem aria-label: o nome do link é o texto, e assim inclui o contador escondido ("3 mensagens por ler")
                        <Link key={key} href={href} className={`${active(item) ? 'pn-on' : ''} ${rest.includes(item) ? 'pn-extra' : ''}`} aria-current={active(item) ? 'page' : undefined}>
                            <Icon />
                            {short && short !== label
                                ? <><span aria-hidden="true">{short}</span><span className="sr-only">{label}</span></>
                                : label}
                            {count(item)}
                        </Link>
                    );
                })}
                {rest.length > 0 && (
                    <button type="button" className={`pn-more ${rest.some(active) ? 'pn-on' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
                        <IconMore />
                        {t('Mais')}
                        <Count n={rest.reduce((a, i) => a + waiting(i), 0)} label={[t('aviso'), t('avisos')]} />
                    </button>
                )}
            </nav>
        </>
    );
}

function MoreSheet({ items, active, count, onClose }) {
    const panel = useRef(null);
    useFocusTrap(panel, { onEscape: onClose, first: 'nav', lockScroll: true });
    // Ao rodar para uma janela larga, onde aparecem todas, fecha
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 760px)');
        const change = () => !mq.matches && onClose();
        mq.addEventListener('change', change);
        return () => mq.removeEventListener('change', change);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <>
            <div className="pn-veil" onClick={onClose} aria-hidden="true" />
            <div ref={panel} className="pn-sheet" role="dialog" aria-modal="true" aria-label={t('Mais opções')} tabIndex={-1}>
                <div className="pn-sheet-h"><b>{t('Mais')}</b><button type="button" onClick={onClose} aria-label={t('Fechar')}><IconX /></button></div>
                <nav aria-label={t('Mais opções')}>
                    {items.map((i) => (
                        <Link key={i.key} href={i.href} onClick={onClose} className={active(i) ? 'pn-on' : undefined} aria-current={active(i) ? 'page' : undefined}>
                            <i.Icon />{i.label}{count(i)}
                        </Link>
                    ))}
                </nav>
            </div>
        </>
    );
}

// title: nome de uma página do menu. O menu já o mostra, por isso só os leitores de ecrã o leem; no telemóvel aparece,
// pequeno, nas páginas que estão em "Mais" (lote 10). As páginas fora do menu têm o seu próprio título (.pn-title).
export default function StudentLayout({ children, navTools, title }) {
    const { active, rest } = usePlatformNav();
    return (
        <div className="min-h-screen bg-page text-ink">
            <PlatformNav navTools={navTools} />

            <main id="conteudo" className="pn-main">
                {title && <h1 className={`pn-sr ${rest.some(active) ? 'pn-title-more' : ''}`}>{title}</h1>}
                {children}
            </main>

            <BottomNav />
        </div>
    );
}
