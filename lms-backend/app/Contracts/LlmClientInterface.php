<?php

namespace App\Contracts;

interface LlmClientInterface
{
    /**
     * @param  array<int, array{role:string, content:string}>  $messages
     * @return array{content:string, model:string, token_usage:int}
     */
    public function chat(array $messages, ?string $model = null): array;

    /**
     * @param  array<int, array{role:string, content:string}>  $messages
     * @param  callable(string):void  $onDelta
     * @return array{content:string, model:string, token_usage:int}
     */
    public function streamChat(array $messages, callable $onDelta, ?string $model = null): array;

    /**
     * @return array<int, float>
     */
    public function embed(string $text, ?string $model = null): array;
}
