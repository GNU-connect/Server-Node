import { Controller, Post, UseFilters, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiSkillBody } from 'src/api/common/decorators/api-skill-body.decorator';
import { ResponseDTO } from 'src/api/common/dtos/response.dto';
import { OpenBuilderExceptionFilter } from 'src/api/common/filters/open-builder-exception.filter';
import { DepartmentsService } from 'src/api/public/departments/application/departments.service';
import { CommonMessageFactory } from 'src/api/public/common/presentation/common-message.factory';
import { NoticeMessageFactory } from 'src/api/public/notices/presentation/notice-message.factory';
import { CurrentUser } from 'src/api/public/users/presentation/decorators/current-user.decorator';
import { FetchCurrentUser } from 'src/api/public/users/presentation/decorators/fetch-current-user.decorator';
import { User } from 'src/api/public/users/domain/entities/users.entity';
import { ListDepartmentNoticeRequestDto } from './dtos/requests/list-department-notice-request.dto';
import { ListUniversityNoticeRequestDto } from './dtos/requests/list-university-notice-request.dto';
import { KakaoAuthGuard } from 'src/api/public/users/presentation/guards/kakao-auth.guard';
import { NoticesService } from 'src/api/public/notices/application/notices.service';
import { KAKAO_NOTICE_CAROUSEL_ITEM_LIMIT } from 'src/api/common/presentation/kakao.constants';

@ApiTags('notices')
@Controller('notices')
@UseGuards(KakaoAuthGuard)
@UseFilters(OpenBuilderExceptionFilter)
export class NoticesKakaoController {
  constructor(
    private readonly noticesService: NoticesService,
    private readonly noticeMessageFactory: NoticeMessageFactory,
    private readonly commonMessageFactory: CommonMessageFactory,
    private readonly departmentsService: DepartmentsService,
  ) {}

  @Post('university')
  @ApiSkillBody(ListUniversityNoticeRequestDto)
  async listUniversityNotices() {
    const result = await this.noticesService.getUniversityNotices({
      limitPerCategory: KAKAO_NOTICE_CAROUSEL_ITEM_LIMIT,
    });

    if (result.categories.length === 0) {
      const template = this.commonMessageFactory.createSimpleText('현재 등록된 공지사항이 없어!');
      return new ResponseDTO(template);
    }

    const template = this.noticeMessageFactory.createUniversityNoticeCarousel(result);
    return new ResponseDTO(template);
  }

  @Post('department')
  @FetchCurrentUser()
  @ApiSkillBody(ListDepartmentNoticeRequestDto)
  async listDepartmentNotices(@CurrentUser() user: User) {
    const department = user.departmentId
      ? await this.departmentsService.findById(user.departmentId)
      : null;

    if (!department) {
      const template = this.commonMessageFactory.createDepartmentAuthRequiredMessage();
      return new ResponseDTO(template);
    }

    const result = await this.noticesService.getDepartmentNotices(department, {
      limitPerCategory: KAKAO_NOTICE_CAROUSEL_ITEM_LIMIT,
    });

    if (result.categories.length === 0) {
      const template = this.commonMessageFactory.createSimpleText('현재 등록된 공지사항이 없어!');
      return new ResponseDTO(template);
    }

    const template = this.noticeMessageFactory.createDepartmentNoticeCarousel(result);
    return new ResponseDTO(template);
  }
}
