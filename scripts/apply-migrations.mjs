import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set in .env.local or environment.');
  process.exit(1);
}

const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');

async function run() {
  const client = new pg.Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    await client.query(`
      create schema if not exists private;
      create table if not exists private.schema_migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      );
    `);

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const existing = await client.query(
        'select 1 from private.schema_migrations where filename = $1',
        [file],
      );

      if (existing.rowCount && existing.rowCount > 0) {
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`Applying migration: ${file}...`);

      await client.query('begin');
      try {
        await client.query(sql);
        await client.query(
          'insert into private.schema_migrations (filename) values ($1)',
          [file],
        );
        await client.query('commit');
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await client.query('rollback');
        throw err;
      }
    }

    console.log('All migrations are up to date.');
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
