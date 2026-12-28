import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Test, TestingModule } from '@nestjs/testing';
import { CampusesService } from 'src/api/public/campuses/application/campuses.service';
import { ICampusesRepository } from 'src/api/public/campuses/infrastructure/campuses.repository.interface';

const makeCampus = (id: number, name: string) => ({
  id,
  name,
  thumbnailUrl: `https://example.com/campus-${id}.jpg`,
});

describe('CampusesService', () => {
  let service: CampusesService;
  let campusesRepository: { findAllByIdIn: jest.Mock; findById: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CampusesService,
        {
          provide: ICampusesRepository,
          useValue: { findAllByIdIn: jest.fn(), findById: jest.fn() },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get(CampusesService);
    campusesRepository = module.get(ICampusesRepository);
  });

  describe('findAll', () => {
    it('서비스 대상 캠퍼스 ID로 조회해 목록을 반환한다', async () => {
      campusesRepository.findAllByIdIn.mockResolvedValue([makeCampus(1, '가좌캠퍼스')]);

      const result = await service.findAll();

      expect(campusesRepository.findAllByIdIn).toHaveBeenCalledWith([1, 2, 3, 4]);
      expect(result).toEqual({ campuses: [makeCampus(1, '가좌캠퍼스')] });
    });
  });

  describe('findById', () => {
    it('캠퍼스를 결과 객체로 반환한다', async () => {
      campusesRepository.findById.mockResolvedValue(makeCampus(1, '가좌캠퍼스'));

      const result = await service.findById(1);

      expect(campusesRepository.findById).toHaveBeenCalledWith(1);
      expect(result).toEqual(makeCampus(1, '가좌캠퍼스'));
    });

    it('캠퍼스가 없으면 null을 반환한다', async () => {
      campusesRepository.findById.mockResolvedValue(null);

      const result = await service.findById(999);

      expect(result).toBeNull();
    });
  });
});
