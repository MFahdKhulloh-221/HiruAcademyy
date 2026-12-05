<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('program_achievement_names', function (Blueprint $table) {
            $table->foreignId('program_achievement_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('name', 255);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('program_achievement_names');
    }
};
