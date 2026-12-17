<?php

namespace App\Http\Requests;

use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProfileUpdateRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'], // users.name guarda 150
            'email' => [
                'required',
                'string',
                'lowercase',
                'email',
                'max:150', // users.email guarda 150
                Rule::unique(User::class)->ignore($this->user()->id),
            ],
            ...User::contactRules(),
            // O formulário envia sempre o telefone (e não o deixa vazio); quem não o envia não o perde
            'phone' => ['sometimes', ...User::contactRules()['phone']],
        ];
    }
}
