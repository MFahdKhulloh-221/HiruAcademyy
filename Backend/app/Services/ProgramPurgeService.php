<?php

namespace App\Services;

use App\Models\Program;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class ProgramPurgeService
{
    // Called inside the admin program transaction. Existing foreign keys guard against late writes.
    public function delete(Program $program): void
    {
        app(ReferralCreditService::class)->policy(true);
        $program = Program::query()->lockForUpdate()->findOrFail($program->id);
        DB::select("SELECT set_config('hiru.purge_program_id', ?, true)", [(string) $program->id]);
        DB::statement('SET CONSTRAINTS invoices_renewal_grant_id_foreign DEFERRED');

        $this->deleteTransactions($program);
        $this->deleteLearning($program);
        $program->delete();

        DB::statement('SET CONSTRAINTS invoices_renewal_grant_id_foreign IMMEDIATE');
        DB::select("SELECT set_config('hiru.purge_program_id', '', true)");
    }

    private function deleteTransactions(Program $program): void
    {
        $invoices = $this->owned('invoices', $program);
        (clone $invoices)->lockForUpdate()->pluck('id');
        $invoiceIds = (clone $invoices)->select('id');
        $commissions = DB::table('commissions')->whereIn('invoice_id', $invoiceIds);
        (clone $commissions)->lockForUpdate()->pluck('id');
        $commissionIds = (clone $commissions)->select('id');
        $allocations = DB::table('affiliate_withdrawal_allocations');
        $payoutLinks = DB::table('payout_commissions');
        // Preserve settlements shared with other programs; remove only their links to deleted commissions.
        $withdrawals = DB::table('affiliate_withdrawals')
            ->whereIn('id', (clone $allocations)->whereIn('commission_id', $commissionIds)->select('withdrawal_id'))
            ->whereNotIn('id', (clone $allocations)->whereNotIn('commission_id', $commissionIds)->select('withdrawal_id'))
            ->lockForUpdate()->get(['id', 'payout_id']);
        $payouts = DB::table('payouts')
            ->where(fn (Builder $query) => $query->whereIn('id', $withdrawals->pluck('payout_id')->filter()->all())
                ->orWhereIn('id', (clone $payoutLinks)->whereIn('commission_id', $commissionIds)->select('payout_id')))
            ->whereNotIn('id', (clone $payoutLinks)->whereNotIn('commission_id', $commissionIds)->select('payout_id'))
            ->whereNotIn('id', DB::table('affiliate_withdrawals')->whereNotIn('id', $withdrawals->pluck('id'))
                ->whereNotNull('payout_id')->select('payout_id'));
        $payoutIds = $payouts->lockForUpdate()->pluck('id');

        foreach ([
            'withdrawal' => $withdrawals->pluck('id')->map(fn ($id) => (string) $id),
            'payout' => $payoutIds->map(fn ($id) => (string) $id),
            'commission' => (clone $commissionIds)->select(DB::raw('id::text')),
        ] as $event => $subjects) {
            DB::table('affiliate_audits')->where('event', 'like', $event.'.%')->whereIn('subject', $subjects)->delete();
        }
        DB::table('affiliate_audits')->whereIn('event', ['credit.first_purchase_conflict', 'credit.issued', 'credit.hold', 'credit.reverse', 'credit.cancel'])
            ->whereIn('subject', (clone $invoiceIds)->select(DB::raw('id::text')))->delete();
        $allocations->whereIn('commission_id', $commissionIds)->delete();
        $payoutLinks->whereIn('commission_id', $commissionIds)->delete();
        DB::table('affiliate_withdrawals')->whereIn('id', $withdrawals->pluck('id'))->delete();
        DB::table('payouts')->whereIn('id', $payoutIds)->delete();
        DB::table('commission_holds')->whereIn('commission_id', $commissionIds)->delete();
        $commissions->delete();

        $credits = DB::table('referral_learning_credits')->whereIn('source_invoice_id', $invoiceIds);
        $creditIds = (clone $credits)->select('id');
        $uses = DB::table('referral_credit_uses');
        // Pending credit uses elsewhere require review, not silent activation after the source is removed.
        $otherDrafts = DB::table('invoices')->whereNotIn('id', $invoiceIds)->whereIn('status', ['draft', 'awaiting_payment', 'paid'])
            ->whereIn('id', (clone $uses)->whereIn('credit_id', $creditIds)->where('status', 'reserved')->select('invoice_id'));
        DB::table('referral_invoice_controls')->insertOrIgnoreUsing(['invoice_id', 'status', 'reason', 'created_at', 'updated_at'],
            $otherDrafts->selectRaw("id, 'held', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP", ['Kredit sumber dihapus bersama program.']));
        $uses->whereIn('invoice_id', $invoiceIds)->orWhereIn('credit_id', $creditIds)->delete();
        $credits->delete();
        foreach (['invoice_attributions', 'referral_credit_purchases', 'referral_invoice_controls'] as $table) {
            DB::table($table)->whereIn('invoice_id', $invoiceIds)->delete();
        }
        $this->deleteNotifications('invoice-confirmation:', $invoiceIds);

        // Renewal invoices and their source grants form a cycle. Only the renewal FK is deferred.
        $this->owned('access_grants', $program)->delete();
        $invoices->delete();
        DB::table('promotions')->whereIn('program_offer_id', $this->owned('program_offers', $program)->select('id'))->delete();
        $this->owned('program_offers', $program)->delete();
    }

    private function deleteLearning(Program $program): void
    {
        $chapters = $this->owned('chapters', $program);
        $tryOuts = $this->owned('try_outs', $program);
        $checkpoints = $this->owned('checkpoint_packages', $program);
        foreach ([$chapters, $tryOuts, $checkpoints] as $parents) {
            (clone $parents)->lockForUpdate()->pluck('id');
        }
        $chapterIds = (clone $chapters)->select('id');
        $tryOutIds = (clone $tryOuts)->select('id');
        $checkpointIds = (clone $checkpoints)->select('id');
        foreach ([
            'learning' => DB::table('learning_attempts')->whereIn('chapter_id', $chapterIds),
            'tryout' => DB::table('try_out_attempts')->whereIn('try_out_id', $tryOutIds),
            'checkpoint' => DB::table('checkpoint_attempts')->whereIn('checkpoint_package_id', $checkpointIds),
        ] as $type => $attempts) {
            (clone $attempts)->lockForUpdate()->pluck('id');
            DB::table('assessment_audio_plays')->where('attempt_type', $type)->whereIn('attempt_id', (clone $attempts)->select('id'))->delete();
            $attempts->delete();
        }

        $questions = DB::table('checkpoint_questions')->whereIn('chapter_id', $chapterIds);
        DB::table('checkpoint_package_questions')->whereIn('checkpoint_question_id', (clone $questions)->select('id'))->delete();
        $questions->delete();
        DB::table('checkpoint_studio_questions')->whereIn('checkpoint_package_id', $checkpointIds)->delete();
        DB::table('try_out_questions')->whereIn('try_out_id', $tryOutIds)->delete();

        $achievements = $this->owned('program_achievements', $program);
        $this->deleteNotifications('program-achievement:', (clone $achievements)->select('id'));
        $achievements->delete();
        $this->deleteRewards([
            'chapter|deck|exercise:audio|exercise:reading|exercise:mini' => $chapterIds,
            'video' => DB::table('video_lessons')->whereIn('chapter_id', $chapterIds)->select('id'),
            'module' => DB::table('learning_modules')->whereIn('chapter_id', $chapterIds)->select('id'),
            'tryout' => $tryOutIds,
            'checkpoint' => $checkpointIds,
        ]);
        foreach ([$chapters, $tryOuts, $checkpoints] as $parents) {
            $parents->delete();
        }
        foreach (['class_schedules', 'replay_playlists', 'program_achievement_settings'] as $table) {
            $this->owned($table, $program)->delete();
        }
    }

    private function deleteRewards(array $sources): void
    {
        foreach ($sources as $prefix => $ids) {
            $rewards = DB::table('gamification_rewards')->whereRaw('reward_key ~ ?', ['^('.$prefix.'):[0-9]+(:|$)'])
                ->whereIn(DB::raw("substring(reward_key from ':([0-9]+)(:|$)')"), (clone $ids)->select(DB::raw('id::text')));
            DB::statement('WITH removed AS ('.$rewards->getGrammar()->compileDelete($rewards).' RETURNING user_id, activity_on, xp),
                totals AS (SELECT user_id, activity_on, SUM(xp) AS xp FROM removed GROUP BY user_id, activity_on)
                UPDATE gamification_days d SET xp = d.xp - t.xp FROM totals t
                WHERE d.user_id = t.user_id AND d.activity_on = t.activity_on', $rewards->getBindings());
        }
    }

    private function deleteNotifications(string $prefix, Builder $ids): void
    {
        DB::table('notification_contents')->whereIn('event_key', (clone $ids)->select([])->selectRaw('?::text || id::text', [$prefix]))->delete();
    }

    private function owned(string $table, Program $program): Builder
    {
        return DB::table($table)->where('program_id', $program->id);
    }
}
