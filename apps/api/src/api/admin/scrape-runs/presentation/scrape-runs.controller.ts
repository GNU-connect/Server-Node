import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiAcceptedResponse, ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AdminSessionGuard } from 'src/api/admin/common/guards/admin-session.guard';
import {
  ScrapeRunsService,
  targetKey,
} from 'src/api/admin/scrape-runs/application/scrape-runs.service';
import { ScrapeRun } from 'src/api/admin/scrape-runs/domain/entities/scrape-run.entity';
import { ScrapeTargetMeta } from 'src/api/admin/scrape-runs/infrastructure/scrape-targets.repository.interface';
import { NativeResponseDto } from 'src/api/common/dtos/native-response.dto';
import { CreateScrapeRunRequestDto } from './dtos/requests/create-scrape-run-request.dto';
import { ListScrapeRunsQueryDto } from './dtos/requests/list-scrape-runs-query.dto';
import {
  CreateScrapeRunResponseDto,
  ScrapeRunListResponseDto,
  ScrapeRunResponseDto,
  ScraperStatusResponseDto,
} from './dtos/responses/scrape-run-response.dto';

const DEFAULT_PAGE_SIZE = 20;

@ApiTags('admin')
@ApiCookieAuth()
@Controller('admin')
@UseGuards(AdminSessionGuard)
export class ScrapeRunsController {
  constructor(private readonly scrapeRunsService: ScrapeRunsService) {}

  @Get('scrapers')
  @ApiOkResponse({ type: NativeResponseDto<ScraperStatusResponseDto[]> })
  async getScraperStatuses(): Promise<NativeResponseDto<ScraperStatusResponseDto[]>> {
    const statuses = await this.scrapeRunsService.getScraperStatuses();
    const data = statuses.map(status => ({
      type: status.type,
      latestRun: status.latestRun && ScrapeRunResponseDto.from(status.latestRun),
      lastSucceededRun:
        status.lastSucceededRun && ScrapeRunResponseDto.from(status.lastSucceededRun),
      targets: status.targets.map(item => ({
        target: item.target,
        targetName: item.targetName,
        latestRun: item.latestRun && ScrapeRunResponseDto.from(item.latestRun, item.targetMeta),
        lastSucceededRun:
          item.lastSucceededRun &&
          ScrapeRunResponseDto.from(item.lastSucceededRun, item.targetMeta),
      })),
    }));
    return new NativeResponseDto(data);
  }

  @Get('scrape-runs')
  @ApiOkResponse({ type: NativeResponseDto<ScrapeRunListResponseDto> })
  async getRuns(
    @Query() query: ListScrapeRunsQueryDto,
  ): Promise<NativeResponseDto<ScrapeRunListResponseDto>> {
    const result = await this.scrapeRunsService.getRuns({
      type: query.type,
      target: query.target,
      status: query.status,
      cursor: query.cursor,
      limit: query.limit ?? DEFAULT_PAGE_SIZE,
    });
    const metas = await this.scrapeRunsService.getTargetMetas(result.runs);
    return new NativeResponseDto({
      items: result.runs.map(run => ScrapeRunResponseDto.from(run, this.metaOf(metas, run))),
      nextCursor: result.nextCursor,
    });
  }

  @Get('scrape-runs/:id')
  @ApiOkResponse({ type: NativeResponseDto<ScrapeRunResponseDto> })
  async getRun(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<NativeResponseDto<ScrapeRunResponseDto>> {
    const run = await this.scrapeRunsService.getRun(id);
    const metas = await this.scrapeRunsService.getTargetMetas([run]);
    return new NativeResponseDto(ScrapeRunResponseDto.from(run, this.metaOf(metas, run)));
  }

  @Post('scrape-runs')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({
    type: NativeResponseDto<CreateScrapeRunResponseDto>,
    description: '수집 요청이 대기열에 등록됨. 배치가 폴링해 실행한다',
  })
  async requestRun(
    @Body() body: CreateScrapeRunRequestDto,
  ): Promise<NativeResponseDto<CreateScrapeRunResponseDto>> {
    const runs = await this.scrapeRunsService.requestRun(body.type, body.target);
    const metas = await this.scrapeRunsService.getTargetMetas(runs);
    return new NativeResponseDto(
      { runs: runs.map(run => ScrapeRunResponseDto.from(run, this.metaOf(metas, run))) },
      'Accepted',
      HttpStatus.ACCEPTED,
    );
  }

  private metaOf(metas: Map<string, ScrapeTargetMeta[]>, run: ScrapeRun): ScrapeTargetMeta[] {
    return run.target === null ? [] : (metas.get(targetKey(run.type, run.target)) ?? []);
  }
}
