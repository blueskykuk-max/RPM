\# TASK\_BOARD.md - 일용직 직거래 구인·구직 플랫폼 (Full MVP Master Plan)



\## 0. PMO / Architect 총괄 개발 지침 (Antigravity 필수 준수사항)  
0\. 앱 명 : RPM(Right Person Matching)

1\. \*\*원자적 실행 및 검증\*\*: 각 `TASK-XXX` 단위로 구현 → 빌드(`build`) → 테스트(`test`)를 완료한 뒤 상태를 `DONE`으로 변경하고, 결과를 `QA\_LOG.md`에 기록한다.

2\. \*\*모노레포 구조 확정\*\*:

&#x20;  - `/apps/api`: NestJS + TypeScript + PostgreSQL(PostGIS) + Redis + REST(`/api/v1`) + WebSocket

&#x20;  - `/apps/web`: Next.js(App Router, TypeScript, Tailwind CSS) — 모바일 퍼스트 반응형 웹(구직자/구인자) + 관리자 웹(`/admin`) + 모바일 앱 래핑(Capacitor) 대응 구조

&#x20;  - `/packages/shared`: 공통 Enum, DTO, Zod 유효성 스키마, 유틸리티

3\. \*\*핵심 아키텍처 보완 규칙 (PRD 논리 허점 방어)\*\*:

&#x20;  - \*\*상태 분리\*\*: 공고 상태(`job\_posts.status`)와 지원자별 진행 상태(`job\_applications.status`)를 분리하여 다중 인원 모집 시 개별 진행을 보장한다.

&#x20;  - \*\*동시성 제어\*\*: 작업자 선정 및 계약 생성 시 `SELECT ... FOR UPDATE` 비관적 락을 적용하여 `recruit\_count` 초과 선정을 원천 차단한다.

&#x20;  - \*\*근무 시간 중복 판별\*\*: 날짜(`work\_date`) 단위가 아닌 `(work\_date, start\_time, end\_time)` 시간대 겹침 기준으로 중복 지원/선정을 검증한다.

&#x20;  - \*\*개인정보 단계적 공개\*\*: 지원·채팅 단계에서는 안심번호/마스킹 정보를 노출하고, `SELECTED`(선정) 이후 계약 당사자 간에만 실명·연락처·정산 계좌를 공개하며 열람 이력(`audit\_logs`)을 기록한다.

&#x20;  - \*\*외부 연동 Adapter 패턴\*\*: 휴대폰 본인인증, 카카오맵/네이버지도 Geocoding, FCM 푸시, S3 파일 스토리지는 인터페이스 기반으로 구현하여 `.env` 설정에 따라 로컬 Mock과 실제 운영 API를 즉시 전환할 수 있게 한다.

4\. \*\*산출물 유지\*\*: 개발 진행에 맞춰 `/docs` 하위에 `ARCHITECTURE.md`, `DATABASE\_SCHEMA.md`, `API\_SPECIFICATION.md`, `SECURITY\_POLICY.md`, `TEST\_CASES.md`, `DEPLOYMENT\_GUIDE.md`를 최신화한다.



\---



\## Phase 1: 프로젝트 기반 구축, DB 설계 및 인증·권한 시스템



\### \[TASK-001] 모노레포 초기 세팅 및 로컬 인프라(PostGIS, Redis) 구축

\- \*\*상태\*\*: `DONE`

\- \*\*목표\*\*: 백엔드, 프론트엔드, 공유 패키지 워크스페이스 및 Docker 기반 DB/캐시 환경 구축

\- \*\*구현 상세\*\*:

&#x20; - 루트 `pnpm-workspace.yaml` 및 공통 `tsconfig.base.json`, `eslint`, `prettier` 설정

&#x20; - `docker-compose.yml`: `postgis/postgis:16-3.4` 및 `redis:7-alpine` 구성

&#x20; - `/apps/api`: NestJS 초기 세팅, 전역 `ValidationPipe`, 공통 응답 래퍼(`{ success, data, error }`), 전역 `HttpExceptionFilter`, Swagger(`/api/docs`), `GET /api/v1/health` 엔드포인트 구현

&#x20; - `/apps/web`: Next.js + Tailwind CSS 세팅, 모바일 웹 컨테이너(최대폭 480px 중앙 정렬 + 하단 5탭 바 셸) 및 관리자 웹(`/admin`) 레이아웃 셸 구현

&#x20; - `.env.example` 및 `/docs/ARCHITECTURE.md` 초안 작성

\- \*\*완료 조건\*\*: `docker-compose up -d` 정상 기동, API 헬스체크 200 OK, 웹 빌드 성공



\### \[TASK-002] 전체 데이터베이스 스키마 설계 및 마이그레이션·시드 구축

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-001`

\- \*\*목표\*\*: PRD 18장 기반 전체 테이블(향후 결제 확장 테이블 포함) 및 PostGIS 공간 인덱스 구축

\- \*\*구현 상세\*\*:

&#x20; - ORM(Prisma 또는 TypeORM) 설정 및 PostGIS `geography(Point, 4326)` 타입 매핑

&#x20; - 테이블 생성 및 마이그레이션:

&#x20;   - \*\*회원/인증\*\*: `users`, `user\_roles`, `user\_verifications`, `user\_consents`, `user\_sessions`

&#x20;   - \*\*프로필\*\*: `worker\_profiles`, `worker\_categories`, `worker\_availability`, `worker\_locations`, `worker\_certifications`, `employer\_profiles`

&#x20;   - \*\*구인/지원\*\*: `job\_categories`, `job\_posts`, `job\_locations`(GIST 공간 인덱스), `job\_images`, `job\_requirements`, `job\_applications`, `worker\_selections`

&#x20;   - \*\*계약/근무/급여\*\*: `contracts`, `contract\_versions`, `contract\_signatures`, `contract\_documents`, `contract\_events`, `work\_records`, `work\_confirmations`, `payment\_records`, `payment\_confirmations`, `payment\_disputes`

&#x20;   - \*\*평가/신고/소통\*\*: `reviews`, `review\_items`, `violation\_reports`, `report\_evidences`, `dispute\_cases`, `chat\_rooms`, `chat\_participants`, `chat\_messages`, `notifications`, `notification\_settings`, `favorites`, `user\_blocks`

&#x20;   - \*\*운영/감사/결제확장\*\*: `admin\_users`, `admin\_logs`, `system\_settings`, `audit\_logs`, `payment\_orders`, `payment\_transactions`, `payment\_refunds`, `settlement\_records`, `platform\_fees`

&#x20; - 시드(`seed.ts`): 업무 카테고리 6종, 2026년 최저임금 설정값(`system\_settings`), 표준 일용근로계약서/업무위탁계약서 기본 템플릿, 슈퍼 관리자 계정 생성

&#x20; - `/docs/DATABASE\_SCHEMA.md` 문서화

\- \*\*완료 조건\*\*: 마이그레이션 및 시드 에러 없이 완료, 공간 인덱스 정상 생성 확인



\### \[TASK-003] 휴대폰 본인인증, 회원가입, 로그인, 역할(Role) 전환 API 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-002`

\- \*\*목표\*\*: OTP 본인인증 기반 회원가입, 소셜 로그인 연동 뼈대, JWT 인증 및 이중 역할 전환 API 구현

\- \*\*구현 상세\*\*:

&#x20; - `VerificationProvider` 인터페이스 및 Mock 구현체 (OTP 6자리, 유효시간 3분, 재발송 제한 30초, 5회 실패 잠금, Redis 관리)

&#x20; - API 엔드포인트:

&#x20;   - `POST /api/v1/auth/send-otp`, `POST /api/v1/auth/verify-otp`

&#x20;   - `POST /api/v1/auth/register` (중복 휴대폰 차단, 약관 동의 이력 저장, 비밀번호 bcrypt 해시)

&#x20;   - `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/refresh`

&#x20;   - `GET /api/v1/users/me`, `PATCH /api/v1/users/me` (역할 추가 및 활성 모드 `WORKER` <-> `EMPLOYER` 전환)

&#x20;   - `POST /api/v1/admin/auth/login` (관리자 전용 인증)

&#x20; - 계정 상태(`ACTIVE`, `DORMANT`, `SUSPENDED`, `WITHDRAW\_REQUESTED`, `WITHDRAWN`) 검증 Guard (`SUSPENDED` 시 거래 차단)

\- \*\*완료 조건\*\*: 정상/만료/오류잠금/중복가입/정지계정차단 통합 테스트 통과



\### \[TASK-004] 인증 및 역할 전환 프론트엔드 UI 연동 (모바일 웹 \& 관리자 로그인)

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-003`

\- \*\*목표\*\*: 회원가입, 휴대폰 인증, 로그인, 역할 전환 스위치 및 관리자 로그인 화면 구현

\- \*\*구현 상세\*\*:

&#x20; - 휴대폰 인증 타이머·재발송 UI, 약관 동의, 초기 역할 선택 회원가입 화면

&#x20; - 로그인 및 Access/Refresh Token 자동 갱신 클라이언트 구현

&#x20; - 마이페이지 내 `\[구직자 모드 / 구인자 모드]` 전환 스위치 및 하단 5탭 메뉴 동적 전환 구현

&#x20; - `/admin/login` 화면 및 관리자 세션 가드 구현

\- \*\*완료 조건\*\*: 브라우저 E2E 흐름(가입 → 로그인 → 역할 전환 → 관리자 로그인) 정상 동작



\---



\## Phase 2: 프로필, 구인정보 등록, PostGIS 지도 검색 및 구직·선정



\### \[TASK-005] 구직자/구인자 프로필 및 활동 반경 관리 API + UI

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-004`

\- \*\*목표\*\*: 구직자 근무조건·활동반경(1\~30km)·구직상태 관리 및 구인자(개인/개인사업자/법인) 프로필 관리 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `GET/PATCH /api/v1/workers/me`, `GET/PATCH /api/v1/employers/me`

&#x20; - 구직자 활동 반경(`1, 3, 5, 10, 20, 30km` 및 직접 입력), 희망 카테고리, 근무 가능 요일/시간, 구직 상태(`ACTIVE`, `PAUSED`, `CLOSED`) 저장

&#x20; - 구인자 유형별 프로필 등록 및 사업자 정보 관리, 신뢰도 지표 조회

&#x20; - 프론트엔드: 구직자/구인자 프로필 편집 화면 및 활동 반경 설정 UI

\- \*\*완료 조건\*\*: 프로필 수정 및 반경 설정 저장/조회 API·UI 검증 완료



\### \[TASK-006] 구인정보 등록·수정·마감 및 최저임금 검증 API + UI

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-005`

\- \*\*목표\*\*: 구인 공고 등록, 급여 자동 계산 및 법정 최저임금 검증, 공고 상태 관리 구현

\- \*\*구현 상세\*\*:

&#x20; - `GeocodingProvider` 인터페이스 및 카카오/네이버 지도 좌표 변환 연동(Mock 포함)

&#x20; - API: `POST /api/v1/jobs`, `GET /api/v1/jobs`, `GET /api/v1/jobs/{jobId}`, `PATCH /api/v1/jobs/{jobId}`, `DELETE /api/v1/jobs/{jobId}`, `POST /api/v1/jobs/{jobId}/close`

&#x20; - 서버단 급여 검증: 근무시간(휴게시간 제외) 대비 시급 환산 후 `system\_settings`의 2026년 최저임금 미만 시 등록 차단 또는 관리자 검토 분기

&#x20; - 지원자 존재 시 중요 조건 변경 알림 발송, 계약 체결 후 직접 수정 차단

&#x20; - 프론트엔드: 구인 등록 폼(이전 구인 복사, 임시저장 포함), 구인 관리 목록 화면

\- \*\*완료 조건\*\*: 최저임금 미달 차단, 정상 등록, 수정·마감 테스트 통과



\### \[TASK-007] PostGIS 기반 지도 마커 클러스터링 및 반경 검색 API + UI

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-006`

\- \*\*목표\*\*: 구직자 기준 좌표 및 활동 반경 내 일자리 공간 검색, 지도 마커/클러스터링 및 목록 동기화 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `GET /api/v1/jobs/nearby`, `GET /api/v1/jobs/map`, `GET /api/v1/locations/geocode`

&#x20; - PostGIS `ST\_DWithin` 및 `ST\_Distance`를 활용한 반경 내 공고 조회 및 직선거리(km) 반환

&#x20; - 필터(카테고리, 작업일, 급여 범위, 초보 가능, 당일 구인, 식사 제공) 및 정렬(거리순, 최신순, 급여순, 시작시간순)

&#x20; - 프론트엔드: 구직자 핵심 지도 화면(현재 위치 버튼, 활동 반경 원 표시, 카테고리 아이콘 마커, 클러스터링, 하단 간단 카드, 지도/목록 전환 토글, 위치 권한 거부 시 주소 검색 대체)

\- \*\*완료 조건\*\*: 반경(1km/5km/10km/30km)별 필터링 정확도 및 지도/목록 데이터 일치 확인



\### \[TASK-008] 구직 신청, 시간 중복 검증 및 작업자 선정(동시성 제어) API + UI

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-007`

\- \*\*목표\*\*: 구직 지원 검증(시간 겹침·중복 지원·마감 여부) 및 구인자의 다중 작업자 선정/미선정 처리 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `POST /api/v1/jobs/{jobId}/applications`, `GET /api/v1/applications/me`, `GET /api/v1/jobs/{jobId}/applications`, `POST /api/v1/applications/{applicationId}/cancel`, `POST /api/v1/applications/{applicationId}/select`, `POST /api/v1/applications/{applicationId}/reject`

&#x20; - 지원 검증: 본인인증 여부, `ACTIVE` 상태, 시간대 중복(`work\_date` + `start\_time`\~`end\_time` 겹침) 차단

&#x20; - 선정 트랜잭션: `FOR UPDATE` 락으로 `(SELECTED + CONTRACT\_PENDING + CONTRACTED) <= recruit\_count` 보장, 모집 인원 충족 시 공고 자동 마감(`CLOSED`), 결원 발생 시 추가 선정 허용

&#x20; - 프론트엔드: 공고 상세 및 지원 모달, 구직내역 탭, 구인자 지원자 목록/상세 및 최종 선정 확인 모달

\- \*\*완료 조건\*\*: 동시 선정 요청 시 모집 인원 초과 방지 테스트 및 시간 중복 지원 차단 테스트 통과



\---



\## Phase 3: 전자근로계약, PDF 무결성 보존, 근무 및 급여 확인



\### \[TASK-009] 전자근로계약서 작성, 발송, 전자서명 및 불변 PDF 생성 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-008`

\- \*\*목표\*\*: 양측 전자서명, 원본 SHA-256 해시 보존, 변경계약 버전 관리 및 PDF 다운로드 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `POST /api/v1/contracts`, `GET /api/v1/contracts/{contractId}`, `POST /api/v1/contracts/{contractId}/send`, `POST /api/v1/contracts/{contractId}/sign`, `POST /api/v1/contracts/{contractId}/reject`, `POST /api/v1/contracts/{contractId}/amend`, `GET /api/v1/contracts/{contractId}/document`

&#x20; - 계약서 생성·발송 시 구인자 선행 서명 기록, 구직자 화면 자필 서명(Canvas Base64/SVG) + 서명 시각 + IP/기기 메타데이터 + 계약서 본문 SHA-256 해시 저장

&#x20; - 양측 서명 완료 시 서버에서 PDF 생성 후 스토리지 저장, 체결 후 원본 수정 불가(변경 시 `contract\_versions` 신규 버전 및 변경계약 플로우 처리)

&#x20; - 프론트엔드: 계약서 작성/확인 화면, 전자서명 패드, 수정요청/거절 모달, PDF 뷰어/다운로드

\- \*\*완료 조건\*\*: 계약 체결 후 원본 해시 검증, PDF 생성 및 다운로드, 변경계약 버전 생성 테스트 통과



\### \[TASK-010] 근무 일정 관리, 양측 근무 완료 확인 및 분쟁 전환 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-009`

\- \*\*목표\*\*: 계약 체결 건의 근무 일정 관리 및 양측 교차 근무 완료 확인/불일치 분쟁 전환 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `POST /api/v1/work-records`, `GET /api/v1/work-records/me`, `POST /api/v1/work-records/{workId}/confirm`

&#x20; - 근무 상태(`SCHEDULED`, `IN\_PROGRESS`, `CONFIRM\_PENDING`, `COMPLETED`, `CANCELED`, `DISPUTE\_REVIEW`) 전이 로직

&#x20; - 구인자·구직자 양측 완료 확인 결과가 일치하면 `COMPLETED` 처리, 실근무시간/추가근무 등 불일치 시 자동으로 `DISPUTE\_REVIEW` 및 분쟁 케이스 생성

&#x20; - 프론트엔드: 오늘/예정/진행/완료 근무 대시보드 및 근무 완료 확인 체크리스트 UI

\- \*\*완료 조건\*\*: 양측 일치 완료 처리 및 불일치 시 분쟁 검토 상태 전환 테스트 통과



\### \[TASK-011] 직접 급여 지급 등록, 수령 확인 및 미지급 이의제기 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-010`

\- \*\*목표\*\*: 초기 직접 지급 방식의 급여 지급 기록, 구직자 수령 확인 및 미지급 신고·이의제기 기능 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `POST /api/v1/payments/{paymentId}/register`, `POST /api/v1/payments/{paymentId}/confirm`, `POST /api/v1/payments/{paymentId}/dispute`

&#x20; - 선정·계약 체결 당사자 간 정산 계좌 정보 안전 열람 및 `audit\_logs` 기록

&#x20; - 지급 상태(`PENDING`, `PAID`, `CONFIRM\_PENDING`, `CONFIRMED`, `DISPUTED`) 관리 및 미지급 증빙 첨부 신고 접수

&#x20; - 프론트엔드: 구인자 급여 지급 입력 화면, 구직자 수령 확인 및 이의제기 화면

\- \*\*완료 조건\*\*: 지급 등록 → 수령 확인 완료 흐름 및 미지급 이의제기 접수 테스트 통과



\---



\## Phase 4: 상호 평가, 계약불이행 신고, 실시간 채팅, 알림 및 관리자 웹



\### \[TASK-012] 상호 평가 및 계약불이행 신고·이의제기 시스템 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-011`

\- \*\*목표\*\*: 실제 계약·근무 이력 기반 6개 항목 상호 평가 및 별도 계약불이행 신고/소명 프로세스 구현

\- \*\*구현 상세\*\*:

&#x20; - API: `POST /api/v1/reviews`, `GET /api/v1/users/{userId}/reviews`, `POST /api/v1/violations`, `GET /api/v1/violations/me`, `POST /api/v1/reports`, `POST /api/v1/disputes`

&#x20; - 계약·근무 이력 없는 사용자 평가 차단, 중복 평가 방지, 유효 평가 기준 평균 평점 실시간 갱신

&#x20; - 계약불이행 신고 시 자동 제재 금지(관리자 검토 대기 상태로 접수, 증빙 파일 첨부, 상대방 소명 및 이의제기 상태 관리)

&#x20; - 프론트엔드: 항목별 별점 평가 모달, 계약불이행 신고 및 소명/이의제기 화면

\- \*\*완료 조건\*\*: 무자격·중복 평가 차단, 평점 집계, 신고 및 소명 상태 전이 테스트 통과



\### \[TASK-013] 실시간 1:1 채팅(WebSocket) 및 맞춤형 구인·업무 푸시 알림 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-008`

\- \*\*목표\*\*: 지원 이후 구인자-구직자 1:1 실시간 채팅 및 조건 매칭 맞춤형 구인 알림·중복 발송 방지 구현

\- \*\*구현 상세\*\*:

&#x20; - WebSocket Gateway 및 REST API (`GET /api/v1/chats`, `GET /api/v1/chats/{chatId}/messages`, `POST /api/v1/chats/{chatId}/messages`)

&#x20; - 텍스트/이미지/파일 첨부, 읽음 처리, 공고/계약서 카드 연결, 메시지 신고 및 사용자 차단

&#x20; - 알림 엔진 (`GET /api/v1/notifications`, `POST /api/v1/notifications/read`, `PATCH /api/v1/notification-settings`): 신규 공고 등록 시 활동 중(`ACTIVE`) + 반경 내 + 카테고리 일치 구직자 비동기 매칭 및 중복 발송 방지 기록

&#x20; - 프론트엔드: 채팅 목록/채팅방 UI, 인앱 알림함 및 알림 수신 설정 화면

\- \*\*완료 조건\*\*: 실시간 메시지 송수신·읽음 처리 및 동일 공고 중복 알림 차단 테스트 통과



\### \[TASK-014] 관리자 웹(`/admin`) 전체 운영·분쟁·통계 기능 구현

\- \*\*상태\*\*: `DONE` | \*\*의존성\*\*: `TASK-012`, `TASK-013`

\- \*\*목표\*\*: PRD 17장 기준 관리자 대시보드, 회원/공고/계약/신고·분쟁/후기/운영정책 관리 구현

\- \*\*구현 상세\*\*:

&#x20; - 관리자 API 및 UI(`/admin`):

&#x20;   - 대시보드: 회원/공고/계약/근무/신고·분쟁 핵심 지표 통계

&#x20;   - 회원 관리: 검색, 인증·역할 확인, 이용정지/해제, 탈퇴 상태 관리

&#x20;   - 구인정보 관리: 검색, 허위 구인 차단, 강제 종료

&#x20;   - 계약 관리: 계약서·서명·변경 이력 조회(열람 사유 입력 및 `admin\_logs` 필수 기록)

&#x20;   - 신고·분쟁 및 후기 관리: 증빙 확인, 소명 요청, 제재 처리, 부적절 후기 게시 제한

&#x20;   - 운영 관리: 업무 카테고리, 최저임금 연도별 기준, 계약서 템플릿, 공지사항/약관 관리

\- \*\*완료 조건\*\*: 관리자 정지 처리 시 사용자 거래 차단 연동 및 계약서 열람 감사 로그 기록 확인



\---



\## Phase 5: 보안 하드닝, 통합 QA 검증 및 모바일 앱 패키징



\### \[TASK-015] 보안 정책 적용, 통합 E2E 테스트 및 모바일 앱(Capacitor) 빌드 검증

\- \*\*상태\*\*: `TODO` | \*\*의존성\*\*: `TASK-014`

\- \*\*목표\*\*: PRD 21·24·25·28장 기준 전체 보안 점검, 예외 케이스 통합 테스트 및 모바일 웹/앱 빌드 완료

\- \*\*구현 상세\*\*:

&#x20; - Rate Limiting, 파일 업로드 MIME/크기 검증, 민감정보(계좌번호 등) DB 암호화, RBAC 권한 경계 테스트

&#x20; - PRD 24장 오류/예외 15종 및 25장 검수 시나리오 자동화 테스트 스위트 작성 및 실행

&#x20; - 모바일 앱 래핑(Capacitor Android/iOS 프로젝트 초기화) 및 반응형 호환성 검증

&#x20; - 최종 산출물 문서화 완료: `API\_SPECIFICATION.md`, `SECURITY\_POLICY.md`, `TEST\_CASES.md`, `DEPLOYMENT\_GUIDE.md`, `README.md`

\- \*\*완료 조건\*\*: 전체 테스트 스위트 100% PASS, MVP 최종 완료 조건(PRD 28장 20개 항목) 체크리스트 완료

