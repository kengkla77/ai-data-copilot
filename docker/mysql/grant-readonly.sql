-- ============================================================================
-- Idempotent Least-Privilege Grants for `ai_readonly`
-- Run after `prisma migrate dev` / `prisma migrate deploy`:
--   npm run db:grant-readonly
-- ============================================================================
-- `ai_readonly` receives SELECT ONLY on business analytics tables.
-- It has ZERO access to: `users`, `chat_sessions`, `chat_messages`,
-- `ai_usage_logs`, and `_prisma_migrations`.
-- ============================================================================

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ai_readonly'@'%';

GRANT SELECT ON `ai_data_copilot`.`datasets` TO 'ai_readonly'@'%';
GRANT SELECT ON `ai_data_copilot`.`sales_records` TO 'ai_readonly'@'%';
GRANT SELECT ON `ai_data_copilot`.`invoice_documents` TO 'ai_readonly'@'%';

FLUSH PRIVILEGES;
