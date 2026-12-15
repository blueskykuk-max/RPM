import { createHash, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { ApplicationStatus, ContractStatus, JobPostStatus, UserRole, WageType } from '@rpm/shared';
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

        CREATE TABLE IF NOT EXISTS rpm_cloud_notifications (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          body TEXT NOT NULL,
          reference_id TEXT,
          is_read BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_rpm_cloud_noti_user ON rpm_cloud_notifications (user_id);

        CREATE TABLE IF NOT EXISTS rpm_cloud_chat_rooms (
          id TEXT PRIMARY KEY,
          job_post_id TEXT,
          job_title TEXT,
          employer_id TEXT NOT NULL,
          employer_name TEXT NOT NULL,
          worker_id TEXT NOT NULL,
          worker_name TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS rpm_cloud_chat_messages (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL REFERENCES rpm_cloud_chat_rooms(id) ON DELETE CASCADE,
          sender_id TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          message_type TEXT NOT NULL DEFAULT 'TEXT',
          content TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_rpm_cloud_msg_room ON rpm_cloud_chat_messages (room_id);

        CREATE TABLE IF NOT EXISTS rpm_cloud_contracts (
          id TEXT PRIMARY KEY,
          contract_number TEXT NOT NULL,
          job_post_id TEXT NOT NULL,
          employer_id TEXT NOT NULL,
          employer_name TEXT NOT NULL,
          employer_phone TEXT NOT NULL,
          worker_id TEXT NOT NULL,
          worker_name TEXT NOT NULL,
          worker_phone TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING_SIGNATURES',
          current_version INTEGER NOT NULL DEFAULT 1,
          content_json JSONB NOT NULL,
          content_hash TEXT NOT NULL,
          signatures JSONB NOT NULL DEFAULT '[]'::jsonb,
          signed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS rpm_cloud_work_records (
          id TEXT PRIMARY KEY,
          contract_id TEXT NOT NULL,
          job_post_id TEXT NOT NULL,
          job_title TEXT NOT NULL,
          work_date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          employer_id TEXT NOT NULL,
          employer_name TEXT NOT NULL,
          worker_id TEXT NOT NULL,
          worker_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'SCHEDULED',
          employer_confirmed BOOLEAN NOT NULL DEFAULT false,
          worker_confirmed BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS rpm_cloud_payments (
          id TEXT PRIMARY KEY,
          work_record_id TEXT NOT NULL,
          contract_id TEXT NOT NULL,
          job_title TEXT NOT NULL,
          work_date TEXT NOT NULL,
          payer_id TEXT NOT NULL,
          payer_name TEXT NOT NULL,
          payee_id TEXT NOT NULL,
          payee_name TEXT NOT NULL,
          payee_phone TEXT NOT NULL,
          amount INTEGER NOT NULL,
          pay_method TEXT NOT NULL DEFAULT '계좌이체',
          status TEXT NOT NULL DEFAULT 'UNPAID',
          memo TEXT,
          paid_at TIMESTAMPTZ,
          confirmed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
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

      await p.query(`
        CREATE TABLE IF NOT EXISTS rpm_cloud_worker_profiles (
          user_id TEXT PRIMARY KEY,
          profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS rpm_cloud_employer_profiles (
          user_id TEXT PRIMARY KEY,
          profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS rpm_cloud_notification_settings (
          user_id TEXT PRIMARY KEY,
          settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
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

export async function dbGetJobById(jobId: string): Promise<
  (StoredVercelJob & { _count: { applications: number; selections: number } }) | null
> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT j.*,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status != 'CANCELED') AS app_count,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) AS sel_count
     FROM rpm_cloud_jobs j WHERE j.id = $1 LIMIT 1`,
    [jobId],
  );
  if (!res.rows[0]) return null;
  const r = res.rows[0];
  const selections = Number(r.sel_count ?? 0);
  const recruitCount = Number(r.recruit_count ?? 1);
  if (String(r.status) === JobPostStatus.OPEN && selections >= recruitCount) {
    await getPool().query(`UPDATE rpm_cloud_jobs SET status = $2 WHERE id = $1`, [
      jobId,
      JobPostStatus.CLOSED,
    ]);
    r.status = JobPostStatus.CLOSED;
  }
  return {
    ...mapJobRow(r),
    _count: {
      applications: Number(r.app_count ?? 0),
      selections,
    },
  };
}

export async function dbListOpenJobs(): Promise<StoredVercelJob[]> {
  await ensureCloudSchema();
  // Auto-close any OPEN job whose selected/contracted workers already reached recruit_count
  await getPool().query(
    `UPDATE rpm_cloud_jobs j
     SET status = 'CLOSED'
     WHERE j.status = 'OPEN'
       AND (SELECT COUNT(*) FROM rpm_cloud_applications a
            WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) >= j.recruit_count`,
  );
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_jobs WHERE status = 'OPEN' ORDER BY created_at DESC LIMIT 100`,
  );
  return res.rows.map(mapJobRow);
}

export async function dbListAllJobs(filters?: {
  status?: string;
  categoryId?: string;
  wageType?: string;
  q?: string;
  beginnerOk?: boolean;
  mealProvided?: boolean;
  isSameDay?: boolean;
  sort?: string;
}) {
  await ensureCloudSchema();
  await getPool().query(
    `UPDATE rpm_cloud_jobs j
     SET status = 'CLOSED'
     WHERE j.status = 'OPEN'
       AND (SELECT COUNT(*) FROM rpm_cloud_applications a
            WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) >= j.recruit_count`,
  );
  const res = await getPool().query(
    `SELECT j.*,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status != 'CANCELED') AS app_count,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) AS sel_count
     FROM rpm_cloud_jobs j
     ORDER BY j.created_at DESC
     LIMIT 200`,
  );

  let items = res.rows.map((r) => ({
    ...mapJobRow(r),
    _count: {
      applications: Number(r.app_count ?? 0),
      selections: Number(r.sel_count ?? 0),
    },
  }));

  if (filters?.status && filters.status !== 'ALL') {
    items = items.filter((j) => j.status === filters.status);
  }
  if (filters?.categoryId) {
    items = items.filter(
      (j) => j.category.id === filters.categoryId || j.category.parentId === filters.categoryId,
    );
  }
  if (filters?.wageType) {
    items = items.filter((j) => j.wageType === filters.wageType);
  }
  if (filters?.beginnerOk) {
    items = items.filter((j) => j.beginnerOk);
  }
  if (filters?.mealProvided) {
    items = items.filter((j) => j.mealProvided);
  }
  if (filters?.isSameDay) {
    items = items.filter((j) => j.isSameDay);
  }
  if (filters?.q) {
    const kw = filters.q.trim().toLowerCase();
    if (kw) {
      items = items.filter(
        (j) =>
          j.title.toLowerCase().includes(kw) ||
          j.location.address.toLowerCase().includes(kw) ||
          j.category.name.toLowerCase().includes(kw) ||
          j.description.toLowerCase().includes(kw),
      );
    }
  }

  if (filters?.sort === 'wage_desc') {
    items.sort((a, b) => b.wageAmount - a.wageAmount);
  } else if (filters?.sort === 'work_date') {
    items.sort((a, b) => a.workDate.localeCompare(b.workDate));
  }

  return items;
}

export async function dbListJobsByEmployer(employerId: string) {
  await ensureCloudSchema();
  await getPool().query(
    `UPDATE rpm_cloud_jobs j
     SET status = 'CLOSED'
     WHERE j.employer_id = $1 AND j.status = 'OPEN'
       AND (SELECT COUNT(*) FROM rpm_cloud_applications a
            WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) >= j.recruit_count`,
    [employerId],
  );
  const res = await getPool().query(
    `SELECT j.*,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status != 'CANCELED') AS app_count,
      (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) AS sel_count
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
    `SELECT a.*, j.title, j.work_date, j.start_time, j.end_time, j.wage_type, j.wage_amount,
            j.category_id, j.address, j.employer_id, j.employer_name,
            c.id AS contract_id, c.status AS contract_status,
            c.contract_number AS contract_number, c.current_version AS contract_version
     FROM rpm_cloud_applications a
     INNER JOIN rpm_cloud_jobs j ON j.id = a.job_post_id
     LEFT JOIN LATERAL (
       SELECT id, status, contract_number, current_version
       FROM rpm_cloud_contracts
       WHERE job_post_id = a.job_post_id AND worker_id = a.worker_id
       ORDER BY created_at DESC
       LIMIT 1
     ) c ON TRUE
     WHERE a.worker_id = $1
     ORDER BY a.created_at DESC`,
    [workerId],
  );
  const mapped = res.rows.map((r) => {
    const cat = findVercelCategory(String(r.category_id));
    const appStatus = String(r.status) as ApplicationStatus;
    const contractStatus = r.contract_status ? (String(r.contract_status) as ContractStatus) : null;

    let displayStatus: string = appStatus;
    if (appStatus !== ApplicationStatus.CANCELED && appStatus !== ApplicationStatus.REJECTED) {
      if (contractStatus === ContractStatus.SIGNED || appStatus === ApplicationStatus.CONTRACTED) {
        displayStatus = 'CONTRACT_SIGNED';
      } else if (
        contractStatus === ContractStatus.SENT ||
        contractStatus === ContractStatus.DRAFT ||
        contractStatus === ContractStatus.AMENDED ||
        contractStatus === ContractStatus.REJECTED
      ) {
        displayStatus = 'CONTRACT_REQUESTED';
      }
    }

    return {
      id: String(r.id),
      status: appStatus,
      displayStatus,
      message: r.message ? String(r.message) : null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      contract: r.contract_id
        ? {
            id: String(r.contract_id),
            status: contractStatus!,
            contractNumber: String(r.contract_number ?? ''),
            currentVersion: Number(r.contract_version ?? 1),
          }
        : null,
      jobPost: {
        id: String(r.job_post_id),
        employerId: String(r.employer_id),
        employerName: String(r.employer_name),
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

  if (!statusFilter) return mapped;
  return mapped.filter((item) => {
    if (statusFilter === 'CONTRACT_REQUESTED' || statusFilter === 'CONTRACT_SIGNED') {
      return item.displayStatus === statusFilter;
    }
    if (statusFilter === ApplicationStatus.SELECTED) {
      return item.displayStatus === ApplicationStatus.SELECTED;
    }
    return item.status === statusFilter;
  });
}

export async function dbListApplicationsByJob(jobId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT a.*, c.id AS contract_id, c.status AS contract_status
     FROM rpm_cloud_applications a
     LEFT JOIN LATERAL (
       SELECT id, status
       FROM rpm_cloud_contracts
       WHERE job_post_id = a.job_post_id AND worker_id = a.worker_id
       ORDER BY created_at DESC
       LIMIT 1
     ) c ON TRUE
     WHERE a.job_post_id = $1
     ORDER BY a.created_at DESC`,
    [jobId],
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    status: String(r.status) as ApplicationStatus,
    message: r.message ? String(r.message) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    contract: r.contract_id
      ? {
          id: String(r.contract_id),
          status: String(r.contract_status) as ContractStatus,
        }
      : null,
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
  const row = res.rows[0] ?? null;
  let jobAutoClosed = false;
  if (row && status === ApplicationStatus.SELECTED) {
    const jobId = String(row.job_post_id);
    const jobRes = await getPool().query(
      `SELECT id, title, employer_id, recruit_count, status,
        (SELECT COUNT(*) FROM rpm_cloud_applications a WHERE a.job_post_id = j.id AND a.status IN ('SELECTED', 'CONTRACTED')) AS sel_count
       FROM rpm_cloud_jobs j WHERE j.id = $1 LIMIT 1`,
      [jobId],
    );
    const jobRow = jobRes.rows[0];
    if (jobRow) {
      const selCount = Number(jobRow.sel_count ?? 0);
      const recruitCount = Number(jobRow.recruit_count ?? 1);
      if (String(jobRow.status) === JobPostStatus.OPEN && selCount >= recruitCount) {
        await getPool().query(`UPDATE rpm_cloud_jobs SET status = $2 WHERE id = $1`, [
          jobId,
          JobPostStatus.CLOSED,
        ]);
        jobAutoClosed = true;
      }
      await dbCreateNotification({
        userId: String(row.worker_id),
        type: 'APPLICATION_SELECTED',
        title: '축하합니다! 작업자로 선정되었습니다',
        body: `"${String(jobRow.title ?? '구인 공고')}"의 작업자로 최종 선정되었습니다. 1:1 채팅과 전자근로계약서를 확인해 주세요.`,
        referenceId: jobId,
      });
    }
  }
  return row ? { ...row, jobAutoClosed } : null;
}

/* ==================== Notifications ==================== */

export async function dbCreateNotification(params: {
  userId: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string | null;
}) {
  await ensureCloudSchema();
  const id = randomUUID();
  const res = await getPool().query(
    `INSERT INTO rpm_cloud_notifications (id, user_id, type, title, body, reference_id)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [id, params.userId, params.type, params.title, params.body, params.referenceId ?? null],
  );
  return res.rows[0];
}

export async function dbListNotifications(userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId],
  );
  const items = res.rows.map((r) => ({
    id: String(r.id),
    type: String(r.type),
    title: String(r.title),
    body: String(r.body),
    referenceId: r.reference_id ? String(r.reference_id) : null,
    isRead: Boolean(r.is_read),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
  return {
    items,
    unreadCount: items.filter((i) => !i.isRead).length,
  };
}

export async function dbMarkNotificationsRead(userId: string, notificationId?: string) {
  await ensureCloudSchema();
  if (notificationId) {
    await getPool().query(
      `UPDATE rpm_cloud_notifications SET is_read = true WHERE user_id = $1 AND id = $2`,
      [userId, notificationId],
    );
  } else {
    await getPool().query(
      `UPDATE rpm_cloud_notifications SET is_read = true WHERE user_id = $1`,
      [userId],
    );
  }
}

/* ==================== 1:1 Chat ==================== */

export async function dbCreateOrGetChatRoom(params: {
  jobPostId?: string | null;
  jobTitle?: string | null;
  employerId: string;
  employerName: string;
  workerId: string;
  workerName: string;
}) {
  await ensureCloudSchema();
  const existing = await getPool().query(
    `SELECT * FROM rpm_cloud_chat_rooms
     WHERE employer_id = $1 AND worker_id = $2
       AND (job_post_id = $3 OR ($3::text IS NULL AND job_post_id IS NULL))
     LIMIT 1`,
    [params.employerId, params.workerId, params.jobPostId ?? null],
  );
  const row =
    existing.rows[0] ??
    (
      await getPool().query(
        `INSERT INTO rpm_cloud_chat_rooms (id, job_post_id, job_title, employer_id, employer_name, worker_id, worker_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [
          randomUUID(),
          params.jobPostId ?? null,
          params.jobTitle ?? null,
          params.employerId,
          params.employerName,
          params.workerId,
          params.workerName,
        ],
      )
    ).rows[0];

  return {
    id: String(row.id),
    jobPost: row.job_post_id ? { id: String(row.job_post_id), title: String(row.job_title ?? '') } : null,
    participants: [
      { userId: String(row.employer_id), user: { id: String(row.employer_id), name: String(row.employer_name) } },
      { userId: String(row.worker_id), user: { id: String(row.worker_id), name: String(row.worker_name) } },
    ],
    lastMessage: null,
    unreadCount: 0,
  };
}

export async function dbListChatRoomsForUser(userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT r.*,
      (SELECT m.content FROM rpm_cloud_chat_messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) AS last_content,
      (SELECT m.created_at FROM rpm_cloud_chat_messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) AS last_at
     FROM rpm_cloud_chat_rooms r
     WHERE r.employer_id = $1 OR r.worker_id = $1
     ORDER BY COALESCE((SELECT m.created_at FROM rpm_cloud_chat_messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1), r.created_at) DESC`,
    [userId],
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    jobPost: r.job_post_id ? { id: String(r.job_post_id), title: String(r.job_title ?? '') } : null,
    participants: [
      { userId: String(r.employer_id), user: { id: String(r.employer_id), name: String(r.employer_name) } },
      { userId: String(r.worker_id), user: { id: String(r.worker_id), name: String(r.worker_name) } },
    ],
    lastMessage: r.last_content
      ? {
          content: String(r.last_content),
          createdAt: r.last_at instanceof Date ? r.last_at.toISOString() : String(r.last_at),
        }
      : null,
    unreadCount: 0,
  }));
}

export async function dbListChatMessages(roomId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_chat_messages WHERE room_id = $1 ORDER BY created_at ASC LIMIT 200`,
    [roomId],
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    senderId: String(r.sender_id),
    messageType: String(r.message_type),
    content: String(r.content),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    sender: { id: String(r.sender_id), name: String(r.sender_name) },
  }));
}

export async function dbCreateChatMessage(params: {
  roomId: string;
  senderId: string;
  senderName: string;
  content: string;
}) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `INSERT INTO rpm_cloud_chat_messages (id, room_id, sender_id, sender_name, message_type, content)
     VALUES ($1,$2,$3,$4,'TEXT',$5) RETURNING *`,
    [randomUUID(), params.roomId, params.senderId, params.senderName, params.content],
  );
  const r = res.rows[0];
  return {
    id: String(r.id),
    senderId: String(r.sender_id),
    messageType: String(r.message_type),
    content: String(r.content),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    sender: { id: String(r.sender_id), name: String(r.sender_name) },
  };
}

/* ==================== Contracts, Work Records, Payments ==================== */

function mapContractRow(r: Record<string, unknown>) {
  const sigs = Array.isArray(r.signatures) ? r.signatures : [];
  const createdAt = r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at);
  const cj = (r.content_json as Record<string, unknown>) ?? {};
  return {
    id: String(r.id),
    contractNumber: String(r.contract_number),
    contractType: String(cj.contractType ?? 'FIXED_TERM'),
    status: String(r.status) as ContractStatus,
    currentVersion: Number(r.current_version ?? 1),
    signedAt: r.signed_at ? (r.signed_at instanceof Date ? r.signed_at.toISOString() : String(r.signed_at)) : null,
    employerId: String(r.employer_id),
    workerId: String(r.worker_id),
    employer: {
      id: String(r.employer_id),
      name: String(r.employer_name),
      phoneNumber: String(r.employer_phone),
    },
    worker: {
      id: String(r.worker_id),
      name: String(r.worker_name),
      phoneNumber: String(r.worker_phone),
    },
    versions: [
      {
        id: `${r.id}-v${r.current_version ?? 1}`,
        version: Number(r.current_version ?? 1),
        contentJson: cj,
        contentHash: String(r.content_hash),
        amendReason: cj.rejectReason ? `거절 사유: ${String(cj.rejectReason)}` : null,
        createdAt,
      },
    ],
    signatures: sigs,
    documents: [],
    createdAt,
  };
}

export async function dbCreateOrGetContract(params: {
  jobPostId: string;
  employerId: string;
  employerName: string;
  employerPhone: string;
  workerId: string;
  workerName: string;
  workerPhone: string;
  contractType?: string;
  contentJson?: Record<string, unknown>;
  employerSigned?: boolean;
}) {
  await ensureCloudSchema();
  const job = await dbGetJobById(params.jobPostId);
  const contentJson: Record<string, unknown> = params.contentJson ?? {
    contractType: params.contractType ?? 'FIXED_TERM',
    contractTitle: '표준근로계약서 (기간의 정함이 있는 경우)',
    jobTitle: job?.title ?? '일용직 근로계약',
    startDate: job?.workDate ?? new Date().toISOString().slice(0, 10),
    endDate: job?.workDate ?? new Date().toISOString().slice(0, 10),
    workDate: job?.workDate ?? new Date().toISOString().slice(0, 10),
    startTime: job?.startTime ?? '09:00',
    endTime: job?.endTime ?? '18:00',
    breakMinutes: job?.breakMinutes ?? 60,
    breakTimeText: `${job?.breakMinutes ?? 60}분`,
    workLocation: job?.location.address ?? '',
    jobDescription: job?.description ?? job?.title ?? '',
    wageType: job?.wageType ?? 'DAILY',
    wageAmount: job?.wageAmount ?? 150000,
    payDayRule: job?.payDayRule ?? '당일 지급',
    payMethod: job?.payMethod ?? '근로자 명의 예금통장에 입금',
    employerName: params.employerName,
    workerName: params.workerName,
  };
  const contentHash = createHash('sha256').update(JSON.stringify(contentJson)).digest('hex');

  const initialSignatures = params.employerSigned
    ? [
        {
          id: randomUUID(),
          version: 1,
          signerRole: 'EMPLOYER',
          contentHash,
          signedAt: new Date().toISOString(),
        },
      ]
    : [];

  // 기존 계약서가 있고 새로 작성(contentJson 전달)한 경우 기존 계약서를 새 버전으로 갱신
  const existing = await getPool().query(
    `SELECT * FROM rpm_cloud_contracts WHERE job_post_id = $1 AND worker_id = $2 LIMIT 1`,
    [params.jobPostId, params.workerId],
  );

  if (existing.rows[0]) {
    if (!params.contentJson) {
      return mapContractRow(existing.rows[0]);
    }
    const nextVersion = Number(existing.rows[0].current_version ?? 1) + 1;
    const updatedSigs = params.employerSigned
      ? [
          {
            id: randomUUID(),
            version: nextVersion,
            signerRole: 'EMPLOYER',
            contentHash,
            signedAt: new Date().toISOString(),
          },
        ]
      : [];

    const upd = await getPool().query(
      `UPDATE rpm_cloud_contracts
       SET status = $2, current_version = $3, content_json = $4::jsonb, content_hash = $5, signatures = $6::jsonb, signed_at = NULL
       WHERE id = $1 RETURNING *`,
      [
        existing.rows[0].id,
        ContractStatus.SENT,
        nextVersion,
        JSON.stringify(contentJson),
        contentHash,
        JSON.stringify(updatedSigs),
      ],
    );

    await dbCreateNotification({
      userId: params.workerId,
      type: 'CONTRACT_SENT',
      title: '전자근로계약서가 전송되었습니다',
      body: `"${String(contentJson.jobTitle ?? job?.title ?? '근로계약')}" 표준근로계약서를 확인하고 수용 여부를 결정해 주세요.`,
      referenceId: String(existing.rows[0].id),
    });

    return mapContractRow(upd.rows[0]);
  }

  const contractNumber = `RPM-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const id = randomUUID();

  const res = await getPool().query(
    `INSERT INTO rpm_cloud_contracts (
      id, contract_number, job_post_id, employer_id, employer_name, employer_phone,
      worker_id, worker_name, worker_phone, status, current_version, content_json, content_hash, signatures
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1,$11::jsonb,$12,$13::jsonb) RETURNING *`,
    [
      id,
      contractNumber,
      params.jobPostId,
      params.employerId,
      params.employerName,
      params.employerPhone,
      params.workerId,
      params.workerName,
      params.workerPhone,
      ContractStatus.SENT,
      JSON.stringify(contentJson),
      contentHash,
      JSON.stringify(initialSignatures),
    ],
  );

  await dbCreateNotification({
    userId: params.workerId,
    type: 'CONTRACT_SENT',
    title: '전자근로계약서가 도착했습니다',
    body: `"${String(contentJson.jobTitle ?? job?.title ?? '근로계약')}" 표준근로계약서를 확인하고 수용 여부를 결정해 주세요.`,
    referenceId: id,
  });

  return mapContractRow(res.rows[0]);
}

export async function dbRejectContract(contractId: string, userId: string, reason: string) {
  await ensureCloudSchema();
  const res = await getPool().query(`SELECT * FROM rpm_cloud_contracts WHERE id = $1 LIMIT 1`, [
    contractId,
  ]);
  const r = res.rows[0];
  if (!r) return null;

  const cj: Record<string, unknown> = {
    ...((r.content_json as Record<string, unknown>) ?? {}),
    rejectReason: reason,
    rejectedBy: userId,
    rejectedAt: new Date().toISOString(),
  };

  const upd = await getPool().query(
    `UPDATE rpm_cloud_contracts SET status = $2, content_json = $3::jsonb WHERE id = $1 RETURNING *`,
    [contractId, ContractStatus.REJECTED, JSON.stringify(cj)],
  );

  const notifyTarget = String(r.employer_id) === userId ? String(r.worker_id) : String(r.employer_id);
  await dbCreateNotification({
    userId: notifyTarget,
    type: 'CONTRACT_REJECTED',
    title: '전자근로계약서가 거절(수정 요청)되었습니다',
    body: `"${String(cj.jobTitle ?? '전자계약서')}" 사유: ${reason}`,
    referenceId: contractId,
  });

  return mapContractRow(upd.rows[0]);
}

export async function dbListContractsForUser(userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT * FROM rpm_cloud_contracts WHERE employer_id = $1 OR worker_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
  return res.rows.map((r) => {
    const mapped = mapContractRow(r);
    const cj = (r.content_json as Record<string, unknown>) ?? {};
    return {
      ...mapped,
      jobPost: {
        id: String(r.job_post_id),
        title: String(cj.jobTitle ?? '전자근로계약'),
        workDate: String(cj.workDate ?? ''),
      },
    };
  });
}

export async function dbGetContractById(contractId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(`SELECT * FROM rpm_cloud_contracts WHERE id = $1 LIMIT 1`, [
    contractId,
  ]);
  return res.rows[0] ? mapContractRow(res.rows[0]) : null;
}

export async function dbSignContract(contractId: string, userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(`SELECT * FROM rpm_cloud_contracts WHERE id = $1 LIMIT 1`, [
    contractId,
  ]);
  const r = res.rows[0];
  if (!r) return null;

  const signerRole = String(r.employer_id) === userId ? 'EMPLOYER' : 'WORKER';
  const sigs = (Array.isArray(r.signatures) ? r.signatures : []) as Array<{
    id: string;
    version: number;
    signerRole: string;
    contentHash: string;
    signedAt: string;
  }>;

  if (signerRole === 'WORKER' && !sigs.some((s) => s.signerRole === 'EMPLOYER')) {
    sigs.push({
      id: randomUUID(),
      version: Number(r.current_version ?? 1),
      signerRole: 'EMPLOYER',
      contentHash: String(r.content_hash),
      signedAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    });
  }

  if (!sigs.some((s) => s.signerRole === signerRole)) {
    sigs.push({
      id: randomUUID(),
      version: Number(r.current_version ?? 1),
      signerRole,
      contentHash: String(r.content_hash),
      signedAt: new Date().toISOString(),
    });
  }

  const bothSigned =
    sigs.some((s) => s.signerRole === 'EMPLOYER') && sigs.some((s) => s.signerRole === 'WORKER');
  const nextStatus = bothSigned ? ContractStatus.SIGNED : ContractStatus.SENT;

  const updatedRes = await getPool().query(
    `UPDATE rpm_cloud_contracts
     SET signatures = $2::jsonb, status = $3, signed_at = CASE WHEN $4 THEN NOW() ELSE signed_at END
     WHERE id = $1 RETURNING *`,
    [contractId, JSON.stringify(sigs), nextStatus, bothSigned],
  );

  // Auto-create work record & payment once signed + sync application status + notify employer
  if (bothSigned) {
    await getPool().query(
      `UPDATE rpm_cloud_applications SET status = $3 WHERE job_post_id = $1 AND worker_id = $2 AND status != 'CANCELED'`,
      [String(r.job_post_id), String(r.worker_id), ApplicationStatus.CONTRACTED],
    );
    const cj = (r.content_json as Record<string, unknown>) ?? {};
    await dbCreateNotification({
      userId: String(r.employer_id),
      type: 'CONTRACT_SIGNED',
      title: '전자근로계약이 최종 체결되었습니다',
      body: `"${String(cj.jobTitle ?? '현장 근무')}" 계약서가 양측 서명으로 체결되어 근무 일정과 급여 정산이 생성되었습니다.`,
      referenceId: contractId,
    });
    const existingWork = await getPool().query(
      `SELECT id FROM rpm_cloud_work_records WHERE contract_id = $1 LIMIT 1`,
      [contractId],
    );
    if (existingWork.rows.length === 0) {
      const workId = randomUUID();
      await getPool().query(
        `INSERT INTO rpm_cloud_work_records (
          id, contract_id, job_post_id, job_title, work_date, start_time, end_time,
          employer_id, employer_name, worker_id, worker_name, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'SCHEDULED')`,
        [
          workId,
          contractId,
          String(r.job_post_id),
          String(cj.jobTitle ?? '현장 근무'),
          String(cj.workDate ?? new Date().toISOString().slice(0, 10)),
          String(cj.startTime ?? '09:00'),
          String(cj.endTime ?? '18:00'),
          String(r.employer_id),
          String(r.employer_name),
          String(r.worker_id),
          String(r.worker_name),
        ],
      );
      await getPool().query(
        `INSERT INTO rpm_cloud_payments (
          id, work_record_id, contract_id, job_title, work_date,
          payer_id, payer_name, payee_id, payee_name, payee_phone,
          amount, pay_method, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'UNPAID')`,
        [
          randomUUID(),
          workId,
          contractId,
          String(cj.jobTitle ?? '현장 근무'),
          String(cj.workDate ?? new Date().toISOString().slice(0, 10)),
          String(r.employer_id),
          String(r.employer_name),
          String(r.worker_id),
          String(r.worker_name),
          String(r.worker_phone),
          Number(cj.wageAmount ?? 150000),
          String(cj.payMethod ?? '계좌이체'),
        ],
      );
    }
  }

  return mapContractRow(updatedRes.rows[0]);
}

export async function dbListWorkRecordsForUser(userId: string, status?: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT w.*, c.contract_number,
            COALESCE((c.content_json->>'wageAmount')::int, 0) AS contract_wage
     FROM rpm_cloud_work_records w
     LEFT JOIN rpm_cloud_contracts c ON c.id = w.contract_id
     WHERE (w.employer_id = $1 OR w.worker_id = $1)
     ORDER BY w.created_at DESC`,
    [userId],
  );
  const mapped = res.rows.map((r) => {
    const rawStatus = String(r.status);
    const normalizedStatus =
      rawStatus === 'PENDING_CONFIRMATION'
        ? 'CONFIRM_PENDING'
        : rawStatus === 'DISPUTED'
          ? 'DISPUTE_REVIEW'
          : rawStatus;

    const confirmations: Array<{
      id: string;
      confirmerRole: string;
      isCompleted: boolean;
      actualMinutes: number | null;
      extraMinutes: number;
    }> = [];
    if (Boolean(r.employer_confirmed)) {
      confirmations.push({
        id: `${String(r.id)}-emp`,
        confirmerRole: '구인자',
        isCompleted: true,
        actualMinutes: 480,
        extraMinutes: 0,
      });
    }
    if (Boolean(r.worker_confirmed)) {
      confirmations.push({
        id: `${String(r.id)}-wrk`,
        confirmerRole: '구직자',
        isCompleted: true,
        actualMinutes: 480,
        extraMinutes: 0,
      });
    }

    return {
      id: String(r.id),
      contractId: String(r.contract_id),
      status: normalizedStatus,
      employerConfirmed: Boolean(r.employer_confirmed),
      workerConfirmed: Boolean(r.worker_confirmed),
      workDate: String(r.work_date),
      scheduledStart: String(r.start_time),
      scheduledEnd: String(r.end_time),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      actualMinutes: normalizedStatus === 'COMPLETED' ? 480 : null,
      employerId: String(r.employer_id),
      workerId: String(r.worker_id),
      employer: { id: String(r.employer_id), name: String(r.employer_name) },
      worker: { id: String(r.worker_id), name: String(r.worker_name) },
      contract: {
        id: String(r.contract_id),
        contractNumber: String(r.contract_number ?? `RPM-${String(r.contract_id).slice(0, 8)}`),
        jobPost: {
          id: String(r.job_post_id),
          title: String(r.job_title),
          wageAmount: Number(r.contract_wage ?? 0),
        },
      },
      jobPost: {
        id: String(r.job_post_id),
        title: String(r.job_title),
        workDate: String(r.work_date),
        startTime: String(r.start_time),
        endTime: String(r.end_time),
      },
      confirmations,
    };
  });

  if (!status) return mapped;
  return mapped.filter((item) => item.status === status);
}

export async function dbConfirmWorkRecord(workRecordId: string, userId: string, completed: boolean) {
  await ensureCloudSchema();
  const res = await getPool().query(`SELECT * FROM rpm_cloud_work_records WHERE id = $1 LIMIT 1`, [
    workRecordId,
  ]);
  const r = res.rows[0];
  if (!r) return null;

  const isEmployer = String(r.employer_id) === userId;
  const empDone = isEmployer ? completed : Boolean(r.employer_confirmed);
  const wrkDone = !isEmployer ? completed : Boolean(r.worker_confirmed);
  const nextStatus = !completed
    ? 'DISPUTE_REVIEW'
    : empDone && wrkDone
      ? 'COMPLETED'
      : 'CONFIRM_PENDING';

  const updated = await getPool().query(
    `UPDATE rpm_cloud_work_records
     SET employer_confirmed = $2, worker_confirmed = $3, status = $4
     WHERE id = $1 RETURNING *`,
    [workRecordId, empDone, wrkDone, nextStatus],
  );
  return {
    ...updated.rows[0],
    status: nextStatus,
  };
}

export async function dbListPaymentsForUser(userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT p.*, c.contract_number, c.job_post_id
     FROM rpm_cloud_payments p
     LEFT JOIN rpm_cloud_contracts c ON c.id = p.contract_id
     WHERE p.payer_id = $1 OR p.payee_id = $1
     ORDER BY p.created_at DESC`,
    [userId],
  );
  return res.rows.map((r) => {
    const rawStatus = String(r.status);
    const normalizedStatus =
      rawStatus === 'UNPAID'
        ? 'PENDING'
        : rawStatus === 'PAID_PENDING_CONFIRM'
          ? 'CONFIRM_PENDING'
          : rawStatus;

    return {
      id: String(r.id),
      contractId: String(r.contract_id),
      amount: Number(r.amount),
      payMethod: String(r.pay_method),
      status: normalizedStatus,
      memo: r.memo ? String(r.memo) : null,
      paidAt: r.paid_at ? (r.paid_at instanceof Date ? r.paid_at.toISOString() : String(r.paid_at)) : null,
      confirmedAt: r.confirmed_at
        ? r.confirmed_at instanceof Date
          ? r.confirmed_at.toISOString()
          : String(r.confirmed_at)
        : null,
      payerId: String(r.payer_id),
      payeeId: String(r.payee_id),
      payer: { id: String(r.payer_id), name: String(r.payer_name) },
      payee: { id: String(r.payee_id), name: String(r.payee_name), phoneNumber: String(r.payee_phone) },
      contract: {
        id: String(r.contract_id),
        contractNumber: String(r.contract_number ?? `RPM-${String(r.contract_id).slice(0, 8)}`),
        jobPost: {
          id: String(r.job_post_id ?? ''),
          title: String(r.job_title),
          workDate: String(r.work_date),
        },
      },
      workRecord: {
        id: String(r.work_record_id),
        jobPost: { title: String(r.job_title), workDate: String(r.work_date) },
      },
    };
  });
}

export async function dbUpdatePaymentStatus(
  paymentId: string,
  status: string,
  extra?: { amount?: number; payMethod?: string; memo?: string },
) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `UPDATE rpm_cloud_payments
     SET status = $2,
         amount = COALESCE($3, amount),
         pay_method = COALESCE($4, pay_method),
         memo = COALESCE($5, memo),
         paid_at = CASE WHEN $2 IN ('CONFIRM_PENDING', 'PAID_PENDING_CONFIRM') THEN NOW() ELSE paid_at END,
         confirmed_at = CASE WHEN $2 = 'CONFIRMED' THEN NOW() ELSE confirmed_at END
     WHERE id = $1 RETURNING *`,
    [paymentId, status, extra?.amount ?? null, extra?.payMethod ?? null, extra?.memo ?? null],
  );
  return res.rows[0] ?? null;
}

/* ==================== Worker & Employer Profiles ==================== */

export async function dbGetWorkerProfile(userId: string) {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT profile_json FROM rpm_cloud_worker_profiles WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  const p = (res.rows[0]?.profile_json as Record<string, unknown> | undefined) ?? {};
  const categoryIds = Array.isArray(p.categoryIds) ? (p.categoryIds as string[]) : [];
  const availabilities = Array.isArray(p.availabilities)
    ? (p.availabilities as Array<{ dayOfWeek: number; startTime: string; endTime: string }>)
    : [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime: '09:00', endTime: '18:00' }));
  const primaryLoc = (p.primaryLocation as {
    label?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
  } | null) ?? null;

  return {
    id: userId,
    bio: typeof p.bio === 'string' ? p.bio : null,
    regionName: typeof p.regionName === 'string' ? p.regionName : '서울특별시 강남구 역삼동',
    desiredWageType: (p.desiredWageType as WageType) ?? WageType.DAILY,
    desiredWage: typeof p.desiredWage === 'number' ? p.desiredWage : 120000,
    radiusKm: typeof p.radiusKm === 'number' ? p.radiusKm : 5,
    beginnerOk: typeof p.beginnerOk === 'boolean' ? p.beginnerOk : true,
    careerSummary: typeof p.careerSummary === 'string' ? p.careerSummary : null,
    skills: typeof p.skills === 'string' ? p.skills : null,
    status: typeof p.status === 'string' ? p.status : 'ACTIVE',
    categories: categoryIds.map((cid) => {
      const cat = findVercelCategory(cid);
      return {
        categoryId: cid,
        category: { id: cat.id, code: cat.code, name: cat.name },
      };
    }),
    availabilities,
    locations: primaryLoc
      ? [
          {
            id: `${userId}-primary`,
            label: primaryLoc.label ?? '거주지',
            address: primaryLoc.address ?? '서울특별시 강남구 역삼동',
            latitude: Number(primaryLoc.latitude ?? 37.4979),
            longitude: Number(primaryLoc.longitude ?? 127.0276),
            isPrimary: true,
          },
        ]
      : [],
  };
}

export async function dbUpsertWorkerProfile(
  userId: string,
  payload: Record<string, unknown>,
) {
  await ensureCloudSchema();
  const existing = await getPool().query(
    `SELECT profile_json FROM rpm_cloud_worker_profiles WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  const merged = {
    ...((existing.rows[0]?.profile_json as Record<string, unknown>) ?? {}),
    ...payload,
  };
  await getPool().query(
    `INSERT INTO rpm_cloud_worker_profiles (user_id, profile_json, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (user_id) DO UPDATE SET profile_json = $2::jsonb, updated_at = NOW()`,
    [userId, JSON.stringify(merged)],
  );
  return dbGetWorkerProfile(userId);
}

export async function dbGetEmployerProfile(userId: string) {
  await ensureCloudSchema();
  const [profRes, statsRes] = await Promise.all([
    getPool().query(
      `SELECT profile_json FROM rpm_cloud_employer_profiles WHERE user_id = $1 LIMIT 1`,
      [userId],
    ),
    getPool().query(
      `SELECT
        (SELECT COUNT(*) FROM rpm_cloud_jobs WHERE employer_id = $1) AS posted_cnt,
        (SELECT COUNT(*) FROM rpm_cloud_contracts WHERE employer_id = $1 AND status = 'SIGNED') AS contracted_cnt,
        (SELECT COUNT(*) FROM rpm_cloud_work_records WHERE employer_id = $1 AND status = 'COMPLETED') AS completed_cnt,
        (SELECT COUNT(*) FROM rpm_cloud_payments WHERE payer_id = $1) AS total_pay,
        (SELECT COUNT(*) FROM rpm_cloud_payments WHERE payer_id = $1 AND status = 'CONFIRMED') AS confirmed_pay`,
      [userId],
    ),
  ]);
  const p = (profRes.rows[0]?.profile_json as Record<string, unknown> | undefined) ?? {};
  const st = statsRes.rows[0] ?? {};
  const totalPay = Number(st.total_pay ?? 0);
  const confirmedPay = Number(st.confirmed_pay ?? 0);
  const paymentConfirmRate = totalPay > 0 ? Math.round((confirmedPay / totalPay) * 100) : 100;

  return {
    id: userId,
    employerType: typeof p.employerType === 'string' ? p.employerType : 'INDIVIDUAL',
    businessName: typeof p.businessName === 'string' ? p.businessName : null,
    businessNumber: typeof p.businessNumber === 'string' ? p.businessNumber : null,
    businessAddress: typeof p.businessAddress === 'string' ? p.businessAddress : null,
    businessPhone: typeof p.businessPhone === 'string' ? p.businessPhone : null,
    isBusinessVerified: Boolean(p.businessNumber),
    averageRating: 5.0,
    postedCount: Number(st.posted_cnt ?? 0),
    contractedCount: Number(st.contracted_cnt ?? 0),
    completedCount: Number(st.completed_cnt ?? 0),
    paymentConfirmRate,
  };
}

export async function dbUpsertEmployerProfile(
  userId: string,
  payload: Record<string, unknown>,
) {
  await ensureCloudSchema();
  const existing = await getPool().query(
    `SELECT profile_json FROM rpm_cloud_employer_profiles WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  const merged = {
    ...((existing.rows[0]?.profile_json as Record<string, unknown>) ?? {}),
    ...payload,
  };
  await getPool().query(
    `INSERT INTO rpm_cloud_employer_profiles (user_id, profile_json, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (user_id) DO UPDATE SET profile_json = $2::jsonb, updated_at = NOW()`,
    [userId, JSON.stringify(merged)],
  );
  return dbGetEmployerProfile(userId);
}

/* ==================== Notification Settings ==================== */

export interface CloudNotificationSettings {
  jobMatchEnabled: boolean;
  chatEnabled: boolean;
  contractEnabled: boolean;
  marketingEnabled: boolean;
  hasSaved: boolean;
}

const DEFAULT_NOTIFICATION_SETTINGS: CloudNotificationSettings = {
  jobMatchEnabled: true,
  chatEnabled: true,
  contractEnabled: true,
  marketingEnabled: false,
  hasSaved: false,
};

export async function dbGetNotificationSettings(
  userId: string,
): Promise<CloudNotificationSettings> {
  await ensureCloudSchema();
  const res = await getPool().query(
    `SELECT settings_json FROM rpm_cloud_notification_settings WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  if (!res.rows[0]) {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  const s = (res.rows[0].settings_json as Record<string, unknown>) ?? {};
  return {
    jobMatchEnabled:
      typeof s.jobMatchEnabled === 'boolean'
        ? s.jobMatchEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.jobMatchEnabled,
    chatEnabled:
      typeof s.chatEnabled === 'boolean'
        ? s.chatEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.chatEnabled,
    contractEnabled:
      typeof s.contractEnabled === 'boolean'
        ? s.contractEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.contractEnabled,
    marketingEnabled:
      typeof s.marketingEnabled === 'boolean'
        ? s.marketingEnabled
        : DEFAULT_NOTIFICATION_SETTINGS.marketingEnabled,
    hasSaved: true,
  };
}

export async function dbUpsertNotificationSettings(
  userId: string,
  payload: Partial<CloudNotificationSettings>,
): Promise<CloudNotificationSettings> {
  await ensureCloudSchema();
  const current = await dbGetNotificationSettings(userId);
  const next: CloudNotificationSettings = {
    jobMatchEnabled:
      typeof payload.jobMatchEnabled === 'boolean'
        ? payload.jobMatchEnabled
        : current.jobMatchEnabled,
    chatEnabled:
      typeof payload.chatEnabled === 'boolean' ? payload.chatEnabled : current.chatEnabled,
    contractEnabled:
      typeof payload.contractEnabled === 'boolean'
        ? payload.contractEnabled
        : current.contractEnabled,
    marketingEnabled:
      typeof payload.marketingEnabled === 'boolean'
        ? payload.marketingEnabled
        : current.marketingEnabled,
    hasSaved: true,
  };
  await getPool().query(
    `INSERT INTO rpm_cloud_notification_settings (user_id, settings_json, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (user_id) DO UPDATE SET settings_json = $2::jsonb, updated_at = NOW()`,
    [userId, JSON.stringify(next)],
  );
  return next;
}
