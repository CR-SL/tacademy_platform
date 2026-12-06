<?php

namespace App\Services;

use RuntimeException;

/** Acabaram os minutos de avatar do curso (os incluídos e os comprados). */
class AvatarLimitReached extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Acabaram os minutos de avatar do curso.');
    }
}
