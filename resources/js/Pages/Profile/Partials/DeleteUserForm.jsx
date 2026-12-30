import Modal from '@/Components/Modal';
import { Button, Field } from '@/Components/ui';
import { useForm } from '@inertiajs/react';
import { useRef, useState } from 'react';

import { t } from '@/i18n';

// Apagar a conta (RGPD): apaga os dados pessoais de vez. Pede a palavra-passe numa janela de confirmação, porque
// não se pode desfazer. Só alunos; os outros perfis pedem à administração (têm cursos e trabalho ligados à conta).
export default function DeleteUserForm({ className = '', canErase = true, certificates = 0 }) {
    const [confirmingUserDeletion, setConfirmingUserDeletion] = useState(false);
    const passwordInput = useRef();

    const {
        data,
        setData,
        delete: destroy,
        processing,
        reset,
        errors,
        clearErrors,
    } = useForm({
        password: '',
        certificates: certificates ? '' : null, // 'keep' ou 'erase'; nenhuma vem escolhida (lote 12)
    });

    const deleteUser = (e) => {
        e.preventDefault();

        destroy(route('profile.destroy'), {
            preserveScroll: true,
            onSuccess: () => closeModal(),
            onError: (e) => e.password && passwordInput.current.focus(),
            onFinish: () => reset(),
        });
    };

    const closeModal = () => {
        setConfirmingUserDeletion(false);
        clearErrors();
        reset();
    };

    return (
        <section className={`space-y-6 ${className}`}>
            <header>
                <h2 className="font-display text-lg font-bold text-ink">{t('Apagar a conta')}</h2>
                <p className="mt-1 text-sm text-muted">
                    {t('Apagamos o teu nome, o email, o progresso, as notas, as mensagens e as conversas com o avatar. Só os registos das compras ficam guardados, porque a lei obriga a guardar a faturação. Isto não se pode desfazer.')}{' '}
                    {certificates > 0 && t('Os certificados, escolhes se queres que os guardemos.')}
                </p>
            </header>

            {canErase ? (
                <Button variant="danger" onClick={() => setConfirmingUserDeletion(true)}>
                    {t('Apagar a conta')}
                </Button>
            ) : (
                <p className="text-sm text-text">{t('Para apagar esta conta, fala com a administração.')}</p>
            )}

            <Modal show={confirmingUserDeletion} onClose={closeModal} maxWidth="md">
                <form onSubmit={deleteUser} className="p-6">
                    <h2 className="font-display text-xl font-extrabold leading-tight">{t('Apagar a tua conta?')}</h2>
                    <p className="mt-2 text-text">
                        {t('Apagamos o teu nome, o email, o progresso, as notas, as mensagens e as conversas com o avatar. Só os registos das compras ficam guardados, porque a lei obriga a guardar a faturação. Isto não se pode desfazer.')}
                    </p>

                    {certificates > 0 && (
                        <fieldset className="mt-5" aria-describedby={errors.certificates ? 'delete-certs-err' : undefined}>
                            <legend className="mb-2 font-semibold">{certificates === 1 ? t('O que fazemos ao teu certificado?') : t('O que fazemos aos teus :n certificados?', { n: certificates })}</legend>
                            <div className="grid gap-2">
                                {[
                                    ['keep', t('Guardar'), t('Fica só o teu nome, o curso, a data e o código. Continua válido e podes pedir o PDF ao suporte, a partir do email desta conta.')],
                                    ['erase', t('Apagar também'), t('Deixa de se poder confirmar e não há segunda via.')],
                                ].map(([value, title, text]) => (
                                    <label key={value} className="grid cursor-pointer grid-cols-[20px_1fr] gap-3 bg-page p-3.5 hover:bg-surface2 has-[:checked]:shadow-[inset_0_0_0_2px_var(--color-ink)]">
                                        <input type="radio" name="certificates" value={value} checked={data.certificates === value} onChange={() => setData('certificates', value)}
                                            className="mt-1 h-[18px] w-[18px] border-field bg-transparent text-carbon checked:border-ink focus:ring-ink" />
                                        <span><b className="block font-semibold">{title}</b><small className="block text-[13.5px] text-text">{text}</small></span>
                                    </label>
                                ))}
                            </div>
                            {errors.certificates && <p id="delete-certs-err" role="alert" className="mt-2 text-sm text-live-ink">{errors.certificates}</p>}
                            <p className="mt-2 text-[13.5px] text-muted">
                                {t('Se quiseres, descarrega antes o PDF em')}{' '}
                                <a className="ui-link" href="/plataforma/certificados" target="_blank" rel="noopener noreferrer">{t('Certificados')}</a>.
                            </p>
                        </fieldset>
                    )}

                    <Field id="delete-password" label={t('Palavra-passe')} hint={t('Escreve a tua palavra-passe para confirmar.')} error={errors.password} className="mt-6">
                        <input
                            id="delete-password"
                            type="password"
                            name="password"
                            autoComplete="current-password"
                            ref={passwordInput}
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            className="ui-input"
                            autoFocus
                        />
                    </Field>

                    <div className="mt-6 flex flex-wrap gap-2.5">
                        <Button type="submit" variant="danger" disabled={processing || (certificates > 0 && !data.certificates)}>
                            {processing ? t('A apagar…') : t('Apagar a conta')}
                        </Button>
                        <Button variant="soft" onClick={closeModal}>
                            {t('Cancelar')}
                        </Button>
                    </div>
                </form>
            </Modal>
        </section>
    );
}
