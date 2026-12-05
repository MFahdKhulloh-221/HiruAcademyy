<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Chapter extends Model
{
    protected $fillable = ['program_id', 'chapter_number', 'title', 'description', 'sort_order', 'status', 'mini_checkpoint_duration_minutes', 'mini_checkpoint_passing_score'];

    protected function casts(): array
    {
        return ['program_id' => 'integer', 'chapter_number' => 'integer', 'sort_order' => 'integer', 'display_number' => 'integer', 'mini_checkpoint_duration_minutes' => 'integer', 'mini_checkpoint_passing_score' => 'integer'];
    }

    public function scopeInCurriculumOrder(Builder $query): Builder
    {
        return $query->orderBy('sort_order')->orderBy('chapter_number')->orderBy('id');
    }

    public function scopeWithDisplayNumber(Builder $query): Builder
    {
        return $query->addSelect('chapters.*')->selectRaw(<<<'SQL'
            CASE WHEN chapters.status = 'published' THEN 1 + (
                SELECT COUNT(*) FROM chapters AS earlier
                WHERE earlier.program_id = chapters.program_id AND earlier.status = 'published'
                  AND (earlier.sort_order, earlier.chapter_number, earlier.id)
                      < (chapters.sort_order, chapters.chapter_number, chapters.id)
            ) END AS display_number
            SQL);
    }

    public function program(): BelongsTo
    {
        return $this->belongsTo(Program::class);
    }

    public function videoLessons(): HasMany
    {
        return $this->hasMany(VideoLesson::class)->orderBy('sort_order')->orderBy('id');
    }

    public function modules(): HasMany
    {
        return $this->hasMany(LearningModule::class)->orderBy('sort_order')->orderBy('id');
    }

    public function flashcards(): HasMany
    {
        return $this->hasMany(Flashcard::class)->orderBy('sort_order')->orderBy('id');
    }

    public function audioQuestions(): HasMany
    {
        return $this->hasMany(AudioQuestion::class)->orderBy('sort_order')->orderBy('id');
    }

    public function readingPassages(): HasMany
    {
        return $this->hasMany(ReadingPassage::class)->orderBy('sort_order')->orderBy('id');
    }

    public function checkpointQuestions(): HasMany
    {
        return $this->hasMany(CheckpointQuestion::class)->orderBy('sort_order')->orderBy('id');
    }

    public function miniCheckpointQuestions(): HasMany
    {
        return $this->hasMany(MiniCheckpointQuestion::class)->orderBy('sort_order')->orderBy('id');
    }
}
