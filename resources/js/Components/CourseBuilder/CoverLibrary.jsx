import { t } from '@/i18n';

// O que mostra cada fotografia da biblioteca (App: CourseBuilderController::library), para leitores de ecrã
const NAMES = {
    'obd-ii': 'Diagnóstico OBD-II',
    'eletronica-intro': 'Eletrónica automóvel',
    'falhas-eletricas': 'Falhas elétricas',
    'scanner-osciloscopio': 'Scanner e osciloscópio',
    'can-bus': 'Redes CAN-bus',
    'baterias-carga': 'Baterias e carga',
    'gestao-oficina': 'Gestão de oficina',
    atendimento: 'Atendimento ao cliente',
    orcamentacao: 'Orçamentação',
    'cta-motor': 'Motor aberto',
    'cta-oficina': 'Oficina com carros clássicos',
    'hibridos-eletricos': 'Híbridos e elétricos',
    adas: 'Sistemas ADAS',
    airbags: 'Airbags',
    'baterias-alta-tensao': 'Baterias de alta tensão',
    climatizacao: 'Climatização',
    'colisoes-estrutura': 'Colisões e estrutura',
    'geometria-suspensao': 'Geometria e suspensão',
    pintura: 'Pintura',
    'travagem-abs': 'Travagem e ABS',
};
const nameOf = (src, i) => {
    const name = NAMES[src.split('/').pop().replace(/\.\w+$/, '')];
    return name ? t(name) : t('Imagem :n', { n: i + 1 });
};

/** Biblioteca de capas da t.academy (passo Informação e «Brevemente»): a escolhida leva um visto. */
export default function CoverLibrary({ library, value, onPick, className = '' }) {
    return (
        <div role="group" aria-label={t('Biblioteca de capas')} className={`grid gap-1.5 ${className}`}>
            {library.map((src, i) => {
                const on = value === src;
                return (
                    <button key={src} type="button" aria-label={nameOf(src, i)} title={nameOf(src, i)} aria-pressed={on} onClick={() => onPick(src)}
                        className={`relative aspect-square overflow-hidden border-2 ${on ? 'border-accent' : 'border-transparent'}`}>
                        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                        {on && <span aria-hidden="true" className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-[12px] font-bold text-on-accent">✓</span>}
                    </button>
                );
            })}
        </div>
    );
}
