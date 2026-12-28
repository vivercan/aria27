#!/usr/bin/env node
// Retire only the exact qa50_* accounts and nonlegacy QA companies in a private run file.
// Existing synthetic records and original files are retained; no DELETE is used.
import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const [credentialsPath, connectionPath, reportPath] = process.argv.slice(2);
assert(credentialsPath && connectionPath && reportPath, 'Usage: retire-qa.mjs credentials.json connection.json report.json');
const config = JSON.parse(await readFile(credentialsPath, 'utf8'));
const connection = JSON.parse(await readFile(connectionPath, 'utf8'));
const users = Object.values(config.users);
const ids = users.map(u => u.id), workspaceIds = [...new Set(users.map(u => u.workspace_id))];
assert.equal(ids.length, 4); assert.equal(new Set(ids).size, 4); assert.equal(workspaceIds.length, 2);
assert(users.every(u => /^qa50_[a-z0-9_]+$/.test(u.username)), 'Only this task\'s synthetic accounts can be retired');
assert(workspaceIds.every(id => config.workspaces.includes(id)), 'Workspace mismatch');
const db = createClient(connection.url, connection.key, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = await db.from('aurora_accounts').select('id,username,workspace_id').in('id', ids);
const companies = await db.from('aurora_workspaces').select('id,name,legacy').in('id', workspaceIds);
assert(!accounts.error && !companies.error, 'QA preflight failed');
assert.equal(accounts.data.length, 4); assert.equal(companies.data.length, 2);
assert(accounts.data.every(row => users.some(u => u.id === row.id && u.username === row.username && u.workspace_id === row.workspace_id)), 'Account identity changed');
assert(companies.data.every(row => !row.legacy && /^QA AURORA 50(?: |$)/.test(row.name)), 'Refusing a non-QA company');
// Block sign-in first. Even if a later cleanup step fails, no QA password remains usable.
const retired = await db.from('aurora_accounts').update({ active: false, password_hash: null, updated_at: new Date().toISOString() }).in('id', ids);
assert(!retired.error, 'Account retirement failed');
const sessions = await db.from('aurora_sessions').update({ revoked_at: new Date().toISOString() }).in('account_id', ids).is('revoked_at', null);
assert(!sessions.error, 'Session revocation failed');
const invites = await db.from('aurora_account_invites').update({ used_at: new Date().toISOString() }).in('account_id', ids).is('used_at', null);
assert(!invites.error, 'Invite retirement failed');
const retiredCompanies = await db.from('aurora_workspaces').update({ active: false }).in('id', workspaceIds);
assert(!retiredCompanies.error, 'Company retirement failed');
const checks = await Promise.all([
  db.from('aurora_accounts').select('id', { count: 'exact', head: true }).in('id', ids).or('active.eq.true,password_hash.not.is.null'),
  db.from('aurora_workspaces').select('id', { count: 'exact', head: true }).in('id', workspaceIds).eq('active', true),
  db.from('aurora_sessions').select('account_id', { count: 'exact', head: true }).in('account_id', ids).is('revoked_at', null),
  db.from('aurora_account_invites').select('account_id', { count: 'exact', head: true }).in('account_id', ids).is('used_at', null),
]);
assert(checks.every(r => !r.error && r.count === 0), 'Retirement verification failed');
const report = { run_id: config.run_id, retired_at: new Date().toISOString(), accounts: ids.length, workspaces: workspaceIds.length, active_accounts: 0, usable_passwords: 0, unrevoked_sessions: 0, unused_invites: 0, records_deleted: false, originals_deleted: false, result: 'passed' };
await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify(report));
