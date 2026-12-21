<?php

namespace App\Services\Ai;

use App\Contracts\LlmClientInterface;
use App\Models\KnowledgeChunk;
use App\Models\User;

class RagRetrieverService
{
    public function __construct(
        private LlmClientInterface $llm,
    ) {}

    /**
     * Ambil potongan materi relevan yang hanya berasal dari kelas yang diikuti siswa
     * (atau kelas yang dikelola Guru/Admin). Kunci jawaban ujian tidak pernah diindeks.
     *
     * @return array<int, array{material_id:int, material_title:string, classroom_id:int, excerpt:string, score:float}>
     */
    public function retrieve(User $user, string $query, ?int $classroomId = null, int $limit = 4): array
    {
        $accessibleClassroomIds = $this->accessibleClassroomIds($user, $classroomId);
        if (empty($accessibleClassroomIds)) {
            return [];
        }

        $chunks = KnowledgeChunk::with('material:id,classroom_id,title,is_published')
            ->whereHas('material', fn ($q) => $q
                ->whereIn('classroom_id', $accessibleClassroomIds)
                ->where('is_published', true))
            ->get();

        if ($chunks->isEmpty()) {
            return [];
        }

        $queryVec = $this->llm->embed($query);
        $keywords = array_filter(preg_split('/\W+/u', mb_strtolower($query), -1, PREG_SPLIT_NO_EMPTY) ?: []);

        $scored = $chunks->map(function (KnowledgeChunk $chunk) use ($queryVec, $keywords) {
            $cosine = $this->cosineSimilarity($queryVec, $chunk->embedding_json ?? []);

            $lowerContent = mb_strtolower($chunk->chunk_content);
            $hits = 0;
            foreach ($keywords as $kw) {
                if (mb_strlen($kw) >= 3 && str_contains($lowerContent, $kw)) {
                    $hits++;
                }
            }
            $keywordScore = count($keywords) > 0 ? ($hits / count($keywords)) : 0.0;
            $score = ($cosine * 0.7) + ($keywordScore * 0.3);

            return [
                'material_id' => $chunk->material_id,
                'material_title' => $chunk->material->title,
                'classroom_id' => $chunk->material->classroom_id,
                'excerpt' => $chunk->chunk_content,
                'score' => round($score, 4),
            ];
        })
            ->sortByDesc('score')
            ->take($limit)
            ->values()
            ->all();

        return $scored;
    }

    /**
     * @return array<int, int>
     */
    private function accessibleClassroomIds(User $user, ?int $classroomId): array
    {
        if ($user->hasRole('admin')) {
            return $classroomId
                ? [$classroomId]
                : \App\Models\Classroom::pluck('id')->all();
        }

        if ($user->hasRole('guru')) {
            $ids = $user->teachingClassrooms()->pluck('classrooms.id')->all();

            return $classroomId
                ? (in_array($classroomId, $ids, true) ? [$classroomId] : [])
                : $ids;
        }

        $ids = $user->enrollments()
            ->whereIn('status', ['active', 'completed'])
            ->pluck('classroom_id')
            ->all();

        return $classroomId
            ? (in_array($classroomId, $ids, true) ? [$classroomId] : [])
            : $ids;
    }

    /**
     * @param  array<int, float>  $a
     * @param  array<int, float>  $b
     */
    private function cosineSimilarity(array $a, array $b): float
    {
        if (empty($a) || empty($b) || count($a) !== count($b)) {
            return 0.0;
        }

        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;
        foreach ($a as $i => $val) {
            $dot += $val * $b[$i];
            $normA += $val * $val;
            $normB += $b[$i] * $b[$i];
        }

        $denom = sqrt($normA) * sqrt($normB);

        return $denom > 0 ? ($dot / $denom) : 0.0;
    }
}
