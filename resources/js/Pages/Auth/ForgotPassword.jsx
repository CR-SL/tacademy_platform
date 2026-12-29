import { Button, Field } from '@/Components/ui';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';

import { t } from '@/i18n';

export default function ForgotPassword({ status, invite = false }) {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
    });

    const submit = (e) => {
        e.preventDefault();

        post(route('password.email'));
    };

    return (
        <GuestLayout>
            <Head title={invite ? t('Não recebeste o convite?') : t('Recuperar palavra-passe')} />

            <h1 className="mb-1 font-display text-2xl font-bold uppercase text-ink">
                {invite ? t('Não recebeste o convite?') : t('Recuperar palavra-passe')}
            </h1>
            <p className="mb-6 text-sm text-muted">
                {invite
                    ? t('Vê primeiro na pasta de spam. Se não estiver lá, indica o email que a tua empresa usou e enviamos-te um link para definires a palavra-passe.')
                    : t('Sem problema. Indica o teu email e enviamos-te um link para definires uma nova palavra-passe.')}
            </p>

            {status && (
                <div className="mb-4 bg-accent px-3 py-2 text-sm font-semibold text-on-accent">
                    {status}
                </div>
            )}

            <form onSubmit={submit}>
                <Field id="email" label={t('Email')} error={errors.email}>
                    <input
                        id="email"
                        type="email"
                        name="email"
                        value={data.email}
                        className="ui-input w-full"
                        autoFocus
                        onChange={(e) => setData('email', e.target.value)}
                    />
                </Field>

                <Button type="submit" variant="accent" block className="mt-6" disabled={processing}>
                    {invite ? t('Enviar link') : t('Enviar link de recuperação')}
                </Button>

                {invite && (
                    <p className="mt-4 text-sm text-muted">
                        {t('Se o link também não chegar, confirma com a tua empresa que email usaram.')}
                    </p>
                )}

                <p className="mt-6 text-center text-sm text-muted">
                    <Link
                        href={route('login')}
                        className="font-semibold text-accent-ink hover:underline"
                    >
                        {t('← Voltar ao início de sessão')}
                    </Link>
                </p>
            </form>
        </GuestLayout>
    );
}
