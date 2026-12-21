<?php

namespace App\Jobs;

use App\Contracts\LlmClientInterface;
use App\Models\KnowledgeChunk;
use App\Models\Material;
use App\Services\Ai\TextExtractorService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class IndexMaterialForRagJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public int $materialId,
    ) {}

    public function handle(TextExtractorService $extractor, LlmClientInterface $llm): void
    {
        $material = Material::with('attachments')->find($this->materialId);
        if (! $material) {
            return;
        }

        KnowledgeChunk::where('material_id', $material->id)->delete();

        if (! $material->is_published) {
            return;
        }

        $parts = array_filter([
            "Judul Materi: {$material->title}",
            $material->description ? "Deskripsi: {$material->description}" : null,
            $material->content_type === 'text' && $material->content_body ? $material->content_body : null,
            in_array($material->content_type, ['video', 'link'], true) && $material->content_url
                ? "Tautan ({$material->content_type}): {$material->content_url}"
                : null,
        ]);

        if ($material->content_type === 'document') {
            foreach ($material->attachments as $attachment) {
                $extracted = $extractor->extractFromFile(
                    $attachment->storage_disk,
                    $attachment->file_path,
                    $attachment->mime_type,
                    $attachment->file_name
                );
                if ($extracted !== '') {
                    $parts[] = "Lampiran {$attachment->file_name}:\n{$extracted}";
                }
            }
        }

        $fullText = implode("\n\n", $parts);
        $chunks = $extractor->chunkText($fullText);

        foreach ($chunks as $index => $chunkContent) {
            $embedding = $llm->embed($chunkContent);

            KnowledgeChunk::create([
                'material_id' => $material->id,
                'chunk_index' => $index,
                'chunk_content' => $chunkContent,
                'embedding_json' => $embedding,
                'metadata' => [
                    'classroom_id' => $material->classroom_id,
                    'material_title' => $material->title,
                    'content_type' => $material->content_type,
                ],
            ]);
        }
    }
}
