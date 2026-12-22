import { Test, TestingModule } from '@nestjs/testing';
import { INoticeCategoriesRepository } from 'src/api/public/notices/infrastructure/notice-categories.repository.interface';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';
import { Notice } from 'src/api/public/notices/domain/entities/notice.entity';
import { INoticesRepository } from 'src/api/public/notices/infrastructure/notices.repository.interface';
import { NoticesService } from 'src/api/public/notices/application/notices.service';

const makeCategory = (overrides: Partial<NoticeCategory> = {}): NoticeCategory =>
  ({
    id: 1,
    departmentId: 117,
    category: '학사',
    mi: 100,
    bbsId: 200,
    lastNttSn: 0,
    updatedAt: new Date(),
    department: { id: 117, name: '학교', departmentEn: 'main', parentDepartmentId: null },
    notices: [],
    ...overrides,
  } as NoticeCategory);

const makeNotice = (overrides: Partial<Notice> = {}): Notice =>
  ({
    id: 1,
    categoryId: 1,
    title: '공지사항 제목',
    nttSn: 1000,
    createdAt: new Date('2024-06-01'),
    ...overrides,
  } as Notice);

const makeDepartment = (
  overrides: Partial<{ id: number; parentDepartmentId: number | null }> = {},
) => ({
  id: 10,
  name: '컴퓨터공학부',
  parentDepartmentId: null as number | null,
  collegeId: 3,
  ...overrides,
});

describe('NoticesService', () => {
  let service: NoticesService;
  let noticesRepository: jest.Mocked<INoticesRepository>;
  let noticeCategoriesRepository: jest.Mocked<INoticeCategoriesRepository>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NoticesService,
        {
          provide: INoticesRepository,
          useValue: {
            findRecentByCategoryIds: jest.fn(),
          },
        },
        {
          provide: INoticeCategoriesRepository,
          useValue: {
            findByDepartmentIdAndCategories: jest.fn(),
            findByDepartmentIds: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<NoticesService>(NoticesService);
    noticesRepository = module.get(INoticesRepository);
    noticeCategoriesRepository = module.get(INoticeCategoriesRepository);
  });

  describe('getUniversityNotices', () => {
    it('카테고리가 없으면 빈 목록을 반환한다', async () => {
      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([]);

      const result = await service.getUniversityNotices();

      expect(result.categories).toHaveLength(0);
    });

    it('공지사항이 없으면 빈 목록을 반환한다', async () => {
      const category = makeCategory({ id: 1, category: '학사' });
      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      const result = await service.getUniversityNotices();

      expect(result.categories).toHaveLength(0);
    });

    it('공지가 있으면 카테고리별 공지 목록을 반환한다', async () => {
      const category = makeCategory({ id: 1, category: '학사' });
      const notice = makeNotice({ categoryId: 1 });
      const noticeMap = new Map([[1, [notice]]]);

      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(noticeMap);

      const result = await service.getUniversityNotices();

      expect(result.categories).toEqual([
        {
          category: category.category,
          mi: category.mi,
          bbsId: category.bbsId,
          departmentName: category.department.name,
          departmentEn: category.department.departmentEn,
          notices: [
            {
              title: notice.title,
              nttSn: notice.nttSn,
              createdAt: notice.createdAt,
            },
          ],
        },
      ]);
    });

    it('TARGET_CATEGORIES 순서대로 Map이 구성된다', async () => {
      const TARGET_CATEGORIES = ['기관', '채용', '장학', '외부기관 행사', '학사'];
      const categories = TARGET_CATEGORIES.map((cat, idx) =>
        makeCategory({ id: idx + 1, category: cat }),
      );
      const noticeMap = new Map(
        categories.map(cat => [cat.id, [makeNotice({ categoryId: cat.id })]]),
      );

      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue(categories);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(noticeMap);

      const result = await service.getUniversityNotices();

      const keys = result.categories.map(c => c.category);
      expect(keys).toEqual(TARGET_CATEGORIES);
    });

    it('공지가 없는 카테고리는 Map에서 제외된다', async () => {
      const catWithNotices = makeCategory({ id: 1, category: '학사' });
      const catWithoutNotices = makeCategory({ id: 2, category: '채용' });
      const noticeMap = new Map([[1, [makeNotice({ categoryId: 1 })]]]);

      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([
        catWithNotices,
        catWithoutNotices,
      ]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(noticeMap);

      const result = await service.getUniversityNotices();

      expect(result.categories).toHaveLength(1);
      expect(result.categories[0].category).toBe(catWithNotices.category);
    });

    it('department_id 117로 카테고리를 조회한다', async () => {
      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([]);

      await service.getUniversityNotices();

      expect(noticeCategoriesRepository.findByDepartmentIdAndCategories).toHaveBeenCalledWith(
        117,
        expect.any(Array),
      );
    });

    it('기본 limitPerCategory 10으로 공지사항을 조회한다', async () => {
      const category = makeCategory({ id: 1, category: '학사' });
      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      await service.getUniversityNotices();

      expect(noticesRepository.findRecentByCategoryIds).toHaveBeenCalledWith([1], 10);
    });

    it('limitPerCategory 옵션으로 카테고리별 조회 개수를 변경한다', async () => {
      const category = makeCategory({ id: 1, category: '학사' });
      noticeCategoriesRepository.findByDepartmentIdAndCategories.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      await service.getUniversityNotices({ limitPerCategory: 10 });

      expect(noticesRepository.findRecentByCategoryIds).toHaveBeenCalledWith([1], 10);
    });
  });

  describe('getDepartmentNotices', () => {
    it('카테고리가 없으면 빈 목록을 반환한다', async () => {
      const department = makeDepartment();
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([]);

      const result = await service.getDepartmentNotices(department);

      expect(result.categories).toHaveLength(0);
    });

    it('공지사항이 없으면 빈 목록을 반환한다', async () => {
      const department = makeDepartment();
      const category = makeCategory({ id: 1 });
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      const result = await service.getDepartmentNotices(department);

      expect(result.categories).toHaveLength(0);
    });

    it('공지가 있으면 카테고리별 공지 목록을 반환한다', async () => {
      const department = makeDepartment();
      const category = makeCategory({ id: 1 });
      const noticeMap = new Map([[1, [makeNotice()]]]);

      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(noticeMap);

      const result = await service.getDepartmentNotices(department);

      expect(result.categories).toHaveLength(1);
    });

    it('parentDepartmentId가 있으면 departmentIds에 부모 학과 ID도 포함된다', async () => {
      const department = makeDepartment({ parentDepartmentId: 5 });
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([]);

      await service.getDepartmentNotices(department);

      expect(noticeCategoriesRepository.findByDepartmentIds).toHaveBeenCalledWith(
        expect.arrayContaining([10, 5]),
      );
    });

    it('parentDepartmentId가 없으면 자신의 학과 ID만 포함된다', async () => {
      const department = makeDepartment({ parentDepartmentId: null });
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([]);

      await service.getDepartmentNotices(department);

      expect(noticeCategoriesRepository.findByDepartmentIds).toHaveBeenCalledWith([10]);
    });

    it('기본 limitPerCategory 10으로 학과 공지사항을 조회한다', async () => {
      const department = makeDepartment();
      const category = makeCategory({ id: 1 });
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      await service.getDepartmentNotices(department);

      expect(noticesRepository.findRecentByCategoryIds).toHaveBeenCalledWith([1], 10);
    });

    it('limitPerCategory 옵션으로 학과 공지사항 조회 개수를 변경한다', async () => {
      const department = makeDepartment();
      const category = makeCategory({ id: 1 });
      noticeCategoriesRepository.findByDepartmentIds.mockResolvedValue([category]);
      noticesRepository.findRecentByCategoryIds.mockResolvedValue(new Map());

      await service.getDepartmentNotices(department, { limitPerCategory: 10 });

      expect(noticesRepository.findRecentByCategoryIds).toHaveBeenCalledWith([1], 10);
    });
  });
});
