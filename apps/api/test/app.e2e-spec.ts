import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('LevelUp e2e (login → start subject)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('health', () => {
    return request(app.getHttpServer()).get('/health').expect(200);
  });

  it('admin login', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/admin/login')
      .send({ email: 'school@demo.local', password: 'admin123' })
      .expect(201);
    expect(res.body.accessToken).toBeDefined();
  });

  it('student login and start attempt', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/student/login')
      .send({ schoolCode: 'demo', registrationId: 'STU5001' })
      .expect(201);

    const token = login.body.accessToken as string;
    expect(token).toBeDefined();

    const dash = await request(app.getHttpServer())
      .get('/student/dashboard')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(dash.body.assessment).toBeDefined();

    const start = await request(app.getHttpServer())
      .post('/attempts/start')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(201);
    expect(start.body.attempt || start.body.completed).toBeTruthy();
  });
});
