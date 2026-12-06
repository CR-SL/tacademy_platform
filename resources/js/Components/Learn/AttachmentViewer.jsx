import { useEffect, useRef, useState } from 'react';
import { IconDownload, IconLeft, IconRight } from '@/Components/Learn/LessonIcons';
import { t } from '@/i18n';

/**
 * Anexo aberto na caixa do Material (2026-12-05, exemplo landing-concepts/anexos-caixa.html):
 * PDF no leitor do browser; imagens com zoom e galeria (as imagens da aula); Google Slides e Forms num iframe,
 * mas só depois de o aluno escolher «Abrir aqui» (o Google põe cookies dele; «Lembrar neste curso» guarda a escolha).
 * files: os anexos da aula ({ name, url, size, kind, embed }); at: o índice do aberto.
 */
export const canView = (a) => ['pdf', 'image', 'slides', 'forms'].includes(a?.kind);
export const GOOGLE = { slides: 'Google Slides', forms: 'Google Forms' };

const Svg = ({ children }) => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IconPlus = () => <Svg><path d="M12 5v14M5 12h14" /></Svg>;
const IconMinus = () => <Svg><path d="M5 12h14" /></Svg>;
const IconFull = () => <Svg><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Svg>;
export const IconOut = () => <Svg><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Svg>;

const clamp = (z) => Math.min(4, Math.max(1, Math.round(z * 4) / 4));
const rememberKey = (course) => `tacademy.google.${course}`;
const remembered = (course) => { try { return localStorage.getItem(rememberKey(course)) === '1'; } catch { return false; } };

export default function AttachmentViewer({ files, at, onAt, onBack, course }) {
    const f = files[at];
    const box = useRef(null);
    const google = f.kind === 'slides' || f.kind === 'forms';
    const [allowed, setAllowed] = useState(() => remembered(course));
    const [zoom, setZoom] = useState(1);
    useEffect(() => { setZoom(1); }, [at]);
    const full = () => box.current?.requestFullscreen?.();

    return (
        <div className="al-av" ref={box}>
            <div className="al-fv">
                <button type="button" className="al-tb-b" onClick={onBack}><IconLeft />{t('Ficheiros')}</button>
                <b title={f.name}>{f.name}</b>
                {google && <span className="al-av-tag">{GOOGLE[f.kind]}</span>}
                {f.kind === 'image' && (
                    <span className="al-av-zoom">
                        <button type="button" className="al-tb-b" onClick={() => setZoom((z) => clamp(z - 0.5))} disabled={zoom === 1} aria-label={t('Afastar')} title={t('Afastar')}><IconMinus /></button>
                        <span className="al-av-z" aria-live="polite">{zoom === 1 ? t('Ajustar') : `${Math.round(zoom * 100)}%`}</span>
                        <button type="button" className="al-tb-b" onClick={() => setZoom((z) => clamp(z + 0.5))} disabled={zoom === 4} aria-label={t('Aproximar')} title={t('Aproximar')}><IconPlus /></button>
                    </span>
                )}
                {(f.kind === 'image' || (google && allowed)) && (
                    <button type="button" className="al-tb-b" onClick={full} aria-label={t('Ecrã inteiro')} title={t('Ecrã inteiro')}><IconFull /></button>
                )}
                {google ? (
                    <a className="al-tb-b" href={f.url} target="_blank" rel="noopener noreferrer" aria-label={t('Abrir no Google')} title={t('Abrir no Google')}><IconOut /></a>
                ) : (
                    <a className="al-tb-b" href={f.url} download={f.name} aria-label={t('Descarregar :name', { name: f.name })}><IconDownload /></a>
                )}
            </div>
            {f.kind === 'pdf' && <iframe className="al-pdf al-pdf-in" src={`${f.url}#view=FitH`} title={f.name} />}
            {f.kind === 'image' && <ImageView files={files} at={at} onAt={onAt} zoom={zoom} setZoom={setZoom} />}
            {google && (allowed
                ? <iframe key={f.embed} className="al-gv" src={f.embed} title={f.name} allow="fullscreen" allowFullScreen
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation" />
                : <GoogleGate f={f} course={course} onOpen={() => setAllowed(true)} />)}
        </div>
    );
}

/** Imagem com zoom (clique, roda do rato com Ctrl, + e −) e galeria das imagens da aula (setas, miniaturas, teclas ← →). */
function ImageView({ files, at, onAt, zoom, setZoom }) {
    const images = files.map((x, i) => [x, i]).filter(([x]) => x.kind === 'image');
    const pos = images.findIndex(([, i]) => i === at);
    const f = files[at];
    const stage = useRef(null);

    const go = (d) => onAt(images[(pos + d + images.length) % images.length][1]);
    useEffect(() => {
        const key = (e) => {
            if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
            if (images.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) go(e.key === 'ArrowRight' ? 1 : -1);
            if (e.key === '+' || e.key === '=') setZoom((z) => clamp(z + 0.5));
            if (e.key === '-') setZoom((z) => clamp(z - 0.5));
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });
    // Roda do rato: com Ctrl (ou já aproximado) muda o zoom; sem isso deixa a página rolar
    useEffect(() => {
        const el = stage.current;
        const wheel = (e) => {
            if (!e.ctrlKey) return;
            e.preventDefault();
            setZoom((z) => clamp(z - Math.sign(e.deltaY) * 0.25));
        };
        el?.addEventListener('wheel', wheel, { passive: false });
        return () => el?.removeEventListener('wheel', wheel);
    }, []);

    return (
        <>
            <div className="al-iv-wrap">
                <div ref={stage} className={`al-iv ${zoom > 1 ? 'zoomed' : ''}`} onClick={(e) => { if (e.target.tagName === 'IMG') setZoom((z) => (z === 1 ? 2 : 1)); }}>
                    <img src={f.url} alt={f.name} draggable="false" style={zoom > 1 ? { width: `${zoom * 100}%` } : undefined} />
                </div>
                {images.length > 1 && (
                    <>
                        <button type="button" className="al-iv-nav l" onClick={() => go(-1)} aria-label={t('Imagem anterior')}><IconLeft /></button>
                        <button type="button" className="al-iv-nav r" onClick={() => go(1)} aria-label={t('Imagem seguinte')}><IconRight /></button>
                    </>
                )}
            </div>
            {images.length > 1 && (
                <div className="al-iv-foot">
                    <div className="al-iv-thumbs">
                        {images.map(([x, i]) => (
                            <button key={x.url} type="button" className={i === at ? 'on' : ''} style={{ backgroundImage: `url("${x.url}")` }}
                                onClick={() => onAt(i)} aria-label={x.name} aria-current={i === at} />
                        ))}
                    </div>
                    <span>{t(':n de :total', { n: pos + 1, total: images.length })}</span>
                </div>
            )}
        </>
    );
}

/** Antes de carregar o Google: o que é, o aviso dos cookies, «Abrir aqui» ou «Abrir no Google ↗». */
function GoogleGate({ f, course, onOpen }) {
    const [keep, setKeep] = useState(false);
    const open = () => {
        if (keep) { try { localStorage.setItem(rememberKey(course), '1'); } catch { /* sem armazenamento: pergunta da próxima vez */ } }
        onOpen();
    };
    return (
        <div className="al-gate">
            <div className="al-gate-card">
                <div className="al-gate-mark">
                    <span className={`al-ext ${f.kind}`}>{f.kind === 'slides' ? 'SLIDES' : 'FORMS'}</span>
                    <div><small>{GOOGLE[f.kind]}</small><b>{f.name}</b></div>
                </div>
                <p>{t('Este conteúdo está no Google. Ao abri-lo aqui, o Google pode guardar cookies no teu browser, como em qualquer site dele.')}</p>
                {f.kind === 'forms' && <p>{t('As respostas vão para o formador pelo Google e não contam para a tua nota.')}</p>}
                <div className="al-gate-row">
                    <button type="button" className="al-pill" onClick={open}>{t('Abrir aqui')}</button>
                    <a className="al-pill ghost" href={f.url} target="_blank" rel="noopener noreferrer">{t('Abrir no Google')} <IconOut /></a>
                </div>
                <label className="al-gate-keep">
                    <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                    {t('Lembrar neste curso e não voltar a perguntar')}
                </label>
            </div>
        </div>
    );
}
