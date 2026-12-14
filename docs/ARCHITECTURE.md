# RPM (Right Person Matching) 시스템 아키텍처 (ARCHITECTURE.md)

## 1. 개요
RPM은 일용직 구인자와 구직자를 위치 기반으로 직접 연결하고, 전자근로계약·근무 확인·급여 지급 확인·상호 평가까지 전 과정을 지원하는 풀스택 플랫폼입니다.

## 2. 모노레포 구조 (`pnpm-workspace`)
```text
/
├── apps/
│   ├── api/          # NestJS + TypeScript + Prisma + PostgreSQL(PostGIS) + Redis
│   └── web/          # Next.js (App Router) + Tailwind CSS (모바일 웹 480px 셸 + /admin 관리자 웹)
├── packages/
│   └── shared/       # 공통 Enum, Zod 스키마, API 응답 타입, 유틸리티
├── docs/             # PRD, TASK_BOARD, QA_LOG, ARCHITECTURE, DATABASE_SCHEMA 등 산출물
├── docker-compose.yml
└── .env.example
```

## 3. 백엔드 아키텍처 (`/apps/api`)
- **Framework**: NestJS 11 + Express + Swagger (`/api/docs`)
- **API Prefix**: `/api/v1`
- **표준 응답 규격**:
  - 성공: `{ "success": true, "data": ..., "error": null }` (`TransformInterceptor`)
  - 실패: `{ "success": false, "data": null, "error": { "code": "...", "message": "...", "details": ... } }` (`HttpExceptionFilter`)
- **유효성 검증**: 전역 `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`)
- **데이터 계층**:
  - **PostgreSQL 16 + PostGIS 3.4**: Prisma ORM + `geography(Point, 4326)` 공간 컬럼 및 GIST 인덱스 (`ST_DWithin`, `ST_Distance`)
  - **Redis 7**: OTP 인증 상태·재발송 제한·실패 잠금, Refresh Token / 세션 관리, 캐싱
- **핵심 방어 설계 (PMO 지침)**:
  1. 공고 상태(`job_posts.status`)와 지원 상태(`job_applications.status`) 분리
  2. 작업자 선정 시 `SELECT ... FOR UPDATE` 비관적 락으로 `recruit_count` 초과 방지
  3. `(work_date, start_time, end_time)` 시간대 겹침 기준 중복 지원 차단
  4. 개인정보 단계적 공개 및 열람 이력(`audit_logs`) 기록
  5. 외부 연동 Adapter 패턴 (`VerificationProvider`, `GeocodingProvider`, `PushProvider`, `StorageProvider`)

## 4. 프론트엔드 아키텍처 (`/apps/web`)
- **Framework**: Next.js 15 (App Router) + React 19 + Tailwind CSS 4
- **모바일 퍼스트 레이아웃**: 최대폭 `480px` 중앙 정렬 컨테이너 + 하단 5탭 네비게이션 바 (구직자/구인자 역할별 동적 메뉴 전환)
- **관리자 웹 (`/admin`)**: 데스크톱 반응형 사이드바 레이아웃 및 전용 관리자 인증 세션 가드
- **모바일 앱 확장**: 추후 Capacitor 래핑(Android/iOS) 대응 구조

## 5. 로컬 인프라 (`docker-compose.yml`)
- `rpm-postgres`: `postgis/postgis:16-3.4` (Port 5432, `TZ=Asia/Seoul`)
- `rpm-redis`: `redis:7-alpine` (Port 6379, AOF 영속화)
