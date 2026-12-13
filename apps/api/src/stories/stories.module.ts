import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StoriesController } from './stories.controller';

@Module({ imports: [AuthModule], controllers: [StoriesController] })
export class StoriesModule {}
