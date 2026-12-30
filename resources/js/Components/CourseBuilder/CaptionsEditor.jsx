import { useState } from 'react';

import { t } from '@/i18n';

const LANGS = [['pt', 'Português', '+ Legendas em português'], ['en', 'Inglês', '+ Legendas em inglês']];
const LINK = 'cursor-pointer font-display text-[13px] font-semibold';

// Legendas do vídeo (lote 13, 2026-12-30): um ficheiro .srt ou .vtt por língua, carregado pelo formador ao lado do vídeo.
export default function CaptionsEditor({ l, set }) {
    const list = l.captions ?? [];
    const [busy, setBusy] = useState('');
    const [err, setErr] = useState('');

    const send = async (lang, file) => {
        if (!file) return;
        setErr('');
        if (!/\.(srt|vtt)$/i.test(file.name)) { setErr(t('As legendas têm de ser um ficheiro .srt ou .vtt.')); return; }
        setBusy(lang);
        try {
            const form = new FormData();
            form.append('file', file);
            const { data } = await window.axios.post('/formador/legendas', form);
            set((x) => {
                x.captions = [...(x.captions ?? []).filter((c) => c.lang !== lang), { lang, ...data }]
                    .sort((a, b) => LANGS.findIndex(([k]) => k === a.lang) - LANGS.findIndex(([k]) => k === b.lang));
            });
        } catch (e) {
            const d = e.response?.data;
            setErr(e.response?.status === 422 || e.response?.status === 507 ? (Object.values(d.errors ?? {})[0]?.[0] ?? d.message) : t('Não foi possível carregar o ficheiro. Tenta outra vez.'));
        } finally {
            setBusy('');
        }
    };
    const picker = (lang, text, cls) => (
        <label className={`${LINK} ${cls} focus-within:underline`}>
            {busy === lang ? t('A carregar…') : text}
            <input type="file" accept=".srt,.vtt" className="sr-only" disabled={!!busy} onChange={(e) => { send(lang, e.target.files[0]); e.target.value = ''; }} />
        </label>
    );

    return (
        <div className="mt-3">
            <b className="font-display text-sm font-bold">{t('Legendas')}</b> <span className="text-[13px] text-muted">{t('(opcional)')}</span>
            {list.length > 0 && (
                <ul>
                    {list.map((c) => (
                        <li key={c.lang} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-line py-2 text-[14px]">
                            <b className="min-w-[76px]">{t(LANGS.find(([k]) => k === c.lang)?.[1] ?? c.lang)}</b>
                            <span className="min-w-0 text-muted [overflow-wrap:anywhere]">{c.name}</span>
                            <span className="ml-auto flex gap-3">
                                {picker(c.lang, t('Trocar'), 'text-accent-ink hover:text-ink')}
                                <button type="button" onClick={() => set((x) => { x.captions = x.captions.filter((y) => y.lang !== c.lang); })} className={`${LINK} text-muted hover:text-live-ink`}>{t('Remover')}</button>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                {LANGS.filter(([k]) => !list.some((c) => c.lang === k)).map(([k, , add]) => <span key={k}>{picker(k, t(add), 'text-accent-ink hover:text-ink')}</span>)}
            </div>
            <p className="mt-1.5 text-[12.5px] text-muted">{t('Ficheiro .srt ou .vtt. Se trocares o vídeo, confirma se as legendas ainda batem certo.')}</p>
            {err && <p role="alert" className="mt-1 text-[13px] text-live-ink">{err}</p>}
        </div>
    );
}
