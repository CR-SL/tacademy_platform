<?php

namespace App\Services;

use App\Mail\PlatformMail;
use App\Models\Course;
use App\Models\User;
use Illuminate\Support\Str;

/**
 * Cursos «Brevemente» (2026-12-17): ficam no catálogo antes de estarem prontos, com a fita «Brevemente».
 * O aluno pede um aviso; quando o formador publica o curso, cada um recebe um email (uma só vez).
 */
class ComingSoon
{
    /** Liga ou desliga o aviso do aluno. Devolve true se ficou a ser avisado. */
    public function toggle(User $user, Course $course, bool $on): bool
    {
        if ($on) {
            $course->waitlist()->syncWithoutDetaching([$user->id]);
        } else {
            $course->waitlist()->detach($user->id);
        }

        return $on;
    }

    /** Quantas pessoas pediram aviso e ainda não foram avisadas. */
    public function waiting(Course $course): int
    {
        return $course->waitlist()->wherePivotNull('notified_at')->count();
    }

    /** O curso abriu: avisa por email quem pediu e ainda não foi avisado. Devolve quantos emails saíram. */
    public function notifyOpened(Course $course): int
    {
        $sent = 0;
        foreach ($course->waitlist()->wherePivotNull('notified_at')->orderBy('users.id')->get() as $user) {
            $ok = PlatformMail::inLocaleOf($user, fn () => PlatformMail::deliver($user->email, new PlatformMail(
                subjectLine: __('Já abriu: :title', ['title' => $course->title]),
                heading: __('Olá :name, o curso que esperavas já abriu', ['name' => Str::before($user->name, ' ')]),
                lines: [__('Pediste-nos para te avisar quando este curso estivesse disponível. Já está no catálogo.')],
                actionText: __('Ver o curso'),
                actionUrl: route('catalog', ['curso' => $course->slug]),
                card: PlatformMail::courseCard($course),
            )));
            // Mesmo que o email falhe, não volta a tentar em cada publicação (a falha fica no registo do servidor)
            $course->waitlist()->updateExistingPivot($user->id, ['notified_at' => now()]);
            $sent += $ok ? 1 : 0;
        }

        return $sent;
    }
}
