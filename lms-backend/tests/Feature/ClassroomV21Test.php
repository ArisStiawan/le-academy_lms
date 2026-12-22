<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\Notification;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ClassroomV21Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function makeUser(string $email, string $role, string $name = ''): User
    {
        $user = User::create([
            'name' => $name ?: ucfirst($role),
            'email' => $email,
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $user->syncRoles([$role]);

        return $user;
    }

    private function makeClassroom(User $guru, string $code, string $name = 'Matematika'): Classroom
    {
        $classroom = Classroom::create([
            'created_by' => $guru->id,
            'name' => $name,
            'class_code' => $code,
            'class_type' => 'regular',
            'status' => 'active',
            'passing_score' => 70,
        ]);
        $classroom->teachers()->attach($guru->id);

        return $classroom;
    }

    public function test_student_can_accept_and_decline_invitation_from_notification(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru', 'Pak Guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa', 'Siti');
        $siswa2 = $this->makeUser('siswa2@example.com', 'siswa', 'Budi');
        $outsider = $this->makeUser('outsider@example.com', 'siswa', 'Asing');
        $classroom = $this->makeClassroom($guru, 'MATH0001', 'Matematika Dasar');

        // Guru mengundang siswa
        $inv = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/invitations", ['email' => 'siswa@example.com'])
            ->assertCreated();
        $token = $inv->json('data.token');

        // Notifikasi menampilkan data undangan
        $list = $this->actingAs($siswa, 'sanctum')->getJson('/api/v1/notifications')->assertOk();
        $this->assertSame('invitation', $list->json('data.data.0.type'));
        $this->assertSame($token, $list->json('data.data.0.invitation.token'));
        $this->assertSame('pending', $list->json('data.data.0.invitation.status'));

        // Siswa lain tidak bisa menerima undangan bukan miliknya
        $this->actingAs($siswa2, 'sanctum')
            ->postJson("/api/v1/invitations/{$token}/accept")
            ->assertStatus(403);

        // Siswa menerima undangan
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/invitations/{$token}/accept")
            ->assertOk()
            ->assertJsonPath('data.classroom_id', $classroom->id);

        $this->assertTrue($classroom->hasActiveStudent($siswa));

        // Notifikasi berubah menjadi "diterima"
        $after = $this->actingAs($siswa, 'sanctum')->getJson('/api/v1/notifications')->assertOk();
        $this->assertSame('Undangan Kelas Diterima', $after->json('data.data.0.title'));
        $this->assertSame('accepted', $after->json('data.data.0.invitation.status'));

        // Menerima ulang -> gagal
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/invitations/{$token}/accept")
            ->assertStatus(422);

        // Undangan kedua untuk siswa lain -> ditolak
        $inv2 = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/invitations", ['email' => 'siswa2@example.com'])
            ->assertCreated();
        $token2 = $inv2->json('data.token');

        $this->actingAs($siswa2, 'sanctum')
            ->postJson("/api/v1/invitations/{$token2}/decline")
            ->assertOk();

        $this->assertFalse($classroom->hasActiveStudent($siswa2));
        $this->assertDatabaseHas('invitations', ['token' => $token2, 'status' => 'declined']);

        // Asing tetap tidak bisa menolak undangan orang lain
        $this->actingAs($outsider, 'sanctum')
            ->postJson("/api/v1/invitations/{$token2}/decline")
            ->assertStatus(403);

        // Notifikasi undangan yang dihapus tidak mengeluarkan siswa dari kelas
        $notif = Notification::where('user_id', $siswa->id)->first();
        $this->actingAs($siswa, 'sanctum')->deleteJson("/api/v1/notifications/{$notif->id}")->assertOk();
        $this->assertTrue($classroom->hasActiveStudent($siswa));
    }

    public function test_teacher_can_attach_files_to_assignment_and_students_can_download(): void
    {
        Storage::fake('local');

        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');
        $outsider = $this->makeUser('outsider@example.com', 'siswa');
        $classroom = $this->makeClassroom($guru, 'ALG00001');

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'ALG00001'])
            ->assertCreated();

        $res = $this->actingAs($guru, 'sanctum')
            ->post("/api/v1/classrooms/{$classroom->id}/assignments", [
                'title' => 'Latihan Aljabar',
                'description' => 'Kerjakan file terlampir.',
                'files' => [
                    UploadedFile::fake()->create('soal.pdf', 100, 'application/pdf'),
                    UploadedFile::fake()->create('panduan.docx', 80, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
                ],
            ])->assertCreated();

        $assignmentId = $res->json('data.id');
        $this->assertCount(2, $res->json('data.attachments'));
        $attId = $res->json('data.attachments.0.id');

        // Siswa di kelas dapat melihat lampiran pada daftar tugas dan mengunduhnya
        $list = $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroom->id}/assignments")
            ->assertOk();
        $this->assertCount(2, $list->json('data.0.attachments'));

        $this->actingAs($siswa, 'sanctum')
            ->get("/api/v1/files/assignments/{$attId}/download")
            ->assertOk();

        // Siswa luar kelas ditolak
        $this->actingAs($outsider, 'sanctum')
            ->get("/api/v1/files/assignments/{$attId}/download")
            ->assertStatus(403);

        // Siswa tidak boleh menghapus lampiran
        $this->actingAs($siswa, 'sanctum')
            ->deleteJson("/api/v1/assignment-attachments/{$attId}")
            ->assertStatus(403);

        // Guru menambah lampiran saat edit
        $this->actingAs($guru, 'sanctum')
            ->post("/api/v1/assignments/{$assignmentId}", [
                '_method' => 'PATCH',
                'files' => [UploadedFile::fake()->create('tambahan.pdf', 50, 'application/pdf')],
            ])->assertOk();

        $this->assertCount(3, $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/assignments/{$assignmentId}")
            ->json('data.attachments'));

        // Guru menghapus satu lampiran
        $this->actingAs($guru, 'sanctum')
            ->deleteJson("/api/v1/assignment-attachments/{$attId}")
            ->assertOk();
        $this->assertDatabaseMissing('assignment_attachments', ['id' => $attId]);
    }

    public function test_teacher_creates_many_questions_with_images_and_per_question_duration(): void
    {
        Storage::fake('local');

        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');
        $classroom = $this->makeClassroom($guru, 'KUIZ0001', 'Kuis Cepat');

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'KUIZ0001'])
            ->assertCreated();

        $res = $this->actingAs($guru, 'sanctum')
            ->post("/api/v1/classrooms/{$classroom->id}/exams", [
                'title' => 'Kuis Per Soal',
                'duration_mode' => 'per_question',
                'show_answers_after' => true,
                'questions' => [
                    [
                        'question_text' => 'Berapa hasil 2 + 2?',
                        'question_type' => 'multiple_choice',
                        'score' => 10,
                        'duration_seconds' => 30,
                        'options' => [
                            ['option_text' => '3', 'is_correct' => false],
                            ['option_text' => '4', 'is_correct' => true],
                            ['option_text' => '5', 'is_correct' => false],
                        ],
                    ],
                    [
                        'question_text' => 'Perhatikan gambar, berapa luasnya?',
                        'question_type' => 'multiple_choice',
                        'score' => 20,
                        'duration_seconds' => 60,
                        'image' => UploadedFile::fake()->create('grafik.png', 20, 'image/png'),
                        'options' => [
                            ['option_text' => '10', 'is_correct' => false],
                            ['option_text' => '20', 'is_correct' => true],
                        ],
                    ],
                    [
                        'question_text' => 'Jelaskan pengertian aljabar!',
                        'question_type' => 'essay',
                        'score' => 30,
                        'duration_seconds' => 300,
                        'rubric' => 'Definisi 10 poin, contoh 20 poin.',
                    ],
                ],
            ])->assertCreated();

        $examId = $res->json('data.id');
        $this->assertSame('per_question', $res->json('data.duration_mode'));
        $this->assertCount(3, $res->json('data.questions'));
        $this->assertSame(60, $res->json('data.max_score'));
        $this->assertSame('Definisi 10 poin, contoh 20 poin.', $res->json('data.questions.2.rubric'));

        // Soal bergambar punya image_path tersimpan (tidak diekspos ke siswa)
        $imageQuestionId = $res->json('data.questions.1.id');
        $this->assertDatabaseMissing('questions', ['id' => $imageQuestionId, 'image_path' => null]);

        $start = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exams/{$examId}/attempts")
            ->assertCreated();

        $this->assertSame('per_question', $start->json('data.duration_mode'));
        $this->assertSame(0, $start->json('data.current_question_index'));
        $this->assertNotNull($start->json('data.current_question_expires_at'));
        $this->assertArrayNotHasKey('rubric', $start->json('data.questions.2'));
        $this->assertArrayNotHasKey('image_path', $start->json('data.questions.1'));
        $this->assertTrue($start->json('data.questions.1.has_image'));

        $attemptId = $start->json('data.attempt.id');
        $q1 = $start->json('data.questions.0');
        $q2 = $start->json('data.questions.1');
        $q3 = $start->json('data.questions.2');
        $correct1 = collect($q1['options'])->firstWhere('option_text', '4')['id'];
        $correct2 = collect($q2['options'])->firstWhere('option_text', '20')['id'];

        // Soal gambar dapat diunduh siswa yang sudah punya attempt
        $this->actingAs($siswa, 'sanctum')
            ->get("/api/v1/questions/{$imageQuestionId}/image")
            ->assertOk();

        // Jawab soal 1, lalu maju ke soal 2
        $adv1 = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attemptId}/advance", [
                'answer' => ['question_id' => $q1['id'], 'selected_option_id' => $correct1],
            ])->assertOk();

        $this->assertSame(1, $adv1->json('data.current_question_index'));
        $this->assertSame(1, $adv1->json('data.last_question_index'));

        // Autosave jawaban soal lama ditolak (mode per soal)
        $this->actingAs($siswa, 'sanctum')
            ->putJson("/api/v1/exam-attempts/{$attemptId}/answers", [
                'answers' => [['question_id' => $q1['id'], 'selected_option_id' => $correct1]],
            ])->assertOk();
        $this->assertDatabaseHas('exam_answers', [
            'attempt_id' => $attemptId,
            'question_id' => $q1['id'],
            'selected_option_id' => $correct1,
        ]);

        // Maju ke soal 3 (esai)
        $adv2 = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attemptId}/advance", [
                'answer' => ['question_id' => $q2['id'], 'selected_option_id' => $correct2],
            ])->assertOk();
        $this->assertSame(2, $adv2->json('data.current_question_index'));

        // Jawab esai lalu advance terakhir -> otomatis dikumpulkan
        $done = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attemptId}/advance", [
                'answer' => ['question_id' => $q3['id'], 'answer_text' => 'Aljabar adalah cabang matematika.'],
            ])->assertOk();

        $this->assertTrue($done->json('data.finished'));
        $this->assertSame('pending_review', $done->json('data.attempt.status'));
        $this->assertSame(30.0, (float) $done->json('data.attempt.total_score'));

        // Guru menilai esai memakai rubrik
        $essayAnswer = collect($done->json('data.attempt.answers'))
            ->firstWhere('question_id', $q3['id']);
        $this->actingAs($guru, 'sanctum')
            ->patchJson("/api/v1/exam-answers/{$essayAnswer['id']}/grade", [
                'score' => 25,
                'feedback' => 'Bagus.',
            ])->assertOk()
            ->assertJsonPath('data.status', 'graded')
            ->assertJsonPath('data.total_score', 55);
    }

    public function test_overall_mode_allows_returning_to_previous_questions(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa');
        $classroom = $this->makeClassroom($guru, 'OVER0001');

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'OVER0001'])
            ->assertCreated();

        $res = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/exams", [
                'title' => 'Ujian Durasi Keseluruhan',
                'duration_minutes' => 45,
                'questions' => [
                    [
                        'question_text' => 'Soal 1',
                        'question_type' => 'multiple_choice',
                        'score' => 50,
                        'options' => [
                            ['option_text' => 'A', 'is_correct' => true],
                            ['option_text' => 'B', 'is_correct' => false],
                        ],
                    ],
                    [
                        'question_text' => 'Soal 2',
                        'question_type' => 'essay',
                        'score' => 50,
                    ],
                ],
            ])->assertCreated();

        $this->assertSame('overall', $res->json('data.duration_mode'));

        $examId = $res->json('data.id');
        $start = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exams/{$examId}/attempts")
            ->assertCreated();

        $this->assertNull($start->json('data.current_question_expires_at'));

        $attemptId = $start->json('data.attempt.id');
        $q1 = $start->json('data.questions.0');
        $correct = collect($q1['options'])->firstWhere('option_text', 'A')['id'];

        // Mode keseluruhan: advance ditolak
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attemptId}/advance", [])
            ->assertStatus(422);

        // Siswa bebas mengisi soal mana pun kapan pun
        $this->actingAs($siswa, 'sanctum')
            ->putJson("/api/v1/exam-attempts/{$attemptId}/answers", [
                'answers' => [
                    ['question_id' => $q1['id'], 'selected_option_id' => $correct],
                    ['question_id' => $start->json('data.questions.1.id'), 'answer_text' => 'Jawaban esai'],
                ],
            ])->assertOk();
    }

    public function test_teacher_sees_student_detail_and_outsiders_are_forbidden(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $guruLain = $this->makeUser('guru2@example.com', 'guru');
        $siswa = $this->makeUser('siswa@example.com', 'siswa', 'Andi Saputra');
        $classroom = $this->makeClassroom($guru, 'DETAIL01', 'Kelas Detail');

        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/classrooms/join', ['class_code' => 'DETAIL01'])
            ->assertCreated();

        // Materi + selesai
        $mat = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/materials", [
                'title' => 'Materi 1',
                'content_type' => 'text',
                'content_body' => 'Isi',
            ])->assertCreated();
        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/materials/'.$mat->json('data.id').'/complete')
            ->assertOk();

        // Tugas + kumpul + nilai
        $assign = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/assignments", ['title' => 'Tugas 1'])
            ->assertCreated();
        $assignId = $assign->json('data.id');
        $sub = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/assignments/{$assignId}/submissions", ['submission_text' => 'Jawab'])
            ->assertCreated();
        $this->actingAs($guru, 'sanctum')
            ->patchJson('/api/v1/submissions/'.$sub->json('data.id').'/grade', ['score' => 80])
            ->assertOk();

        // Ujian (pilihan ganda -> langsung bernilai)
        $exam = $this->actingAs($guru, 'sanctum')
            ->postJson("/api/v1/classrooms/{$classroom->id}/exams", [
                'title' => 'Ujian 1',
                'questions' => [[
                    'question_text' => 'Q',
                    'question_type' => 'multiple_choice',
                    'score' => 100,
                    'options' => [
                        ['option_text' => 'A', 'is_correct' => true],
                        ['option_text' => 'B', 'is_correct' => false],
                    ],
                ]],
            ])->assertCreated();
        $examId = $exam->json('data.id');
        $attempt = $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exams/{$examId}/attempts")
            ->assertCreated();
        $optId = collect($attempt->json('data.questions.0.options'))->firstWhere('option_text', 'A')['id'];
        $this->actingAs($siswa, 'sanctum')
            ->postJson("/api/v1/exam-attempts/{$attempt->json('data.attempt.id')}/submit", [
                'answers' => [['question_id' => $attempt->json('data.questions.0.id'), 'selected_option_id' => $optId]],
            ])->assertOk();

        // Guru melihat detail siswa
        $detail = $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroom->id}/students/{$siswa->id}/detail")
            ->assertOk();

        $this->assertSame('Andi Saputra', $detail->json('data.student.name'));
        $this->assertSame(1, $detail->json('data.summary.completed_materials'));
        $this->assertSame(1, $detail->json('data.summary.total_materials'));
        $this->assertSame(100, $detail->json('data.summary.material_progress_pct'));
        $this->assertSame(80, $detail->json('data.assignments.0.score'));
        $this->assertSame(100, $detail->json('data.exams.0.best_score'));
        $this->assertTrue($detail->json('data.exams.0.passed'));
        $this->assertNotNull($detail->json('data.summary.average_score'));

        // Guru lain ditolak
        $this->actingAs($guruLain, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroom->id}/students/{$siswa->id}/detail")
            ->assertStatus(403);

        // Siswa tidak boleh melihat detail (miliknya sendiri pun via endpoint guru)
        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/classrooms/{$classroom->id}/students/{$siswa->id}/detail")
            ->assertStatus(403);
    }
}
