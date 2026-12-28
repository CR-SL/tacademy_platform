import { router } from '@inertiajs/react';
import { useState } from 'react';
import { Drawer, Field, btnClass, inputCls } from '@/Components/ui';

import { shrinkCover } from './coverImage';
import { t } from '@/i18n';

// «+ Brevemente» (2026-12-17): ao lado de «+ Criar curso» em Os meus cursos.
// Cria o curso já no catálogo com a fita «Brevemente»: título, área e capa obrigatórios; mês e frase opcionais.
// Depois o formador constrói o curso no editor e publica-o (quem pediu aviso recebe um email).
export default function SoonDrawer({ categories, library, onClose }) {
    const [d, setD] = useState({ title: '', category_id: '', thumbnail_url: '', short_description: '', expected_month: '' });
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
    const now = new Date();
    const min = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ready = d.title.trim() && d.category_id && d.thumbnail_url;

    const sendCover = async (file) => {
        if (!file) return;
        setUploading(true);
        setErrors((e) => ({ ...e, thumbnail_url: null }));
        try {
            const form = new FormData();
            form.append('kind', 'cover');
            form.append('file', await shrinkCover(file));
            const r = await window.axios.post('/formador/uploads', form);
            set('thumbnail_url', r.data.url);
        } catch (e) {
            setErrors((x) => ({ ...x, thumbnail_url: e.response?.data?.errors?.file?.[0] ?? (e.response?.status === 413 ? t('O ficheiro é demasiado grande.') : t('Não foi possível carregar o ficheiro.')) }));
        } finally {
            setUploading(false);
        }
    };

    const submit = (e) => {
        e.preventDefault();
        router.post('/formador/cursos/brevemente', { ...d, category_id: d.category_id ? Number(d.category_id) : null }, {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onError: setErrors,
            onSuccess: onClose,
        });
    };

    return (
        <Drawer
            title={t('Novo curso Brevemente')}
            sub={t('Mostra no catálogo um curso que ainda estás a preparar. Os alunos podem pedir um aviso e recebem um email quando o publicares.')}
            onClose={onClose}
            width="w-[min(560px,100%)]"
            footer={(
                <>
                    <button type="submit" form="soon-form" disabled={!ready || busy || uploading} className={btnClass('accent', 'md', 'disabled:opacity-40')}>
                        {busy ? t('A guardar…') : t('Pôr no catálogo como Brevemente')}
                    </button>
                    <button type="button" onClick={onClose} className={btnClass('soft')}>{t('Cancelar')}</button>
                </>
            )}
        >
            <form id="soon-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
                <Field label={t('Título do curso')} id="soon-title-f" required error={errors.title}>
                    <input id="soon-title-f" className={inputCls} maxLength={200} value={d.title}
                        placeholder={t('Ex.: Diagnóstico de Sistemas de Injeção')} onChange={(e) => set('title', e.target.value)} />
                </Field>
                <Field label={t('Área')} id="soon-area" required error={errors.category_id}>
                    <select id="soon-area" className={inputCls} value={d.category_id} onChange={(e) => set('category_id', e.target.value)}>
                        <option value="">{t('Escolher área…')}</option>
                        {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                    </select>
                </Field>
                <Field label={t('Imagem de capa')} required error={errors.thumbnail_url}>
                    <div className="grid gap-4 sm:grid-cols-[130px_1fr]">
                        <div className="relative aspect-[4/5] overflow-hidden bg-carbon">
                            {d.thumbnail_url && <img src={d.thumbnail_url} alt={t('Capa do curso')} className="absolute inset-0 h-full w-full object-cover" />}
                            <span className="absolute right-[-40px] top-[18px] w-[150px] rotate-[38deg] bg-accent py-1 text-center font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-on-accent">
                                {t('Brevemente')}
                            </span>
                        </div>
                        <div>
                            <label className="block cursor-pointer border-[1.5px] border-dashed border-line bg-page p-4 text-center text-[13px] text-muted hover:border-accent hover:text-ink">
                                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { sendCover(e.target.files[0]); e.target.value = ''; }} />
                                {uploading ? <b className="text-ink">{t('A carregar…')}</b> : <b className="text-ink">{t('Carregar imagem')}</b>}
                                <br /><small>{t('JPG, PNG ou WebP · até 5 MB')}</small>
                            </label>
                            <p className="mt-2 text-[12.5px] text-muted">{t('…ou escolhe uma da biblioteca da t.academy:')}</p>
                            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                                {library.map((src) => (
                                    <button key={src} type="button" aria-label={t('Usar esta imagem')} aria-pressed={d.thumbnail_url === src}
                                        onClick={() => set('thumbnail_url', src)}
                                        className={`aspect-square overflow-hidden border-2 ${d.thumbnail_url === src ? 'border-accent' : 'border-transparent'}`}>
                                        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </Field>
                <Field label={t('Previsto para (opcional)')} id="soon-month-f" hint={t('Só o mês. Aparece no cartão do catálogo.')} error={errors.expected_month}>
                    <input id="soon-month-f" type="month" min={min} className={inputCls} value={d.expected_month} onChange={(e) => set('expected_month', e.target.value)} />
                </Field>
                <Field label={t('Frase curta (opcional)')} id="soon-short" hint={t('Aparece quando o aluno abre o cartão.')} error={errors.short_description}>
                    <textarea id="soon-short" rows={2} maxLength={200} className={inputCls} value={d.short_description} onChange={(e) => set('short_description', e.target.value)} />
                </Field>
            </form>
        </Drawer>
    );
}
