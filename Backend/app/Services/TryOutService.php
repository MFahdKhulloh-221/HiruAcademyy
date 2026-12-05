<?php

namespace App\Services;

use App\Models\Program;
use App\Models\TryOut;
use App\Models\TryOutCollection;
use App\Models\TryOutPassage;
use App\Models\TryOutQuestion;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TryOutService
{
    protected string $assessmentModel = TryOut::class;
    protected string $questionModel = TryOutQuestion::class;
    protected string $passageModel = TryOutPassage::class;
    protected string $attemptTable = 'try_out_attempts';
    protected string $parentKey = 'try_out_id';

    public const SESSIONS = ['vocabulary_kanji' => 'Kosakata & Kanji', 'grammar' => 'Tata Bahasa', 'reading' => 'Reading (Dokkai)', 'audio' => 'Audio (Choukai)'];

    public const TIMING_SESSIONS = ['vocabulary_kanji' => 'Kosakata & Kanji', 'grammar_reading' => 'Tata Bahasa & Reading (Dokkai)', 'audio' => 'Audio (Choukai)'];
    public const TIMING_CATEGORIES = ['vocabulary_kanji' => ['vocabulary_kanji'], 'grammar_reading' => ['grammar', 'reading'], 'audio' => ['audio']];

    public static function normalizeTiming(array $durations): array
    {
        $keys = array_keys($durations);
        sort($keys);
        $legacy = array_keys(self::SESSIONS);
        $current = array_keys(self::TIMING_SESSIONS);
        sort($legacy);
        sort($current);
        if (($keys !== $legacy && $keys !== $current) || array_filter($durations, fn ($value) => is_bool($value) || filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]) === false)) {
            throw ValidationException::withMessages(['session_duration_minutes' => 'Isi durasi ketiga sesi secara lengkap dengan bilangan bulat positif.']);
        }
        if (array_key_exists('grammar', $durations)) {
            $combined = (int) $durations['grammar'] + (int) $durations['reading'];
            if ($combined > 2147483647) {
                throw ValidationException::withMessages(['session_duration_minutes' => 'Total durasi Tata Bahasa dan Reading tidak boleh melebihi 2147483647 menit.']);
            }
            $durations = ['vocabulary_kanji' => $durations['vocabulary_kanji'], 'grammar_reading' => $combined, 'audio' => $durations['audio']];
        }

        return array_map('intval', array_replace(array_fill_keys(array_keys(self::TIMING_SESSIONS), 0), $durations));
    }

    public function validateInput(array $input, array $rules): array
    {
        $unknown = array_diff(array_keys($input), array_filter(array_keys($rules), fn ($key) => ! str_contains($key, '.')));
        if ($unknown !== []) {
            throw ValidationException::withMessages(array_fill_keys($unknown, 'Field is prohibited.'));
        }

        return Validator::make($input, $rules)->validate();
    }

    public function program(int $id): Program
    {
        $program = Program::findOrFail($id);
        if ($program->status !== 'active' || $program->family !== 'jlpt' || ! in_array($program->code, ['n5', 'n4', 'n3', 'n2', 'n1'], true)) {
            throw ValidationException::withMessages(['program_id' => 'Active JLPT N5–N1 program required.']);
        }

        return $program;
    }

    public function save(array $input, ?Model $tryOut = null): Model
    {
        return DB::transaction(function () use ($input, $tryOut) {
            $collections = $this->supportsTryOutContent();
            if ($collections) {
                $this->lockCatalogOrder();
            }
            $model = $tryOut ? $this->assessmentModel::whereKey($tryOut->id)->lockForUpdate()->firstOrFail() : new $this->assessmentModel;
            $required = $model->exists ? 'sometimes' : 'required';
            $data = $this->validateInput($input, [
                'program_id' => [$required, 'required', 'integer', 'exists:programs,id'],
                'access_type' => ['sometimes', 'required', Rule::in(['free', 'membership'])],
                'title' => [$required, 'required', 'string', 'max:255'],
                'status' => ['sometimes', 'required', Rule::in(['draft', 'published'])],
                'total_passing_score' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:2147483647'],
                'max_score' => ['sometimes', 'required', 'integer', 'min:1', 'max:2147483647'],
                'sort_order' => ['sometimes', 'required', 'integer', 'min:1', 'max:2147483647'],
                'session_passing_scores' => ['sometimes', 'nullable', 'array:'.implode(',', array_keys(self::SESSIONS)), 'size:4'],
                'session_passing_scores.*' => ['required', 'integer', 'min:0', 'max:2147483647'],
                'duration_minutes' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:2147483647', function ($attribute, $value, $fail) {
                    if (is_bool($value)) {
                        $fail('Duration must be a positive integer.');
                    }
                }],
            ] + ($collections ? $this->timingRules(false) + ['collection_id' => ['sometimes', 'nullable', 'integer', 'exists:try_out_collections,id']] : []));
            $previousCollection = $collections ? $model->collection_id : null;
            $created = ! $model->exists;
            $resequence = array_key_exists('sort_order', $data) || $created;
            $targetOrder = isset($data['sort_order']) ? (int) $data['sort_order'] : ($collections ? PHP_INT_MAX : (int) ($model->sort_order ?? 1));
            if (isset($data['session_duration_minutes'])) {
                $data['session_duration_minutes'] = self::normalizeTiming($data['session_duration_minutes']);
            }
            $model->fill($data);
            $model->max_score ??= 180;
            $model->sort_order = max(1, (int) ($model->sort_order ?? 1));
            if ($model->total_passing_score !== null && $model->total_passing_score > $model->max_score) {
                throw ValidationException::withMessages(['total_passing_score' => 'Passing score cannot exceed maximum score.']);
            }
            if ($model->exists && $model->isDirty('program_id') && DB::table($this->attemptTable)->where($this->parentKey, $model->id)->exists()) {
                throw ValidationException::withMessages(['program_id' => 'Program cannot change after an attempt exists.']);
            }
            $this->program($model->program_id);
            $model->save();
            if ($collections) {
                $moved = ! $created && $previousCollection !== $model->collection_id;
                if ($moved) {
                    $this->orderCatalog(TryOut::where('collection_id', $previousCollection));
                }
                if ($resequence || $moved) {
                    $this->orderCatalog(TryOut::where('collection_id', $model->collection_id), $model->id, $targetOrder);
                }
            } elseif ($resequence) {
                $this->resequenceOrders($model, $targetOrder);
            }
            if ($model->status === 'published') {
                if ($model->questions()->where('status', '!=', 'published')->exists()) {
                    throw ValidationException::withMessages(['status' => 'Publish requires all questions to be published.']);
                }
                $this->assertPublishable($model);
            }

            return $model->fresh();
        }, 3);
    }

    protected function supportsTryOutContent(): bool
    {
        return $this->assessmentModel === TryOut::class;
    }

    public function builderCapabilities(): array
    {
        return ['images' => $this->supportsTryOutContent()
            && Schema::hasColumns('try_out_questions', ['image', 'image_alt', 'image_position'])
            && Schema::hasColumns('try_out_passages', ['image', 'image_alt', 'image_position']), 'decimal_points' => $this->supportsTryOutContent()];
    }

    public function imageFields(): array
    {
        return $this->builderCapabilities()['images'] ? ['image', 'image_alt', 'image_position'] : [];
    }

    private function imageRules(): array
    {
        return $this->builderCapabilities()['images'] ? [
            'image' => ['sometimes', 'nullable', 'string', app(MediaService::class)->rule('image')],
            'image_alt' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'image_position' => ['sometimes', 'nullable', Rule::in(['before', 'after'])],
        ] : [];
    }

    private function assertImage(Model $model): void
    {
        $rules = $this->imageRules();
        if ($rules !== []) {
            Validator::make($model->only(array_keys($rules)), $rules)->validate();
            if ($model->image && trim($model->image_alt ?? '') === '') {
                throw ValidationException::withMessages(['image_alt' => 'Alternative text is required for an image.']);
            }
            if ($model->image_position === null) {
                $model->image_position = 'before';
            }
            if ($model->image_alt === null) {
                $model->image_alt = '';
            }
        }
    }

    private function rejectUnavailableImages(array $input): void
    {
        if (! $this->builderCapabilities()['images'] && array_intersect(['image', 'image_alt', 'image_position'], array_keys($input)) !== []) {
            throw ValidationException::withMessages(['image' => 'Images are unavailable for this assessment until the Try Out image schema is installed.']);
        }
    }

    public function passageFields(): array
    {
        return array_merge(['id', 'title', 'body'], $this->imageFields(), $this->supportsTryOutContent() && Schema::hasColumn('try_out_passages', 'blocks') ? ['blocks'] : []);
    }

    private function blockRules(): array
    {
        return $this->supportsTryOutContent() ? [
            'blocks' => ['sometimes', 'nullable', 'array', 'min:1', function ($attribute, $value, $fail) {
                if (! is_array($value) || ! array_is_list($value)) {
                    $fail('Blocks must be an ordered array.');
                }
            }],
            'blocks.*' => ['required', 'array:type,text,image,image_alt'],
            'blocks.*.type' => ['required', 'string', Rule::in(['text', 'image'])],
            'blocks.*.text' => ['required_if:blocks.*.type,text', 'prohibited_unless:blocks.*.type,text', 'string'],
            'blocks.*.image' => ['required_if:blocks.*.type,image', 'prohibited_unless:blocks.*.type,image', 'string', app(MediaService::class)->rule('image')],
            'blocks.*.image_alt' => ['required_if:blocks.*.type,image', 'prohibited_unless:blocks.*.type,image', 'string', 'max:1000'],
        ] : [];
    }

    private function sanitizeBlocks(array $passage): array
    {
        $data = $this->validateInput($passage, $this->blockRules());
        foreach ($data['blocks'] ?? [] as $index => $block) {
            $keys = $block['type'] === 'text' ? ['type', 'text'] : ['type', 'image', 'image_alt'];
            if (array_diff(array_keys($block), $keys) !== [] || ($block['type'] === 'image' && trim($block['image_alt']) === '')) {
                throw ValidationException::withMessages(["blocks.{$index}" => 'Use only fields required for this block type, with nonempty alternative text.']);
            }
            if ($block['type'] === 'text') {
                $data['blocks'][$index]['text'] = PlacementRichText::sanitize($block['text']);
                if (trim(strip_tags($data['blocks'][$index]['text'])) === '') {
                    throw ValidationException::withMessages(["blocks.{$index}.text" => 'Text must remain nonempty after sanitization.']);
                }
            }
        }
        if (isset($data['blocks']) && ! in_array('text', array_column($data['blocks'], 'type'), true)) {
            throw ValidationException::withMessages(['blocks' => 'At least one text block is required.']);
        }

        return $data;
    }

    public function adminPassages(Model $tryOut): array
    {
        return $this->passageModel::where($this->parentKey, $tryOut->id)->get($this->passageFields())
            ->map(fn ($passage) => app(MediaService::class)->payload($passage->toArray()))->all();
    }

    private function questionRules(): array
    {
        $rules = [
            'session' => ['required', Rule::in(array_keys(self::SESSIONS))],
            'question' => ['required', 'string'],
            'instruction' => ['nullable', 'string'],
            'japanese' => ['nullable', 'array:text,reading'],
            'japanese.text' => ['required_with:japanese', 'string'],
            'japanese.reading' => ['nullable', 'string'],
            'options' => ['required', 'array:A,B,C,D', 'size:4'],
            'correct_option' => ['required', Rule::in(['A', 'B', 'C', 'D'])],
            'explanation' => ['nullable', 'string'],
            'point_value' => $this->supportsTryOutContent()
                ? ['required', 'numeric', 'min:1', 'max:180', function ($attribute, $value, $fail) {
                    if (! is_numeric($value) || ! is_finite((float) $value)
                        || ! in_array(fmod((float) $value, 1), [0.0, 0.25, 0.5, 0.75], true)) {
                        $fail('Bobot poin harus bilangan bulat atau berakhiran ,25 / ,50 / ,75.');
                    }
                }]
                : ['required', 'integer', 'min:1', 'max:180'],
            'reading_passage' => ['nullable', 'string'],
            'passage_id' => ['sometimes', 'nullable', 'integer'],
            'audio_url' => ['nullable', 'string', app(MediaService::class)->rule('audio')],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0', 'max:2147483647'],
            'status' => ['sometimes', 'required', Rule::in(['draft', 'published'])],
        ];
        foreach (['A', 'B', 'C', 'D'] as $option) {
            $rules["options.{$option}"] = ['required', 'string', function ($attribute, $value, $fail) {
                if (! is_string($value) || trim($value) === '') {
                    $fail('Nonempty option required.');
                }
            }];
        }

        return $rules + $this->imageRules();
    }

    protected function assertQuestion(Model $question): void
    {
        Validator::make($question->only(array_keys($this->questionRules())), $this->questionRules())->validate();
        $this->assertImage($question);
        $passageSessions = $this->supportsTryOutContent() ? ['grammar', 'reading'] : ['reading'];
        if ($question->passage_id !== null && (! in_array($question->session, $passageSessions, true) || ! $this->passageModel::whereKey($question->passage_id)->where($this->parentKey, $question->{$this->parentKey})->exists())) {
            throw ValidationException::withMessages(['passage_id' => 'Shared passage must belong to this assessment and an allowed session.']);
        }
        if ($question->passage_id !== null && $this->supportsTryOutContent()
            && $this->questionModel::where($this->parentKey, $question->{$this->parentKey})->where('passage_id', $question->passage_id)
                ->when($question->exists, fn ($query) => $query->where('id', '!=', $question->id))
                ->where('session', '!=', $question->session)->exists()) {
            throw ValidationException::withMessages(['passage_id' => 'Shared passage cannot span sessions.']);
        }
        if ($question->passage_id !== null && $question->reading_passage !== null) {
            throw ValidationException::withMessages(['reading_passage' => 'Shared passage cannot also have an inline passage.']);
        }
        if ($question->status === 'published' && $question->session === 'audio' && ! $question->audio_url) {
            throw ValidationException::withMessages(['audio_url' => 'Published Audio question requires an audio URL.']);
        }
    }

    public function saveQuestion(Model $tryOut, array $input, ?Model $question = null): Model
    {
        return app(MediaService::class)->locked(fn () => $this->saveQuestionContent($tryOut, $input, $question));
    }

    private function saveQuestionContent(Model $tryOut, array $input, ?Model $question): Model
    {
        return DB::transaction(function () use ($tryOut, $input, $question) {
            $parent = $this->assessmentModel::whereKey($tryOut->id)->lockForUpdate()->firstOrFail();
            $this->validateAssessment($parent);
            $model = $question ? $parent->questions()->whereKey($question->id)->lockForUpdate()->firstOrFail() : new $this->questionModel;
            $rules = $this->questionRules();
            if ($model->exists) {
                foreach ($rules as $key => &$rule) {
                    if (! str_contains($key, '.')) {
                        array_unshift($rule, 'sometimes');
                    } elseif (str_starts_with($key, 'options.')) {
                        $rule[0] = 'required_with:options';
                    }
                }
                unset($rule);
            }
            $this->rejectUnavailableImages($input);
            $data = $this->validateInput($input, $rules);
            foreach (['question', 'instruction', 'reading_passage', 'explanation'] as $field) {
                if (isset($data[$field])) {
                    $data[$field] = PlacementRichText::sanitize($data[$field]);
                }
            }
            if (isset($data['options'])) {
                $data['options'] = array_map(PlacementRichText::sanitize(...), $data['options']);
            }
            $model->fill($data);
            $model->{$this->parentKey} = $parent->id;
            $model->status ??= 'draft';
            $model->sort_order ??= 0;
            $this->assertQuestion($model);
            $model->save();
            if ($parent->status === 'published') {
                $this->assertPublishable($parent);
            }

            return $model->fresh();
        }, 3);
    }

    public function publishQuestions(Model $tryOut, array $input): array
    {
        $this->validateInput($input, []);

        return app(MediaService::class)->locked(function () use ($tryOut) {
            $parent = $this->assessmentModel::whereKey($tryOut->id)->lockForUpdate()->firstOrFail();
            $this->validateAssessment($parent);
            $questions = $parent->questions()->orderBy('id')->lockForUpdate()->get();
            if ($questions->isEmpty()) {
                throw ValidationException::withMessages(['questions' => 'At least one question required.']);
            }
            foreach ($questions as $question) {
                $question->status = 'published';
                $this->assertQuestion($question);
            }
            $published = $parent->questions()->where('status', 'draft')->update(['status' => 'published']);
            if ($parent->status === 'published') {
                $this->assertPublishable($parent);
            }

            return [$this->parentKey => $parent->id, 'published_count' => $published];
        });
    }

    protected function validateAssessment(Model $assessment): void
    {
        $this->program($assessment->program_id);
    }

    protected function requiredSessions(): array
    {
        return array_keys(self::SESSIONS);
    }

    private function timingRules(bool $required): array
    {
        $presence = $required ? 'required' : 'sometimes';
        $positive = ['required', 'integer', 'min:1', 'max:2147483647', function ($attribute, $value, $fail) {
            if (is_bool($value)) {
                $fail('Timing must be a positive integer.');
            }
        }];

        return [
            'session_duration_minutes' => [$presence, 'array', function ($attribute, $value, $fail) {
                if (! is_array($value)) {
                    return;
                }
                $keys = array_keys($value);
                sort($keys);
                $legacy = array_keys(self::SESSIONS);
                $current = array_keys(self::TIMING_SESSIONS);
                sort($legacy);
                sort($current);
                if ($keys !== $legacy && $keys !== $current) {
                    $fail('Isi durasi ketiga sesi secara lengkap.');
                }
            }],
            'session_duration_minutes.*' => $positive,
            'break_duration_minutes' => array_merge([$presence], $positive),
        ];
    }

    public function assertPublishable(Model $tryOut): void
    {
        if ($this->supportsTryOutContent()) {
            Validator::make($tryOut->only(['session_duration_minutes', 'break_duration_minutes']), $this->timingRules(true))->validate();
        }
        $this->program($tryOut->program_id);
        $questions = $tryOut->questions()->where('status', 'published')->get();
        foreach ($questions as $question) {
            $this->assertQuestion($question);
        }
        $sessions = $questions->pluck('session')->unique()->all();
        $requiredSessions = $this->requiredSessions();
        if (array_diff($requiredSessions, $sessions) !== [] || $questions->sum('point_value') != $tryOut->max_score) {
            throw ValidationException::withMessages(['status' => count($requiredSessions) === 4
                ? 'Publish requires all four sessions and explicit question points matching max_score.'
                : 'Publish requires all non-Audio sessions and explicit question points matching max_score.']);
        }
        if ($tryOut->session_passing_scores !== null) {
            foreach (array_keys(self::SESSIONS) as $session) {
                $maximum = $questions->where('session', $session)->sum('point_value');
                if ($this->supportsTryOutContent()) {
                    $maximum = (int) round($maximum, 0, PHP_ROUND_HALF_UP);
                }
                if (! array_key_exists($session, $tryOut->session_passing_scores) || $tryOut->session_passing_scores[$session] > $maximum) {
                    throw ValidationException::withMessages(['session_passing_scores' => 'Each session requires an achievable passing score in points.']);
                }
            }
        }
    }

    public function delete(Model $tryOut, ?Model $question = null): void
    {
        DB::transaction(function () use ($tryOut, $question) {
            $reorder = ! $question && $this->supportsTryOutContent();
            if ($reorder) {
                $this->lockCatalogOrder();
            }
            $parent = $this->assessmentModel::whereKey($tryOut->id)->lockForUpdate()->firstOrFail();
            if ($question) {
                $parent->questions()->whereKey($question->id)->firstOrFail()->delete();
                if ($parent->status === 'published') {
                    $this->assertPublishable($parent);
                }
            } else {
                if (DB::table($this->attemptTable)->where($this->parentKey, $parent->id)->exists()) {
                    throw ValidationException::withMessages(['try_out' => 'Assessment with attempts cannot be deleted.']);
                }
                $parent->delete();
                if ($reorder) {
                    $this->orderCatalog(TryOut::where('collection_id', $parent->collection_id));
                }
            }
        }, 3);
    }

    private function lockCatalogOrder(): void
    {
        DB::select('SELECT pg_advisory_xact_lock(hashtext(?))', ['try-out-catalog-order']);
    }

    private function orderCatalog(Builder $group, ?int $id = null, int $position = PHP_INT_MAX): void
    {
        $rows = (clone $group)->orderBy('sort_order')->orderBy('id')->pluck('sort_order', 'id')->all();
        $ids = array_values(array_filter(array_keys($rows), fn ($key) => $key !== $id));
        if ($id !== null) {
            array_splice($ids, min(count($ids), $position - 1), 0, [$id]);
        }
        foreach ($ids as $index => $key) {
            if ($rows[$key] !== $index + 1) {
                (clone $group)->whereKey($key)->update(['sort_order' => $index + 1]);
            }
        }
    }

    public function saveCollection(array $input, ?TryOutCollection $collection = null): void
    {
        DB::transaction(function () use ($input, $collection) {
            $this->lockCatalogOrder();
            $model = $collection ? TryOutCollection::findOrFail($collection->id) : new TryOutCollection;
            $data = $this->validateInput($input, [
                'year' => [$model->exists ? 'sometimes' : 'required', 'required', 'integer', 'between:1000,9999', Rule::unique('try_out_collections')->ignore($model->id)],
                'sort_order' => ['sometimes', 'required', 'integer', 'min:1', 'max:2147483647'],
            ]);
            $position = (int) ($data['sort_order'] ?? $model->sort_order ?? PHP_INT_MAX);
            $model->fill($data);
            $model->sort_order ??= 1;
            $model->save();
            $this->orderCatalog(TryOutCollection::query(), $model->id, $position);
        }, 3);
    }

    public function deleteCollection(TryOutCollection $collection, array $confirmation): void
    {
        DB::transaction(function () use ($collection, $confirmation) {
            $this->lockCatalogOrder();
            $model = TryOutCollection::whereKey($collection->id)->lockForUpdate()->firstOrFail();
            $packages = $model->tryOuts()->orderBy('id')->lockForUpdate()->get(['id', 'title']);
            $ids = $packages->modelKeys();
            $blocked = DB::table($this->attemptTable)->whereIn($this->parentKey, $ids)->distinct()->pluck($this->parentKey)->flip();
            if ($blocked->isNotEmpty()) {
                $names = $packages->filter(fn (TryOut $package) => $blocked->has($package->id))
                    ->map(fn (TryOut $package) => "{$package->title} (ID {$package->id})")->implode(', ');
                throw ValidationException::withMessages([
                    'collection' => "Penghapusan dibatalkan. Paket berikut memiliki riwayat pengerjaan siswa: {$names}.",
                ]);
            }

            $questions = TryOutQuestion::whereIn('try_out_id', $ids);
            if ($model->year !== (int) $confirmation['year'] || count($ids) !== (int) $confirmation['package_count']
                || $questions->count() !== (int) $confirmation['question_count']) {
                throw ValidationException::withMessages([
                    'collection' => 'Isi atau nama koleksi berubah. Buka kembali konfirmasi untuk melihat data terbaru.',
                ]);
            }

            $questions->delete(); // Remove references before the package deletion cascades to shared passages.
            $model->tryOuts()->delete();
            $model->delete();
            $this->orderCatalog(TryOutCollection::query());
        }, 3);
    }

    public function resequenceOrders(Model $model, int $targetOrder): void
    {
        $targetOrder = max(1, $targetOrder);
        $conflicts = $this->assessmentModel::where('id', '!=', $model->id)
            ->where('sort_order', '>=', $targetOrder)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['id', 'sort_order']);

        $nextOrder = $targetOrder + 1;
        foreach ($conflicts as $other) {
            if ($other->sort_order < $nextOrder) {
                $this->assessmentModel::whereKey($other->id)->update(['sort_order' => $nextOrder]);
                $nextOrder++;
            } else {
                $nextOrder = $other->sort_order + 1;
            }
        }
        if ($model->sort_order !== $targetOrder) {
            $model->update(['sort_order' => $targetOrder]);
        }
    }

    public function payload(Model $tryOut): array
    {
        return ['access_type' => $tryOut->access_type ?? 'membership', 'id' => $tryOut->id, 'program_id' => $tryOut->program_id, 'level' => strtoupper($tryOut->program->code), 'title' => $tryOut->title, 'status' => $tryOut->status, 'max_score' => $tryOut->max_score, 'sort_order' => $tryOut->sort_order, 'session_passing_scores' => $tryOut->session_passing_scores, 'section_passing_score' => $tryOut->session_passing_scores === null ? 19 : null, 'section_passing_score_basis' => $tryOut->session_passing_scores === null ? 'correct_answers' : 'points', 'total_passing_score' => $tryOut->total_passing_score, 'duration_minutes' => $tryOut->duration_minutes, 'question_count' => $tryOut->questions_count ?? $tryOut->questions()->count(), 'published_question_count' => $tryOut->published_questions_count ?? $tryOut->questions()->where('status', 'published')->count(), 'sessions' => self::SESSIONS] + ($this->supportsTryOutContent() ? ['collection_id' => $tryOut->collection_id, 'collection' => $tryOut->collection?->only(['id', 'year', 'sort_order']), 'timing_mode' => 'per_session', 'timing_sessions' => self::TIMING_SESSIONS, 'session_duration_minutes' => $tryOut->session_duration_minutes, 'break_duration_minutes' => $tryOut->break_duration_minutes] : []);
    }

    public function studioRevision(Model $tryOut): string
    {
        return hash('sha256', json_encode([
            $tryOut->fresh()->getAttributes(),
            $this->passageModel::where($this->parentKey, $tryOut->id)->orderBy('id')->get()->map->getAttributes()->all(),
            $tryOut->questions()->orderBy('id')->get()->map->getAttributes()->all(),
        ], JSON_THROW_ON_ERROR));
    }

    public function saveStudio(Model $tryOut, array $input): Model
    {
        foreach (is_array($input['passages'] ?? null) ? $input['passages'] : [] as $passage) {
            if (is_array($passage)) {
                $this->rejectUnavailableImages($passage);
                $this->validateInput($passage, [
                    'id' => ['required', 'string'], 'title' => ['required', 'string', 'max:255'],
                    'body' => ['required', 'string'],
                ] + $this->imageRules() + $this->blockRules());
                if (array_key_exists('blocks', $passage)) {
                    $this->sanitizeBlocks(['blocks' => $passage['blocks']]);
                }
            }
        }
        $data = $this->validateInput($input, [
            'revision' => ['required', 'string', 'size:64'],
            'settings' => ['required', 'array'],
            'passages' => ['present', 'array'],
            'passages.*.id' => ['required', 'string', 'distinct'],
            'passages.*.title' => ['required', 'string', 'max:255'],
            'passages.*.body' => ['required', 'string'],
            'questions' => ['present', 'array'],
            'questions.*.id' => ['required', 'string', 'distinct'],
            'questions.*.content' => ['required', 'array'],
            'deleted_question_ids' => ['present', 'array'],
            'deleted_question_ids.*' => ['integer', 'distinct'],
            'deleted_passage_ids' => ['present', 'array'],
            'deleted_passage_ids.*' => ['integer', 'distinct'],
        ] + array_combine(
            array_map(fn ($field) => 'passages.*.'.$field, array_keys($this->imageRules() + array_intersect_key($this->blockRules(), ['blocks' => true]))),
            array_values($this->imageRules() + array_intersect_key($this->blockRules(), ['blocks' => true])),
        ));

        return app(MediaService::class)->locked(function () use ($tryOut, $data) {
            if ($this->supportsTryOutContent()) {
                $this->lockCatalogOrder();
            }
            $parent = $this->assessmentModel::whereKey($tryOut->id)->lockForUpdate()->firstOrFail();
            abort_unless(hash_equals($this->studioRevision($parent), $data['revision']), 409, 'Try Out berubah. Muat ulang sebelum menyimpan; perubahan lokal belum disimpan.');
            $status = $data['settings']['status'] ?? $parent->status;
            $parent = $this->save(array_replace($data['settings'], ['status' => 'draft']), $parent);
            $ids = [];
            foreach ($data['passages'] as $passage) {
                $model = ctype_digit($passage['id'])
                    ? $this->passageModel::where($this->parentKey, $parent->id)->whereKey($passage['id'])->firstOrFail()
                    : new $this->passageModel([$this->parentKey => $parent->id]);
                $model->fill(array_intersect_key($passage, array_flip($this->imageFields())) + ['title' => $passage['title'], 'body' => PlacementRichText::sanitize($passage['body'])]);
                if (array_key_exists('blocks', $passage)) {
                    $model->fill($this->sanitizeBlocks(['blocks' => $passage['blocks']]));
                }
                $this->assertImage($model);
                $model->save();
                $ids[$passage['id']] = $model->id;
            }
            foreach ($data['questions'] as $question) {
                $content = $question['content'];
                if (isset($content['passage_id'])) {
                    if (! isset($ids[(string) $content['passage_id']])) {
                        throw ValidationException::withMessages(['passage_id' => 'Unknown passage.']);
                    }
                    $content['passage_id'] = $ids[(string) $content['passage_id']];
                }
                $model = ctype_digit($question['id']) ? $parent->questions()->whereKey($question['id'])->firstOrFail() : null;
                $this->saveQuestion($parent, $content, $model);
            }
            foreach ($data['deleted_question_ids'] as $id) {
                $parent->questions()->whereKey($id)->firstOrFail()->delete();
            }
            foreach ($data['deleted_passage_ids'] as $id) {
                $passage = $this->passageModel::where($this->parentKey, $parent->id)->whereKey($id)->firstOrFail();
                if ($parent->questions()->where('passage_id', $id)->exists()) {
                    throw ValidationException::withMessages(['passages' => 'Remove linked questions before deleting passage.']);
                }
                $passage->delete();
            }

            return $this->save(['status' => $status], $parent);
        });
    }

    public function adminQuestion(Model $question): array
    {
        return app(MediaService::class)->payload($question->only(array_merge(['id', $this->parentKey, 'passage_id', 'session', 'question', 'options', 'correct_option', 'explanation', 'point_value', 'reading_passage', 'audio_url', 'sort_order', 'status', 'instruction', 'japanese'], $this->imageFields())));
    }
}
