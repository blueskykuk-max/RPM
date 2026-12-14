import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

export async function configureApp(app: import('@nestjs/common').INestApplication) {
  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: process.env.NODE_ENV === 'production' ? (process.env.WEB_URL ?? 'http://localhost:3000') : true,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('RPM (Right Person Matching) API')
    .setDescription('일용직 직거래 구인·구직 플랫폼 REST API 문서')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  return app;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await configureApp(app);

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`RPM API running on http://0.0.0.0:${port}/api/v1`);
  console.log(`Swagger UI available at http://localhost:${port}/api/docs`);
}

if (require.main === module) {
  bootstrap();
}
