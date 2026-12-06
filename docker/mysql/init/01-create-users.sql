-- ============================================================================
-- MySQL 8.0 Bootstrap Script (runs once on initial volume creation)
-- ============================================================================
-- 1. Main RW user (`copilot_app`) is created automatically by MYSQL_USER /
--    MYSQL_PASSWORD with ALL PRIVILEGES on `ai_data_copilot.*`.
--    We additionally grant access to Prisma's temporary shadow databases so
--    `prisma migrate dev` works cleanly in local development.
--
-- 2. Restricted AI user (`ai_readonly`) is created here with ZERO table
--    privileges (USAGE only). Table-level SELECT grants on business tables
--    (`datasets`, `sales_records`, `invoice_documents`) are applied via
--    `docker/mysql/grant-readonly.sql` (`npm run db:grant-readonly`) right
--    after Prisma creates the tables, because MySQL 8.0 validates table
--    existence on table-level GRANT statements.
-- ============================================================================

-- Allow Prisma Migrate to manage temporary shadow databases in dev
GRANT ALL PRIVILEGES ON `prisma_migrate_shadow_db_%`.* TO 'copilot_app'@'%';

-- Create the restricted read-only user for AI Text-to-SQL execution
CREATE USER IF NOT EXISTS 'ai_readonly'@'%'
  IDENTIFIED WITH mysql_native_password BY 'ai_readonly_password'
  WITH MAX_USER_CONNECTIONS 10;

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ai_readonly'@'%';

FLUSH PRIVILEGES;
