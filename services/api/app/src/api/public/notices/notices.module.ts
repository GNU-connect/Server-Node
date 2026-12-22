import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepartmentsModule } from 'src/api/public/departments/departments.module';
import { CommonMessageFactory } from 'src/api/public/common/presentation/common-message.factory';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';
import { Notice } from 'src/api/public/notices/domain/entities/notice.entity';
import { NoticeCategoriesRepository } from 'src/api/public/notices/infrastructure/notice-categories.repository';
import { INoticeCategoriesRepository } from 'src/api/public/notices/infrastructure/notice-categories.repository.interface';
import { NoticeMessageFactory } from 'src/api/public/notices/presentation/notice-message.factory';
import { NoticesRepository } from 'src/api/public/notices/infrastructure/notices.repository';
import { INoticesRepository } from 'src/api/public/notices/infrastructure/notices.repository.interface';
import { NoticesKakaoController } from 'src/api/public/notices/presentation/notices-kakao.controller';
import { NoticesService } from 'src/api/public/notices/application/notices.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notice, NoticeCategory]), DepartmentsModule],
  controllers: [NoticesKakaoController],
  providers: [
    NoticesService,
    { provide: INoticesRepository, useClass: NoticesRepository },
    { provide: INoticeCategoriesRepository, useClass: NoticeCategoriesRepository },
    NoticeMessageFactory,
    CommonMessageFactory,
  ],
  exports: [NoticesService],
})
export class NoticesModule {}
