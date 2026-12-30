<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Um valor que se muda na Administração. Nunca guardar aqui chaves nem palavras-passe: essas ficam no .env. */
class Setting extends Model
{
    protected $primaryKey = 'key';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = ['key', 'value'];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }
}
