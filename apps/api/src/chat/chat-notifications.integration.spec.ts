import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, WageType, WorkerStatus } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-013 Real-Time Chat, Read Receipts, Blocking & Smart Job Match Notifications (Real PostGIS)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let notificationsService: NotificationsService;

  const phones = {
    employer: '01081000130',
    activeWorker: '01081000131',
    pausedWorker: '01081000132',
  };

  let employerToken: string;
  let activeWorkerToken: string;
  let activeWorkerId: string;
  let pausedWorkerToken: string;
  let categoryId: string;

  async function registerUser(phoneNumber: string, name: string, roles: UserRole[]) {
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(200);
    const verRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber, code: otpRes.body.data.mockCode })
      .expect(200);
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: verRes.body.data.verificationToken,
        name,
        password: 'Password123!',
        roles,
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);
    return { token: regRes.body.data.accessToken as string, id: regRes.body.data.user.id as string };
  }

  async function cleanup() {
    const users = await prisma.user.findMany({
      where: { phoneNumber: { in: Object.values(phones) } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.chatMessage.deleteMany({ where: { senderId: { in: ids } } });
      await prisma.chatParticipant.deleteMany({ where: { userId: { in: ids } } });
      await prisma.userBlock.deleteMany({ where: { blockerId: { in: ids } } });
      await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
      await prisma.jobPost.deleteMany({ where: { employerId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  }

  beforeAll(async () => {
    delete process.env.USE_IN_MEMORY_STORE;
    delete process.env.SKIP_DB_CONNECT;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    notificationsService = app.get(NotificationsService);
    await cleanup();

    const cats = await prisma.jobCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    categoryId = cats[0].id;

    employerToken = (await registerUser(phones.employer, '채팅구인자', [UserRole.EMPLOYER])).token;
    const w1 = await registerUser(phones.activeWorker, '활동구직자', [UserRole.WORKER]);
    activeWorkerToken = w1.token;
    activeWorkerId = w1.id;
    pausedWorkerToken = (await registerUser(phones.pausedWorker, '중지구직자', [UserRole.WORKER])).token;

    // 활동 구직자: 강남역 반경 5km + 카테고리 일치 + ACTIVE
    await request(app.getHttpServer())
      .patch('/api/v1/workers/me')
      .set('Authorization', `Bearer ${activeWorkerToken}`)
      .send({
        status: WorkerStatus.ACTIVE,
        radiusKm: 5,
        categoryIds: [categoryId],
        primaryLocation: { address: '서울 강남역', latitude: 37.4979, longitude: 127.0276 },
      })
      .expect(200);

    // 일시 중지 구직자: 동일 위치·카테고리이지만 PAUSED -> 알림 미발송 대상
    await request(app.getHttpServer())
      .patch('/api/v1/workers/me')
      .set('Authorization', `Bearer ${pausedWorkerToken}`)
      .send({
        status: WorkerStatus.PAUSED,
        radiusKm: 5,
        categoryIds: [categoryId],
        primaryLocation: { address: '서울 강남역', latitude: 37.4979, longitude: 127.0276 },
      })
      .expect(200);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('1. 1:1 채팅 송수신, 읽음 처리, 사용자 차단 후 메시지 차단 검증', async () => {
    const roomRes = await request(app.getHttpServer())
      .post('/api/v1/chats')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ targetUserId: activeWorkerId })
      .expect(201);
    const chatId = roomRes.body.data.id;

    // 구인자 메시지 전송
    await request(app.getHttpServer())
      .post(`/api/v1/chats/${chatId}/messages`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ content: '안녕하세요, 내일 9시 출근 가능하신가요?' })
      .expect(201);

    // 구직자 안 읽은 개수 1 확인
    const roomsBefore = await request(app.getHttpServer())
      .get('/api/v1/chats')
      .set('Authorization', `Bearer ${activeWorkerToken}`)
      .expect(200);
    expect(roomsBefore.body.data[0].unreadCount).toBe(1);

    // 메시지 열람 -> 읽음 처리
    const msgs = await request(app.getHttpServer())
      .get(`/api/v1/chats/${chatId}/messages`)
      .set('Authorization', `Bearer ${activeWorkerToken}`)
      .expect(200);
    expect(msgs.body.data).toHaveLength(1);

    const roomsAfter = await request(app.getHttpServer())
      .get('/api/v1/chats')
      .set('Authorization', `Bearer ${activeWorkerToken}`)
      .expect(200);
    expect(roomsAfter.body.data[0].unreadCount).toBe(0);

    // 사용자 차단 후 메시지 전송 차단(403 USER_BLOCKED)
    await request(app.getHttpServer())
      .post(`/api/v1/users/${activeWorkerId}/block`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ reason: '테스트 차단' })
      .expect(200);

    const blockedRes = await request(app.getHttpServer())
      .post(`/api/v1/chats/${chatId}/messages`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ content: '차단 후 메시지' })
      .expect(403);
    expect(blockedRes.body.error.code).toBe('USER_BLOCKED');
  });

  it('2. 신규 공고 등록 시 반경 내 ACTIVE 구직자 맞춤형 알림 발송 및 동일 공고 중복 알림 차단', async () => {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '역삼역 맞춤알림 테스트 공고',
        categoryId,
        description: '반경 내 ACTIVE 구직자에게만 발송',
        workDate: '2026-12-28',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        recruitCount: 1,
        wageType: WageType.DAILY,
        wageAmount: 130000,
        payDayRule: '당일',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동', latitude: 37.5007, longitude: 127.0365 },
      })
      .expect(201);
    const jobId = jobRes.body.data.id;

    // ACTIVE 구직자는 JOB_MATCH 알림 1건 수신
    const activeNotifs = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${activeWorkerToken}`)
      .expect(200);
    const matchNotifs = activeNotifs.body.data.items.filter(
      (n: { type: string; referenceId: string }) => n.type === 'JOB_MATCH' && n.referenceId === jobId,
    );
    expect(matchNotifs).toHaveLength(1);

    // PAUSED 구직자는 미수신
    const pausedNotifs = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${pausedWorkerToken}`)
      .expect(200);
    const pausedMatches = pausedNotifs.body.data.items.filter(
      (n: { type: string; referenceId: string }) => n.type === 'JOB_MATCH' && n.referenceId === jobId,
    );
    expect(pausedMatches).toHaveLength(0);

    // 동일 공고 매칭 재실행 시 dedupeKey로 중복 알림 0건 차단!
    const dupRun = await notificationsService.notifyMatchingWorkersForJob(jobId);
    expect(dupRun.notifiedCount).toBe(0);
  });
});
