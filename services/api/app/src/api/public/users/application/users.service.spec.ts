import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from 'src/api/public/users/application/users.service';
import { User } from 'src/api/public/users/domain/entities/users.entity';
import { IUsersRepository } from 'src/api/public/users/infrastructure/users.repository.interface';

const makeUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'kakao-user-id',
    campusId: 1,
    departmentId: 10,
    ...overrides,
  } as User);

const campus = { id: 1, name: '가좌캠퍼스', thumbnailUrl: 'https://example.com/campus.jpg' };
const department = {
  id: 10,
  name: '컴퓨터공학부',
  collegeId: 3,
  parentDepartmentId: null,
};
const college = { id: 3, name: '공과대학', thumbnailUrl: 'https://example.com/college.jpg' };

describe('UsersService', () => {
  let service: UsersService;
  let usersRepository: jest.Mocked<IUsersRepository>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: IUsersRepository,
          useValue: {
            findById: jest.fn(),
            save: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    usersRepository = module.get(IUsersRepository);
  });

  describe('findOne', () => {
    it('userId로 사용자를 조회한다', async () => {
      const user = makeUser();
      usersRepository.findById.mockResolvedValue(user);

      const result = await service.findOne('kakao-user-id');

      expect(usersRepository.findById).toHaveBeenCalledWith('kakao-user-id');
      expect(result).toBe(user);
    });

    it('존재하지 않는 사용자면 null을 반환한다', async () => {
      usersRepository.findById.mockResolvedValue(null);

      const result = await service.findOne('unknown-id');

      expect(result).toBeNull();
    });
  });

  describe('createProfileResult', () => {
    it('사용자 프로필을 구조화된 값으로 반환한다', () => {
      const user = makeUser();

      const result = service.createProfileResult(user, campus, college, department);

      expect(result).toEqual({
        userId: 'kakao-user-id',
        campus: {
          id: 1,
          name: '가좌캠퍼스',
        },
        college: {
          id: 3,
          name: '공과대학',
        },
        department: {
          id: 10,
          name: '컴퓨터공학부',
        },
      });
    });

    it('캠퍼스와 학과가 없으면 null로 반환한다', () => {
      const user = makeUser();

      const result = service.createProfileResult(user, null, null, null);

      expect(result).toEqual({
        userId: 'kakao-user-id',
        campus: null,
        college: null,
        department: null,
      });
    });
  });

  describe('upsert', () => {
    it('userId와 campusId, departmentId로 사용자 학과 정보를 저장한다', async () => {
      const user = makeUser({ campusId: 2, departmentId: 20 });
      usersRepository.save.mockResolvedValue(user);

      const result = await service.upsert('kakao-user-id', 2, 20);

      expect(usersRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'kakao-user-id',
          campusId: 2,
          departmentId: 20,
        }),
      );
      expect(result).toEqual({
        userId: user.id,
        campusId: user.campusId,
        departmentId: user.departmentId,
      });
    });
  });
});
