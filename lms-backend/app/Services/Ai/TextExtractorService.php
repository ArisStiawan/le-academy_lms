<?php

namespace App\Services\Ai;

use Illuminate\Support\Facades\Storage;
use Smalot\PdfParser\Parser;

class TextExtractorService
{
    public function extractFromFile(string $disk, string $path, string $mimeType, string $fileName): string
    {
        if (! Storage::disk($disk)->exists($path)) {
            return '';
        }

        $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        $raw = Storage::disk($disk)->get($path);

        if (in_array($ext, ['txt', 'md', 'csv'], true) || str_starts_with($mimeType, 'text/')) {
            return $this->normalize($raw);
        }

        if ($ext === 'pdf' || $mimeType === 'application/pdf') {
            try {
                $parser = new Parser;
                $pdf = $parser->parseContent($raw);

                return $this->normalize($pdf->getText());
            } catch (\Throwable) {
                return '';
            }
        }

        if ($ext === 'docx' || str_contains($mimeType, 'wordprocessingml')) {
            return $this->extractDocx($raw);
        }

        return '';
    }

    /**
     * @return array<int, string>
     */
    public function chunkText(string $text, int $chunkSize = 1000, int $overlap = 150): array
    {
        $text = $this->normalize($text);
        if ($text === '') {
            return [];
        }

        $chunks = [];
        $len = mb_strlen($text);
        $offset = 0;

        while ($offset < $len) {
            $piece = mb_substr($text, $offset, $chunkSize);
            $chunks[] = trim($piece);
            if ($offset + $chunkSize >= $len) {
                break;
            }
            $offset += max(1, $chunkSize - $overlap);
        }

        return array_values(array_filter($chunks));
    }

    private function extractDocx(string $binary): string
    {
        if (! class_exists(\ZipArchive::class)) {
            return '';
        }

        $tmp = tempnam(sys_get_temp_dir(), 'docx_');
        if (! $tmp) {
            return '';
        }

        try {
            file_put_contents($tmp, $binary);
            $zip = new \ZipArchive;
            if ($zip->open($tmp) === true) {
                $xml = $zip->getFromName('word/document.xml') ?: '';
                $zip->close();
                $plain = strip_tags(str_replace(['</w:p>', '</w:tr>'], "\n", $xml));

                return $this->normalize($plain);
            }
        } finally {
            @unlink($tmp);
        }

        return '';
    }

    private function normalize(string $text): string
    {
        $text = preg_replace('/[ \t]+/', ' ', $text) ?? $text;
        $text = preg_replace('/\n{3,}/', "\n\n", $text) ?? $text;

        return trim($text);
    }
}
