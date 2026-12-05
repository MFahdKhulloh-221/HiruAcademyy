<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            ALTER TABLE invoices DROP CONSTRAINT invoices_renewal_grant_id_foreign,
                ADD CONSTRAINT invoices_renewal_grant_id_foreign FOREIGN KEY (renewal_grant_id)
                REFERENCES access_grants(id) ON DELETE NO ACTION DEFERRABLE INITIALLY IMMEDIATE;

            CREATE FUNCTION program_purge_allows_invoice(target_invoice_id bigint) RETURNS boolean
            LANGUAGE sql STABLE AS $$
                SELECT EXISTS (
                    SELECT 1 FROM invoices WHERE id = target_invoice_id
                    AND program_id::text = current_setting('hiru.purge_program_id', true)
                );
            $$;
            SQL);

        foreach (['invoice_attributions', 'commissions'] as $table) {
            DB::unprepared("
                DROP TRIGGER {$table}_immutable ON {$table};
                CREATE TRIGGER {$table}_immutable BEFORE UPDATE ON {$table}
                    FOR EACH ROW EXECUTE FUNCTION protect_affiliate_records();
                CREATE TRIGGER {$table}_protect_delete BEFORE DELETE ON {$table}
                    FOR EACH ROW WHEN (NOT program_purge_allows_invoice(OLD.invoice_id))
                    EXECUTE FUNCTION protect_affiliate_records();
            ");
        }
    }

    public function down(): void
    {
        foreach (['invoice_attributions', 'commissions'] as $table) {
            DB::unprepared("
                DROP TRIGGER {$table}_protect_delete ON {$table};
                DROP TRIGGER {$table}_immutable ON {$table};
                CREATE TRIGGER {$table}_immutable BEFORE UPDATE OR DELETE ON {$table}
                    FOR EACH ROW EXECUTE FUNCTION protect_affiliate_records();
            ");
        }

        DB::unprepared(<<<'SQL'
            DROP FUNCTION program_purge_allows_invoice(bigint);
            ALTER TABLE invoices DROP CONSTRAINT invoices_renewal_grant_id_foreign,
                ADD CONSTRAINT invoices_renewal_grant_id_foreign FOREIGN KEY (renewal_grant_id)
                REFERENCES access_grants(id) ON DELETE RESTRICT;
            SQL);
    }
};
