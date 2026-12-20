import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function walkFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Task 22 — Automated Security, RLS & Financial Integrity Audit', () => {
  const migrationsDir = path.join(process.cwd(), 'supabase/migrations');
  const srcDir = path.join(process.cwd(), 'src');

  it('enables Row-Level Security on every public table across all migrations', () => {
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const allSql = migrationFiles
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
      .join('\n');

    const createdTables = new Set<string>();
    const createRegex = /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z0-9_]+)/gi;
    let match: RegExpExecArray | null;
    while ((match = createRegex.exec(allSql)) !== null) {
      createdTables.add(match[1].toLowerCase());
    }

    expect(createdTables.size).toBeGreaterThanOrEqual(40);

    const missingRls: string[] = [];
    for (const table of createdTables) {
      const rlsRegex = new RegExp(
        `alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`,
        'i',
      );
      if (!rlsRegex.test(allSql)) {
        missingRls.push(table);
      }
    }
    expect(missingRls).toEqual([]);
  });

  it('uses NUMERIC/DECIMAL for monetary columns and avoids float/double precision in migrations', () => {
    const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      expect(sql.toLowerCase()).not.toMatch(/\bdouble\s+precision\b/);
      expect(sql.toLowerCase()).not.toMatch(/\bfloat4\b|\bfloat8\b/);
    }
  });

  it('never leaks server secrets or private signing keys into client components', () => {
    const srcFiles = walkFiles(srcDir, ['.ts', '.tsx']);
    const forbiddenClientTokens = [
      'SUPABASE_SERVICE_ROLE_KEY',
      'DATABASE_URL',
      'LICENSE_SIGNING_PRIVATE_KEY',
      'NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY',
      'NEXT_PUBLIC_LICENSE_SIGNING_PRIVATE_KEY',
    ];

    const violations: string[] = [];
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const isClient =
        content.trimStart().startsWith("'use client'") ||
        content.trimStart().startsWith('"use client"');

      for (const token of forbiddenClientTokens) {
        if (token.startsWith('NEXT_PUBLIC_') && content.includes(token)) {
          violations.push(`${path.relative(process.cwd(), file)} contains ${token}`);
        }
        if (isClient && content.includes(token)) {
          violations.push(`Client file ${path.relative(process.cwd(), file)} references ${token}`);
        }
      }

      if (content.includes('dangerouslySetInnerHTML')) {
        violations.push(`XSS sink dangerouslySetInnerHTML in ${path.relative(process.cwd(), file)}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('does not use legacy auth.role() in RLS policies', () => {
    const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
    const allSql = migrationFiles
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
      .join('\n');
    expect(allSql).not.toMatch(/auth\.role\s*\(\s*\)/i);
  });
});
