<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrivateStorageService
{
    public function disk(): string
    {
        return config('filesystems.default', 'local');
    }

    /**
     * @return array{file_name:string, storage_disk:string, file_path:string, mime_type:string, file_size:int}
     */
    public function store(UploadedFile $file, string $directory): array
    {
        $disk = $this->disk();
        $ext = $file->getClientOriginalExtension();
        $safeName = Str::uuid()->toString().($ext ? '.'.$ext : '');
        $path = Storage::disk($disk)->putFileAs(
            'private/'.trim($directory, '/'),
            $file,
            $safeName,
            ['visibility' => 'private']
        );

        return [
            'file_name' => $file->getClientOriginalName(),
            'storage_disk' => $disk,
            'file_path' => $path,
            'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
            'file_size' => (int) $file->getSize(),
        ];
    }

    public function download(string $disk, string $path, string $downloadName): StreamedResponse
    {
        abort_unless(Storage::disk($disk)->exists($path), 404, 'File tidak ditemukan.');

        return Storage::disk($disk)->download($path, $downloadName);
    }

    public function delete(string $disk, string $path): void
    {
        if ($path && Storage::disk($disk)->exists($path)) {
            Storage::disk($disk)->delete($path);
        }
    }
}
