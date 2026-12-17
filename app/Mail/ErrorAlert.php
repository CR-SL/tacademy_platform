<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Aviso ao dev de um erro do servidor (ver App\Support\ErrorReporting). Texto simples, sem a marca. */
class ErrorAlert extends Mailable
{
    public function __construct(public array $error) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: '[t.academy '.$this->error['env'].'] '.$this->error['ref'].' · '.class_basename($this->error['class']));
    }

    public function content(): Content
    {
        return new Content(text: 'emails.error-alert');
    }
}
