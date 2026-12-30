<?php

namespace App\Services;

use RuntimeException;

/** O aluno já usou as tentativas deste teste (ou da avaliação final) com o avatar. */
class AvatarAttemptsUsed extends RuntimeException {}
