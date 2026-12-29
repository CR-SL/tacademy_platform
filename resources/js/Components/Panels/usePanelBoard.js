import axios from 'axios';
import { usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { t } from '@/i18n';

// Motor dos painéis: grelha de 24 colunas, sem sobreposições. Arrastar troca de lugar,
// redimensionar só muda a caixa que se puxa, e a disposição fica guardada por utilizador.
export const COLS = 24;
const ROW = 36;
const GAP = 12;
const MIN_W = 5;
const MIN_H = 4;
// Uma caixa pode ter um mínimo seu (minW, minH), como a do avatar: o botão "Falar com" fica sempre à vista
const minW = (def) => Math.max(MIN_W, def?.minW ?? 0);
const minH = (def) => Math.max(MIN_H, def?.minH ?? 0);
const COL_H = 2;
const EASE = 'cubic-bezier(.16, 1, .3, 1)';
const CURSOR = { e: 'ew-resize', w: 'ew-resize', s: 'ns-resize', se: 'nwse-resize', sw: 'nesw-resize' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const copy = (o) => JSON.parse(JSON.stringify(o));
const hit = (a, ah, b, bh) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + bh && b.y < a.y + ah;
const effH = (l, id, it) => (l.collapsed.includes(id) ? COL_H : it.h);
const shown = (l, items) => Object.keys(items).filter((id) => !l.hidden.includes(id));

function settle(l, id, it, placed) {
    const h = effH(l, id, it);
    while (placed.some((p) => hit(it, h, p.it, p.h))) it.y += 1; // empurra para baixo o que estiver no caminho
    while (it.y > 0 && !placed.some((p) => hit({ ...it, y: it.y - 1 }, h, p.it, p.h))) it.y -= 1; // e sobe até encostar
    placed.push({ it, h });
}

function compact(l, items, firstId) {
    const ids = shown(l, items);
    ids.sort((a, b) => items[a].y - items[b].y || (a === firstId ? -1 : b === firstId ? 1 : items[a].x - items[b].x));
    const placed = [];
    ids.forEach((id) => settle(l, id, items[id], placed));
    return items;
}

function arrange(l, base, id, next, origin) {
    const items = copy(base);
    Object.assign(items[id], next);
    const me = items[id];
    const h = effH(l, id, me);
    if (origin) {
        // Largar em cima de uma única caixa troca as duas, se ela couber no lugar deixado livre
        const ids = shown(l, items);
        const over = ids.filter((o) => o !== id && hit(me, h, items[o], effH(l, o, items[o])));
        const other = over.length === 1 ? items[over[0]] : null;
        const beside = other && other.y === origin.y && (other.x + other.w === origin.x || origin.x + me.w === other.x);
        if (beside) {
            if (other.x < origin.x) {
                me.x = other.x;
                other.x = me.x + me.w;
            } else {
                other.x = origin.x;
                me.x = other.x + other.w;
            }
            me.y = origin.y;
        } else if (other) {
            const oh = effH(l, over[0], other);
            const tryAt = { ...other, x: clamp(origin.x, 0, COLS - other.w), y: origin.y };
            const free = !hit(tryAt, oh, me, h)
                && !ids.some((k) => k !== id && k !== over[0] && hit(tryAt, oh, items[k], effH(l, k, items[k])));
            if (free) {
                other.x = tryAt.x;
                other.y = tryAt.y;
            }
        }
    }
    return compact(l, items, id);
}

// Só a caixa que se redimensiona muda (2026-11-11): as outras não se mexem. A caixa cresce até
// encostar à do lado ou à de baixo e para aí; encolher deixa o espaço livre.
function resizeTo(l, base, id, next) {
    const items = copy(base);
    const others = shown(l, base).filter((k) => k !== id);
    const blocked = (c) => others.some((k) => hit(c, effH(l, id, c), base[k], effH(l, k, base[k])));
    let c = { ...base[id] };
    const tx = next.x ?? c.x;
    const tw = next.w ?? c.w;
    // Largura (pelo lado direito ou pelo esquerdo), uma coluna de cada vez
    while (c.x !== tx || c.w !== tw) {
        const n = { ...c };
        if (tx < c.x) { n.x -= 1; n.w += 1; } else if (tx > c.x) { n.x += 1; n.w -= 1; } else n.w += Math.sign(tw - c.w);
        if (n.w > c.w && blocked(n)) break;
        c = n;
    }
    // Altura, uma linha de cada vez
    const th = next.h ?? c.h;
    while (c.h !== th) {
        const n = { ...c, h: c.h + Math.sign(th - c.h) };
        if (n.h > c.h && blocked(n)) break;
        c = n;
    }
    items[id] = c;
    return items;
}

// Fechar uma caixa não deixa um buraco (lote 8): as caixas encostadas à esquerda (ou, se não der, à direita)
// alargam até ocupar o lugar. A do avatar nunca muda: tem o mesmo tamanho em todas as páginas.
function fill(l, items, gone, gh, defs) {
    const ids = shown(l, items);
    const height = (k) => effH(l, k, items[k]);
    const grown = ['left', 'right'].map((side) => {
        const beside = ids.filter((k) => {
            const o = items[k];
            return (side === 'left' ? o.x + o.w === gone.x : o.x === gone.x + gone.w) && o.y < gone.y + gh && gone.y < o.y + height(k);
        });
        const next = Object.fromEntries(beside.map((k) => [k, { ...items[k], x: side === 'left' ? items[k].x : gone.x, w: items[k].w + gone.w }]));
        const blocked = beside.some((k) => defs[k].avatar || ids.some((j) => j !== k && hit(next[k], height(k), next[j] ?? items[j], height(j))));
        const covers = beside.reduce((n, k) => n + Math.min(gone.y + gh, items[k].y + height(k)) - Math.max(gone.y, items[k].y), 0);
        return blocked ? null : { next, covers };
    }).filter((g) => g?.covers).sort((a, b) => b.covers - a.covers)[0];
    return compact(l, { ...items, ...grown?.next });
}

// O primeiro lugar livre onde a caixa cabe, de cima para baixo e da esquerda para a direita
function firstFree(l, items, id) {
    const others = shown(l, items).filter((k) => k !== id);
    const h = effH(l, id, items[id]);
    for (let y = 0; ; y += 1) {
        for (let x = 0; x + items[id].w <= COLS; x += 1) {
            const at = { ...items[id], x, y };
            if (!others.some((k) => hit(at, h, items[k], effH(l, k, items[k])))) return at;
        }
    }
}

function sizeMessage(l, id, title) {
    const it = l.items[id];
    return l.collapsed.includes(id) ? t(':title: :w colunas.', { title, w: it.w }) : t(':title: :w colunas por :h linhas.', { title, w: it.w, h: it.h });
}

function defaults(defs) {
    const ids = Object.keys(defs);
    const items = Object.fromEntries(ids.map((id) => {
        const { x, y, w, h } = defs[id];
        return [id, { x, y, w, h }];
    }));
    // No telemóvel, retomar a aula vem primeiro
    const order = ids.includes('continuar') ? ['continuar', ...ids.filter((id) => id !== 'continuar')] : ids;
    // Caixas com hidden: true começam fechadas (abrem-se em Painéis visíveis)
    const hidden = ids.filter((id) => defs[id].hidden);
    return { items, collapsed: [], hidden, phoneHidden: hidden, order };
}

// Junta o que está guardado aos painéis desta página: um painel novo entra no lugar inicial
function restore(defs, saved) {
    const base = defaults(defs);
    if (!saved || !saved.items) return base;
    const ids = Object.keys(defs);
    const items = {};
    ids.forEach((id) => {
        const s = saved.items[id];
        const ok = s && ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(s[k]));
        if (!ok) {
            items[id] = base.items[id];
            return;
        }
        const w = clamp(s.w, minW(defs[id]), COLS);
        items[id] = { x: clamp(s.x, 0, COLS - w), y: Math.max(0, s.y), w, h: Math.max(s.h, minH(defs[id])) };
    });
    const known = (list) => (Array.isArray(list) ? list.filter((id) => ids.includes(id)) : []);
    const order = known(saved.order);
    // Uma caixa nova (que ainda não estava guardada) segue o seu valor inicial; com fresh, começa fechada
    // para não desarrumar a disposição de quem já a fez (abre-se em Painéis visíveis)
    const closed = (list) => [...known(list), ...ids.filter((id) => !saved.items[id] && (defs[id].hidden || defs[id].fresh))];
    const layout = {
        items,
        collapsed: known(saved.collapsed),
        hidden: closed(saved.hidden),
        // Telemóvel (uma só coluna): as caixas fechadas e a ordem são à parte das do computador.
        // Quem tinha uma disposição de antes do lote 8 começa com as mesmas caixas nos dois.
        phoneHidden: closed(saved.phoneHidden ?? saved.hidden),
        order: [...order, ...base.order.filter((id) => !order.includes(id))],
    };
    layout.items = compact(layout, copy(items));
    return layout;
}

// A caixa do avatar tem um só tamanho em todas as páginas (2026-11-28). Aqui põe-se esse tamanho na caixa desta
// página, com o lado direito no mesmo sítio; se ficar mais larga, a caixa do lado esquerdo encolhe o que for preciso.
const avatarId = (defs) => Object.keys(defs).find((id) => defs[id].avatar);
function withAvatar(l, defs, size) {
    const id = avatarId(defs);
    if (!id || !l.items[id]) return l;
    const def = defs[id];
    const items = copy(l.items);
    const it = items[id];
    const w = clamp(size?.w ?? def.w, minW(def), COLS);
    const h = Math.max(size?.h ?? def.h, minH(def));
    const old = { ...it };
    const x = clamp(it.x + it.w - w, 0, COLS - w);
    Object.assign(it, { x, w, h });
    const others = shown(l, items).filter((k) => k !== id);
    others.forEach((k) => {
        const o = items[k];
        const oh = effH(l, k, o);
        // Mais larga: a caixa da esquerda encolhe
        if (o.x < x && o.x + o.w > x && hit(it, h, o, oh) && x - o.x >= minW(defs[k])) o.w = x - o.x;
        // Mais estreita: a caixa que estava encostada à esquerda cresce até ela, para não ficar um buraco
        const grown = { ...o, w: x - o.x };
        if (x > old.x && o.x + o.w === old.x && o.y < old.y + old.h && old.y < o.y + oh
            && !others.some((j) => j !== k && hit(grown, oh, items[j], effH(l, j, items[j])))) o.w = grown.w;
    });
    return { ...l, items: compact(l, items) };
}

// Disposição pronta: só as caixas de spots ficam abertas, nesses lugares
function preset(defs, spots, size) {
    const base = defaults(defs);
    const ids = Object.keys(defs);
    const hidden = ids.filter((id) => !spots[id]);
    const items = Object.fromEntries(ids.map((id) => {
        const [x, y, w, h] = spots[id] ?? [];
        return [id, spots[id] ? { x, y, w, h } : base.items[id]];
    }));
    const l = { ...base, items, hidden, phoneHidden: hidden };
    return withAvatar({ ...l, items: compact(l, items) }, defs, size);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// O que se vê: no computador os lugares, no telemóvel a ordem
const visibleSpots = (l) => shown(l, l.items).sort().map((id) => {
    const { x, y, w, h } = l.items[id];
    return [id, x, y, w, h, l.collapsed.includes(id)];
});
const phoneList = (l) => l.order.filter((id) => !l.phoneHidden.includes(id));

export default function usePanelBoard({ view, panels, saved, presets }) {
    const { avatarBox } = usePage().props;
    const shared = useRef(avatarBox ?? null);
    const titles = useRef({});
    titles.current = Object.fromEntries(Object.entries(panels).map(([id, p]) => [id, p.title]));
    const defs = useRef(panels);
    defs.current = panels;

    const [stored, setLayoutState] = useState(() => withAvatar(restore(panels, saved), panels, avatarBox));
    const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1080px)').matches);
    const [gesture, setGesture] = useState({ lifted: null, resizing: null });
    const [message, setMessage] = useState('');
    const [toast, setToast] = useState(null);
    const boardRef = useRef(null);
    // Numa só coluna valem as caixas fechadas do telemóvel, e nada fica minimizado
    const layout = useMemo(() => (narrow ? { ...stored, hidden: stored.phoneHidden, collapsed: [] } : stored), [stored, narrow]);
    const L = useRef(stored);
    const D = useRef(null);
    const R = useRef(null);
    const swallow = useRef(false);
    const saveTimer = useRef(null);
    const toastTimer = useRef(null);
    const narrowRef = useRef(narrow);
    narrowRef.current = narrow;

    const setLayout = useCallback((next) => {
        L.current = next;
        setLayoutState(next);
    }, []);
    const setItems = useCallback((items) => setLayout({ ...L.current, items }), [setLayout]);

    // O tamanho da caixa do avatar, se mudou: vai à parte e passa a valer em todas as páginas
    const avatarChange = useCallback(() => {
        const id = avatarId(defs.current);
        const it = id && L.current.items[id];
        if (!it) return null;
        const now = shared.current ?? defs.current[id];
        if (it.w === now.w && it.h === now.h) return null;
        shared.current = { w: it.w, h: it.h };
        return shared.current;
    }, []);

    const pending = useRef(false);
    const persist = useCallback(() => {
        clearTimeout(saveTimer.current);
        pending.current = true;
        saveTimer.current = setTimeout(() => {
            pending.current = false;
            axios.put(`/plataforma/paineis/${view}`, L.current).catch(() => {
                // Sem ligação: a disposição fica nesta visita e volta a ser enviada na próxima alteração
            });
            const box = avatarChange();
            if (box) axios.put('/plataforma/paineis/avatar', box).catch(() => { shared.current = null; });
        }, 400);
    }, [view, avatarChange]);

    // Sair da página (ou fechar o separador) antes dos 400 ms: a mudança é enviada já, e chega mesmo com a página
    // a fechar (keepalive). Antes perdia-se: mover uma caixa e carregar logo em "Continuar a aula".
    const flushSave = useCallback(() => {
        if (!pending.current) return;
        pending.current = false;
        clearTimeout(saveTimer.current);
        const xsrf = decodeURIComponent((document.cookie.match(/XSRF-TOKEN=([^;]+)/) || [])[1] || '');
        const send = (url, body) => fetch(url, {
            method: 'PUT',
            keepalive: true,
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-XSRF-TOKEN': xsrf },
            body: JSON.stringify(body),
        }).catch(() => {});
        send(`/plataforma/paineis/${view}`, L.current);
        const box = avatarChange();
        if (box) send('/plataforma/paineis/avatar', box);
    }, [view, avatarChange]);
    useEffect(() => {
        window.addEventListener('pagehide', flushSave);
        return () => window.removeEventListener('pagehide', flushSave);
    }, [flushSave]);

    const showToast = useCallback((text) => {
        setToast(text);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 2600);
    }, []);

    const flushRef = useRef(flushSave);
    flushRef.current = flushSave;
    useEffect(() => () => {
        clearTimeout(toastTimer.current);
        flushRef.current(); // envia a gravação pendente em vez de a perder
    }, []);

    useEffect(() => {
        const mq = window.matchMedia('(max-width: 1080px)');
        const change = () => setNarrow(mq.matches);
        change();
        mq.addEventListener('change', change);
        return () => mq.removeEventListener('change', change);
    }, []);

    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle('pn-stack', narrow);
        return () => root.classList.remove('pn-stack');
    }, [narrow]);

    // Gestos (só na grelha; no telemóvel a ordem muda-se no menu dos painéis): arrastar e redimensionar com o ponteiro, teclado nas pegas
    useEffect(() => {
        const root = document.documentElement;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const colStep = () => ((boardRef.current?.clientWidth ?? 0) + GAP) / COLS;
        const swallowClick = () => {
            swallow.current = true;
            setTimeout(() => { swallow.current = false; }, 0);
        };

        const gridPlace = () => {
            const d = D.current;
            const b = boardRef.current.getBoundingClientRect();
            const it = d.base[d.id];
            const x = clamp(Math.round((d.x - d.dx - b.left) / colStep()), 0, COLS - it.w);
            const y = Math.max(0, Math.round((d.y - d.dy - b.top) / ROW));
            if (d.lx === x && d.ly === y) return;
            d.lx = x;
            d.ly = y;
            setItems(arrange(L.current, d.base, d.id, { x, y }, d.origin));
        };

        const tick = () => {
            const d = D.current;
            if (!d || !d.started) return;
            if (d.y < 90) window.scrollBy(0, -Math.ceil((90 - d.y) / 6));
            else if (d.y > window.innerHeight - 90) window.scrollBy(0, Math.ceil((d.y - (window.innerHeight - 90)) / 6));
            gridPlace();
            d.raf = requestAnimationFrame(tick);
        };

        const beginDrag = () => {
            const d = D.current;
            d.started = true;
            const r = d.box.getBoundingClientRect();
            d.dx = d.sx - r.left;
            d.dy = d.sy - r.top;
            const g = d.box.cloneNode(true);
            g.classList.add('pn-ghost');
            g.removeAttribute('data-mod');
            g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
            Object.assign(g.style, { width: `${r.width}px`, height: `${r.height}px`, transform: `translate(${r.left}px, ${r.top}px)` });
            boardRef.current.parentElement.append(g);
            d.ghost = g;
            root.classList.add('pn-grabbing');
            d.base = copy(L.current.items);
            d.origin = { x: d.base[d.id].x, y: d.base[d.id].y };
            setGesture({ lifted: d.id, resizing: null });
            tick();
        };

        const stopDrag = (cancel) => {
            const d = D.current;
            if (!d) return;
            D.current = null;
            if (!d.started) return;
            cancelAnimationFrame(d.raf);
            root.classList.remove('pn-grabbing');
            swallowClick();
            const from = d.ghost.getBoundingClientRect();
            if (cancel && d.base) setItems(d.base);
            d.ghost.remove();
            setGesture({ lifted: null, resizing: null });
            if (!cancel) {
                persist();
                setMessage(t(':box movida.', { box: titles.current[d.id] }));
            }
            if (!calm && d.box.isConnected) {
                requestAnimationFrame(() => {
                    const r = d.box.getBoundingClientRect();
                    d.box.style.transition = 'none';
                    d.box.animate(
                        [{ transform: `translate(${from.left - r.left}px, ${from.top - r.top}px)` }, { transform: 'none' }],
                        { duration: 200, easing: EASE },
                    ).onfinish = () => { d.box.style.transition = ''; };
                });
            }
        };

        const moveResize = (e) => {
            const r = R.current;
            const dx = e.clientX - r.sx;
            const dy = e.clientY - r.sy;
            if (!r.moved) {
                if (Math.hypot(dx, dy) < 3) return;
                r.moved = true;
                root.classList.add('pn-grabbing');
                root.style.setProperty('cursor', L.current.collapsed.includes(r.id) ? CURSOR.e : CURSOR[r.dir]);
                setGesture({ lifted: null, resizing: r.id });
            }
            const it = r.base[r.id];
            const n = { x: it.x, w: it.w, h: it.h };
            const cols = Math.round(dx / r.step);
            const rows = Math.round(dy / ROW);
            if (r.dir.includes('e')) n.w = clamp(it.w + cols, minW(defs.current[r.id]), COLS - it.x);
            if (r.dir.includes('w')) {
                const right = it.x + it.w;
                n.x = clamp(it.x + cols, 0, right - minW(defs.current[r.id]));
                n.w = right - n.x;
            }
            // Minimizada, a caixa é só a barra do título: muda a largura e guarda a altura para quando abrir
            if (r.dir.includes('s') && !L.current.collapsed.includes(r.id)) n.h = clamp(it.h + rows, minH(defs.current[r.id]), 40);
            if (n.x === r.lx && n.w === r.lw && n.h === r.lh) return;
            r.lx = n.x;
            r.lw = n.w;
            r.lh = n.h;
            setItems(resizeTo(L.current, r.base, r.id, n));
        };

        const endResize = (cancel) => {
            const r = R.current;
            R.current = null;
            if (!r || !r.moved) return;
            root.classList.remove('pn-grabbing');
            root.style.removeProperty('cursor');
            setGesture({ lifted: null, resizing: null });
            swallowClick();
            if (cancel) {
                setItems(r.base);
                return;
            }
            // As outras caixas ficam onde estavam (nada se arruma sozinho depois de redimensionar)
            persist();
            setMessage(sizeMessage(L.current, r.id, titles.current[r.id]));
        };

        const onDown = (e) => {
            if (e.button !== 0 || !e.target.closest) return;
            const rz = e.target.closest('[data-rz]');
            if (rz && boardRef.current?.contains(rz)) {
                e.preventDefault();
                const box = rz.closest('[data-mod]');
                R.current = { id: box.dataset.mod, dir: rz.dataset.rz, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, base: copy(L.current.items), step: colStep() };
                try { rz.setPointerCapture(e.pointerId); } catch { /* funciona sem captura */ }
                return;
            }
            const handle = e.target.closest('[data-drag]');
            if (!handle || !boardRef.current?.contains(handle)) return;
            const onGrip = e.target.closest('[data-grip]');
            if (!onGrip && e.target.closest('a, button, select, input, label')) return;
            if (e.pointerType === 'touch' && !onGrip) return;
            const box = handle.closest('[data-mod]');
            D.current = { box, id: box.dataset.mod, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, started: false, pid: e.pointerId };
        };
        const onMove = (e) => {
            const d = D.current;
            if (d && e.pointerId === d.pid) {
                d.x = e.clientX;
                d.y = e.clientY;
                if (!d.started) {
                    if (Math.hypot(d.x - d.sx, d.y - d.sy) < 5) return;
                    beginDrag();
                }
                d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px) scale(1.01)`;
            }
            if (R.current && e.pointerId === R.current.pid) moveResize(e);
        };
        const onUp = (e) => {
            if (D.current && e.pointerId === D.current.pid) stopDrag(false);
            if (R.current && e.pointerId === R.current.pid) endResize(false);
        };
        const onCancel = (e) => {
            if (D.current && e.pointerId === D.current.pid) stopDrag(true);
            if (R.current && e.pointerId === R.current.pid) endResize(true);
        };
        const onClick = (e) => {
            if (swallow.current) {
                e.preventDefault();
                e.stopPropagation();
            }
        };
        const onDouble = (e) => {
            const h = e.target.closest && e.target.closest('[data-corner]');
            if (!h || !boardRef.current?.contains(h)) return;
            const id = h.closest('[data-mod]').dataset.mod;
            const def = defs.current[id];
            const sized = resizeTo(L.current, L.current.items, id, { w: def.w, h: def.h, x: clamp(L.current.items[id].x, 0, COLS - def.w) });
            setItems(sized);
            persist();
            setMessage(t(':v1: tamanho reposto.', { v1: titles.current[id] }));
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                if (D.current) stopDrag(true);
                if (R.current) endResize(true);
                return;
            }
            const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (!arrows || !e.target.closest || !boardRef.current?.contains(e.target)) return;
            const g = e.target.closest('[data-grip]');
            const z = e.target.closest('[data-corner]');
            if (!g && !z) return;
            e.preventDefault();
            const id = e.target.closest('[data-mod]').dataset.mod;
            const l = L.current;
            const it = l.items[id];
            if (g) {
                const next = { x: clamp(it.x + arrows[0], 0, COLS - it.w), y: Math.max(0, it.y + arrows[1] * effH(l, id, it)) };
                const items = arrange(l, l.items, id, next, { x: it.x, y: it.y });
                setItems(items);
                setMessage(t(':v1: coluna :v2, linha :v3.', { v1: titles.current[id], v2: items[id].x + 1, v3: items[id].y + 1 }));
            } else {
                const next = { w: it.w, h: l.collapsed.includes(id) ? it.h : clamp(it.h + arrows[1], minH(defs.current[id]), 40), x: it.x };
                if (arrows[0]) {
                    if (z.dataset.rz === 'sw') {
                        const right = it.x + it.w;
                        next.x = clamp(it.x + arrows[0], 0, right - minW(defs.current[id]));
                        next.w = right - next.x;
                    } else {
                        next.w = clamp(it.w + arrows[0], minW(defs.current[id]), COLS - it.x);
                    }
                }
                setItems(resizeTo(l, l.items, id, next));
                setMessage(sizeMessage(L.current, id, titles.current[id]));
            }
            persist();
        };

        document.addEventListener('pointerdown', onDown);
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onCancel);
        document.addEventListener('click', onClick, true);
        document.addEventListener('dblclick', onDouble);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown);
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onCancel);
            document.removeEventListener('click', onClick, true);
            document.removeEventListener('dblclick', onDouble);
            document.removeEventListener('keydown', onKey);
            // Um gesto a meio não passa para a página seguinte
            if (D.current?.ghost) D.current.ghost.remove();
            if (D.current?.raf) cancelAnimationFrame(D.current.raf);
            D.current = null;
            R.current = null;
            root.classList.remove('pn-grabbing');
            root.style.removeProperty('cursor');
        };
    }, [persist, setItems]);

    const toggleFold = useCallback((id) => {
        const l = L.current;
        const closing = !l.collapsed.includes(id);
        const next = { ...l, collapsed: closing ? [...l.collapsed, id] : l.collapsed.filter((x) => x !== id) };
        next.items = arrange(next, next.items, id, {});
        setLayout(next);
        persist();
        setMessage(closing ? t(':box minimizada.', { box: titles.current[id] }) : t(':box aberta.', { box: titles.current[id] }));
    }, [persist, setLayout]);

    // O que estava antes de fechar cada caixa: abri-la logo a seguir volta a pôr tudo como estava
    const before = useRef({});
    // quiet: fechada no próprio menu dos painéis, não é preciso dizer onde se volta a abrir
    const hide = useCallback((id, quiet = false) => {
        const l = L.current;
        const key = narrowRef.current ? 'phoneHidden' : 'hidden';
        // Fica sempre pelo menos uma caixa aberta
        if (Object.keys(l.items).length - l[key].length <= 1) {
            showToast(t('Fica sempre pelo menos uma caixa aberta.'));
            return;
        }
        const next = { ...l, [key]: [...l[key], id] };
        if (!narrowRef.current) {
            next.items = fill(next, copy(l.items), l.items[id], effH(l, id, l.items[id]), defs.current);
            before.current[id] = { items: l.items, after: visibleSpots(next) };
        }
        setLayout(next);
        persist();
        if (!quiet) showToast(t(':v1 fechado. Volta a abri-lo em Painéis visíveis, no topo.', { v1: titles.current[id] }));
    }, [persist, setLayout, showToast]);

    // save = false: aberta só nesta visita (por um link), sem mudar a disposição guardada
    const show = useCallback((id, save = true) => {
        const l = L.current;
        const key = narrowRef.current ? 'phoneHidden' : 'hidden';
        const next = { ...l, [key]: l[key].filter((x) => x !== id) };
        if (!narrowRef.current) {
            const was = before.current[id];
            next.items = was && same(was.after, visibleSpots(l)) ? was.items : { ...l.items, [id]: firstFree(next, l.items, id) };
        }
        setLayout(next);
        if (save) persist();
    }, [persist, setLayout]);

    // Telemóvel: subir ou descer uma caixa troca-a com a caixa aberta anterior ou seguinte
    const move = useCallback((id, step) => {
        const l = L.current;
        const list = phoneList(l);
        const other = list[list.indexOf(id) + step];
        if (!other) return;
        setLayout({ ...l, order: l.order.map((k) => (k === id ? other : k === other ? id : k)) });
        persist();
        setMessage(t(':v1: posição :v2.', { v1: titles.current[id], v2: list.indexOf(other) + 1 }));
    }, [persist, setLayout]);

    // Uma disposição (pronta ou a inicial) muda só o aparelho onde se está: computador ou telemóvel
    const apply = useCallback((l) => {
        const { items, hidden, collapsed, phoneHidden, order } = l;
        setLayout({ ...L.current, ...(narrowRef.current ? { phoneHidden, order } : { items, hidden, collapsed }) });
    }, [setLayout]);
    const choose = useCallback((spots) => {
        apply(preset(defs.current, spots, shared.current));
        persist();
    }, [apply, persist]);

    const reset = useCallback(() => {
        // Repor a página mantém o tamanho comum da caixa do avatar (é o mesmo nas outras páginas)
        const start = withAvatar(defaults(defs.current), defs.current, shared.current);
        apply(start);
        if (!same(visibleSpots(L.current), visibleSpots(start)) || !same(phoneList(L.current), phoneList(start))) {
            persist(); // o outro aparelho tem uma disposição sua, que fica guardada
            return;
        }
        clearTimeout(saveTimer.current);
        pending.current = false;
        axios.delete(`/plataforma/paineis/${view}`).catch(() => {});
    }, [apply, persist, view]);

    const layouts = (presets ?? []).map(({ label, spots }) => {
        const l = preset(panels, spots, shared.current);
        return { label, spots, on: narrow ? same(phoneList(stored), phoneList(l)) : same(visibleSpots(stored), visibleSpots(l)) };
    });

    const rows = useMemo(() => {
        const r = shown(layout, layout.items).reduce((max, id) => {
            const it = layout.items[id];
            return Math.max(max, it.y + effH(layout, id, it));
        }, 0);
        return r + (gesture.lifted ? 6 : 0);
    }, [layout, gesture.lifted]);

    const flags = useCallback((id) => {
        const it = layout.items[id];
        const h = effH(layout, id, it);
        const vis = shown(layout, layout.items).filter((k) => k !== id);
        return {
            collapsed: layout.collapsed.includes(id),
            h,
            atRight: it.x + it.w === COLS,
            hasRight: vis.some((k) => {
                const o = layout.items[k];
                return o.x === it.x + it.w && o.y < it.y + h && it.y < o.y + effH(layout, k, o);
            }),
            hasBelow: vis.some((k) => {
                const o = layout.items[k];
                return o.y === it.y + h && o.x < it.x + it.w && it.x < o.x + o.w;
            }),
        };
    }, [layout]);

    return {
        layout, narrow, gesture, rows, message, toast, boardRef, flags, toggleFold, hide, show, move, choose, layouts, reset, showToast,
        panels,
        titles: titles.current,
        visible: shown(layout, layout.items),
    };
}
