import "dotenv/config";
import mysql from "mysql2/promise";
import { ALLOWED_AI_TABLES } from "../src/lib/ai/sql-guard";

/**
 * Applies idempotent least-privilege SELECT grants to `ai_readonly`
 * strictly on the business analytics tables after Prisma migrations run.
 */
async function main() {
  const host = "127.0.0.1";
  const port = Number.parseInt(process.env.MYSQL_HOST_PORT ?? "3307", 10);
  const rootPassword = process.env.MYSQL_ROOT_PASSWORD ?? "root_dev_password";
  const database = process.env.MYSQL_DATABASE ?? "ai_data_copilot";
  const readonlyUser = process.env.MYSQL_READONLY_USER ?? "ai_readonly";
  const readonlyPassword =
    process.env.MYSQL_READONLY_PASSWORD ?? "ai_readonly_password";

  const connection = await mysql.createConnection({
    host,
    port,
    user: "root",
    password: rootPassword,
    multipleStatements: false,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // Ensure user exists and credentials stay synced with .env
    await connection.query(
      `CREATE USER IF NOT EXISTS '${readonlyUser}'@'%' IDENTIFIED WITH mysql_native_password BY ? WITH MAX_USER_CONNECTIONS 10`,
      [readonlyPassword]
    );
    await connection.query(
      `ALTER USER '${readonlyUser}'@'%' IDENTIFIED WITH mysql_native_password BY ? WITH MAX_USER_CONNECTIONS 10`,
      [readonlyPassword]
    );

    // Revoke any prior privileges before applying exact table allowlist
    await connection.query(
      `REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${readonlyUser}'@'%'`
    );

    for (const table of ALLOWED_AI_TABLES) {
      await connection.query(
        `GRANT SELECT ON \`${database}\`.\`${table}\` TO '${readonlyUser}'@'%'`
      );
    }

    await connection.query("FLUSH PRIVILEGES");

    const [grants] = await connection.query(
      `SHOW GRANTS FOR '${readonlyUser}'@'%'`
    );

    console.log(
      `Successfully granted SELECT-only access to '${readonlyUser}' on [${ALLOWED_AI_TABLES.join(", ")}]:`
    );
    console.log(grants);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Failed to grant ai_readonly privileges:", error);
  process.exitCode = 1;
});
