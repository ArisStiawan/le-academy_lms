<?php

use App\Http\Controllers\Api\V1\ActivityLogController;
use App\Http\Controllers\Api\V1\AiController;
use App\Http\Controllers\Api\V1\AssignmentController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CertificateController;
use App\Http\Controllers\Api\V1\ClassroomController;
use App\Http\Controllers\Api\V1\DiscussionController;
use App\Http\Controllers\Api\V1\ExamController;
use App\Http\Controllers\Api\V1\LeaderboardController;
use App\Http\Controllers\Api\V1\LevelController;
use App\Http\Controllers\Api\V1\MaterialController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\ProgressController;
use App\Http\Controllers\Api\V1\ScheduleController;
use App\Http\Controllers\Api\V1\TeacherController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public auth
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
    });

    // Public invitation preview & certificate verification
    Route::get('/invitations/{token}', [ClassroomController::class, 'showInvitation']);
    Route::get('/certificates/verify/{certificateNumber}', [CertificateController::class, 'verify']);

    // Protected routes
    Route::middleware('auth:sanctum')->group(function () {
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });

        Route::get('/profile', [ProfileController::class, 'show']);
        Route::patch('/profile', [ProfileController::class, 'update']);
        Route::patch('/profile/password', [ProfileController::class, 'updatePassword']);

        // Admin user management, levels, AI config & audit logs
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/{user}', [UserController::class, 'show']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
        Route::delete('/users/{user}', [UserController::class, 'destroy']);
        Route::get('/admin/activity-logs', [ActivityLogController::class, 'index']);

        Route::get('/admin/levels', [LevelController::class, 'index']);
        Route::post('/admin/levels', [LevelController::class, 'store']);
        Route::patch('/admin/levels/{level}', [LevelController::class, 'update']);
        Route::delete('/admin/levels/{level}', [LevelController::class, 'destroy']);

        Route::get('/admin/ai/settings', [AiController::class, 'getSettings']);
        Route::patch('/admin/ai/settings', [AiController::class, 'updateSettings']);
        Route::get('/admin/ai/usage', [AiController::class, 'usageStats']);

        // Classrooms
        Route::get('/classrooms', [ClassroomController::class, 'index']);
        Route::post('/classrooms', [ClassroomController::class, 'store']);
        Route::post('/classrooms/join', [ClassroomController::class, 'join']);
        Route::get('/classrooms/{classroom}', [ClassroomController::class, 'show']);
        Route::patch('/classrooms/{classroom}', [ClassroomController::class, 'update']);
        Route::delete('/classrooms/{classroom}', [ClassroomController::class, 'destroy']);
        Route::post('/classrooms/{classroom}/teachers', [ClassroomController::class, 'assignTeacher']);
        Route::delete('/classrooms/{classroom}/teachers/{teacher}', [ClassroomController::class, 'removeTeacher']);
        Route::get('/classrooms/{classroom}/students', [ClassroomController::class, 'students']);
        Route::post('/classrooms/{classroom}/invitations', [ClassroomController::class, 'invite']);
        Route::post('/invitations/{token}/accept', [ClassroomController::class, 'acceptInvitation']);
        Route::post('/invitations/{token}/decline', [ClassroomController::class, 'declineInvitation']);
        Route::get('/classrooms/{classroom}/students/{student}/detail', [ClassroomController::class, 'studentDetail']);

        // Pusat Siswa (Guru/Admin) — daftar & rincian siswa lintas kelas yang diajar
        Route::get('/teacher/students', [TeacherController::class, 'students']);
        Route::get('/teacher/students/{student}/detail', [TeacherController::class, 'studentDetail']);
        Route::get('/classrooms/{classroom}/ai-insights', [AiController::class, 'classroomInsights']);

        // Materials & Private Files
        Route::get('/classrooms/{classroom}/materials', [MaterialController::class, 'index']);
        Route::post('/classrooms/{classroom}/materials', [MaterialController::class, 'store']);
        Route::get('/materials/{material}', [MaterialController::class, 'show']);
        Route::patch('/materials/{material}', [MaterialController::class, 'update']);
        Route::delete('/materials/{material}', [MaterialController::class, 'destroy']);
        Route::post('/materials/{material}/complete', [MaterialController::class, 'complete']);
        Route::get('/files/materials/{attachment}/download', [MaterialController::class, 'downloadAttachment']);

        // Assignments & Grading
        Route::get('/classrooms/{classroom}/assignments', [AssignmentController::class, 'index']);
        Route::post('/classrooms/{classroom}/assignments', [AssignmentController::class, 'store']);
        Route::get('/assignments/{assignment}', [AssignmentController::class, 'show']);
        Route::patch('/assignments/{assignment}', [AssignmentController::class, 'update']);
        Route::delete('/assignments/{assignment}', [AssignmentController::class, 'destroy']);
        Route::post('/assignments/{assignment}/submissions', [AssignmentController::class, 'submit']);
        Route::get('/assignments/{assignment}/submissions', [AssignmentController::class, 'submissions']);
        Route::delete('/assignment-attachments/{attachment}', [AssignmentController::class, 'destroyAttachment']);
        Route::get('/files/assignments/{attachment}/download', [AssignmentController::class, 'downloadAttachment']);
        Route::post('/submissions/{submission}/ai-grade-draft', [AiController::class, 'draftGradeSubmission']);
        Route::patch('/submissions/{submission}/grade', [AssignmentController::class, 'grade']);
        Route::get('/files/submissions/{file}/download', [AssignmentController::class, 'downloadSubmissionFile']);

        // Examinations
        Route::get('/classrooms/{classroom}/exams', [ExamController::class, 'index']);
        Route::post('/classrooms/{classroom}/exams', [ExamController::class, 'store']);
        Route::get('/exams/{exam}', [ExamController::class, 'show']);
        Route::patch('/exams/{exam}', [ExamController::class, 'update']);
        Route::delete('/exams/{exam}', [ExamController::class, 'destroy']);
        Route::post('/exams/{exam}/attempts', [ExamController::class, 'startAttempt']);
        Route::get('/exams/{exam}/attempts', [ExamController::class, 'attempts']);
        Route::put('/exam-attempts/{attempt}/answers', [ExamController::class, 'autosaveAnswers']);
        Route::post('/exam-attempts/{attempt}/advance', [ExamController::class, 'advanceQuestion']);
        Route::post('/exam-attempts/{attempt}/submit', [ExamController::class, 'submitAttempt']);
        Route::get('/exam-attempts/{attempt}/result', [ExamController::class, 'result']);
        Route::get('/questions/{question}/image', [ExamController::class, 'questionImage']);
        Route::post('/exam-answers/{answer}/ai-grade-draft', [AiController::class, 'draftGradeExamAnswer']);
        Route::patch('/exam-answers/{answer}/grade', [ExamController::class, 'gradeAnswer']);

        // Discussions
        Route::get('/classrooms/{classroom}/discussions', [DiscussionController::class, 'index']);
        Route::post('/classrooms/{classroom}/discussions', [DiscussionController::class, 'store']);
        Route::get('/discussions/{discussion}', [DiscussionController::class, 'show']);
        Route::post('/discussions/{discussion}/comments', [DiscussionController::class, 'storeComment']);
        Route::delete('/discussions/{discussion}', [DiscussionController::class, 'destroy']);
        Route::delete('/comments/{comment}', [DiscussionController::class, 'destroyComment']);

        // Schedules
        Route::get('/schedules/me', [ScheduleController::class, 'mySchedules']);
        Route::get('/classrooms/{classroom}/schedules', [ScheduleController::class, 'index']);
        Route::post('/classrooms/{classroom}/schedules', [ScheduleController::class, 'store']);
        Route::patch('/schedules/{schedule}', [ScheduleController::class, 'update']);
        Route::delete('/schedules/{schedule}', [ScheduleController::class, 'destroy']);

        // AI Assistant
        Route::prefix('ai')->middleware('throttle:ai')->group(function () {
            Route::get('/conversations', [AiController::class, 'conversations']);
            Route::post('/conversations', [AiController::class, 'createConversation']);
            Route::get('/conversations/{conversation}', [AiController::class, 'showConversation']);
            Route::post('/conversations/{conversation}/messages', [AiController::class, 'sendMessage']);
            Route::delete('/conversations/{conversation}', [AiController::class, 'deleteConversation']);
            Route::get('/recommendations', [AiController::class, 'recommendations']);
            Route::post('/progress-analysis', [AiController::class, 'progressAnalysis']);
        });

        // Progress & Gamification
        Route::get('/progress/me', [ProgressController::class, 'myProgress']);
        Route::get('/classrooms/{classroom}/progress', [ProgressController::class, 'classroomProgress']);
        Route::get('/gamification/me', [LeaderboardController::class, 'myGamification']);
        Route::get('/leaderboard', [LeaderboardController::class, 'index']);

        // Certificates
        Route::get('/classrooms/{classroom}/certificate-eligibility', [CertificateController::class, 'eligibility']);
        Route::post('/certificates', [CertificateController::class, 'store']);
        Route::get('/certificates/me', [CertificateController::class, 'myCertificates']);
        Route::get('/certificates', [CertificateController::class, 'index']);
        Route::patch('/certificates/{certificate}/approve', [CertificateController::class, 'approve']);
        Route::patch('/certificates/{certificate}/reject', [CertificateController::class, 'reject']);

        // Notifications
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::delete('/notifications/{notification}', [NotificationController::class, 'destroy']);
    });
});
