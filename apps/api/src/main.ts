import { healthResponse } from '@lamma/validation';
import 'reflect-metadata';
import { Controller, Get, Header, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { environment } from '@lamma/config';
@Controller()
class HealthController {
  @Get('health')
  @Header('Cache-Control', 'no-store')
  health() {
    return healthResponse.parse({ status: 'ok', service: 'api' });
  }
}
@Module({ controllers: [HealthController] })
class ApiModule {}
const { port } = environment('api');
const app = await NestFactory.create(ApiModule, { logger: ['error', 'warn'] });
app.setGlobalPrefix('api/v1', { exclude: ['health'] });
await app.listen(port, '127.0.0.1');
