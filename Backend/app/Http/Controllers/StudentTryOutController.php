<?php

namespace App\Http\Controllers;

use App\Models\TryOut;
use App\Models\TryOutAttempt;
use App\Models\TryOutCollection;
use App\Services\ChapterAccessPolicy;
use App\Services\TryOutAttemptService;
use App\Services\TryOutService;
use Illuminate\Http\Request;

class StudentTryOutController extends Controller
{
    public function index(Request $request, TryOutAttemptService $attempts, TryOutService $content, ChapterAccessPolicy $access)
    {
        abort_unless($request->user()?->role === 'student' && $request->user()?->account_status === 'active', 403);
        $items = TryOut::where('status', 'published')
            ->whereHas('program', fn ($query) => $access->scopePrograms($query, $request->user())->where('family', 'jlpt')->whereIn('code', ['n5', 'n4', 'n3', 'n2', 'n1']))
            ->with(['program', 'collection'])
            ->orderBy(TryOutCollection::select('sort_order')->whereColumn('try_out_collections.id', 'try_outs.collection_id'))
            ->orderBy('sort_order')->orderBy('id')->get()
            ->values();

        return response()->json(['data' => $items->map(fn ($tryOut) => $content->payload($tryOut) + ['can_access' => $attempts->canAccess($request->user(), $tryOut)])]);
    }

    public function show(Request $request, TryOut $tryOut, TryOutAttemptService $attempts, TryOutService $content)
    {
        $attempts->authorize($request->user(), $tryOut);

        return response()->json(['data' => $content->payload($tryOut)]);
    }

    public function start(Request $request, TryOut $tryOut, TryOutAttemptService $attempts, TryOutService $content)
    {
        $content->validateInput($request->all(), []);

        return response()->json(['data' => $attempts->payload($attempts->start($request->user(), $tryOut))], 201);
    }

    public function attempt(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts)
    {
        $attempts->authorize($request->user(), $tryOut, $attempt);

        return response()->json(['data' => $attempts->payload($attempts->refresh($request->user(), $tryOut, $attempt))]);
    }

    public function save(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts, TryOutService $content)
    {
        $data = $content->validateInput($request->all(), ['answers' => ['present', 'array'], 'revision' => ['required', 'integer', 'min:0'], 'finish_session' => ['sometimes', 'boolean']]);
        $saved = $attempts->save($request->user(), $tryOut, $attempt, $data['answers'], $data['revision'], (bool) ($data['finish_session'] ?? false));

        return response()->json(['data' => $attempts->payload($saved)]);
    }

    public function submit(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts, TryOutService $content)
    {
        $data = $content->validateInput($request->all(), ['revision' => ['required', 'integer', 'min:0']]);

        return response()->json(['data' => $attempts->payload($attempts->submit($request->user(), $tryOut, $attempt, $data['revision']))]);
    }

    public function nextSession(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts, TryOutService $content)
    {
        $data = $content->validateInput($request->all(), ['revision' => ['required', 'integer', 'min:0']]);

        return response()->json(['data' => $attempts->payload($attempts->nextSession($request->user(), $tryOut, $attempt, $data['revision']))]);
    }

    public function abandon(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts, TryOutService $content)
    {
        $content->validateInput($request->all(), []);
        $attempts->abandon($request->user(), $tryOut, $attempt);

        return response()->noContent();
    }

    public function review(Request $request, TryOut $tryOut, TryOutAttempt $attempt, TryOutAttemptService $attempts, TryOutService $content)
    {
        $attempts->authorize($request->user(), $tryOut, $attempt);
        $content->validateInput($request->all(), ['incorrect_only' => ['sometimes', 'boolean']]);

        return response()->json(['data' => $attempts->payload($attempts->refresh($request->user(), $tryOut, $attempt), true, $request->boolean('incorrect_only'))]);
    }

    public function history(Request $request, TryOut $tryOut, TryOutAttemptService $attempts)
    {
        return response()->json(['data' => $attempts->history($request->user(), $tryOut)]);
    }
}
