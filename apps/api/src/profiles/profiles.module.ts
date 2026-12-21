import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProfilesController } from './profiles.controller';
import { SafetyReportsController } from '../safety/reports.controller';
@Module({ imports: [AuthModule], controllers: [ProfilesController, SafetyReportsController] })
export class ProfilesModule {}
