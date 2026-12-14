import * as fs from 'node:fs';
import * as path from 'node:path';
import { SEED_CATEGORIES, SEED_SYSTEM_SETTINGS } from '../../prisma/seed';

describe('TASK-002 Database Schema, PostGIS Migration & Seed Verification', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../../prisma/migrations/20261214000000_init/migration.sql',
  );
  const sql = fs.readFileSync(migrationPath, 'utf-8');

  it('enables PostGIS extension and creates GIST spatial indexes', () => {
    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS postgis;');
    expect(sql).toContain('idx_job_locations_gist');
    expect(sql).toContain('USING GIST ("location")');
    expect(sql).toContain('idx_worker_locations_gist');
  });

  it('creates all required domain tables including future payment extensions', () => {
    const requiredTables = [
      'users',
      'user_roles',
      'user_verifications',
      'user_consents',
      'user_sessions',
      'worker_profiles',
      'worker_categories',
      'worker_availability',
      'worker_locations',
      'worker_certifications',
      'employer_profiles',
      'job_categories',
      'job_posts',
      'job_locations',
      'job_images',
      'job_requirements',
      'job_applications',
      'worker_selections',
      'contracts',
      'contract_versions',
      'contract_signatures',
      'contract_documents',
      'contract_events',
      'work_records',
      'work_confirmations',
      'work_schedules',
      'payment_records',
      'payment_confirmations',
      'payment_disputes',
      'reviews',
      'review_items',
      'violation_reports',
      'report_evidences',
      'dispute_cases',
      'chat_rooms',
      'chat_participants',
      'chat_messages',
      'notifications',
      'notification_settings',
      'favorites',
      'user_blocks',
      'admin_users',
      'admin_logs',
      'system_settings',
      'audit_logs',
      'payment_orders',
      'payment_transactions',
      'payment_refunds',
      'settlement_records',
      'platform_fees',
    ];

    for (const table of requiredTables) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it('defines 6 job categories, 2026 minimum wage, and 2 standard contract templates in seed', () => {
    expect(SEED_CATEGORIES).toHaveLength(6);
    const keys = SEED_SYSTEM_SETTINGS.map((s) => s.key);
    expect(keys).toContain('minimum_wage_2026');
    expect(keys).toContain('contract_template_daily_labor');
    expect(keys).toContain('contract_template_service_outsourcing');
  });
});
