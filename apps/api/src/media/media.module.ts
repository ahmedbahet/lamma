import { GalleryController } from './gallery.controller';
import { DeliveryController } from './delivery.controller';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaController } from './media.controller';
@Module({
  imports: [AuthModule],
  controllers: [MediaController, DeliveryController, GalleryController],
})
export class MediaModule {}
