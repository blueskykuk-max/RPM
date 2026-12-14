# RPM 데이터베이스 스키마 정의서 (DATABASE_SCHEMA.md)

## 1. 개요
- **DBMS**: PostgreSQL 16 + PostGIS 3.4 (`postgis/postgis:16-3.4`)
- **ORM**: Prisma 6 (`apps/api/prisma/schema.prisma`)
- **공통 설계 원칙 (PRD 18.2)**:
  - 모든 주요 테이블은 UUID 기반 고유 ID 사용
  - `created_at`, `updated_at` 표준 타임스탬프 저장
  - 물리 삭제보다 상태 변경(`status`) 우선
  - 금액은 정수형 원화(`INT`) 단위 저장
  - 계약 및 서명 데이터는 버전(`contract_versions`) 및 SHA-256 해시로 불변 보존
  - 공간 데이터는 `geography(Point, 4326)` 및 GIST 공간 인덱스 적용

## 2. 도메인별 테이블 목록 (총 48개 테이블)

### 2.1 회원 및 인증 (5개)
| 테이블명 | 설명 | 주요 제약/인덱스 |
|---|---|---|
| `users` | 회원 기본 정보 및 계정 상태/활성 역할 | `phone_number` UNIQUE, `ci_hash` UNIQUE, `status` INDEX |
| `user_roles` | 회원 보유 역할 (`WORKER`, `EMPLOYER`) | `(user_id, role)` UNIQUE |
| `user_verifications` | 휴대폰 본인인증 이력 | `(phone_number, status)` INDEX |
| `user_consents` | 약관/개인정보/위치정보/마케팅 동의 이력 | `(user_id, consent_type)` INDEX |
| `user_sessions` | Refresh Token 해시 및 세션/기기 이력 | `(user_id, revoked_at)` INDEX |

### 2.2 구직자 및 구인자 프로필 (6개)
| 테이블명 | 설명 | 주요 제약/인덱스 |
|---|---|---|
| `worker_profiles` | 구직자 프로필, 활동 반경(`radius_km`), 구직 상태 | `user_id` UNIQUE, `status` INDEX |
| `worker_categories` | 구직자 희망 업무 카테고리 | `(worker_profile_id, category_id)` UNIQUE |
| `worker_availability` | 구직자 근무 가능 요일/시간대 | `(worker_profile_id, day_of_week)` INDEX |
| `worker_locations` | 구직자 기준 위치 (`geography(Point, 4326)`) | **GIST 공간 인덱스** (`idx_worker_locations_gist`) |
| `worker_certifications` | 구직자 보유 자격증 | `worker_profile_id` FK |
| `employer_profiles` | 구인자 유형(개인/개인사업자/법인), 사업자 정보, 신뢰도 지표 | `user_id` UNIQUE |

### 2.3 구인정보 및 지원/선정 (7개)
| 테이블명 | 설명 | 주요 제약/인덱스 |
|---|---|---|
| `job_categories` | 업무 카테고리 마스터 | `code` UNIQUE |
| `job_posts` | 구인 공고(근무일/시간/휴게/모집인원/급여/상태) | `(status, work_date)`, `(employer_id, status)` INDEX |
| `job_locations` | 작업장 주소 및 PostGIS 좌표 (`geography(Point, 4326)`) | `job_post_id` UNIQUE, **GIST 공간 인덱스** (`idx_job_locations_gist`) |
| `job_images` | 작업 현장 사진 | `job_post_id` FK |
| `job_requirements` | 자격증/경력/준비물/기타 조건 | `job_post_id` FK |
| `job_applications` | 구직 지원 내역 (공고 상태와 분리된 개별 진행 상태) | `(job_post_id, worker_id)` UNIQUE |
| `worker_selections` | 작업자 최종 선정 기록 (`FOR UPDATE` 동시성 제어 대상) | `application_id` UNIQUE |

### 2.4 전자계약, 근무 및 급여 (11개)
- 계약: `contracts`, `contract_versions`, `contract_signatures`, `contract_documents`, `contract_events`
- 근무: `work_records`, `work_confirmations`, `work_schedules`
- 급여: `payment_records`, `payment_confirmations`, `payment_disputes`

### 2.5 평가, 신고, 분쟁, 채팅 및 알림 (12개)
- 평가/신고/분쟁: `reviews`, `review_items`, `violation_reports`, `report_evidences`, `dispute_cases`
- 소통/알림/부가: `chat_rooms`, `chat_participants`, `chat_messages`, `notifications`, `notification_settings`, `favorites`, `user_blocks`

### 2.6 운영, 감사 및 향후 결제 확장 (9개)
- 운영/감사: `admin_users`, `admin_logs`, `system_settings`, `audit_logs`
- 향후 결제 확장: `payment_orders`, `payment_transactions`, `payment_refunds`, `settlement_records`, `platform_fees`

## 3. PostGIS 공간 인덱스
초기 마이그레이션(`prisma/migrations/20261214000000_init/migration.sql`)에 다음 SQL이 포함됩니다:
```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE INDEX IF NOT EXISTS idx_job_locations_gist ON job_locations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_worker_locations_gist ON worker_locations USING GIST (location);
```

## 4. 초기 시드 데이터 (`prisma/seed.ts`)
1. 업무 카테고리 6종: 식당/카페, 건설/공사, 청소/정리, 물류/운반, 행사/진행, 심부름/생활지원
2. `system_settings`: 2026년 최저임금 설정값(`minimum_wage_2026`: 시급 10,320원), 표준 일용근로계약서 템플릿, 표준 단기 업무위탁계약서 템플릿
3. `admin_users`: 기본 슈퍼 관리자 (`admin@rpm.local` / `Admin1234!`)
