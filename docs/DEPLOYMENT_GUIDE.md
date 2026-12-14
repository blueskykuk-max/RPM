# RPM 배포 및 GitHub + Vercel 운영 가이드 (DEPLOYMENT_GUIDE.md)

## 1. 소스 관리 (GitHub)
- **Repository**: `https://github.com/blueskykuk-max/RPM.git`
- **기본 브랜치**: `main`
- **보안 원칙**: `.env`, `.env.local`, `apps/**/.env*`, `apps/api/storage/`는 `.gitignore`로 원천 제외하여 시크릿/개인정보 유출을 방지합니다.
- **CI 워크플로우**: `.github/workflows/ci.yml` — `main` 푸시 및 PR 시 `@rpm/shared`, `@rpm/api`, `@rpm/web` 빌드 및 단위 테스트 자동 검증.

## 2. 프론트엔드 웹 서버 배포 (Vercel — `/apps/web`)
- **Root Directory**: `apps/web`
- **Framework Preset**: `Next.js`
- **설정 파일**: `apps/web/vercel.json` (모노레포 루트에서 `@rpm/shared` 선행 빌드 후 `@rpm/web` 빌드 자동 실행)
- **Vercel 필수 환경변수 (Project Settings → Environment Variables)**:
  - `NEXT_PUBLIC_API_URL`: 운영 백엔드 API URL (예: `https://api.your-domain.com/api/v1`)
  - `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID`: 네이버 클라우드 플랫폼 Maps Client ID
- **네이버 클라우드 플랫폼(NCP) 설정**:
  - Maps Application → Web 서비스 URL에 Vercel 배포 도메인(`https://<your-project>.vercel.app`) 추가 필수

## 3. 백엔드 API 및 DB/Redis 운영 권장 구성 (`/apps/api`)
- NestJS API(`apps/api`)는 WebSocket(Socket.IO)과 장시간 연결을 사용하므로 컨테이너 기반 호스팅(Railway / Render / Fly.io / AWS ECS) + Managed PostgreSQL(PostGIS 활성화: Supabase / Neon / RDS) + Managed Redis(Upstash) 조합을 권장합니다.
- 배포 후 DB 마이그레이션 및 초기 시드:
  ```bash
  pnpm --filter @rpm/api exec prisma migrate deploy
  pnpm db:seed
  ```
