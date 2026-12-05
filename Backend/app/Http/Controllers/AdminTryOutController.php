<?php

namespace App\Http\Controllers;

use App\Models\TryOut;
use App\Models\TryOutCollection;
use App\Models\TryOutQuestion;
use App\Services\TryOutService;
use Illuminate\Http\Request;

class AdminTryOutController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        abort_unless($request->user()?->role === 'admin' && $request->user()?->account_status === 'active', 403);
    }

    public function collections(Request $request)
    {
        $this->authorizeAdmin($request);

        return $this->collectionsResponse();
    }

    private function collectionsResponse(int $status = 200)
    {
        return response()->json(['data' => TryOutCollection::orderBy('sort_order')->orderBy('id')->get(['id', 'year', 'sort_order'])], $status);
    }

    public function storeCollection(Request $request, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        $content->saveCollection($request->all());

        return $this->collectionsResponse(201);
    }

    public function updateCollection(Request $request, TryOutCollection $collection, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        $content->saveCollection($request->all(), $collection);

        return $this->collectionsResponse();
    }

    public function index(Request $request, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => TryOut::with(['program', 'collection'])->orderBy('sort_order')->orderBy('id')->get()->map(fn ($tryOut) => $content->payload($tryOut))]);
    }

    public function store(Request $request, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->payload($content->save($request->all()))], 201);
    }

    public function show(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->payload($tryOut) + ['builder_capabilities' => $content->builderCapabilities(), 'studio_revision' => $content->studioRevision($tryOut), 'passages' => $content->adminPassages($tryOut), 'questions' => $tryOut->questions()->orderBy('sort_order')->orderBy('id')->get()->map(fn ($question) => $content->adminQuestion($question))]]);
    }

    public function update(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->payload($content->save($request->all(), $tryOut))]);
    }

    public function studio(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);
        $content->saveStudio($tryOut, $request->all());

        return $this->show($request, $tryOut->fresh(), $content);
    }

    public function destroy(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);
        $content->delete($tryOut);

        return response()->noContent();
    }

    public function storeQuestion(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->adminQuestion($content->saveQuestion($tryOut, $request->all()))], 201);
    }

    public function publishQuestions(Request $request, TryOut $tryOut, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->publishQuestions($tryOut, $request->all())]);
    }

    public function updateQuestion(Request $request, TryOut $tryOut, TryOutQuestion $question, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        return response()->json(['data' => $content->adminQuestion($content->saveQuestion($tryOut, $request->all(), $question))]);
    }

    public function destroyQuestion(Request $request, TryOut $tryOut, TryOutQuestion $question, TryOutService $content)
    {
        $this->authorizeAdmin($request);
        $content->delete($tryOut, $question);

        return response()->noContent();
    }
}
