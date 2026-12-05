<?php

namespace App\Services;

use App\Models\ActivityCompletion;
use App\Models\Chapter;
use App\Models\CheckpointAttempt;
use App\Models\LearningAttempt;
use App\Models\TryOutAttempt;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class GamificationService
{
    public function lock(User $user): void
    {
        User::whereKey($user->id)->lockForUpdate()->firstOrFail();
    }

    public function award(User $user, string $key, int $points): void
    {
        if (DB::transactionLevel() === 0) {
            throw new \LogicException('Rewards require the completion transaction.');
        }
        $this->lock($user);
        $rewards = DB::table('gamification_rewards')->where('user_id', $user->id)
            ->where(function ($query) use ($key) {
                $query->where('reward_key', $key);
                if (preg_match('/^(exercise:(audio|reading|mini)|tryout|checkpoint):[0-9]+$/D', $key)) {
                    $query->orWhere('reward_key', 'like', $key.':%');
                }
            });
        if ($rewards->exists()) {
            return;
        }
        $day = now('Asia/Jakarta')->toDateString();
        DB::table('gamification_days')->insertOrIgnore(['user_id' => $user->id, 'activity_on' => $day, 'xp' => 0]);
        $daily = DB::table('gamification_days')->where('user_id', $user->id)->where('activity_on', $day)->lockForUpdate()->first();
        $xp = $points;
        $inserted = DB::table('gamification_rewards')->insertOrIgnore(['user_id' => $user->id, 'reward_key' => $key, 'activity_on' => $day, 'xp' => $xp, 'created_at' => now()->utc()]);
        if ($inserted) {
            DB::table('gamification_days')->where('id', $daily->id)->increment('xp', $xp);
        }
    }

    public function chapterBonus(User $user, Chapter $chapter): void
    {
        $progress = app(LearningProgressService::class)->progress($user, $chapter->program, $chapter);
        $required = array_filter($progress['activities'], fn ($activity) => $activity['total'] > 0);
        if ($required !== [] && ! in_array(false, array_column($required, 'complete'), true)) {
            $this->award($user, 'chapter:'.$chapter->id, 30);
        }
    }

    public function activityDays(array $userIds): array
    {
        $days = [];
        $add = function ($userId, $timestamp) use (&$days) {
            if ($timestamp !== null) {
                $day = CarbonImmutable::parse($timestamp, 'UTC')->setTimezone('Asia/Jakarta')->toDateString();
                if ($day <= now('Asia/Jakarta')->toDateString()) {
                    $days[$userId][$day] = true;
                }
            }
        };
        foreach (ActivityCompletion::whereIn('user_id', $userIds)->get(['user_id', 'completed_at']) as $completion) {
            $add($completion->user_id, $completion->completed_at);
        }
        foreach (LearningAttempt::whereIn('user_id', $userIds)->where('status', 'completed')->get(['user_id', 'answers', 'submitted_at']) as $attempt) {
            if (count($attempt->answers ?? []) > 0) {
                $add($attempt->user_id, $attempt->submitted_at);
            }
        }
        foreach (TryOutAttempt::whereIn('user_id', $userIds)->where('status', 'completed')->get(['user_id', 'answers', 'completed_at']) as $attempt) {
            if (count($attempt->answers ?? []) > 0) {
                $add($attempt->user_id, $attempt->completed_at);
            }
        }

        foreach (CheckpointAttempt::whereIn('user_id', $userIds)->where('status', 'completed')->whereNull('abandoned_at')->get(['user_id', 'answers', 'grading_snapshot', 'completed_at']) as $attempt) {
            if (isset($attempt->grading_snapshot['max_score']) && count($attempt->answers ?? []) > 0) {
                $add($attempt->user_id, $attempt->completed_at);
            }
        }

        return $days;
    }

    public function streak(User $user): int
    {
        return $this->streakFromDays($this->activityDays([$user->id])[$user->id] ?? []);
    }

    private function streakFromDays(array $days): int
    {
        $date = CarbonImmutable::now('Asia/Jakarta')->startOfDay();
        if (! isset($days[$date->toDateString()])) {
            $date = $date->subDay();
        }
        $count = 0;
        while (isset($days[$date->toDateString()])) {
            $count++;
            $date = $date->subDay();
        }

        return $count;
    }

    private function week(): array
    {
        $start = CarbonImmutable::now('Asia/Jakarta')->startOfWeek(CarbonImmutable::MONDAY)->startOfDay();

        return [$start, $start->addWeek()];
    }

    private function rewardTotals(CarbonImmutable $start, CarbonImmutable $end, ?int $userId = null): Collection
    {
        return DB::table('gamification_rewards')
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->groupBy('user_id')
            ->selectRaw('user_id, SUM(xp) AS total_xp, SUM(CASE WHEN activity_on >= ? AND activity_on < ? THEN xp ELSE 0 END) AS weekly_xp', [$start->toDateString(), $end->toDateString()])
            ->get()->keyBy('user_id');
    }

    public function summary(User $user): array
    {
        $days = $this->activityDays([$user->id])[$user->id] ?? [];
        $start = CarbonImmutable::instance($user->created_at)->setTimezone('Asia/Jakarta')->startOfDay();
        $end = $start->addDays(6);
        $active = count(array_filter(array_keys($days), fn ($day) => $day >= $start->toDateString() && $day <= $end->toDateString()));
        $achieved = $active >= 5;

        [$weekStart, $weekEnd] = $this->week();
        $totals = $this->rewardTotals($weekStart, $weekEnd, $user->id)->get($user->id);

        return ['streak_days' => $this->streakFromDays($days), 'total_xp' => (int) ($totals->total_xp ?? 0), 'weekly_xp' => (int) ($totals->weekly_xp ?? 0), 'challenge' => [
            'active_days' => $active, 'target_days' => 5, 'total_days' => 7,
            'starts_on' => $start->toDateString(), 'ends_on' => $end->toDateString(),
            'status' => $achieved ? 'achieved' : (now('Asia/Jakarta')->toDateString() > $end->toDateString() ? 'expired' : 'active'),
            'badge' => $achieved ? 'Pemula Konsisten' : null,
        ]];
    }

    public function leaderboard(User $current, string $scope): array
    {
        $today = now('Asia/Jakarta')->toDateString();
        $grants = DB::table('access_grants')->where('status', 'active')->where('starts_at', '<=', $today)->where('ends_at', '>=', $today)->get(['user_id', 'plan_code']);
        $categories = [];
        foreach ($grants as $grant) {
            if ($grant->plan_code === 'sensei' || ($grant->plan_code === 'lms' && ($categories[$grant->user_id] ?? null) !== 'sensei')) {
                $categories[$grant->user_id] = $grant->plan_code;
            }
        }
        [$start, $end] = $this->week();
        $totals = $this->rewardTotals($start, $end);
        $users = User::where('role', 'student')->where('account_status', 'active')->get(['id', 'name', 'avatar'])->filter(fn ($user) => $scope === 'all' || ($categories[$user->id] ?? 'free') === $scope)
            ->sort(function ($a, $b) use ($totals) {
                return ((int) ($totals[$b->id]->total_xp ?? 0) <=> (int) ($totals[$a->id]->total_xp ?? 0)) ?: ($a->id <=> $b->id);
            })->values();
        $selected = $users->take(20);
        $selfIndex = $users->search(fn ($user) => $user->id === $current->id);
        if ($selfIndex !== false && $selfIndex >= 20) {
            $selected->push($users[$selfIndex]);
        }
        $days = $this->activityDays($selected->pluck('id')->all());
        $rows = [];
        $self = null;
        foreach ($selected as $index => $user) {
            $rank = $index < 20 ? $index + 1 : $selfIndex + 1;
            $name = preg_replace('/[\x00-\x1f\x7f<>]/u', '', $user->name);
            if (preg_match('/@|\+?\d[\d\s().-]{6,}\d/u', $name)) {
                $name = 'Student '.$user->id;
            }
            $row = ['user_id' => $user->id, 'rank' => $rank, 'name' => $name, 'avatar_url' => app(MediaService::class)->url($user->avatar),
                'category' => $categories[$user->id] ?? 'free', 'total_xp' => (int) ($totals[$user->id]->total_xp ?? 0),
                'weekly_xp' => (int) ($totals[$user->id]->weekly_xp ?? 0),
                'streak_days' => $this->streakFromDays($days[$user->id] ?? []), 'is_current_user' => $user->id === $current->id];
            if ($row['is_current_user']) {
                $self = $row;
            }
            $rows[] = $row;
        }

        return ['scope' => $scope, 'week_start' => $start->toIso8601String(), 'week_end' => $end->toIso8601String(), 'entries' => $rows, 'self' => $self];
    }
}
