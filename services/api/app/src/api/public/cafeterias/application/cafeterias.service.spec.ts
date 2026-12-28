import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CafeteriaDiet } from 'src/api/public/cafeterias/domain/entities/cafeteria-diet.entity';
import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';
import { ICafeteriaDietsRepository } from 'src/api/public/cafeterias/infrastructure/cafeteria-diets.repository.interface';
import { ICafeteriasRepository } from 'src/api/public/cafeterias/infrastructure/cafeterias.repository.interface';
import { ICampusesRepository } from 'src/api/public/campuses/infrastructure/campuses.repository.interface';
import { CafeteriasService } from 'src/api/public/cafeterias/application/cafeterias.service';

const makeCafeteria = (overrides: Partial<Cafeteria> = {}): Cafeteria =>
  ({
    id: 1,
    name: '제1학생회관',
    thumbnailUrl: 'https://example.com/thumb.jpg',
    campusId: 1,
    ...overrides,
  } as Cafeteria);

const campus = { id: 1, name: '가좌캠퍼스', thumbnailUrl: 'https://example.com/campus.jpg' };

describe('CafeteriasService', () => {
  let service: CafeteriasService;
  let cafeteriasRepository: jest.Mocked<ICafeteriasRepository>;
  let cafeteriaDietsRepository: jest.Mocked<ICafeteriaDietsRepository>;
  let campusesRepository: { findById: jest.Mock };
  let cacheManager: { get: jest.Mock; set: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CafeteriasService,
        {
          provide: ICafeteriasRepository,
          useValue: {
            findByCampusId: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: ICafeteriaDietsRepository,
          useValue: {
            findByCafeteriaIdAndDateAndTime: jest.fn(),
          },
        },
        {
          provide: ICampusesRepository,
          useValue: { findById: jest.fn().mockResolvedValue(campus) },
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

    service = module.get<CafeteriasService>(CafeteriasService);
    cafeteriasRepository = module.get(ICafeteriasRepository);
    cafeteriaDietsRepository = module.get(ICafeteriaDietsRepository);
    campusesRepository = module.get(ICampusesRepository);
    cacheManager = module.get(CACHE_MANAGER);
  });

  describe('getCafeterias', () => {
    it('캠퍼스 ID로 식당 목록을 반환한다', async () => {
      const cafeterias = [makeCafeteria()];
      cafeteriasRepository.findByCampusId.mockResolvedValue(cafeterias);

      const result = await service.getCafeterias(1);

      expect(cafeteriasRepository.findByCampusId).toHaveBeenCalledWith(1);
      expect(result.cafeterias).toEqual([
        {
          id: 1,
          name: '제1학생회관',
          thumbnailUrl: 'https://example.com/thumb.jpg',
          campus: {
            id: 1,
            name: '가좌캠퍼스',
            thumbnailUrl: 'https://example.com/campus.jpg',
          },
        },
      ]);
    });

    it('캠퍼스 정보는 CampusesRepository로 조회한다', async () => {
      cafeteriasRepository.findByCampusId.mockResolvedValue([makeCafeteria()]);

      await service.getCafeterias(1);

      expect(campusesRepository.findById).toHaveBeenCalledWith(1);
    });

    it('식당이 없으면 캠퍼스를 조회하지 않고 빈 목록을 반환한다', async () => {
      cafeteriasRepository.findByCampusId.mockResolvedValue([]);

      const result = await service.getCafeterias(1);

      expect(result).toEqual({ cafeterias: [] });
      expect(campusesRepository.findById).not.toHaveBeenCalled();
    });

    it('캠퍼스를 찾을 수 없으면 NotFoundException을 던진다', async () => {
      cafeteriasRepository.findByCampusId.mockResolvedValue([makeCafeteria()]);
      campusesRepository.findById.mockResolvedValue(null);

      await expect(service.getCafeterias(1)).rejects.toThrow(NotFoundException);
    });

    it('cache hit이면 DB 조회 없이 캐시 값을 반환한다', async () => {
      const cachedResult = { cafeterias: [makeCafeteria()] };
      cacheManager.get.mockResolvedValue(cachedResult);

      const result = await service.getCafeterias(1);

      expect(result).toBe(cachedResult);
      expect(cafeteriasRepository.findByCampusId).not.toHaveBeenCalled();
    });
  });

  describe('getCafeteriaDiet', () => {
    it('식당 정보와 식단 목록을 포함한 결과를 반환한다', async () => {
      const date = new Date('2026-04-21T00:00:00.000Z');
      const cafeteria = makeCafeteria({ id: 5 });
      const diets: CafeteriaDiet[] = [
        {
          id: 1,
          cafeteriaId: 5,
          dishName: '김치찌개',
          dishCategory: '한식',
          dishType: '국',
        } as any,
      ];
      cafeteriasRepository.findById.mockResolvedValue(cafeteria);
      cafeteriaDietsRepository.findByCafeteriaIdAndDateAndTime.mockResolvedValue(diets);

      const result = await service.getCafeteriaDiet(5, date, '점심');

      expect(result.cafeteria).toEqual({
        id: 5,
        name: '제1학생회관',
        thumbnailUrl: 'https://example.com/thumb.jpg',
        campus: {
          id: 1,
          name: '가좌캠퍼스',
          thumbnailUrl: 'https://example.com/campus.jpg',
        },
      });
      expect(result.menuGroups).toEqual([
        {
          category: '한식',
          items: ['김치찌개'],
        },
      ]);
      expect(result.time).toBe('점심');
      expect(result.date).toBe(date);
      expect(cafeteriaDietsRepository.findByCafeteriaIdAndDateAndTime).toHaveBeenCalledWith(
        5,
        date,
        '점심',
      );
    });

    it('식단을 카테고리 우선순위에 따라 그룹화한다', async () => {
      const date = new Date('2026-04-21T00:00:00.000Z');
      const cafeteria = makeCafeteria();
      const diets: CafeteriaDiet[] = [
        {
          id: 1,
          cafeteriaId: 1,
          dishName: '김치찌개',
          dishCategory: '한식',
          dishType: '국',
        } as any,
        {
          id: 2,
          cafeteriaId: 1,
          dishName: '된장국',
          dishCategory: null,
          dishType: '국',
        } as any,
        {
          id: 3,
          cafeteriaId: 1,
          dishName: '잡곡밥',
          dishCategory: null,
          dishType: null,
        } as any,
        {
          id: 4,
          cafeteriaId: 1,
          dishName: '제육볶음',
          dishCategory: '한식',
          dishType: '볶음',
        } as any,
      ];
      cafeteriasRepository.findById.mockResolvedValue(cafeteria);
      cafeteriaDietsRepository.findByCafeteriaIdAndDateAndTime.mockResolvedValue(diets);

      const result = await service.getCafeteriaDiet(1, date, '점심');

      expect(result.menuGroups).toEqual([
        {
          category: '한식',
          items: ['김치찌개', '제육볶음'],
        },
        {
          category: '국',
          items: ['된장국'],
        },
        {
          category: '',
          items: ['잡곡밥'],
        },
      ]);
    });

    it('식당을 찾을 수 없으면 NotFoundException을 던진다', async () => {
      const date = new Date('2026-04-21T00:00:00.000Z');
      cafeteriasRepository.findById.mockResolvedValue(null);
      cafeteriaDietsRepository.findByCafeteriaIdAndDateAndTime.mockResolvedValue([]);

      await expect(service.getCafeteriaDiet(999, date, '점심')).rejects.toThrow(NotFoundException);
    });

    it('cache miss이면 DB를 조회하고 결과를 캐시에 저장한다', async () => {
      const date = new Date('2026-04-21T00:00:00.000Z');
      cacheManager.get.mockResolvedValue(null);
      cafeteriasRepository.findById.mockResolvedValue(makeCafeteria());
      cafeteriaDietsRepository.findByCafeteriaIdAndDateAndTime.mockResolvedValue([]);

      const result = await service.getCafeteriaDiet(1, date, '점심');

      expect(cafeteriasRepository.findById).toHaveBeenCalledWith(1);
      expect(cacheManager.set).toHaveBeenCalledWith('diet:1:2026-04-21:점심', result);
    });
  });
});
