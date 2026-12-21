<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ClassEnrollment;
use App\Models\Classroom;
use App\Models\LearningProgress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProgressController extends Controller
{
    public function myProgress(Request $request): JsonResponse
    {
        $user = $request->user();

        $enrollments = ClassEnrollment::with('classroom:id,name,class_code,class_type,passing_score')
            ->where('student_id', $user->id)
            ->whereIn('status', ['active', 'completed'])
            ->get()
            ->map(function (ClassEnrollment $enrollment) {
                $totalMaterials = $enrollment->classroom->materials()
                    ->where('is_published', true)
                    ->count();

                $completedMaterials = LearningProgress::where('enrollment_id', $enrollment->id)
                    ->where('status', 'completed')
                    ->count();

                $pct = $totalMaterials > 0
                    ? (int) round(($completedMaterials / $totalMaterials) * 100)
                    : 0;

                return [
                    'enrollment_id' => $enrollment->id,
                    'classroom' => $enrollment->classroom,
                    'status' => $enrollment->status,
                    'total_materials' => $totalMaterials,
                    'completed_materials' => $completedMaterials,
                    'material_progress_pct' => $pct,
                ];
            });

        return response()->json([
            'message' => 'Progres belajar berhasil diambil.',
            'data' => $enrollments,
        ]);
    }

    public function classroomProgress(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($classroom->canManage($user), 403, 'Hanya Admin atau Guru kelas yang dapat melihat progres kelas.');

        $totalMaterials = $classroom->materials()->where('is_published', true)->count();

        $students = ClassEnrollment::with('student:id,name,email')
            ->where('classroom_id', $classroom->id)
            ->whereIn('status', ['active', 'completed'])
            ->get()
            ->map(function (ClassEnrollment $enrollment) use ($totalMaterials) {
                $completedMaterials = LearningProgress::where('enrollment_id', $enrollment->id)
                    ->where('status', 'completed')
                    ->count();

                return [
                    'enrollment_id' => $enrollment->id,
                    'student' => $enrollment->student,
                    'status' => $enrollment->status,
                    'completed_materials' => $completedMaterials,
                    'total_materials' => $totalMaterials,
                    'material_progress_pct' => $totalMaterials > 0
                        ? (int) round(($completedMaterials / $totalMaterials) * 100)
                        : 0,
                ];
            });

        return response()->json([
            'message' => 'Progres siswa kelas berhasil diambil.',
            'data' => $students,
        ]);
    }
}
