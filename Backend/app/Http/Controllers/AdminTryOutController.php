<?php

namespace App\Http\Controllers;

use App\Models\TryOut;
use App\Models\TryOutCollection;
use App\Models\TryOutQuestion;
use App\Services\TryOutService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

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
        $groups = DB::table('try_outs')->join('programs', 'programs.id', '=', 'try_outs.program_id')
            ->select('collection_id', 'programs.code', 'try_outs.status')->selectRaw('count(*) AS package_count')
            ->groupBy('collection_id', 'programs.code', 'try_outs.status')->get()
            ->groupBy(fn ($row) => $row->collection_id ?? 'other');
        $summary = function (?int $id) use ($groups) {
            $rows = $groups->get($id ?? 'other', collect());

            return [
                'package_count' => (int) $rows->sum('package_count'),
                'published_count' => (int) $rows->where('status', 'published')->sum('package_count'),
                'draft_count' => (int) $rows->where('status', 'draft')->sum('package_count'),
                'levels' => $rows->pluck('code')->map(fn ($code) => strtoupper($code))->unique()->sortDesc()->values(),
            ];
        };

        return response()->json([
            'data' => TryOutCollection::orderBy('sort_order')->orderBy('id')->get(['id', 'year', 'sort_order'])
                ->map(fn (TryOutCollection $collection) => $collection->toArray() + $summary($collection->id)),
            'other' => $summary(null),
        ], $status);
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

    public function collectionDeletionSummary(Request $request, TryOutCollection $collection)
    {
        $this->authorizeAdmin($request);

        $counts = TryOutCollection::query()->addSelect('year')->addSelect([
            'question_count' => TryOutQuestion::query()->join('try_outs', 'try_outs.id', '=', 'try_out_questions.try_out_id')
                ->whereColumn('try_outs.collection_id', 'try_out_collections.id')->selectRaw('count(*)'),
        ])->withCount('tryOuts as package_count')->findOrFail($collection->id);

        return response()->json(['data' => [
            'year' => $counts->year,
            'package_count' => (int) $counts->package_count,
            'question_count' => (int) $counts->question_count,
        ]]);
    }

    public function destroyCollection(Request $request, TryOutCollection $collection, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        $confirmation = $request->validate([
            'year' => ['required', 'integer', 'between:1000,9999'],
            'package_count' => ['required', 'integer', 'min:0'],
            'question_count' => ['required', 'integer', 'min:0'],
        ]);
        $content->deleteCollection($collection, $confirmation);

        return $this->collectionsResponse();
    }

    public function index(Request $request, TryOutService $content)
    {
        $this->authorizeAdmin($request);

        $filters = $request->validate([
            'collection' => ['sometimes', 'required', 'regex:/^(other|[1-9][0-9]{0,17})$/D'],
            'search' => ['nullable', 'string', 'max:255'],
        ]);
        $query = TryOut::with(['program:id,code,name', 'collection:id,year,sort_order'])->withCount([
            'questions',
            'questions as published_questions_count' => fn (Builder $query) => $query->where('status', 'published'),
        ]);
        if (isset($filters['collection'])) {
            $query->where('collection_id', $filters['collection'] === 'other' ? null : (int) $filters['collection']);
        }
        if (($search = trim($filters['search'] ?? '')) !== '') {
            $pattern = '%'.addcslashes($search, '%_\\').'%';
            $query->where(fn (Builder $matches) => $matches->where('title', 'ilike', $pattern)
                ->orWhereHas('program', fn (Builder $program) => $program->where('code', 'ilike', $pattern))
                ->orWhereHas('questions', fn (Builder $question) => $question->where('question', 'ilike', $pattern)));
        }

        return response()->json(['data' => $query->orderBy('sort_order')->orderBy('id')->get()->map(fn ($tryOut) => $content->payload($tryOut) + ['program_name' => $tryOut->program->name])]);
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
