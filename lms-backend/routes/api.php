<?php

use App\Http\Controllers\Api\V1\ActivityLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\ClassroomController;
use App\Http\Controllers\Api\V1\MaterialController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public auth
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
    });

    // Public invitation preview
    Route::get('/invitations/{token}', [ClassroomController::class, 'showInvitation']);

    // Protected routes
    Route::middleware('auth:sanctum')->group(function () {
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });

        Route::get('/profile', [ProfileController::class, 'show']);
        Route::patch('/profile', [ProfileController::class, 'update']);
        Route::patch('/profile/password', [ProfileController::class, 'updatePassword']);

        // Admin user management & audit logs
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/{user}', [UserController::class, 'show']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
        Route::delete('/users/{user}', [UserController::class, 'destroy']);
        Route::get('/admin/activity-logs', [ActivityLogController::class, 'index']);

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

        // Materials & Private Files
        Route::get('/classrooms/{classroom}/materials', [MaterialController::class, 'index']);
        Route::post('/classrooms/{classroom}/materials', [MaterialController::class, 'store']);
        Route::get('/materials/{material}', [MaterialController::class, 'show']);
        Route::patch('/materials/{material}', [MaterialController::class, 'update']);
        Route::delete('/materials/{material}', [MaterialController::class, 'destroy']);
        Route::post('/materials/{material}/complete', [MaterialController::class, 'complete']);
        Route::get('/files/materials/{attachment}/download', [MaterialController::class, 'downloadAttachment']);
    });
});
