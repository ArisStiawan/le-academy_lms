<?php

namespace App\Services\Ai;

use App\Contracts\LlmClientInterface;
use App\Models\AiSetting;
use Illuminate\Support\Facades\Http;

class OpenAiCompatibleClient implements LlmClientInterface
{
    private function settings(): array
    {
        $row = AiSetting::query()->first();

        return [
            'base_url' => rtrim($row?->base_url ?: config('services.ai.base_url', 'https://api.openai.com/v1'), '/'),
            'api_key' => (string) config('services.ai.api_key', ''),
            'chat_model' => $row?->chat_model ?: config('services.ai.chat_model', 'gpt-4o-mini'),
            'embedding_model' => $row?->embedding_model ?: config('services.ai.embedding_model', 'text-embedding-3-small'),
        ];
    }

    public function chat(array $messages, ?string $model = null): array
    {
        $cfg = $this->settings();
        $usedModel = $model ?: $cfg['chat_model'];

        if (empty($cfg['api_key'])) {
            return $this->fallbackChat($messages, $usedModel);
        }

        $res = Http::withToken($cfg['api_key'])
            ->timeout(60)
            ->post("{$cfg['base_url']}/chat/completions", [
                'model' => $usedModel,
                'messages' => $messages,
                'stream' => false,
                'temperature' => 0.3,
            ]);

        if (! $res->successful()) {
            throw new \RuntimeException('Layanan AI tidak merespons (HTTP '.$res->status().').');
        }

        return [
            'content' => (string) $res->json('choices.0.message.content', ''),
            'model' => (string) $res->json('model', $usedModel),
            'token_usage' => (int) $res->json('usage.total_tokens', 0),
        ];
    }

    public function streamChat(array $messages, callable $onDelta, ?string $model = null): array
    {
        $result = $this->chat($messages, $model);
        $words = preg_split('/(\s+)/u', $result['content'], -1, PREG_SPLIT_DELIM_CAPTURE) ?: [$result['content']];

        foreach (array_chunk($words, 6) as $chunk) {
            $onDelta(implode('', $chunk));
        }

        return $result;
    }

    public function embed(string $text, ?string $model = null): array
    {
        $cfg = $this->settings();
        $usedModel = $model ?: $cfg['embedding_model'];

        if (empty($cfg['api_key'])) {
            return $this->deterministicEmbedding($text);
        }

        $res = Http::withToken($cfg['api_key'])
            ->timeout(30)
            ->post("{$cfg['base_url']}/embeddings", [
                'model' => $usedModel,
                'input' => mb_substr($text, 0, 8000),
            ]);

        if (! $res->successful()) {
            return $this->deterministicEmbedding($text);
        }

        return $res->json('data.0.embedding', $this->deterministicEmbedding($text));
    }

    /**
     * Fallback aman bila AI_API_KEY belum diisi pada environment lokal.
     */
    private function fallbackChat(array $messages, string $model): array
    {
        $lastUser = '';
        foreach (array_reverse($messages) as $msg) {
            if (($msg['role'] ?? '') === 'user') {
                $lastUser = $msg['content'] ?? '';
                break;
            }
        }

        $content = "AI Provider belum dikonfigurasi (`AI_API_KEY` kosong). Pertanyaan Anda diterima: \"{$lastUser}\".";

        return [
            'content' => $content,
            'model' => $model.' (fallback)',
            'token_usage' => str_word_count($content),
        ];
    }

    /**
     * Hashing projection 64-dimensi sebagai fallback lokal ketika API key tidak tersedia.
     *
     * @return array<int, float>
     */
    private function deterministicEmbedding(string $text): array
    {
        $vec = array_fill(0, 64, 0.0);
        $tokens = preg_split('/\W+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        foreach ($tokens as $tok) {
            $idx = abs(crc32($tok)) % 64;
            $vec[$idx] += 1.0;
        }

        $norm = sqrt(array_sum(array_map(fn ($v) => $v * $v, $vec))) ?: 1.0;

        return array_map(fn ($v) => $v / $norm, $vec);
    }
}
