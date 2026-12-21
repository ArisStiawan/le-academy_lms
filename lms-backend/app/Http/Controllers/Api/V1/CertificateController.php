<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\Classroom;
use App\Models\Notification;
use App\Services\AuditLogger;
use App\Services\CertificateEligibilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class CertificateController extends Controller
{
    public function __construct(
        private CertificateEligibilityService $eligibility,
    ) {}

    public function eligibility(Request $request, Classroom $classroom): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa') && $classroom->hasActiveStudent($user), 403, 'Kamu tidak terdaftar di kelas ini.');

        $result = $this->eligibility->evaluate($classroom, $user);

        return response()->json([
            'message' => 'Status kelayakan sertifikat berhasil diperiksa.',
            'data' => [
                'eligible' => $result['eligible'],
                'reasons' => $result['reasons'],
                'summary' => $result['summary'],
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('siswa'), 403, 'Hanya Siswa yang dapat mengajukan sertifikat.');

        $validated = $request->validate([
            'classroom_id' => ['required', 'integer', 'exists:classrooms,id'],
        ]);

        $classroom = Classroom::findOrFail($validated['classroom_id']);
        $eval = $this->eligibility->evaluate($classroom, $user);

        if (! $eval['enrollment']) {
            abort(403, 'Kamu tidak terdaftar di kelas ini.');
        }

        if (! $eval['eligible']) {
            return response()->json([
                'message' => 'Persyaratan kelulusan kelas belum terpenuhi.',
                'errors' => ['classroom_id' => $eval['reasons']],
                'data' => $eval['summary'],
            ], 422);
        }

        $existing = Certificate::where('enrollment_id', $eval['enrollment']->id)->first();
        if ($existing && $existing->status !== 'rejected') {
            return response()->json([
                'message' => 'Pengajuan sertifikat sudah ada.',
                'data' => $existing,
            ], 409);
        }

        $certificate = Certificate::updateOrCreate(
            ['enrollment_id' => $eval['enrollment']->id],
            [
                'student_id' => $user->id,
                'classroom_id' => $classroom->id,
                'status' => 'requested',
                'rejection_reason' => null,
            ]
        );

        AuditLogger::log($user, 'certificate.requested', 'certificate', $certificate->id);

        return response()->json([
            'message' => 'Pengajuan sertifikat berhasil dikirim dan menunggu verifikasi Admin.',
            'data' => $certificate->load('classroom:id,name'),
        ], 201);
    }

    public function myCertificates(Request $request): JsonResponse
    {
        $certificates = Certificate::with('classroom:id,name,class_code')
            ->where('student_id', $request->user()->id)
            ->latest('id')
            ->get();

        return response()->json([
            'message' => 'Daftar sertifikat saya berhasil diambil.',
            'data' => $certificates,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('admin'), 403, 'Hanya Admin yang berhak melihat seluruh pengajuan sertifikat.');

        $certificates = Certificate::with(['student:id,name,email', 'classroom:id,name,class_code', 'verifier:id,name'])
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->latest('id')
            ->paginate(20);

        return response()->json([
            'message' => 'Daftar pengajuan sertifikat berhasil diambil.',
            'data' => $certificates,
        ]);
    }

    public function approve(Request $request, Certificate $certificate): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('admin'), 403, 'Hanya Admin yang berhak menyetujui sertifikat.');
        abort_unless(in_array($certificate->status, ['requested', 'rejected'], true), 422, 'Sertifikat sudah diterbitkan.');

        $certNumber = 'LEA-'.now()->format('Ym').'-'.strtoupper(Str::random(6));

        $certificate->update([
            'certificate_number' => $certNumber,
            'status' => 'issued',
            'rejection_reason' => null,
            'verified_by' => $user->id,
            'issued_at' => now(),
        ]);

        $certificate->enrollment()->update([
            'status' => 'completed',
            'completed_at' => now(),
        ]);

        Notification::create([
            'user_id' => $certificate->student_id,
            'title' => 'Sertifikat Diterbitkan',
            'message' => "Selamat! Sertifikat kelas {$certificate->classroom->name} telah diterbitkan ({$certNumber}).",
            'type' => 'certificate',
            'data' => ['certificate_id' => $certificate->id, 'certificate_number' => $certNumber],
        ]);

        AuditLogger::log($user, 'certificate.issued', 'certificate', $certificate->id);

        return response()->json([
            'message' => 'Sertifikat berhasil diverifikasi dan diterbitkan.',
            'data' => $certificate->fresh()->load('student:id,name', 'classroom:id,name'),
        ]);
    }

    public function reject(Request $request, Certificate $certificate): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasRole('admin'), 403, 'Hanya Admin yang berhak menolak sertifikat.');

        $validated = $request->validate([
            'rejection_reason' => ['required', 'string', 'max:1000'],
        ]);

        $certificate->update([
            'status' => 'rejected',
            'rejection_reason' => $validated['rejection_reason'],
            'verified_by' => $user->id,
        ]);

        Notification::create([
            'user_id' => $certificate->student_id,
            'title' => 'Pengajuan Sertifikat Ditolak',
            'message' => "Pengajuan sertifikat ditolak: {$validated['rejection_reason']}",
            'type' => 'certificate',
            'data' => ['certificate_id' => $certificate->id],
        ]);

        AuditLogger::log($user, 'certificate.rejected', 'certificate', $certificate->id);

        return response()->json([
            'message' => 'Pengajuan sertifikat ditolak.',
            'data' => $certificate->fresh(),
        ]);
    }

    public function verify(string $certificateNumber): JsonResponse
    {
        $certificate = Certificate::with(['student:id,name', 'classroom:id,name'])
            ->where('certificate_number', $certificateNumber)
            ->where('status', 'issued')
            ->firstOrFail();

        return response()->json([
            'message' => 'Sertifikat valid.',
            'data' => [
                'certificate_number' => $certificate->certificate_number,
                'student_name' => $certificate->student->name,
                'classroom_name' => $certificate->classroom->name,
                'issued_at' => $certificate->issued_at,
            ],
        ]);
    }
}
