<?php

namespace Tests\Feature;

use App\Http\Controllers\ProgramController;
use App\Models\Program;
use App\Models\ProgramOffer;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProgramOrderTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $admin = User::create(['name' => 'Program Order Admin', 'email' => 'program-order@example.test', 'whatsapp' => '081993338888', 'password' => 'Password123!']);
        $admin->role = 'admin';
        $admin->save();
        $this->actingAs($admin);
    }

    private function legacyPrograms(): array
    {
        // Existing test fixtures remain global siblings, restored by DatabaseTransactions.
        Program::query()->update(['sort_order' => 100]);
        $ids = [];
        foreach ([1, 2, 2, 4, 5] as $index => $position) {
            $ids[] = Program::create([
                'code' => 'order-'.$index, 'slug' => 'order-'.$index, 'name' => 'Order '.$index,
                'family' => 'interview', 'status' => ['active', 'inactive'][$index % 2],
                'sort_order' => $position,
            ])->id;
        }

        return $ids;
    }

    private function orderedIds(): array
    {
        return Program::orderBy('sort_order')->orderBy('id')->pluck('id')->all();
    }

    private function assertOrder(array $ids): void
    {
        $this->assertSame($ids, $this->orderedIds());
        $this->assertSame(range(0, count($ids) - 1), Program::orderBy('sort_order')->orderBy('id')->pluck('sort_order')->all());
    }

    private function payload(int $position): array
    {
        return ['name' => 'Inserted Program', 'slug' => 'inserted-program', 'sort_order' => $position,
            'plan_code' => 'lms', 'duration_months' => 1, 'base_price' => 0];
    }

    public function test_moves_normalize_legacy_duplicates_globally_and_status_does_not_reorder(): void
    {
        $ids = $this->legacyPrograms();
        $expected = $this->orderedIds();
        $before = Program::orderBy('id')->get()->toArray();
        $this->patchJson('/api/admin/programs/'.$expected[1], ['status' => 'inactive'])->assertOk();
        $this->assertSame(array_column($before, 'sort_order'), Program::orderBy('id')->pluck('sort_order')->all());

        $last = $ids[4];
        $expected = array_values(array_diff($expected, [$last]));
        array_unshift($expected, $last);
        $this->patchJson('/api/admin/programs/'.$last, ['sort_order' => 0])->assertOk()->assertJsonPath('data.sort_order', 0);
        $this->assertOrder($expected);

        array_shift($expected);
        $expected[] = $last;
        $this->patchJson('/api/admin/programs/'.$last, ['sort_order' => count($expected) - 1])->assertOk();
        $this->assertOrder($expected);

        $middle = array_pop($expected);
        array_splice($expected, 2, 0, [$middle]);
        $this->patchJson('/api/admin/programs/'.$middle, ['sort_order' => 2])->assertOk();
        $this->assertOrder($expected);
    }

    public function test_create_inserts_and_successful_delete_compacts(): void
    {
        $ids = $this->legacyPrograms();
        $expected = $this->orderedIds();
        $new = $this->postJson('/api/admin/programs', $this->payload(2))->assertCreated()->json('data.id');
        array_splice($expected, 2, 0, [$new]);
        $this->assertOrder($expected);
        $this->assertDatabaseHas('program_offers', ['program_id' => $new, 'plan_code' => 'lms', 'status' => 'inactive']);

        $this->deleteJson('/api/admin/programs/'.$ids[1], ['confirmation' => true])->assertOk();
        $this->assertOrder(array_values(array_diff($expected, [$ids[1]])));
    }

    public function test_successful_delete_compacts_legacy_siblings(): void
    {
        $ids = $this->legacyPrograms();
        $expected = array_values(array_diff($this->orderedIds(), [$ids[2]]));
        $this->deleteJson('/api/admin/programs/'.$ids[2], ['confirmation' => true])->assertOk();
        $this->assertOrder($expected);
    }

    public function test_bad_bounds_and_unconfirmed_delete_leave_all_rows_unchanged(): void
    {
        $ids = $this->legacyPrograms();
        $before = Program::orderBy('id')->get()->toArray();
        $count = Program::count();
        foreach ([-1, $count, 32768] as $position) {
            $this->patchJson('/api/admin/programs/'.$ids[0], ['sort_order' => $position, 'status' => 'active'])->assertUnprocessable()->assertJsonValidationErrors('sort_order');
        }
        foreach ([-1, $count + 1, 32768] as $position) {
            $this->postJson('/api/admin/programs', $this->payload($position))->assertUnprocessable()->assertJsonValidationErrors('sort_order');
        }
        $this->deleteJson('/api/admin/programs/'.$ids[0])->assertUnprocessable()->assertJsonValidationErrors('confirmation');
        $this->assertSame($before, Program::orderBy('id')->get()->toArray());
    }

    public function test_confirmed_delete_removes_paid_transactions_and_learning_without_touching_other_programs(): void
    {
        [$target, $other] = $this->legacyPrograms();
        $expected = array_values(array_diff($this->orderedIds(), [$target]));
        $user = User::create(['name' => 'Student', 'email' => 'program-purge@example.test', 'whatsapp' => '081993338889', 'password' => 'Password123!']);
        $affiliate = DB::table('affiliates')->insertGetId(['name' => 'Partner', 'code' => 'PURGE', 'status' => 'active']);
        $invoices = $commissions = $chapters = [];
        foreach ([$target, $other] as $id) {
            $offer = ProgramOffer::create(['program_id' => $id, 'plan_code' => 'lms', 'duration_months' => 1, 'base_price' => 100000, 'currency' => 'IDR', 'status' => 'active']);
            $invoice = ['user_id' => $user->id, 'program_id' => $id, 'program_offer_id' => $offer->id, 'plan_code' => 'lms',
                'status' => 'active', 'paid_at' => now(), 'base_price' => 100000, 'discount_percent' => 0, 'discount_amount' => 0,
                'total_price' => 100000, 'currency' => 'IDR', 'duration_months' => 1];
            $invoices[$id] = DB::table('invoices')->insertGetId($invoice + ['reference' => Str::uuid()]);
            $grant = DB::table('access_grants')->insertGetId(['user_id' => $user->id, 'program_id' => $id, 'source_invoice_id' => $invoices[$id],
                'plan_code' => 'lms', 'status' => 'active', 'starts_at' => today(), 'ends_at' => today()->addMonth()]);
            DB::table('invoices')->insert($invoice + ['reference' => Str::uuid(), 'renewal_grant_id' => $grant]);
            $attribution = ['invoice_id' => $invoices[$id], 'affiliate_id' => $affiliate];
            DB::table('invoice_attributions')->insert($attribution);
            $commissions[$id] = DB::table('commissions')->insertGetId($attribution + ['status' => 'paid', 'paid_at' => today(), 'rate' => 10, 'amount' => 10000]);
            $chapters[$id] = DB::table('chapters')->insertGetId(['program_id' => $id, 'chapter_number' => 1, 'title' => 'Bab 1']);
            DB::table('learning_attempts')->insert(['user_id' => $user->id, 'chapter_id' => $chapters[$id], 'kind' => 'audio', 'content_snapshot' => '{}', 'grading_snapshot' => '{}']);
            DB::table('gamification_rewards')->insert(['user_id' => $user->id, 'reward_key' => 'chapter:'.$chapters[$id], 'xp' => 30, 'activity_on' => today(), 'created_at' => now()]);
        }
        DB::table('gamification_days')->insert(['user_id' => $user->id, 'activity_on' => today(), 'xp' => 60]);

        $payout = DB::table('payouts')->insertGetId(['affiliate_id' => $affiliate, 'request_key' => Str::uuid(), 'amount' => 20000, 'paid_at' => today()]);
        foreach ($commissions as $commission) {
            DB::table('payout_commissions')->insert(['payout_id' => $payout, 'commission_id' => $commission]);
        }
        $withdrawal = DB::table('affiliate_withdrawals')->insertGetId(['affiliate_id' => $affiliate, 'request_key' => Str::uuid(),
            'amount' => 10000, 'fee' => 0, 'destination' => 'test', 'destination_masked' => 'test', 'fingerprint' => str_repeat('a', 64)]);
        DB::table('affiliate_withdrawal_allocations')->insert(['withdrawal_id' => $withdrawal, 'commission_id' => $commissions[$target], 'amount' => 10000]);
        $credit = DB::table('referral_learning_credits')->insertGetId(['reference' => Str::uuid(), 'user_id' => $user->id,
            'source_invoice_id' => $invoices[$target], 'amount' => 10000]);
        DB::table('referral_credit_uses')->insert(['invoice_id' => $invoices[$other], 'credit_id' => $credit, 'amount' => 10000, 'status' => 'used']);

        $this->deleteJson('/api/admin/programs/'.$target, ['confirmation' => true])->assertOk();
        $this->assertOrder($expected);
        $this->assertDatabaseMissing('affiliate_withdrawals', ['id' => $withdrawal]);
        $this->assertDatabaseMissing('referral_learning_credits', ['id' => $credit]);
        $this->assertDatabaseMissing('referral_credit_uses', ['credit_id' => $credit]);
        $this->assertDatabaseHas('invoices', ['id' => $invoices[$other], 'status' => 'active']);
        foreach (['program_offers', 'invoices', 'access_grants', 'chapters'] as $table) {
            $this->assertDatabaseMissing($table, ['program_id' => $target]);
            $this->assertDatabaseHas($table, ['program_id' => $other]);
        }
        $this->assertDatabaseMissing('invoice_attributions', ['invoice_id' => $invoices[$target]]);
        $this->assertDatabaseMissing('commissions', ['id' => $commissions[$target]]);
        $this->assertDatabaseHas('payout_commissions', ['payout_id' => $payout, 'commission_id' => $commissions[$other]]);
        $this->assertDatabaseMissing('learning_attempts', ['chapter_id' => $chapters[$target]]);
        $this->assertDatabaseHas('gamification_days', ['user_id' => $user->id, 'xp' => 30]);
    }

    public function test_offer_failure_rolls_back_insert_and_order(): void
    {
        $this->legacyPrograms();
        $before = Program::orderBy('id')->get()->toArray();
        $dispatcher = ProgramOffer::getEventDispatcher();
        ProgramOffer::setEventDispatcher(clone $dispatcher);
        $this->withoutExceptionHandling();
        try {
            ProgramOffer::creating(function () {
                throw new \RuntimeException('Program offer creation rejected for rollback test.');
            });
            try {
                $this->postJson('/api/admin/programs', $this->payload(0));
                $this->fail('Expected offer creation failure.');
            } catch (\RuntimeException $error) {
                $this->assertSame('Program offer creation rejected for rollback test.', $error->getMessage());
            }
        } finally {
            ProgramOffer::setEventDispatcher($dispatcher);
        }
        $this->assertSame($before, Program::orderBy('id')->get()->toArray());
    }

    public function test_stale_bound_model_status_update_does_not_overwrite_new_position(): void
    {
        $ids = $this->legacyPrograms();
        $stale = Program::findOrFail($ids[4]);
        $this->patchJson('/api/admin/programs/'.$stale->id, ['sort_order' => 0])->assertOk();
        $expected = $this->orderedIds();
        app(ProgramController::class)->update(Request::create('/', 'PATCH', ['status' => 'inactive']), $stale);
        $this->assertOrder($expected);
        $this->assertSame('inactive', $stale->fresh()->status);
    }

    public function test_empty_and_singleton_insert_bounds(): void
    {
        if (Program::exists()) {
            $this->markTestSkipped('Empty-list case requires existing test DB with no programs; no fixtures deleted.');
        }
        $this->postJson('/api/admin/programs', $this->payload(1))->assertUnprocessable();
        $id = $this->postJson('/api/admin/programs', $this->payload(0))->assertCreated()->json('data.id');
        $this->assertOrder([$id]);
        $this->patchJson('/api/admin/programs/'.$id, ['sort_order' => 0])->assertOk();
        $this->patchJson('/api/admin/programs/'.$id, ['sort_order' => 1])->assertUnprocessable();
        $second = $this->postJson('/api/admin/programs', [...$this->payload(1), 'name' => 'Second Program', 'slug' => 'second-program'])->assertCreated()->json('data.id');
        $this->assertOrder([$id, $second]);
    }
}
