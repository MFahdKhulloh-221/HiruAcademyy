<?php

namespace App\Http\Controllers;

use App\Http\Resources\LearningProgramResource;
use App\Http\Resources\StudentChapterResource;
use App\Models\ActivityCompletion;
use App\Models\Chapter;
use App\Models\LearningAttempt;
use App\Models\LearningModule;
use App\Models\Program;
use App\Services\ChapterAccessPolicy;
use App\Services\EntitlementService;
use App\Services\GamificationService;
use App\Services\LearningLibraryService;
use App\Services\LearningProgressService;
use App\Services\MediaService;
use Illuminate\Http\Request;

class StudentLearningController extends Controller
{
    public function dashboard(Request $request, EntitlementService $entitlements, LearningProgressService $progress, ChapterAccessPolicy $policy)
    {
        $access = $entitlements->effectiveAccess($request->user());
        $programs = $policy->scopePrograms(Program::query(), $request->user(), $access['learning'])->orderBy('sort_order')->orderBy('id')->get();
        $chapters = Chapter::withDisplayNumber()->whereIn('program_id', $programs->modelKeys())->where('status', 'published')
            ->withExists(['miniCheckpointQuestions as mini_checkpoint_exists' => fn ($query) => $query->where('status', 'published')])
            ->inCurriculumOrder()->get();
        $byId = $programs->keyBy('id');
        foreach ($chapters as $chapter) {
            $state = $access['learning'][$byId->get($chapter->program_id)->code] ?? 'none';
            $chapter->setAttribute('access', $state === 'full' || ($state === 'preview' && $chapter->chapter_number === 1) ? $state : 'locked');
        }
        $rows = $programs->flatMap(fn ($program) => $chapters->where('program_id', $program->id)->map(fn ($chapter) => [
            'program_id' => $program->id,
            'chapter' => (new StudentChapterResource($chapter))->resolve($request),
        ]));
        $progressById = $progress->batch($request->user(), $chapters->filter(fn ($chapter) => $chapter->access !== 'locked'), $byId);

        return response()->json(['data' => [
            'programs' => LearningProgramResource::collection($programs),
            'access' => $access,
            'chapters' => $rows->map(fn ($row) => isset($progressById[$row['chapter']['id']]) ? $row + ['progress' => $progressById[$row['chapter']['id']]] : $row)->values(),
        ]]);
    }

    public function library(Request $request, LearningLibraryService $library)
    {
        return response()->json(['data' => $library->modules($request->user())]);
    }

    public function flashcards(Request $request, ChapterAccessPolicy $policy)
    {
        $user = $request->user();
        $chapters = Chapter::withDisplayNumber()->where('status', 'published')
            ->whereHas('program', fn ($q) => $policy->scopePrograms($q, $user))
            ->whereHas('flashcards', fn ($q) => $q->where('status', 'published'))
            ->with(['program', 'flashcards' => fn ($q) => $q->where('status', 'published')->orderBy('sort_order')->orderBy('id')])
            ->inCurriculumOrder()->get();

        $completedChapterIds = ActivityCompletion::where('user_id', $user->id)
            ->where('type', 'flashcard')
            ->pluck('chapter_id')
            ->all();

        $decks = [];
        $totalCardsAvailable = 0;
        $totalCardsStudied = 0;
        $completedDecksCount = 0;

        foreach ($chapters as $chapter) {
            $canAccess = $policy->canAccessChapter($user, $chapter->program->code, $chapter->chapter_number);
            $cardCount = $chapter->flashcards->count();
            if ($cardCount === 0) {
                continue;
            }

            $isCompleted = in_array($chapter->id, $completedChapterIds, true);
            if ($canAccess) {
                $totalCardsAvailable += $cardCount;
                if ($isCompleted) {
                    $totalCardsStudied += $cardCount;
                    $completedDecksCount++;
                }
            }

            $firstCard = $chapter->flashcards->first();
            $levelCode = strtoupper($chapter->program->code === 'dasar' ? 'Dasar' : ($chapter->program->code === 'ssw-food' ? 'SSW' : $chapter->program->code));
            $decks[] = [
                'id' => $chapter->id,
                'program_code' => $chapter->program->code,
                'program_name' => $chapter->program->name,
                'level' => $levelCode,
                'chapter_number' => $chapter->chapter_number,
                'chapter_title' => $chapter->title,
                'display_number' => $chapter->display_number,
                'title' => 'Kosakata Chapter '.$chapter->display_number,
                'category' => 'Bahasa Jepang',
                'card_count' => $cardCount,
                'progress' => $isCompleted ? 100 : 0,
                'glyph' => $firstCard ? mb_substr($firstCard->japanese, 0, 1) : '語',
                'description' => $chapter->description ?: 'Kosakata dan pola penting dari chapter ini.',
                'action' => $isCompleted ? 'Review' : 'Mulai',
                'cta_label' => $isCompleted ? 'Review Flashcards' : 'Mulai Belajar',
                'locked' => ! $canAccess,
                'href' => '/learn/'.($chapter->program->code === 'ssw-food' ? 'ssw-pengolahan-makanan' : $chapter->program->code).'/chapter-'.$chapter->chapter_number.'/flashcards',
            ];
        }

        $streakDays = app(GamificationService::class)->streak($user);

        return response()->json([
            'data' => [
                'metrics' => [
                    'cards_studied' => $totalCardsStudied,
                    'cards_available' => $totalCardsAvailable,
                    'decks_completed' => $completedDecksCount,
                    'streak_days' => $streakDays,
                ],
                'decks' => $decks,
            ],
        ]);
    }

    public function overallProgress(Request $request, EntitlementService $entitlements, ChapterAccessPolicy $policy)
    {
        $user = $request->user();
        $access = $entitlements->effectiveAccess($user)['learning'];
        $programs = $policy->scopePrograms(Program::query(), $user, $access)->orderBy('sort_order')->orderBy('id')->get();

        $totalReq = 0;
        $totalComp = 0;
        $programStats = [];
        $chapterStats = [];

        foreach ($programs as $prog) {
            $progAccess = $access[$prog->code] ?? 'none';
            if ($progAccess === 'none') {
                continue;
            }
            $chapters = Chapter::withDisplayNumber()->where('program_id', $prog->id)->where('status', 'published')
                ->inCurriculumOrder()->get();

            $progReq = 0;
            $progComp = 0;

            foreach ($chapters as $ch) {
                if (! $policy->canAccessChapter($user, $prog->code, $ch->chapter_number)) {
                    continue;
                }
                $reqVideo = $ch->videoLessons()->where('status', 'published')->count();
                $reqMod = $ch->modules()->where('status', 'published')->count();
                $reqFc = $ch->flashcards()->where('status', 'published')->exists() ? 1 : 0;
                $reqAud = in_array($prog->family, ['foundation', 'jlpt'], true) ? $ch->audioQuestions()->where('status', 'published')->count() : 0;
                $reqRd = in_array($prog->family, ['foundation', 'jlpt'], true) ? $ch->readingPassages()->where('status', 'published')->count() : 0;
                $chReq = $reqVideo + $reqMod + $reqFc + $reqAud + $reqRd;

                $compCount = ActivityCompletion::where('user_id', $user->id)->where('chapter_id', $ch->id)->count();
                if ($prog->code === 'dasar') {
                    $activities = app(LearningProgressService::class)->progress($user, $prog, $ch)['activities'];
                    $chReq = $compCount = 0;
                    foreach ($activities as $type => $activity) {
                        $chReq += $type === 'flashcard' ? (int) ($activity['total'] > 0) : $activity['total'];
                        $compCount += $type === 'flashcard' ? (int) $activity['complete'] : $activity['completed'];
                    }
                }

                $progReq += $chReq;
                $progComp += min($chReq, $compCount);

                $chapterStats[] = [
                    'chapter_id' => $ch->id,
                    'program_code' => $prog->code,
                    'chapter_number' => $ch->chapter_number,
                    'display_number' => $ch->display_number,
                    'title' => $ch->title,
                    'required' => $chReq,
                    'completed' => min($chReq, $compCount),
                    'percentage' => $chReq > 0 ? (int) round(min($chReq, $compCount) * 100 / $chReq) : 0,
                    'is_complete' => $chReq > 0 && $compCount >= $chReq,
                ];
            }

            $totalReq += $progReq;
            $totalComp += $progComp;

            $programStats[] = [
                'code' => $prog->code,
                'name' => $prog->name,
                'level' => strtoupper($prog->code === 'dasar' ? 'Dasar' : ($prog->code === 'ssw-food' ? 'SSW' : $prog->code)),
                'required' => $progReq,
                'completed' => $progComp,
                'percentage' => $progReq > 0 ? (int) round($progComp * 100 / $progReq) : 0,
            ];
        }

        $overallPct = $totalReq > 0 ? (int) round($totalComp * 100 / $totalReq) : 0;

        // Kanji mastered: completed modules of type kanji
        $kanjiCompleted = ActivityCompletion::where('user_id', $user->id)
            ->where('type', 'module')
            ->whereIn('resource_id', LearningModule::where('module_type', 'kanji')->pluck('id'))
            ->count();

        // Latihan selesai: completed audio + reading + mini attempts
        $practiceCompleted = ActivityCompletion::where('user_id', $user->id)
            ->whereIn('type', ['audio', 'reading'])
            ->count();
        $completedMiniAttempts = LearningAttempt::where('user_id', $user->id)
            ->where('kind', 'mini')
            ->where('status', 'completed')
            ->count();
        $practiceCompleted += $completedMiniAttempts;

        // Accuracy from attempts
        $attempts = LearningAttempt::where('user_id', $user->id)
            ->where('status', 'completed')
            ->get();
        $totalEarned = 0;
        $totalMax = 0;
        foreach ($attempts as $att) {
            if ($att->result_snapshot && isset($att->result_snapshot['correct'], $att->result_snapshot['total'])) {
                $totalEarned += $att->result_snapshot['correct'];
                $totalMax += $att->result_snapshot['total'];
            }
        }
        $accuracy = $totalMax > 0 ? (int) round($totalEarned * 100 / $totalMax) : 0;

        // Real streak days
        $streakDays = app(GamificationService::class)->streak($user);

        // Milestones
        $activeProg = $programStats[0] ?? ['name' => 'JLPT N5', 'level' => 'N5', 'percentage' => 0];

        return response()->json([
            'data' => [
                'overall_percentage' => $overallPct,
                'streak_days' => $streakDays,
                'kanji_mastered' => $kanjiCompleted,
                'practice_completed' => $practiceCompleted,
                'accuracy' => $accuracy,
                'active_program' => $activeProg,
                'programs' => $programStats,
                'chapters' => $chapterStats,
            ],
        ]);
    }

    public function index(Request $request, Program $program, EntitlementService $entitlements, ChapterAccessPolicy $policy)
    {
        abort_unless($policy->canAccessProgram($request->user(), $program), 404);
        $access = $entitlements->effectiveAccess($request->user())['learning'][$program->code] ?? 'none';
        $chapters = Chapter::withDisplayNumber()->where('program_id', $program->id)->where('status', 'published')
            ->withExists(['miniCheckpointQuestions as mini_checkpoint_exists' => fn ($query) => $query->where('status', 'published')])
            ->inCurriculumOrder()->get();
        foreach ($chapters as $chapter) {
            $chapter->setAttribute('access', $policy->canAccessChapter($request->user(), $program->code, $chapter->chapter_number) ? $access : 'locked');
        }

        return StudentChapterResource::collection($chapters);
    }

    public function show(Request $request, Program $program, Chapter $chapter, EntitlementService $entitlements, ChapterAccessPolicy $policy)
    {
        abort_unless($policy->canAccessProgram($request->user(), $program), 404);
        $chapter = Chapter::withDisplayNumber()->where('program_id', $program->id)->where('status', 'published')->findOrFail($chapter->id);
        abort_unless($policy->canAccessChapter($request->user(), $program->code, $chapter->chapter_number), 403);
        $chapter->setAttribute('access', $entitlements->effectiveAccess($request->user())['learning'][$program->code]);
        $published = fn ($query) => $query->where('status', 'published');
        $chapter->load([
            'videoLessons' => $published,
            'modules' => $published,
            'flashcards' => $published,
            'audioQuestions' => $published,
            'readingPassages' => $published,
            'readingPassages.questions' => $published,
            'miniCheckpointQuestions' => $published,
        ])->loadExists(['miniCheckpointQuestions as mini_checkpoint_exists' => $published]);

        return response()->json(['data' => app(MediaService::class)->payload((new StudentChapterResource($chapter))->resolve($request))]);
    }
}
