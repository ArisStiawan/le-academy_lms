<?php

namespace Tests\Feature;

use App\Models\Classroom;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TeacherStudentCenterTest extends TestCase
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

    public function test_teacher_sees_students_across_classes_without_duplicates(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru', 'Pak Guru');
        $guruLain = $this->makeUser('guru2@example.com', 'guru', 'Pak Lain');
        $andi = $this->makeUser('andi@example.com', 'siswa', 'Andi Saputra');
        $siti = $this->makeUser('siti@example.com', 'siswa', 'Siti Aminah');
        $rahasia = $this->makeUser('rahasia@example.com', 'siswa', 'Rahasia');

        $kelasA = $this->makeClassroom($guru, 'KELASAA1', 'Matematika');
        $kelasB = $this->makeClassroom($guru, 'KELASBB1', 'Fisika');
        $kelasLain = $this->makeClassroom($guruLain, 'KELASCC1', 'Biologi');

        // Andi & Siti di dua kelas guru; Rahasia hanya di kelas guru lain.
        $this->actingAs($andi, 'sanctum')->postJson('/api/v1/classrooms/join', ['class_code' => 'KELASAA1'])->assertCreated();
        $this->actingAs($andi, 'sanctum')->postJson('/api/v1/classrooms/join', ['class_code' => 'KELASBB1'])->assertCreated();
        $this->actingAs($siti, 'sanctum')->postJson('/api/v1/classrooms/join', ['class_code' => 'KELASAA1'])->assertCreated();
        $this->actingAs($rahasia, 'sanctum')->postJson('/api/v1/classrooms/join', ['class_code' => 'KELASCC1'])->assertCreated();

        $res = $this->actingAs($guru, 'sanctum')
            ->getJson('/api/v1/teacher/students')
            ->assertOk();

        $rows = $res->json('data.data');
        $names = collect($rows)->pluck('student.name')->all();

        // Andi & Siti muncul masing-masing satu kali.
        $this->assertSame(2, count($rows));
        $this->assertContains('Andi Saputra', $names);
        $this->assertContains('Siti Aminah', $names);
        $this->assertNotContains('Rahasia', $names);

        // Andi tercatat di 2 kelas.
        $andiRow = collect($rows)->firstWhere('student.email', 'andi@example.com');
        $this->assertSame(2, $andiRow['classrooms_count']);

        // Metadata kelas hanya kelas yang diajar guru.
        $metaClassrooms = collect($res->json('meta.classrooms'))->pluck('name')->all();
        $this->assertEqualsCanonicalizing(['Matematika', 'Fisika'], $metaClassrooms);

        // Filter kelas hanya menampilkan siswa kelas itu (Andi & Siti).
        $filtered = $this->actingAs($guru, 'sanctum')
            ->getJson('/api/v1/teacher/students?classroom_id='.$kelasA->id)
            ->assertOk();
        $this->assertSame(2, count($filtered->json('data.data')));

        // Filter kelas guru lain ditolak.
        $this->actingAs($guru, 'sanctum')
            ->getJson('/api/v1/teacher/students?classroom_id='.$kelasLain->id)
            ->assertStatus(403);

        // Pencarian nama.
        $searchRes = $this->actingAs($guru, 'sanctum')
            ->getJson('/api/v1/teacher/students?search=andi')
            ->assertOk();
        $this->assertSame(['Andi Saputra'], collect($searchRes->json('data.data'))->pluck('student.name')->all());

        // Siswa tidak boleh mengakses.
        $this->actingAs($andi, 'sanctum')
            ->getJson('/api/v1/teacher/students')
            ->assertStatus(403);
    }

    public function test_teacher_sees_student_detail_aggregating_assignments_and_exams(): void
    {
        $guru = $this->makeUser('guru@example.com', 'guru');
        $guruLain = $this->makeUser('guru2@example.com', 'guru');
        $siswa = $this->makeUser('andi@example.com', 'siswa', 'Andi Saputra');
        $kelas = $this->makeClassroom($guru, 'DETAIL21', 'Kelas Detail');
        $kelasLain = $this->makeClassroom($guruLain, 'DETAIL22', 'Kelas Lain');

        $this->actingAs($siswa, 'sanctum')->postJson('/api/v1/classrooms/join', ['class_code' => 'DETAIL21'])->assertCreated();

        // Materi + selesai
        $mat = $this->actingAs($guru, 'sanctum')->postJson("/api/v1/classrooms/{$kelas->id}/materials", [
            'title' => 'Materi 1', 'content_type' => 'text', 'content_body' => 'Isi',
        ])->assertCreated();
        $this->actingAs($siswa, 'sanctum')->postJson('/api/v1/materials/'.$mat->json('data.id').'/complete')->assertOk();

        // Tugas + kumpul
        $assign = $this->actingAs($guru, 'sanctum')->postJson("/api/v1/classrooms/{$kelas->id}/assignments", [
            'title' => 'Tugas 1',
        ])->assertCreated();
        $this->actingAs($siswa, 'sanctum')
            ->postJson('/api/v1/assignments/'.$assign->json('data.id').'/submissions', ['submission_text' => 'Jawab'])
            ->assertCreated();

        // Ujian (PG -> langsung bernilai)
        $exam = $this->actingAs($guru, 'sanctum')->postJson("/api/v1/classrooms/{$kelas->id}/exams", [
            'title' => 'Ujian 1',
            'questions' => [[
                'question_text' => 'Q1',
                'question_type' => 'multiple_choice',
                'score' => 100,
                'options' => [
                    ['option_text' => 'A', 'is_correct' => true],
                    ['option_text' => 'B', 'is_correct' => false],
                ],
            ]],
        ])->assertCreated();
        $examId = $exam->json('data.id');
        $attempt = $this->actingAs($siswa, 'sanctum')->postJson("/api/v1/exams/{$examId}/attempts")->assertCreated();
        $optId = collect($attempt->json('data.questions.0.options'))->firstWhere('option_text', 'A')['id'];
        $this->actingAs($siswa, 'sanctum')->postJson("/api/v1/exam-attempts/{$attempt->json('data.attempt.id')}/submit", [
            'answers' => [['question_id' => $attempt->json('data.questions.0.id'), 'selected_option_id' => $optId]],
        ])->assertOk();

        $detail = $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/teacher/students/{$siswa->id}/detail")
            ->assertOk();

        $this->assertSame('Andi Saputra', $detail->json('data.student.name'));
        $this->assertCount(1, $detail->json('data.classes'));

        $cls = $detail->json('data.classes.0');
        $this->assertSame('Kelas Detail', $cls['classroom']['name']);
        $this->assertSame(1, $cls['summary']['completed_materials']);
        $this->assertSame(100, $cls['summary']['material_progress_pct']);
        $this->assertSame(1, $cls['summary']['submitted_assignments']);
        $this->assertNotNull($cls['summary']['average_score']);

        // Detail tugas menyertakan submission_id & teks jawaban untuk review
        $this->assertNotNull($cls['assignments'][0]['submission_id']);
        $this->assertSame('Jawab', $cls['assignments'][0]['submission_text']);
        $this->assertSame('submitted', $cls['assignments'][0]['status']);

        // Detail ujian menyertakan latest_attempt dengan jawaban & kunci untuk guru
        $this->assertSame(100, (int) $cls['exams'][0]['best_score']);
        $this->assertTrue((bool) $cls['exams'][0]['passed']);
        $attemptDetail = $cls['exams'][0]['latest_attempt'];
        $this->assertNotNull($attemptDetail);
        $this->assertSame('A', $attemptDetail['answers'][0]['selected_option_text']);
        $this->assertTrue((bool) $attemptDetail['answers'][0]['is_correct']);
        $this->assertSame(100, (int) $attemptDetail['answers'][0]['score']);

        // Guru lain tidak boleh melihat detail siswa ini
        $this->actingAs($guruLain, 'sanctum')
            ->getJson("/api/v1/teacher/students/{$siswa->id}/detail")
            ->assertStatus(404);

        // Siswa tidak boleh memakai endpoint guru
        $this->actingAs($siswa, 'sanctum')
            ->getJson("/api/v1/teacher/students/{$siswa->id}/detail")
            ->assertStatus(403);

        // Filter classroom_id yang bukan kelas guru ditolak
        $this->actingAs($guru, 'sanctum')
            ->getJson("/api/v1/teacher/students/{$siswa->id}/detail?classroom_id={$kelasLain->id}")
            ->assertStatus(403);
    }
}
