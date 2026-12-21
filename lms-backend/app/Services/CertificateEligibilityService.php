<?php

namespace App\Services;

use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\ExamAttempt;
use App\Models\LearningProgress;
use App\Models\Submission;
use App\Models\User;

class CertificateEligibilityService
{
    /**
     * @return array{eligible:bool, reasons:array<int,string>, enrollment:?ClassEnrollment, summary:array<string,mixed>}
     */
    public function evaluate(Classroom $classroom, User $student): array
    {
        $enrollment = ClassEnrollment::where('classroom_id', $classroom->id)
            ->where('student_id', $student->id)
            ->whereIn('status', ['active', 'completed'])
            ->first();

        if (! $enrollment) {
            return [
                'eligible' => false,
                'reasons' => ['Siswa tidak terdaftar aktif di kelas ini.'],
                'enrollment' => null,
                'summary' => [],
            ];
        }

        $reasons = [];

        // 1. Materi published harus 100% selesai
        $totalMaterials = $classroom->materials()->where('is_published', true)->count();
        $completedMaterials = $totalMaterials > 0
            ? LearningProgress::where('enrollment_id', $enrollment->id)
                ->where('status', 'completed')
                ->whereHas('material', fn ($q) => $q->where('classroom_id', $classroom->id)->where('is_published', true))
                ->count()
            : 0;

        if ($completedMaterials < $totalMaterials) {
            $reasons[] = "Materi selesai {$completedMaterials}/{$totalMaterials} (wajib 100%).";
        }

        // 2. Semua tugas wajib harus dinilai & lulus passing_score kelas
        $requiredAssignments = $classroom->assignments()
            ->where('is_required', true)
            ->where('status', '!=', 'draft')
            ->get();

        $passedAssignments = 0;
        foreach ($requiredAssignments as $assignment) {
            $sub = Submission::with('grade')
                ->where('assignment_id', $assignment->id)
                ->where('student_id', $student->id)
                ->first();

            if (! $sub || ! $sub->grade || $sub->grade->status !== 'published') {
                $reasons[] = "Tugas wajib \"{$assignment->title}\" belum dikumpulkan atau belum dinilai.";
                continue;
            }

            $pct = ($sub->grade->score / max(1, $assignment->max_score)) * 100;
            if ($pct < $classroom->passing_score) {
                $reasons[] = "Nilai tugas \"{$assignment->title}\" belum memenuhi batas kelulusan ({$classroom->passing_score}%).";
                continue;
            }

            $passedAssignments++;
        }

        // 3. Semua ujian wajib harus memiliki minimal 1 attempt graded yang lulus
        $requiredExams = $classroom->exams()
            ->where('is_required', true)
            ->where('status', '!=', 'draft')
            ->get();

        $passedExams = 0;
        foreach ($requiredExams as $exam) {
            $passing = $exam->passing_score ?? $classroom->passing_score;
            $bestAttempt = ExamAttempt::where('exam_id', $exam->id)
                ->where('student_id', $student->id)
                ->where('status', 'graded')
                ->orderByDesc('total_score')
                ->first();

            if (! $bestAttempt) {
                $reasons[] = "Ujian wajib \"{$exam->title}\" belum diselesaikan/dinilai.";
                continue;
            }

            $pct = ($bestAttempt->total_score / max(1, $exam->max_score)) * 100;
            if ($pct < $passing) {
                $reasons[] = "Nilai ujian \"{$exam->title}\" belum memenuhi batas kelulusan ({$passing}%).";
                continue;
            }

            $passedExams++;
        }

        return [
            'eligible' => count($reasons) === 0,
            'reasons' => $reasons,
            'enrollment' => $enrollment,
            'summary' => [
                'completed_materials' => $completedMaterials,
                'total_materials' => $totalMaterials,
                'passed_assignments' => $passedAssignments,
                'total_required_assignments' => $requiredAssignments->count(),
                'passed_exams' => $passedExams,
                'total_required_exams' => $requiredExams->count(),
                'passing_score' => $classroom->passing_score,
            ],
        ];
    }
}
