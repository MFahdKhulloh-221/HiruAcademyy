<?php

namespace App\Http\Resources;

use App\Services\LearningAttemptService;
use App\Services\LearningContentService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Validation\ValidationException;

class StudentChapterResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = $this->resource->only(['id', 'chapter_number', 'display_number', 'title', 'description', 'sort_order']);
        $data['access'] = $this->resource->getAttribute('access');
        $data['mini_checkpoint'] = ['exists' => (bool) $this->resource->mini_checkpoint_exists];
        if (! $this->resource->relationLoaded('videoLessons')) {
            return $data;
        }
        try {
            $configuration = app(LearningAttemptService::class)->chapterMiniConfiguration($this->resource);
        } catch (ValidationException) {
            $configuration = null;
        }
        $questions = $this->resource->miniCheckpointQuestions;
        $readinessErrors = app(LearningContentService::class)->miniReadiness($this->resource);
        $data['mini_checkpoints'] = $questions->isEmpty() ? [] : [[
            'session' => 1, 'part' => 1,
            'duration_minutes' => $configuration['duration_minutes'] ?? null,
            'passing_score' => $configuration['passing_score'] ?? null,
            'question_count' => $questions->count(),
            'configuration_valid' => $configuration !== null && $readinessErrors === [],
        ]];
        foreach ([
            'video_lessons' => ['videoLessons', ['id', 'title', 'video_url', 'description', 'sort_order']],
            'modules' => ['modules', ['id', 'title', 'module_type', 'file_url', 'description', 'sort_order']],
            'flashcards' => ['flashcards', ['id', 'japanese', 'reading', 'meaning', 'example', 'sort_order']],
            'audio_questions' => ['audioQuestions', ['id', 'title', 'question', 'audio_url', 'options', 'sort_order']],
        ] as $key => [$relation, $fields]) {
            $data[$key] = $this->resource->$relation->map(fn ($item) => $item->only($fields))->all();
        }
        $data['reading_passages'] = $this->resource->readingPassages->map(function ($passage) {
            return $passage->only(['id', 'title', 'body', 'sort_order']) + [
                'questions' => $passage->questions->map(fn ($question) => $question->only(['id', 'question', 'options', 'sort_order']))->all(),
            ];
        })->all();

        return $data;
    }
}
