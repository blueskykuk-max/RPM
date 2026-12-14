import { Pool } from 'pg';
import { ApplicationStatus, JobPostStatus, UserRole, WageType } from '@rpm/shared';
import type { StoredVercelUser } from './server-auth';
import type { StoredVercelJob } from './vercel-jobs-store';
import { findVercelCategory, VERCEL_SAMPLE_JOBS } from './vercel-jobs-store';

let pool: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getConnectionString(): string | null {
  const url = (
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL ||
    ''
  ).trim();
  if (!url) return null;
  // On Vercel, ignore any accidental localhost URL
  if (process.env.VERCEL === '1' && /localhost|127\.0\.0\.1/.test(url)) {
    return null;
  }
  return url;
}

export function isCloudDbEnabled(): boolean {
  return Boolean(getConnectionString());
}

function getPool(): Pool {
  if (!pool) {
    const connectionString = getConnectionString();
    if (!connectionString) {
      throw new Error('Cloud PostgreSQL connection string is not configured');
    }
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 8000,
      ssl: /localhost|127\.0\.0\.1/.test(connectionString)
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function ensureCloudSchema(): Promise<void> {
  if (!isCloudDbEnabled()) return;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const p = getPool();
      await p.query(`
        CREATE TABLE IF NOT EXISTS rpm_cloud_users (
          id TEXT PRIMARY KEY,
          phone_number TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT,
          status TEXT NOT NULL DEFAULT 'ACTIVE',
          active_role TEXT NOT NULL DEFAULT 'WORKER',
          roles JSONB NOT NULL DEFAULT '["WORKER"]'::jsonb,
          is_verified BOOLEAN NOT NULL DEFAULT true,
          social_provider TEXT,
          social_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_rpm_cloud_users_social
          ON rpm_cloud_users (social_provider, social_id);

        CREATE TABLE IF NOT EXISTS rpm_cloud_jobs (
          id TEXT PRIMARY KEY,
          employer_id TEXT NOT NULL,
          employer_name TEXT NOT NULL,
          title TEXT NOT NULL,
          category_id TEXT NOT NULL,
          description TEXT NOT NULL,
          work_date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          break_minutes INTEGER NOT NULL DEFAULT 60,
          recruit_count INTEGER NOT NULL DEFAULT 1,
          wage_type TEXT NOT NULL,
          wage_amount INTEGER NOT NULL,
          pay_day_rule TEXT NOT NULL DEFAULT '당일 지급',
          pay_method TEXT NOT NULL DEFAULT '계좌이체',
          beginner_ok BOOLEAN NOT NULL DEFAULT true,
          is_same_day BOOLEAN NOT NULL DEFAULT false,
          meal_provided BOOLEAN NOT NULL DEFAULT false,
          transport_support BOOLEAN NOT NULL DEFAULT false,
          status TEXT NOT NULL DEFAULT 'OPEN',
          address TEXT NOT NULL,
          detail_address TEXT,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS rpm_cloud_applications (
          id TEXT PRIMARY KEY,
          job_post_id TEXT NOT NULL REFERENCES rpm_cloud_jobs(id) ON DELETE CASCADE,
          worker_id TEXT NOT NULL,
          worker_name TEXT NOT NULL,
          worker_phone TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'APPLIED',
          message TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_rpm_cloud_apps_job ON rpm_cloud_applications (job_post_id);
        CREATE INDEX IF NOT EXISTS idx_rpm_cloud_apps_worker ON rpm_cloud_applications (worker_id);
      `);

      // Seed demo jobs once if table is empty
      const countRes = await p.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM rpm_cloud_jobs');
      if (Number(countRes.rows[0]?.cnt ?? 0) === 0) {
        for (const s of VERCEL_SAMPLE_JOBS) {
          await p.query(
            `INSERT INTO rpm_cloud_jobs (
              id, employer_id, employer_name, title, category_id, description,
              work_date, start_time, end_time, break_minutes, recruit_count,
              wage_type, wage_amount, pay_day_rule, pay_method,
              beginner_ok, is_same_day, meal_provided, transport_support,
              status, address, detail_address, latitude, longitude
            ) VALUES (
              $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24
            ) ON CONFLICT (id) DO NOTHING`,
            [
              s.id,
              'demo-employer-001',
              '김사장 (데모)',
              s.title,
              s.category.id,
              s.description,
              s.workDate,
              s.startTime,
              s.endTime,
              s.breakMinutes,
              s.recruitCount,
              s.wageType,
              s.wageAmount,
              '당일 지급',
              '계좌이체',
              s.beginnerOk,
              s.isSameDay,
              s.mealProvided,
              false,
              'OPEN',
              s.location.address,
              null,
              s.location.latitude,
              s.location.longitude,
            ],
          );
        }
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

function mapUserRow(r: Record<string, unknown>): StoredVercelUser {
  return {
    id: String(r.id),
    phoneNumber: String(r.phone_number),
    name: String(r.name),
    passwordHash: r.password_hash ? String(r.password_hash) : null,
    status: 'ACTIVE',
    activeRole: String(r.active_role) as UserRole,
    roles: Array.isArray(r.roles) ? (r.roles as UserRole[]) : [UserRole.WORKER],
    isVerified: Boolean(r.is_verified),
    socialProvider: r.social_provider ? String(r.social_provider) : null,
    socialId: r.social_id ? String(r.social_id) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

function mapJobRow(r: Record<string, unknown>): StoredVercelJob {
  const category = findVercelCategory(String(r.category_id));
  return {
    id: String(r.id),
    employerId: String(r.employer_id),
    employerName: String(r.employer_name),
    title: String(r.title),
    categoryId: category.id,
    description: String(r.description),
    workDate: String(r.work_date),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    breakMinutes: Number(r.break_minutes),
    recruitCount: Number(r.recruit_count),
    wageType: String(r.wage_type) as WageType,
    wageAmount: Number(r.wage_amount),
    payDayRule: String(r.pay_day_rule),
    payMethod: String(r.pay_method),
    beginnerOk: Boolean(r.beginner_ok),
    isSameDay: Boolean(r.is_same_day),
    mealProvided: Boolean(r.meal_provided),
    transportSupport: Boolean(r.transport_support),
    status: String(r.status) as JobPostStatus,
    category,
    location: {
      address: String(r.address),
      detailAddress: r.detail_address ? String(r.detail_address) : null,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
    },
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

export async function dbFindUserByPhone(phoneNumber: string): Promise<StoredVercelUser | null> {
  await ensureCloudSchema();
  const res = await getPool().query('SELECT * FROM rpm_cloud_users WHERE phone_number = $1 LIMIT 1', [
    phoneNumber,
  ]);
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function dbFindUserBySocial(
  provider: string,
  socialId: string,
): Promise<StoredVercelUser | null> {
  await ensureCloudSchema();
  const res = await getPool().query(
    'SELECT * FROM rpm_cloud_users WHERE social_provider = $1 AND social_id = $2 LIMIT 1',
    [provider, socialId],
  );
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function dbFindUserById(id: string): Promise<StoredVercelUser | null> {
  await ensureCloudSchema();
  const res = await getPool().query('SELECT * FROM rpm_cloud_users WHERE id = $1 LIMIT 1', [id]);
  return res.rows[0] ? mapUserRow(res.rows[0]) : null;
}

export async function dbUpsertUser(user: StoredVercelUser): Promise<StoredVercelUser> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `INSERT INTO rpm_cloud_users (
      id, phone_number, name, password_hash, status, active_role, roles,
      is_verified, social_provider, social_id
    ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)
    ON CONFLICT (phone_number) DO UPDATE SET
      name = EXCLUDED.name,
      password_hash = COALESCE(EXCLUDED.password_hash, rpm_cloud_users.password_hash),
      active_role = EXCLUDED.active_role,
      roles = EXCLUDED.roles,
      social_provider = COALESCE(EXCLUDED.social_provider, rpm_cloud_users.social_provider),
      social_id = COALESCE(EXCLUDED.social_id, rpm_cloud_users.social_id)
    RETURNING *`,
    [
      user.id,
      user.phoneNumber,
      user.name,
      user.passwordHash,
      user.status,
      user.activeRole,
      JSON.stringify(user.roles),
      user.isVerified,
      user.socialProvider ?? null,
      user.socialId ?? null,
    ],
  );
  return mapUserRow(res.rows[0]);
}

export async function dbCreateJob(job: StoredVercelJob): Promise<StoredVercelJob> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `INSERT INTO rpm_cloud_jobs (
      id, employer_id, employer_name, title, category_id, description,
      work_date, start_time, end_time, break_minutes, recruit_count,
      wage_type, wage_amount, pay_day_rule, pay_method,
      beginner_ok, is_same_day, meal_provided, transport_support,
      status, address, detail_address, latitude, longitude
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
    RETURNING *`,
    [
      job.id,
      job.employerId,
      job.employerName,
      job.title,
      job.categoryId,
      job.description,
      job.workDate,
      job.startTime,
      job.endTime,
      job.breakMinutes,
      job.recruitCount,
      job.wageType,
      job.wageAmount,
      job.payDayRule,
      job.payMethod,
      job.beginnerOk,
      job.isSameDay,
      job.mealProvided,
      job.transportSupport,
      job.status,
      job.location.address,
      job.location.detailAddress ?? null,
      job.location.latitude,
      job.location.longitude,
    ],
  );
  return mapJobRow(res.rows[0]);
}

export async function dbUpdateJob(job: StoredVercelJob): Promise<StoredVercelJob> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `UPDATE rpm_cloud_jobs SET
      title = $2, category_id = $3, description = $4, work_date = $5,
      start_time = $6, end_time = $7, break_minutes = $8, recruit_count = $9,
      wage_type = $10, wage_amount = $11, pay_day_rule = $12, pay_method = $13,
      beginner_ok = $14, meal_provided = $15, status = $16,
      address = $17, detail_address = $18, latitude = $19, longitude = $20
     WHERE id = $1 RETURNING *`,
    [
      job.id,
      job.title,
      job.categoryId,
      job.description,
      job.workDate,
      job.startTime,
      job.endTime,
      job.breakMinutes,
      job.recruitCount,
      job.wageType,
      job.wageAmount,
      job.payDayRule,
      job.payMethod,
      job.beginnerOk,
      job.mealProvided,
      job.status,
      job.location.address,
      job.location.detailAddress ?? null,
      job.location.latitude,
      job.location.longitude,
    ],
  );
  return mapJobRow(res.rows[0]);
}

export async function dbGetJobById(jobId: string): Promise<StoredVercelJob | null> {
  await ensureCloudSchema();
  const res = await getPool().query('SELECT * FROM rpm_cloud_jobs WHERE id = $1 LIMIT 1', [jobId]);
  return res.rows[0] ? mapJobRow(res.rows[0]) : null;
}

export async function dbListOpenJobs(): Promise<StoredVercelJob[]> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_jobs WHERE status = 'OPEN' ORDER BY created_at DESC LIMIT 100`,
  );
  return res.rows.map(mapJobRow);
}

export async function dbListJobsByEmployer(employerId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT j.*,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status != 'CANCELED') AS app_count,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status = 'SELECTED') AS sel_count
     FROM rpm_cloud_jobs j
     WHERE j.employer_id = $1
     ORDER BY j.created_at DESC`,
    [employerId],
  );
  return res.rows.map((r) => ({
    ...mapJobRow(r),
    _count: {
      applications: Number(r.app_count ?? 0),
      selections: Number(r.sel_count ?? 0),
    },
  }));
}

export async function dbCreateApplication(params: {
  id: string;
  jobPostId: string;
  workerId: string;
  workerName: string;
  workerPhone: string;
  message: string | null;
}) {
  await ensureCloudSchema();
  const dup = await getPool().query(
    `SELECT id FROM rpm_cloud_applications
     WHERE job_post_id = $1 AND worker_id = $2 AND status != 'CANCELED' LIMIT 1`,
    [params.jobPostId, params.workerId],
  );
  if (dup.rows.length > 0) {
    return null;
  }
  const res = await getPool().query(
    `INSERT INTO rpm_cloud_applications (id, job_post_id, worker_id, worker_name, worker_phone, status, message)
     VALUES ($1,$2,$3,$4,$5,'APPLIED',$6) RETURNING *`,
    [
      params.id,
      params.jobPostId,
      params.workerId,
      params.workerName,
      params.workerPhone,
      params.message,
    ],
  );
  return res.rows[0];
}

export async function dbListApplicationsByWorker(workerId: string, statusFilter?: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT a.*, j.title, j.work_date, j.start_time, j.end_time, j.wage_type, j.wage_amount, j.category_id, j.address
     FROM rpm_cloud_applications a
     INNER JOIN rpm_cloud_jobs j ON j.id = a.job_post_id
     WHERE a.worker_id = $1 AND ($2::text IS NULL OR a.status = $2)
     ORDER BY a.created_at DESC`,
    [workerId, statusFilter || null],
  );
  return res.rows.map((r) => {
    const cat = findVercelCategory(String(r.category_id));
    return {
      id: String(r.id),
      status: String(r.status) as ApplicationStatus,
      message: r.message ? String(r.message) : null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      jobPost: {
        id: String(r.job_post_id),
        title: String(r.title),
        workDate: String(r.work_date),
        startTime: String(r.start_time),
        endTime: String(r.end_time),
        wageType: String(r.wage_type) as WageType,
        wageAmount: Number(r.wage_amount),
        category: { name: cat.name },
        location: { address: String(r.address) },
      },
    };
  });
}

export async function dbListApplicationsByJob(jobId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_applications WHERE job_post_id = $1 ORDER BY created_at DESC`,
    [jobId],
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    status: String(r.status) as ApplicationStatus,
    message: r.message ? String(r.message) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    worker: {
      id: String(r.worker_id),
      name: String(r.worker_name),
      phoneNumber: String(r.worker_phone),
      isVerified: true,
      workerProfile: null,
    },
  }));
}

export async function dbUpdateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `UPDATE rpm_cloud_applications SET status = $2 WHERE id = $1 RETURNING *`,
    [applicationId, status],
  );
  return res.rows[0] ?? null;
}
