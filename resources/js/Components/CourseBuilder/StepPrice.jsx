import { useState } from 'react';
import { Field, inputCls, Panel, Seg, Toggle } from './ui';
import { priceText, priceValue } from './format';

import { t } from '@/i18n';

const DEADLINES = [[null, 'Sem prazo'], [30, '30 dias'], [60, '60 dias'], [90, '90 dias'], [180, '6 meses']];

// Passo 4 · Preço e acesso.
export default function StepPrice({ c, update }) {
    const [typing, setTyping] = useState(null); // o texto enquanto se escreve; ao sair do campo fica "125,00"

    return (
        <div className="space-y-4">
            <Panel data-guide="price" title={t('Preço')} sub={t('Valor final pago pelo aluno, com IVA incluído.')}>
                <div className="mb-4">
                    <Seg label={t('Tipo de preço')} options={[[false, t('Pago')], [true, t('Gratuito')]]} value={c.is_free} onChange={(v) => update((d) => { d.is_free = v; })} />
                </div>
                {c.is_free ? (
                    <p className="text-muted">{t('O curso aparece no catálogo como')}{' '}<b className="text-ink">{t('Grátis')}</b>.</p>
                ) : (
                    <Field label={t('Preço')} id="f-price" required>
                        <div className="flex max-w-[240px]">
                            <input
                                id="f-price"
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                maxLength={12}
                                aria-required="true"
                                className={`${inputCls} font-display text-[22px] font-bold`}
                                value={typing ?? priceText(c.price)}
                                placeholder="49,90"
                                onChange={(e) => {
                                    const text = e.target.value;
                                    setTyping(text);
                                    update((d) => { d.price = priceValue(text); });
                                }}
                                onBlur={() => setTyping(null)}
                            />
                            <span className="flex items-center border border-l-0 border-line bg-surface2 px-3.5 font-display text-lg font-bold">€</span>
                        </div>
                    </Field>
                )}
            </Panel>

            <Panel data-guide="access" title={t('Acesso e conclusão')} sub={t('Durante quanto tempo o aluno tem acesso e o que conta para terminar o curso.')}>
                <Field label={t('Validade do acesso')} className="mb-5">
                    <Seg
                        label={t('Validade do acesso')}
                        options={[[null, t('Vitalício')], [12, t('12 meses')], [6, t('6 meses')], [3, t('3 meses')]]}
                        value={c.access_months}
                        onChange={(v) => update((d) => {
                            d.access_months = v;
                            if (v && d.deadline_days > v * 30) d.deadline_days = null; // o prazo cabe no acesso
                        })}
                    />
                </Field>
                <Field label={t('Prazo para concluir')} hint={t('Conta a partir da inscrição. Uma empresa pode definir outro prazo para a sua equipa.')} className="mb-5">
                    <Seg
                        label={t('Prazo para concluir')}
                        options={DEADLINES.map(([d, l]) => [d, t(l)]).filter(([d]) => !d || !c.access_months || d <= c.access_months * 30)}
                        value={c.deadline_days}
                        onChange={(v) => update((d) => { d.deadline_days = v; })}
                    />
                </Field>
                <Toggle checked={c.certificate_enabled} onChange={(v) => update((d) => { d.certificate_enabled = v; })} title={t('Emitir certificado')}>
                    {t('O aluno recebe um certificado t.academy ao concluir.')}
                </Toggle>
                {c.certificate_enabled && (
                    <div className="flex flex-wrap gap-6 pb-3.5 pl-[52px]">
                        <Range label={t('Aulas vistas')} min={50} value={c.certificate_min_progress} onChange={(v) => update((d) => { d.certificate_min_progress = v; })} />
                        <Range label={t('Nota mínima nos testes')} min={0} value={c.certificate_min_score} onChange={(v) => update((d) => { d.certificate_min_score = v; })} />
                    </div>
                )}
                {c.certificate_enabled && (
                    <Toggle checked={c.requires_attendance} onChange={(v) => update((d) => { d.requires_attendance = v; })} title={t('Exigir presença na aula presencial')}>
                        {t('O certificado só é emitido depois de confirmares quem esteve na aula presencial, em “Os meus cursos” › Alunos.')}
                    </Toggle>
                )}
            </Panel>
        </div>
    );
}

function Range({ label, min, value, onChange }) {
    return (
        <label className="flex flex-col gap-1.5">
            <span className="font-display text-[13px] font-semibold uppercase tracking-[0.04em]">{label}</span>
            <span className="flex items-center gap-2.5">
                <input type="range" min={min} max="100" step="5" value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-40 accent-accent" />
                <b className="min-w-[46px] font-display text-base">{value}%</b>
            </span>
        </label>
    );
}
