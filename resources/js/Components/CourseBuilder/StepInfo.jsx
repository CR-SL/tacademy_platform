import { useState } from 'react';
import Select from '@/Components/ui/Select';
import { AddLink, Field, IconButton, inputCls, Panel, Seg } from './ui';
import { formatMinutes, levelLabels } from './format';
import { totalMinutes } from './model';
import { shrinkCover } from './coverImage';
import CoverLibrary from './CoverLibrary';

import { t } from '@/i18n';

// Passo 1 · Informação: o que aparece no catálogo e na página do curso.
export default function StepInfo({ c, update, categories, library, shortMax, upload }) {
    const [drag, setDrag] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const sendCover = async (file) => {
        if (!file) return;
        setErr('');
        setBusy(true);
        try {
            const r = await upload(await shrinkCover(file), 'cover');
            update((d) => { d.thumbnail_url = r.url; });
        } catch (e) {
            setErr(e.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-4">
            <Panel title={t('Informação do curso')} sub={t('É o que os alunos vêem no catálogo e na página do curso.')}>
                <Field label={t('Título do curso')} id="f-title" required className="mb-5" data-guide="info-title">
                    <input
                        id="f-title"
                        className={inputCls}
                        value={c.title}
                        maxLength={200}
                        placeholder={t('Ex.: Diagnóstico de Sistemas de Injeção')}
                        onChange={(e) => update((d) => { d.title = e.target.value; })}
                    />
                </Field>

                <div className="grid gap-x-5 sm:grid-cols-2">
                    <Field label={t('Área')} id="f-area" required className="mb-5" data-guide="info-area">
                        <Select id="f-area" value={c.category_id} onChange={(v) => update((d) => { d.category_id = v || null; })} options={[['', t('Escolher área…')], ...categories.map((cat) => [cat.id, cat.name])]} />
                    </Field>
                    <Field label={t('Nível')} required className="mb-5">
                        <Seg label={t('Nível')} options={Object.entries(levelLabels)} value={c.level} onChange={(v) => update((d) => { d.level = v; })} />
                    </Field>
                </div>

                <Field label={t('Imagem de capa')} required className="mb-5" data-guide="info-cover">
                    <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
                        <div
                            className="relative flex aspect-[4/5] items-center justify-center overflow-hidden p-4 text-center text-[13px] text-muted"
                            style={{ background: 'repeating-linear-gradient(135deg, var(--color-surface2) 0 9px, var(--color-bg) 9px 18px)' }}
                        >
                            {c.thumbnail_url ? (
                                <img src={c.thumbnail_url} alt={t('Capa do curso')} className="absolute inset-0 h-full w-full object-cover" />
                            ) : (
                                <span>{t('Formato vertical 4:5')}<br />{t('mín. 800 × 1000 px')}</span>
                            )}
                        </div>
                        <div>
                            <label
                                className={`block cursor-pointer border-[1.5px] border-dashed bg-page p-5 text-center text-muted transition-colors hover:border-accent hover:text-ink ${drag ? 'border-accent text-ink' : 'border-line'}`}
                                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                                onDragLeave={() => setDrag(false)}
                                onDrop={(e) => { e.preventDefault(); setDrag(false); sendCover(e.dataTransfer.files[0]); }}
                            >
                                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { sendCover(e.target.files[0]); e.target.value = ''; }} />
                                {busy ? <b className="text-ink">{t('A carregar…')}</b> : <><b className="text-ink">{t('Carregar imagem')}</b>{' '}{t('ou arrastar para aqui')}</>}
                                <br />
                                <small>{t('JPG, PNG ou WebP · até 5 MB')}</small>
                            </label>
                            {err && <p className="mt-2 text-[13px] text-live-ink">{err}</p>}
                            <p className="mt-3 text-[12.5px] text-muted">{t('…ou escolhe uma da biblioteca da t.academy:')}</p>
                            <CoverLibrary className="mt-2 grid-cols-4 sm:grid-cols-6" library={library} value={c.thumbnail_url} onPick={(src) => update((d) => { d.thumbnail_url = src; })} />
                        </div>
                    </div>
                </Field>

                <Field data-guide="info-short" label={t('Descrição curta')} id="f-short" required hint={t('Uma frase que resume o curso. Aparece no cartão do catálogo.')} className="mb-5">
                    <textarea
                        id="f-short"
                        rows={2}
                        className={inputCls}
                        value={c.short_description}
                        maxLength={200}
                        onChange={(e) => update((d) => { d.short_description = e.target.value; })}
                    />
                    <span className={`self-end font-mono text-[12px] ${c.short_description.length > shortMax ? 'text-live-ink' : 'text-muted'}`}>
                        {c.short_description.length}/{shortMax}
                    </span>
                </Field>

                <Field label={t('Descrição completa')} id="f-long">
                    <textarea
                        id="f-long"
                        rows={5}
                        className={inputCls}
                        value={c.description}
                        placeholder={t('O que o curso aborda, como está organizado, porque é útil na oficina…')}
                        onChange={(e) => update((d) => { d.description = e.target.value; })}
                    />
                </Field>
            </Panel>

            <Panel data-guide="info-audience" title={t('Para quem é')} sub={t('Ajuda o aluno a perceber se o curso é para ele.')}>
                <Field label={t('O que vais aprender')} className="mb-5">
                    <div className="flex flex-col gap-2">
                        {c.learning_outcomes.map((tx, i) => (
                            <div key={i} className="flex items-center gap-2">
                                <span className="font-bold text-accent-ink" aria-hidden="true">✓</span>
                                <input
                                    className={inputCls}
                                    value={tx}
                                    maxLength={200}
                                    aria-label={t('Objetivo :v1', { v1: i + 1 })}
                                    placeholder={t('Ex.: Ler parâmetros de pressão no rail')}
                                    onChange={(e) => update((d) => { d.learning_outcomes[i] = e.target.value; })}
                                />
                                <IconButton label={t('Remover objetivo')} danger onClick={() => update((d) => {
                                    d.learning_outcomes.splice(i, 1);
                                    if (!d.learning_outcomes.length) d.learning_outcomes.push('');
                                })}>✕</IconButton>
                            </div>
                        ))}
                        {c.learning_outcomes.length < 20 && (
                            <AddLink onClick={() => update((d) => { d.learning_outcomes.push(''); })}>{t('+ Adicionar objetivo')}</AddLink>
                        )}
                    </div>
                </Field>
                <div className="grid gap-x-5 sm:grid-cols-2">
                    <Field label={t('Pré-requisitos')} id="f-pre">
                        <input id="f-pre" className={inputCls} value={c.prerequisites} maxLength={255} placeholder={t('Ex.: Conhecimentos de OBD-II')}
                            onChange={(e) => update((d) => { d.prerequisites = e.target.value; })} />
                    </Field>
                    <Field label={t('A quem se destina')} id="f-aud">
                        <input id="f-aud" className={inputCls} value={c.audience} maxLength={255} placeholder={t('Ex.: Mecânicos e técnicos de diagnóstico')}
                            onChange={(e) => update((d) => { d.audience = e.target.value; })} />
                    </Field>
                    <Field label={t('Tempo de estudo em horas (opcional)')} id="f-study" className="mt-5"
                        hint={totalMinutes(c) ? t('Conta tudo: vídeos, leituras, testes e prática. As atividades deste curso somam :time.', { time: formatMinutes(totalMinutes(c)) }) : t('Conta tudo: vídeos, leituras, testes e prática.')}>
                        <input id="f-study" type="number" min="1" max="999" inputMode="numeric" className={`${inputCls} !w-32`} value={c.study_hours ?? ''} placeholder="6"
                            onChange={(e) => update((d) => { d.study_hours = e.target.value === '' ? '' : Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)); })} />
                    </Field>
                </div>
            </Panel>
        </div>
    );
}
