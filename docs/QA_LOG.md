# RPM (Right Person Matching) QA 검증 로그 (QA_LOG.md)

---

## [TASK-001] 모노레포 초기 세팅 및 로컬 인프라(PostGIS, Redis) 구축
- **검증 일시**: 2026-12-14
- **상태**: `PASS (조건부 - 로컬 Docker 미설치)`
- **구현 내역**:
  - 루트 `pnpm-workspace.yaml` (`pnpm@12.29.0`), `tsconfig.base.json`, `.prettierrc`, `.gitignore`, `.env.example` 구성
  - `docker-compose.yml`: `postgis/postgis:16-3.4` (`rpm-postgres`) 및 `redis:7-alpine` (`rpm-redis`) 구성
  - `/packages/shared`: 공통 Enum, `ApiResponse<T>` 타입, 인증 Zod 스키마 및 단위 테스트 구현
  - `/apps/api`: NestJS 11 초기 세팅, 전역 `ValidationPipe`, `TransformInterceptor` (`{ success, data, error }`), `HttpExceptionFilter`, Swagger(`/api/docs`), `GET /api/v1/health` 엔드포인트 구현
  - `/apps/web`: Next.js 15 + Tailwind CSS 4 세팅, 모바일 웹 컨테이너(`max-w-[480px]` + 하단 5탭 바 `MobileShell`) 및 관리자 웹(`/admin`) 레이아웃 셸 구현
  - `/docs/ARCHITECTURE.md` 초안 작성
- **빌드 검증 결과**:
  - `pnpm --filter @rpm/shared build`: **PASS** (`tsc` 0 errors)
  - `pnpm --filter @rpm/api build`: **PASS** (`nest build` 0 errors)
  - `pnpm --filter @rpm/web build`: **PASS** (`next build` 0 errors, static pages 5/5)
- **테스트 검증 결과**:
  - `pnpm --filter @rpm/shared test`: **PASS** (3/3 tests passed)
  - `pnpm --filter @rpm/api test`: **PASS** (`GET /api/v1/health` 200 OK 표준 래퍼 응답 및 404 표준 에러 래퍼 응답 2/2 passed)
- **비고 / 환경 메모**:
  - 현재 PC에 Docker가 미설치되어 있어 `docker-compose up -d` 실기동은 생략하고 구성 파일 작성 및 정적 검증만 완료함 (추후 Docker 설치 시 `pnpm infra:up`으로 즉시 기동 가능).

---

## [TASK-002] 전체 데이터베이스 스키마 설계 및 마이그레이션·시드 구축
- **검증 일시**: 2026-12-14
- **상태**: `PASS (조건부 - 로컬 PostgreSQL 미기동, 마이그레이션 SQL 및 Prisma Client 정적/단위 검증 완료)`
- **구현 내역**:
  - `apps/api/prisma/schema.prisma`: PRD 18장 기반 전체 50개 테이블(회원/인증, 프로필, 구인/지원/선정, 계약/근무/급여, 평가/신고/분쟁/채팅/알림, 운영/감사 및 향후 결제 확장 5개 테이블 포함) 설계 및 PostGIS `geography(Point, 4326)` 컬럼 매핑
  - `apps/api/prisma/migrations/20261214000000_init/migration.sql`: `CREATE EXTENSION IF NOT EXISTS postgis;` 및 `job_locations`, `worker_locations` GIST 공간 인덱스 포함 초기 마이그레이션 SQL 생성
  - `apps/api/prisma/seed.ts`: 업무 카테고리 6종, 2026년 최저임금 설정(`minimum_wage_2026`), 표준 일용근로/업무위탁 계약서 템플릿 2종, 기본 슈퍼 관리자(`admin@rpm.local`) 시드 스크립트 구현
  - `apps/api/src/prisma/`: `PrismaService` 및 전역 `PrismaModule` 구성
  - `/docs/DATABASE_SCHEMA.md` 작성
- **빌드 및 스키마 검증 결과**:
  - `prisma validate`: **PASS** (`schema.prisma is valid`)
  - `prisma generate`: **PASS** (Prisma Client v6.19.3 생성 완료)
  - `pnpm --filter @rpm/api build`: **PASS** (`nest build` 0 errors)
- **테스트 검증 결과**:
  - `pnpm --filter @rpm/api test`: **PASS** (2 suites, 5/5 tests passed — PostGIS 확장·GIST 인덱스·50개 테이블 DDL 및 시드 구성 검증 포함)
- **비고 / 환경 메모**:
  - 로컬 Docker/PostgreSQL 미설치로 실제 DB 대상 `prisma migrate deploy` 및 `pnpm db:seed` 실행은 Docker 기동 후 수행 예정.

---

## [TASK-003] 휴대폰 본인인증, 회원가입, 로그인, 역할(Role) 전환 API 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - `VerificationProvider` 인터페이스 및 `MockVerificationProvider` 구현 (OTP 6자리, 유효시간 3분, 재발송 30초 제한, 5회 실패 시 10분 잠금, `RedisService` 기반 관리)
  - `AuthRepository` 어댑터 패턴 (`PrismaAuthRepository` 운영용 + `InMemoryAuthRepository` 로컬/테스트용)
  - 인증 및 회원 API 구현:
    - `POST /api/v1/auth/send-otp`, `POST /api/v1/auth/verify-otp`
    - `POST /api/v1/auth/register` (중복 휴대폰 차단, 필수 약관 동의 검증, bcrypt 해시, 초기 역할 및 프로필 생성)
    - `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/refresh` (세션 기반 Refresh Token 로테이션 및 폐기)
    - `POST /api/v1/auth/social/:provider` (카카오/네이버/구글 소셜 로그인 연동 뼈대)
    - `GET /api/v1/users/me`, `PATCH /api/v1/users/me` (역할 추가 및 `WORKER <-> EMPLOYER` 활성 모드 전환)
    - `POST /api/v1/admin/auth/login`, `GET /api/v1/admin/auth/me` (관리자 전용 JWT 인증)
  - `AccountStatusGuard` 구현 (`SUSPENDED`, `DORMANT`, `WITHDRAWN`, `WITHDRAW_REQUESTED` 계정 거래/수정 차단)
- **빌드 검증 결과**:
  - `pnpm --filter @rpm/api build`: **PASS** (`nest build` 0 errors)
- **테스트 검증 결과**:
  - `pnpm --filter @rpm/api test`: **PASS** (3 suites, 14/14 tests passed)
    - 정상 OTP 발송·검증 → 회원가입 → 로그인 → 내 정보 조회 → 역할 추가/전환 (`PASS`)
    - OTP 30초 재발송 제한 (`429 OTP_RESEND_COOLDOWN`) (`PASS`)
    - 만료/미발송 OTP 실패 (`400 OTP_EXPIRED`) (`PASS`)
    - OTP 5회 오류 잠금 (`429 OTP_LOCKED`) (`PASS`)
    - 중복 휴대폰 가입 차단 (`409 DUPLICATE_PHONE_NUMBER`) (`PASS`)
    - Refresh Token 재발급 및 로그아웃 후 세션 폐기 (`401 SESSION_REVOKED`) (`PASS`)
    - 정지 계정(`SUSPENDED`) 거래/수정 차단 (`403 ACCOUNT_SUSPENDED`) (`PASS`)
    - 관리자 전용 로그인 및 세션 확인 (`PASS`)
    - 소셜 로그인 뼈대 호출 (`PASS`)

---

## [TASK-004] 인증 및 역할 전환 프론트엔드 UI 연동 (모바일 웹 & 관리자 로그인)
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - `apps/web/src/lib/api-client.ts`: 표준 `ApiResponse` 처리, Access/Refresh Token 자동 갱신(401 수신 시 `/auth/refresh` 재시도), 관리자 전용 토큰 분리 저장소 구현
  - `apps/web/src/contexts/AuthContext.tsx`: 전역 인증 상태, `switchRole`, `logout` 관리 및 `MobileShell` 하단 5탭 메뉴 동적 전환 연동
  - `apps/web/src/app/auth/register/page.tsx`: 휴대폰 본인인증(3분 카운트다운, 30초 재발송 제한, Mock 코드 안내), 약관 동의, 초기 역할 선택 회원가입 화면
  - `apps/web/src/app/auth/login/page.tsx`: 휴대폰/비밀번호 로그인 및 소셜 로그인 연동 뼈대 UI
  - `apps/web/src/app/mypage/page.tsx`: 회원 정보 표시, `[구직자 모드 / 구인자 모드]` 실시간 전환 스위치 및 로그아웃
  - `apps/web/src/app/admin/login/page.tsx` & `apps/web/src/app/admin/layout.tsx`: 관리자 전용 로그인 화면 및 미인증 시 `/admin/login` 리다이렉트 세션 가드 구현
- **빌드 검증 결과**:
  - `pnpm --filter @rpm/shared build`: **PASS**
  - `pnpm --filter @rpm/api build`: **PASS**
  - `pnpm --filter @rpm/web build`: **PASS** (`next build` 0 errors, 전체 9개 라우트 생성 완료)
- **단위/통합 테스트 검증 결과**:
  - `pnpm --filter @rpm/shared test`: **PASS** (3/3)
  - `pnpm --filter @rpm/api test`: **PASS** (14/14)
  - `pnpm --filter @rpm/web test`: **PASS** (2/2 — 401 자동 Refresh Token 갱신 후 원 요청 재시도 및 에러 파싱 검증)
- **브라우저 E2E 검증 결과 (`http://localhost:3000` <-> `http://localhost:4000/api/v1`)**: **8/8 PASS**
  1. `/auth/register` 휴대폰 번호 입력 및 OTP 발송 (`PASS`)
  2. 발송된 6자리 OTP 입력 및 본인인증 완료 (`PASS`)
  3. 기본 정보·약관 동의 입력 및 회원가입 완료 (`PASS`)
  4. `/mypage` 리다이렉트, `구직자 모드` 뱃지 및 하단 탭(`지도`, `구직내역`) 표시 확인 (`PASS`)
  5. `구인자 모드` 전환 시 상단 뱃지 및 하단 5탭(`구인등록`, `구인관리`) 실시간 동적 전환 확인 (`PASS`)
  6. 로그아웃 → `/auth/login` 재로그인 → `구인자 모드` 상태 유지 확인 (`PASS`)
  7. 비인증 상태로 `/admin` 접근 시 `/admin/login` 자동 리다이렉트 가드 확인 (`PASS`)
  8. `/admin/login` 슈퍼관리자 로그인 → `/admin` 대시보드(`RPM 슈퍼관리자 (SUPER_ADMIN)`) 진입 확인 (`PASS`)

---

## [Phase 1 실DB 인프라 추가 검증] Docker PostGIS 16 + Redis 7 실기동 및 마이그레이션·시드
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **실행 및 검증 결과**:
  - `docker compose up -d`: `rpm-postgres` (`postgis/postgis:16-3.4`, `healthy`) 및 `rpm-redis` (`redis:7-alpine`, `healthy`) 정상 기동
  - `prisma migrate deploy`: `20261214000000_init` 마이그레이션 정상 적용 (초기 생성 시 UTF-8 BOM 이슈 발견 → BOM 제거 후 재실행 완료)
  - `pnpm db:seed`: 업무 카테고리 6종, 2026년 최저임금 설정, 계약서 템플릿 2종, 슈퍼 관리자 계정 정상 시드
  - PostGIS 검증: `postgis 3.4.3` 활성화 및 `idx_job_locations_gist`, `idx_worker_locations_gist` GIST 공간 인덱스 정상 생성 확인

---

## [TASK-005] 구직자/구인자 프로필 및 활동 반경 관리 API + UI
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/profiles/`):
    - `GET /api/v1/categories`: 활성 업무 카테고리 6종 조회
    - `GET/PATCH /api/v1/workers/me`: 구직자 활동 반경(`1, 3, 5, 10, 20, 30km` 및 직접 입력), 구직 상태(`ACTIVE`/`PAUSED`/`CLOSED`), 희망 카테고리·근무 가능 요일/시간·자격증·기준 거주지(`worker_locations.location` PostGIS `ST_SetSRID(ST_MakePoint(...), 4326)::geography` 자동 갱신)
    - `GET/PATCH /api/v1/employers/me`: 구인자 유형(`INDIVIDUAL`/`SOLE_PROPRIETOR`/`CORPORATE`), 사업자 정보 및 신뢰도 지표 조회·수정
  - 프론트엔드 (`apps/web/src/app/profile/`):
    - `/profile/worker`: 활동 반경 프리셋 + 직접 입력, 기준 위치 설정, 카테고리·가능 요일/시간·급여 편집 화면
    - `/profile/employer`: 구인자 유형·사업자 정보 편집 및 신뢰도 지표 카드 화면
    - `/mypage`에서 역할별 프로필 편집 화면으로 직접 연결
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/api build`: **PASS**
  - `pnpm --filter @rpm/api test -- --runInBand`: **PASS** (4 suites, 15/15 passed — `worker_locations` PostGIS geography 컬럼 저장 및 `employers/me` 신뢰도 조회 실DB 검증 완료)
  - `pnpm --filter @rpm/web build`: **PASS** (11/11 pages compiled)

---

## [TASK-006] 구인정보 등록·수정·마감 및 최저임금 검증 API + UI
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - `GeocodingProvider` 인터페이스 및 `MockGeocodingProvider` 구현 (`GET /api/v1/locations/geocode`)
  - 구인정보 API (`apps/api/src/jobs/`):
    - `POST /api/v1/jobs`: `system_settings`의 연도별 최저임금(`minimum_wage_2026`, 10,320원/시간) 동적 조회 후 실근무시간(휴게시간 제외) 기준 환산 시급 미달 시 `400 BELOW_MINIMUM_WAGE` 차단, `job_locations` PostGIS `geography(Point, 4326)` 자동 저장
    - `GET /api/v1/jobs`, `GET /api/v1/jobs/mine`, `GET /api/v1/jobs/:jobId`
    - `PATCH /api/v1/jobs/:jobId`: 계약 체결 공고 직접 수정 차단, 중요 조건 변경 시 기존 지원자 알림(`notifications`) 생성
    - `POST /api/v1/jobs/:jobId/close` (모집 마감), `DELETE /api/v1/jobs/:jobId` (상태 `CANCELED` 전환)
  - 프론트엔드 (`apps/web/src/app/jobs/`):
    - `/jobs/new`: 구인 등록 폼(실시간 환산 시급 및 최저임금 체크, 주소 좌표 변환, 이전 구인 복사, 임시저장/즉시등록)
    - `/jobs/manage`: 구인자 공고 관리 목록(상태 뱃지, 선정/지원자 수, 마감 버튼)
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/api build`: **PASS**
  - `pnpm --filter @rpm/api test -- --runInBand`: **PASS** (5 suites, 17/17 passed — 최저임금 미달 차단, 정상 등록 및 PostGIS 좌표 저장, 수정·마감·취소 실DB 검증 완료)
  - `pnpm --filter @rpm/web build`: **PASS** (13/13 pages compiled)

---

## [TASK-007] PostGIS 기반 지도 마커 클러스터링 및 반경 검색 API + UI
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/jobs/`):
    - `GET /api/v1/jobs/nearby`: PostGIS `ST_DWithin` 및 `ST_Distance` 기반 반경(1~30km+) 공간 검색, 직선거리(`distanceKm`) 계산, 필터(카테고리, 작업일, 급여 범위, 초보 가능, 당일 구인, 식사 제공) 및 정렬(거리순, 최신순, 급여 높은 순, 시작시간순)
    - `GET /api/v1/jobs/map`: 동일 검색 조건 기반 지도 마커 및 근접 그리드 클러스터링(`clusters`) 반환
  - 프론트엔드 (`apps/web/src/app/map/page.tsx`):
    - 상단 주소 검색창(위치 권한 거부 시 주소 검색 대체), 현재 위치 버튼, 활동 반경(1~30km) 선택 및 원 시각화, 카테고리·세부 필터·정렬, 마커/클러스터 클릭 시 하단 간단 상세 카드 팝업, 지도/목록 100% 동기화 전환 토글 구현
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/api build`: **PASS**
  - `pnpm --filter @rpm/api test -- --runInBand`: **PASS** (6 suites, 18/18 passed — 강남역 기준 1km/10km/30km 반경별 역삼·홍대·부산 필터링 정확도 및 `nearby`/`map` 데이터 일치 실DB 검증 완료)
  - `pnpm --filter @rpm/web build`: **PASS** (14/14 pages compiled)

---

## [TASK-008] 구직 신청, 시간 중복 검증 및 작업자 선정(동시성 제어) API + UI
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/applications/`):
    - `POST /api/v1/jobs/:jobId/applications`: 본인인증 여부, `ACTIVE` 상태, 자가 지원 차단, 마감 공고 차단, 중복 지원 차단(`409 ALREADY_APPLIED`), `(work_date, start_time, end_time)` 시간대 겹침 기준 중복 지원 차단(`409 SCHEDULE_CONFLICT`)
    - `GET /api/v1/applications/me`: 구직자 지원 내역 조회(상태별 필터)
    - `GET /api/v1/jobs/:jobId/applications`: 구인자 지원자 목록 조회(선정 전 연락처 마스킹 `010-****-1234`, `SELECTED` 이후 실연락처 공개)
    - `POST /api/v1/applications/:applicationId/select`: 트랜잭션 내 `SELECT ... FOR UPDATE` 비관적 락으로 `(SELECTED + CONTRACT_PENDING + CONTRACTED) <= recruit_count` 보장, 모집 인원 충족 시 공고 자동 마감(`CLOSED`), `audit_logs` 개인정보 열람 감사 기록 및 구직자 알림 생성
    - `POST /api/v1/applications/:applicationId/cancel`: 지원 취소 (선정 후 취소 시 결원 발생으로 공고 자동 재오픈 `OPEN` 및 구인자 알림)
    - `POST /api/v1/applications/:applicationId/reject`: 지원자 미선정 처리
  - 프론트엔드:
    - `apps/web/src/app/jobs/[jobId]/page.tsx`: 공고 상세, 구직자 지원 폼(마감 시 비활성화), 구인자 지원자 목록 및 최종 선정 확인 모달
    - `apps/web/src/app/applications/page.tsx`: 구직내역 탭(상태 필터 및 지원 취소)
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/shared build` & `test`: **PASS** (3/3)
  - `pnpm --filter @rpm/api build` & `test -- --runInBand`: **PASS** (7 suites, 20/20 passed — 시간대 겹침 차단·비겹침 허용, `Promise.all` 동시 선정 경합 시 `FOR UPDATE` 락으로 `[200, 409]` 정합성 보장, 자동 마감 및 선정 취소 시 결원 재오픈·추가 선정 실DB 검증 완료)
  - `pnpm --filter @rpm/web build` & `test`: **PASS** (16 routes compiled, 2/2 tests passed)

---

## [TASK-009] 전자근로계약서 작성, 발송, 전자서명 및 불변 PDF 생성 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/contracts/`):
    - `StorageProvider` 인터페이스 및 `LocalStorageProvider`, 표준 `%PDF-1.4` 불변 PDF 생성기(`pdf-generator.ts`) 구현
    - `POST /api/v1/contracts`, `GET /api/v1/contracts`, `GET /api/v1/contracts/:contractId`, `POST /api/v1/contracts/:contractId/send`, `POST /api/v1/contracts/:contractId/sign`, `POST /api/v1/contracts/:contractId/reject`, `POST /api/v1/contracts/:contractId/amend`, `GET /api/v1/contracts/:contractId/document`
    - 구인자 선행 서명 → 구직자 전자서명 완료 시 `SIGNED` 전환, 본문 SHA-256 해시 보존, 불변 PDF 생성·저장(`contract_documents`), 근무/급여 레코드 자동 생성, 변경계약 시 원본 불변 유지 + `contract_versions` 신규 버전 생성
  - 프론트엔드 (`apps/web/src/app/contracts/`):
    - `/contracts`: 내 계약서 목록 화면
    - `/contracts/[contractId]`: 계약 조건·조항·SHA-256 해시 표시, HTML5 Canvas 자필 전자서명 패드, 발송/서명/거절/변경계약 모달, PDF 다운로드 버튼
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL DB 연동)**:
  - `pnpm --filter @rpm/api build` & `test -- --runInBand`: **PASS** (8 suites, 21/21 passed — 계약 작성·발송·서명, 제3자 접근 차단, SHA-256 해시 및 `%PDF-1.4` 다운로드, 변경계약 v1 불변 + v2 생성 실DB 검증 완료)
  - `pnpm --filter @rpm/web build`: **PASS** (18 routes compiled)

---

## [TASK-010] 근무 일정 관리, 양측 근무 완료 확인 및 분쟁 전환 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/work/`):
    - `POST /api/v1/work-records`: 체결된 계약 기반 근무 일정 생성(멱등)
    - `GET /api/v1/work-records/me`: 내 근무 일정 목록(상태별 필터)
    - `POST /api/v1/work-records/:workId/confirm`: 양측 교차 근무 완료 확인 (`CONFIRM_PENDING` → 양측 일치 시 `COMPLETED` 및 완료 횟수 갱신 / 불일치 시 `DISPUTE_REVIEW` 자동 전환 + `dispute_cases(WORK_MISMATCH)` 생성 및 양측 알림)
  - 프론트엔드 (`apps/web/src/app/work/page.tsx`):
    - 근무예정/확인대기/근무완료/분쟁검토 탭 대시보드 및 근무 완료 확인 체크리스트 모달
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL DB 연동)**:
  - `pnpm --filter @rpm/api build` & `test -- --runInBand`: **PASS** (9 suites, 23/23 passed — 양측 일치 완료 처리 및 실근무/추가근무 불일치 시 분쟁 검토 상태 전환 실DB 검증 완료)
  - `pnpm --filter @rpm/web build`: **PASS** (19 routes compiled)

---

## [TASK-011] 직접 급여 지급 등록, 수령 확인 및 미지급 이의제기 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/payments/`):
    - `GET /api/v1/payments/me`: 내 급여 지급/수령 내역 조회
    - `GET /api/v1/payments/:paymentId/account`: 계약 당사자 정산 계좌 안전 열람 및 `audit_logs(SETTLEMENT_ACCOUNT_VIEWED)` 필수 기록
    - `POST /api/v1/payments/:paymentId/register`: 구인자 직접 급여 지급 등록(`CONFIRM_PENDING`) 및 구직자 알림
    - `POST /api/v1/payments/:paymentId/confirm`: 구직자 수령 확인(`CONFIRMED`) 및 구인자 `paymentConfirmRate` 실시간 갱신
    - `POST /api/v1/payments/:paymentId/dispute`: 미지급 이의제기·증빙 첨부(`DISPUTED`) 및 `dispute_cases(PAYMENT)` 자동 접수
  - 프론트엔드:
    - `apps/web/src/app/payments/page.tsx`: 정산정보 열람, 급여 지급 등록 모달, 수령 확인 버튼, 미지급 이의제기 모달
    - `apps/web/src/app/mypage/page.tsx`: 계약서(`/contracts`), 근무 일정(`/work`), 급여 확인(`/payments`) 메뉴 연동 완료
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL DB 연동)**:
  - `pnpm --filter @rpm/shared build` & `test`: **PASS** (3/3)
  - `pnpm --filter @rpm/api build` & `test -- --runInBand`: **PASS** (10 suites, 25/25 passed — 정산 계좌 열람 `audit_logs` 기록, 지급 등록 → 수령 확인, 미지급 이의제기 및 분쟁 접수 실DB 검증 완료)
  - `pnpm --filter @rpm/web build` & `test`: **PASS** (18 routes compiled, 2/2 tests passed)

---

## [TASK-012] 상호 평가 및 계약불이행 신고·이의제기 시스템 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/reviews/`):
    - `POST /api/v1/reviews`, `GET /api/v1/users/:userId/reviews`: 체결된 계약 당사자 검증(무자격 403 차단), 중복 평가 409 차단, 6개 항목 별점 저장 및 유효 평가 기준 평균 평점 실시간 갱신
    - `POST /api/v1/violations` (`POST /api/v1/reports`), `GET /api/v1/violations/me`, `POST /api/v1/violations/:id/explain`, `POST /api/v1/violations/:id/appeal`, `POST /api/v1/disputes`: 자동 제재 금지(`RECEIVED` 관리자 검토 대기), 증빙 파일 첨부, 피신고자 소명(`REVIEWING`), 이의제기(`APPEALED`) 상태 전이
  - 프론트엔드 (`apps/web/src/app/reviews/page.tsx`): 6개 항목 별점 평가 폼 및 계약불이행 신고·이력 조회 화면
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL DB 연동)**:
  - `pnpm --filter @rpm/api build` & `reviews.integration.spec.ts`: **PASS**
  - `pnpm --filter @rpm/web build`: **PASS** (19 routes compiled)

---

## [TASK-013] 실시간 1:1 채팅(WebSocket) 및 맞춤형 구인·업무 푸시 알림 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/chat/`, `apps/api/src/notifications/`):
    - Socket.IO WebSocket Gateway (`/ws/chat`: `joinRoom`, `newMessage`, `messagesRead`) 및 채팅 REST API (`POST/GET /chats`, `GET/POST /chats/:chatId/messages`, `POST /chats/messages/:id/report`, `POST /users/:id/block`)
    - 알림 엔진 (`GET /notifications`, `POST /notifications/read`, `GET/PATCH /notification-settings`) 및 신규 공고 등록 시 PostGIS `ST_DWithin` 기반 `ACTIVE` + 반경 내 + 카테고리 일치 구직자 맞춤형 매칭 알림 (`dedupeKey` 중복 발송 차단)
  - 프론트엔드:
    - `apps/web/src/app/chat/page.tsx`: 1:1 채팅 목록 및 Socket.IO 실시간 채팅방 UI
    - `apps/web/src/app/notifications/page.tsx`: 인앱 알림함 및 알림 수신 설정 토글 UI
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/api build` & `chat-notifications.integration.spec.ts`: **PASS** (2/2 — 채팅 송수신·읽음 처리·차단 및 맞춤형 구인 알림 중복 방지 실DB 검증)
  - `pnpm --filter @rpm/web build`: **PASS** (21 routes compiled)

---

## [TASK-014] 관리자 웹(`/admin`) 전체 운영·분쟁·통계 기능 구현
- **검증 일시**: 2026-12-14
- **상태**: `PASS`
- **구현 내역**:
  - 백엔드 (`apps/api/src/admin/` — 전역 `AdminJwtAuthGuard` 및 `admin_logs` 기록):
    - `GET /api/v1/admin/dashboard`: 회원/구직자/구인자/모집공고/체결계약/근무완료/신고/분쟁 지표 통계 및 최근 감사 로그
    - `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:userId/status`: 회원 검색, 이용정지(`SUSPENDED` → `AccountStatusGuard` 거래 차단 즉시 연동)/해제
    - `GET /api/v1/admin/jobs`, `PATCH /api/v1/admin/jobs/:jobId/status`: 구인정보 차단(`BLOCKED`)/강제종료(`CLOSED`)
    - `GET /api/v1/admin/contracts`, `GET /api/v1/admin/contracts/:contractId?reason=...`: 열람 사유 필수 입력(`400 REASON_REQUIRED`) 및 `admin_logs(CONTRACT_VIEWED)` 필수 기록
    - `GET /api/v1/admin/violations`, `PATCH /api/v1/admin/violations/:id/resolve`: 신고·분쟁 소명 요청/종결/정지 제재
    - `GET /api/v1/admin/reviews`, `PATCH /api/v1/admin/reviews/:id/visibility`: 부적절 후기 게시 제한/복원
    - `GET /api/v1/admin/settings`, `PATCH /api/v1/admin/settings/:key`: 최저임금 연도별 기준·계약서 템플릿 관리
  - 프론트엔드 (`apps/web/src/app/admin/`):
    - `/admin` 대시보드, `/admin/users`, `/admin/jobs`, `/admin/contracts`, `/admin/disputes`, `/admin/reviews`, `/admin/settings` 전체 7개 관리자 화면 연동 완료
- **빌드 및 테스트 검증 결과 (실제 PostgreSQL/PostGIS DB 연동)**:
  - `pnpm --filter @rpm/shared build` & `test`: **PASS** (3/3)
  - `pnpm --filter @rpm/api build` & `test -- --runInBand`: **PASS** (13 suites, 29/29 passed — 관리자 정지 시 사용자 거래 403 차단 연동 및 계약서 열람 사유 필수/감사 로그 기록 실DB 검증 포함)
  - `pnpm --filter @rpm/web build` & `test`: **PASS** (27 routes compiled, 2/2 tests passed)
