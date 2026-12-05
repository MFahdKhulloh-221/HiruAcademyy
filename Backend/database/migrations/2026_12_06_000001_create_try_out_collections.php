<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('try_out_collections', function (Blueprint $table) {
            $table->id();
            $table->unsignedSmallInteger('year')->unique();
            $table->unsignedInteger('sort_order');
            $table->timestamps();
        });

        Schema::table('try_outs', function (Blueprint $table) {
            $table->foreignId('collection_id')->nullable()->constrained('try_out_collections')->restrictOnDelete();
            $table->index(['collection_id', 'sort_order', 'id']);
        });

        DB::statement('UPDATE try_outs AS t SET sort_order = ordered.position FROM (SELECT id, row_number() OVER (ORDER BY sort_order, id) AS position FROM try_outs) AS ordered WHERE ordered.id = t.id');
    }

    public function down(): void
    {
        Schema::table('try_outs', function (Blueprint $table) {
            $table->dropIndex(['collection_id', 'sort_order', 'id']);
            $table->dropConstrainedForeignId('collection_id');
        });
        Schema::dropIfExists('try_out_collections');
    }
};
