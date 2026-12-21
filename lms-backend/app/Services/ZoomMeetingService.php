<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class ZoomMeetingService
{
    public function isConfigured(): bool
    {
        return ! empty(config('services.zoom.account_id'))
            && ! empty(config('services.zoom.client_id'))
            && ! empty(config('services.zoom.client_secret'));
    }

    public function createMeeting(string $topic, string $startAtIso, int $durationMinutes): ?string
    {
        if (! $this->isConfigured()) {
            return null;
        }

        $tokenRes = Http::asForm()
            ->withBasicAuth(config('services.zoom.client_id'), config('services.zoom.client_secret'))
            ->post('https://zoom.us/oauth/token', [
                'grant_type' => 'account_credentials',
                'account_id' => config('services.zoom.account_id'),
            ]);

        if (! $tokenRes->successful()) {
            return null;
        }

        $accessToken = $tokenRes->json('access_token');
        $meetingRes = Http::withToken($accessToken)
            ->post('https://api.zoom.us/v2/users/me/meetings', [
                'topic' => $topic,
                'type' => 2,
                'start_time' => $startAtIso,
                'duration' => max(15, $durationMinutes),
            ]);

        return $meetingRes->successful() ? $meetingRes->json('join_url') : null;
    }
}
