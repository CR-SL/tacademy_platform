<?php

use App\Http\Controllers\Admin\AdminController;
use App\Http\Controllers\AvatarController;
use App\Http\Controllers\Admin\AreaController;
use App\Http\Controllers\Admin\CertificateController as AdminCertificateController;
use App\Http\Controllers\Admin\PeopleController as AdminPeopleController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\CertificateController;
use App\Http\Controllers\CourseViewController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\CourseMessageController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\Instructor\CourseBuilderController;
use App\Http\Controllers\Instructor\HomeController as InstructorHomeController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Learn\CourseController as LearnCourseController;
use App\Http\Controllers\Learn\LessonController;
use App\Http\Controllers\Learn\MediaController;
use App\Services\CourseBuilder;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\OpinionController;
use App\Http\Controllers\PanelLayoutController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PublicCourseController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\PurchaseController;
use App\Http\Controllers\Staff\RequestController;
use App\Http\Controllers\Staff\TeamController as StaffTeamController;
use App\Http\Controllers\StudentAreaController;
use App\Http\Controllers\Team\TeamController;
use Illuminate\Support\Facades\Route;

// Entrada da plataforma: quem já tem sessão vai para o Início (middleware guest).
// O website (landing Blade) deixou de estar em /; os ficheiros ficam até ser retirado de vez.
Route::get('/', [AuthenticatedSessionController::class, 'create'])->middleware('guest')->name('home');
Route::permanentRedirect('/home', '/');

// Língua da plataforma (botão PT · EN e Definições); funciona com e sem sessão
Route::put('/lingua', LocaleController::class)->middleware('throttle:30,1')->name('locale');

// As páginas públicas antigas (Blade) saíram a 2026-11-10: a plataforma é só uma app.
// Os links antigos continuam a funcionar e levam ao catálogo e aos contactos da plataforma.
Route::permanentRedirect('/cursos', '/plataforma/cursos');
Route::permanentRedirect('/contactos', '/plataforma/contactos');

// Catálogo e contactos abertos a quem ainda não tem conta; comprar pede sessão
Route::get('/plataforma/cursos', CatalogController::class)->name('catalog');
Route::post('/plataforma/cursos/{course:slug}/aviso', [CatalogController::class, 'notify'])->middleware(['auth', 'verified', 'throttle:30,1'])->name('catalog.notify');
Route::get('/plataforma/contactos', [ContactController::class, 'show'])->name('contacts');
// Lupa do topo: só categorias e cursos (2026-11-24)
Route::get('/plataforma/pesquisa', \App\Http\Controllers\SearchController::class)->middleware('throttle:120,1')->name('search');
// Opiniões publicadas de um curso (caixa do curso no catálogo, também sem sessão)
Route::get('/plataforma/cursos/{course:slug}/opinioes', [OpinionController::class, 'index'])->middleware('throttle:120,1')->name('opinions.index');
Route::post('/plataforma/contactos', [ContactController::class, 'store'])->middleware('throttle:contacts')->name('contacts.store');

// Confirmar um certificado (QR do PDF, «Copiar link» ou escrevendo o código), sem sessão
Route::get('/certificado/{code?}', [CertificateController::class, 'show'])->where('code', '[\w-]{1,50}')->middleware('throttle:60,1')->name('certificate.show');

Route::get('/dashboard', DashboardController::class)
    ->middleware(['auth', 'verified'])
    ->name('dashboard');

// Clique num curso do catálogo (para as estatísticas da Administração)
Route::post('/plataforma/cursos/{course:slug}/visto', CourseViewController::class)
    ->middleware(['auth', 'throttle:120,1'])
    ->name('catalog.view');

// Páginas em painéis do aluno, disposição das caixas e mensagens com o formador
Route::middleware(['auth', 'verified'])->prefix('plataforma')->group(function () {
    Route::inertia('/manual', 'Manual')->name('manual');
    Route::get('/meus-cursos', [StudentAreaController::class, 'courses'])->name('student.courses');
    Route::get('/avaliacoes', [StudentAreaController::class, 'assessments'])->name('student.assessments');
    Route::get('/documentos', [StudentAreaController::class, 'documents'])->name('student.documents');
    Route::get('/certificados', [StudentAreaController::class, 'certificates'])->name('student.certificates');
    Route::get('/certificados/{code}/pdf', [CertificateController::class, 'download'])->where('code', '[\w-]{1,50}')->middleware('throttle:30,1')->name('certificates.pdf');
    Route::put('/paineis/{view}', [PanelLayoutController::class, 'update'])->middleware('throttle:120,1')->name('panels.update');
    Route::delete('/paineis/{view}', [PanelLayoutController::class, 'destroy'])->middleware('throttle:120,1')->name('panels.destroy');
    Route::post('/mensagens', [CourseMessageController::class, 'store'])->middleware('throttle:30,1')->name('messages.store');
    Route::post('/mensagens/lidas', [CourseMessageController::class, 'read'])->middleware('throttle:120,1')->name('messages.read');
    // Conversas com o avatar (Tavus): o limite diário está no AvatarService; aqui só se trava o abuso de pedidos
    Route::post('/avatar/conversas', [AvatarController::class, 'store'])->middleware('throttle:10,1')->name('avatar.start');
    Route::post('/avatar/conversas/{conversation}/terminar', [AvatarController::class, 'end'])->middleware('throttle:30,1')->name('avatar.end');
    Route::post('/avatar/curso', [AvatarController::class, 'course'])->middleware('throttle:30,1')->name('avatar.course');
    Route::post('/avatar/minutos/{course:slug}', [AvatarController::class, 'buy'])->middleware('throttle:10,1')->name('avatar.buy');
});

// Avisos do Tavus sobre as conversas do avatar (assinados; sem sessão nem CSRF)
Route::post('/webhooks/tavus', [AvatarController::class, 'webhook'])->middleware('throttle:120,1')->name('avatar.webhook');

// Pagamentos na plataforma (easypay): a página de compra e os avisos de pagamento (sem sessão nem CSRF; com o código da easypay)
Route::middleware(['auth', 'verified'])->prefix('compra/{payment}')->name('payment.')->controller(PaymentController::class)->group(function () {
    Route::get('/', 'show')->middleware('throttle:60,1')->name('show');
    Route::put('/nif', 'nif')->middleware('throttle:20,1')->name('nif');
    Route::post('/sessao', 'session')->middleware('throttle:15,1')->name('session');
    Route::get('/estado', 'status')->middleware('throttle:60,1')->name('status');
});
Route::post('/webhooks/easypay', [PaymentController::class, 'webhook'])->middleware('throttle:240,1')->name('payment.webhook');

// Avisos do browser sobre o que a política de conteúdo (CSP) bloquearia: ficam no registo (ver SecurityHeaders)
Route::post('/csp-report', function (\Illuminate\Http\Request $request) {
    $report = json_decode((string) $request->getContent(), true);
    $r = is_array($report) ? ($report['csp-report'] ?? $report[0]['body'] ?? $report) : [];
    \Illuminate\Support\Facades\Log::warning('CSP', [
        'page' => mb_substr((string) ($r['document-uri'] ?? $r['documentURL'] ?? ''), 0, 300),
        'directive' => mb_substr((string) ($r['violated-directive'] ?? $r['effectiveDirective'] ?? ''), 0, 100),
        'blocked' => mb_substr((string) ($r['blocked-uri'] ?? $r['blockedURL'] ?? ''), 0, 300),
    ]);

    return response()->noContent();
})->middleware('throttle:30,1')->name('csp.report');

// Vídeos e anexos das aulas no disco privado: só para quem pode abrir a aula (ver CourseFiles).
// Os ficheiros que ainda estejam na pasta pública são entregues diretamente pelo servidor web, sem passar aqui.
Route::middleware(['auth', 'verified', 'throttle:600,1'])->prefix('storage/'.CourseBuilder::UPLOAD_DIR)->name('media.')->group(function () {
    Route::get('/videos/{file}', [MediaController::class, 'video'])->where('file', '[\w-]+\.(mp4|webm)')->name('video');
    Route::get('/anexos/{path}', [MediaController::class, 'attachment'])->where('path', '[\w./-]+')->name('attachment');
});

// Página do curso e da aula do aluno
Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/plataforma/cursos/{course:slug}', LearnCourseController::class)->name('learn.course');
    Route::get('/plataforma/cursos/{course:slug}/aulas/{lesson}', [LessonController::class, 'show'])->name('learn.lesson');
    // Opinião do aluno no fim do curso e resposta do formador (as duas aprovadas pela equipa t.academy)
    Route::post('/plataforma/cursos/{course:slug}/opiniao', [OpinionController::class, 'store'])->middleware('throttle:20,1')->name('opinions.store');
    Route::post('/formador/opinioes/{review}/resposta', [OpinionController::class, 'reply'])->middleware('throttle:30,1')->name('opinions.reply');
    Route::post('/plataforma/cursos/{course:slug}/avaliacao-final', [LessonController::class, 'finalQuiz'])->middleware('throttle:30,1')->name('learn.final');
    Route::middleware('throttle:120,1')->prefix('plataforma/aulas/{lesson}')->name('learn.')->group(function () {
        Route::post('/progresso', [LessonController::class, 'progress'])->name('progress');
        Route::post('/perguntas/{check}', [LessonController::class, 'check'])->name('check');
        Route::post('/quiz', [LessonController::class, 'quiz'])->name('quiz');
        Route::post('/feito', [LessonController::class, 'done'])->name('done'); // exercício prático
        Route::post('/notas', [LessonController::class, 'storeNote'])->name('notes.store');
        Route::delete('/notas/{note}', [LessonController::class, 'destroyNote'])->name('notes.destroy');
    });
});

// "Os meus cursos": só formadores e admins (CoursePolicy + Gate::before do admin)
Route::middleware(['auth', 'verified', 'can:viewAny,App\Models\Course'])
    ->prefix('formador')->name('instructor.')->controller(CourseBuilderController::class)
    ->group(function () {
        Route::get('/cursos', 'index')->name('courses.index');
        Route::get('/cursos/novo', 'create')->name('courses.create');
        Route::post('/cursos', 'store')->name('courses.store');
        Route::get('/cursos/{course}/editar', 'edit')->name('courses.edit');
        Route::put('/cursos/{course}', 'update')->name('courses.update');
        Route::post('/cursos/{course}/publicar', 'publish')->name('courses.publish');
        Route::post('/cursos/{course}/rascunho', 'unpublish')->name('courses.unpublish');
        Route::post('/cursos/brevemente', 'storeSoon')->name('courses.soon');
        Route::delete('/cursos/{course}', 'destroy')->name('courses.destroy');
        Route::post('/cursos/{course}/duplicar', 'duplicate')->middleware('throttle:20,1')->name('courses.duplicate');
        Route::get('/cursos/{course}/alunos', 'students')->name('courses.students');
        Route::get('/cursos/{course}/alunos/{student}', 'student')->name('courses.student');
        Route::post('/cursos/{course}/alunos/{student}/presenca', 'attendance')->middleware('throttle:120,1')->name('courses.attendance');
        Route::get('/cursos/{course}/impacto', 'impact')->middleware('throttle:60,1')->name('courses.impact');
        Route::get('/guia-pdf', 'pdfGuide')->name('pdf-guide');
        Route::post('/legendas', 'uploadCaptions')->middleware('throttle:60,1')->name('captions');
        Route::post('/uploads', 'upload')->middleware('throttle:60,1')->name('uploads');
        // Vídeo da aula, enviado aos pedaços (cada pedido fica abaixo dos limites do PHP e do proxy)
        Route::post('/videos', 'uploadVideo')->middleware('throttle:1200,1')->name('videos');
        // Vídeo no Bunny (VIDEO_STORAGE=bunny): cria e assina o envio, e diz se já está pronto
        Route::post('/videos/bunny', 'startBunnyVideo')->middleware('throttle:30,1')->name('videos.bunny');
        Route::get('/videos/bunny/{guid}', 'bunnyVideo')->whereUuid('guid')->middleware('throttle:120,1')->name('videos.bunny.status');
        Route::post('/anexos', 'uploadAttachment')->middleware('throttle:1200,1')->name('attachments');
        // Link do Google Slides ou Forms: confirma o tipo e se está partilhado (o servidor pergunta ao Google)
        Route::post('/links/google', 'googleLink')->middleware('throttle:30,1')->name('google-link');
    });

// Avaliações do formador (navegação "só o seu trabalho")
Route::middleware(['auth', 'verified', 'can:viewAny,App\Models\Course'])
    ->prefix('formador')->name('instructor.')->controller(InstructorHomeController::class)
    ->group(function () {
        // O Início do formador passou para o Início de todos (/dashboard), com ?conversa=… das mensagens
        Route::get('/', fn (\Illuminate\Http\Request $r) => redirect('/dashboard'.($r->getQueryString() ? '?'.$r->getQueryString() : '')))->name('home');
        Route::get('/avaliacoes', 'assessments')->name('assessments');
    });

// Compra a título pessoal (pagamento simulado → pedido "Pago" que o Gestor de Cursos autoriza)
Route::post('/cursos/{course:slug}/comprar', [PurchaseController::class, 'store'])
    ->middleware(['auth', 'verified', 'throttle:10,1'])
    ->name('courses.purchase');

// "Equipa": só o team leader, e só a sua equipa
Route::middleware(['auth', 'verified', 'can:equipa'])->group(function () {
    Route::get('/equipa', [TeamController::class, 'show'])->name('team.show');
    Route::post('/equipa/pedidos', [TeamController::class, 'requestChange'])->middleware('throttle:10,1')->name('team.request');
    Route::post('/equipa/lembretes', [TeamController::class, 'remind'])->middleware('throttle:10,1')->name('team.remind');
    Route::post('/equipa/atribuir', [TeamController::class, 'assign'])->middleware('throttle:10,1')->name('team.assign');
});

// "Pedidos" e "Equipas": Gestor de Cursos e admin
Route::middleware(['auth', 'verified'])->prefix('gestao')->name('staff.')->group(function () {
    Route::middleware('can:pedidos')->group(function () {
        Route::get('/pedidos', [RequestController::class, 'index'])->name('requests.index');
        Route::post('/pedidos/atribuir', [RequestController::class, 'take'])->name('requests.take');
        Route::patch('/pedidos/{contactRequest}', [RequestController::class, 'update'])->name('requests.update');
        Route::post('/pedidos/{contactRequest}/responder', [RequestController::class, 'reply'])->name('requests.reply');
        Route::post('/pedidos/{contactRequest}/equipa', [RequestController::class, 'createTeam'])->name('requests.team');
        Route::post('/pedidos/{contactRequest}/autorizar', [RequestController::class, 'authorizePurchase'])->name('requests.authorize');
    });
    Route::middleware('can:opinioes')->group(function () {
        Route::get('/opinioes', [OpinionController::class, 'moderation'])->name('opinions.index');
        Route::patch('/opinioes/{review}', [OpinionController::class, 'decide'])->name('opinions.decide');
    });
    Route::middleware('can:equipas')->group(function () {
        Route::get('/equipas', [StaffTeamController::class, 'index'])->name('teams.index');
        Route::get('/equipas/{company}', [StaffTeamController::class, 'show'])->name('teams.show');
        Route::put('/equipas/{company}', [StaffTeamController::class, 'update'])->name('teams.update');
    });
});

// Administração: estatísticas, catálogo, pessoas e permissões (cada secção pede a sua permissão)
Route::middleware(['auth', 'verified'])->prefix('administracao')->name('admin.')->group(function () {
    Route::get('/cursos/{course}', [AdminController::class, 'course'])->middleware('can:estatisticas')->name('course');
    Route::post('/pessoas', [AdminPeopleController::class, 'store'])->middleware(['can:pessoas', 'throttle:30,1'])->name('people.store');
    Route::post('/pessoas/perfil', [AdminPeopleController::class, 'changeRoles'])->middleware('can:pessoas')->name('people.roles');
    Route::put('/pessoas/{user}', [AdminPeopleController::class, 'update'])->middleware('can:pessoas')->name('people.update');
    Route::delete('/pessoas/{user}', [AdminPeopleController::class, 'destroy'])->middleware('can:pessoas')->name('people.destroy');
    Route::post('/pessoas/{id}/reativar', [AdminPeopleController::class, 'restore'])->middleware('can:pessoas')->name('people.restore');
    Route::middleware('can:pessoas')->controller(AdminCertificateController::class)->prefix('certificados')->name('certificates.')->group(function () {
        Route::post('/procurar', 'search')->middleware('throttle:60,1')->name('search');
        Route::post('/{certificate}/enviar', 'send')->middleware('throttle:10,1')->name('send');
        Route::patch('/{certificate}', 'rename')->middleware('throttle:30,1')->name('rename');
        Route::delete('/{certificate}', 'destroy')->middleware('throttle:30,1')->name('destroy');
    });
    Route::put('/permissoes', [AdminPeopleController::class, 'permissions'])->middleware('can:pessoas')->name('permissions');
    Route::put('/formador-ia-preco', [AdminController::class, 'avatarCost'])->middleware(['can:cursos.avatar.gerir', 'can:estatisticas'])->name('avatar.cost');
    Route::put('/formador-ia-regras', [AdminController::class, 'avatarRules'])->middleware(['can:cursos.avatar.gerir', 'can:estatisticas'])->name('avatar.rules');
    Route::put('/formador-ia/{course}', [AdminController::class, 'avatar'])->middleware('can:cursos.avatar.gerir')->name('avatar');
    Route::middleware('can:cursos.todos')->group(function () {
        Route::post('/areas', [AreaController::class, 'store'])->name('areas.store');
        Route::put('/areas/{category}', [AreaController::class, 'update'])->name('areas.update');
        Route::delete('/areas/{category}', [AreaController::class, 'destroy'])->name('areas.destroy');
    });
    Route::get('/registo/exportar', [AdminController::class, 'exportActivity'])->middleware('throttle:10,1')->name('activity.export');
    Route::get('/{section?}', [AdminController::class, 'index'])->whereIn('section', AdminController::SECTIONS)->name('index');
});

Route::middleware('auth')->group(function () {
    // Definições (conta, aparência). /profile ficou como endereço antigo e leva para aqui.
    Route::get('/definicoes', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::put('/definicoes/tema', [ProfileController::class, 'theme'])->name('profile.theme');
    Route::put('/definicoes/notificacoes', [ProfileController::class, 'notifications'])->name('profile.notifications');
    // Só GET: o Route::redirect apanha todos os métodos e, com as rotas em cache (php artisan optimize), ficava com o
    // «Guardar» e o «Apagar conta», que não faziam nada (2026-12-31)
    Route::get('/profile', fn () => redirect()->route('profile.edit'));
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

require __DIR__.'/auth.php';
