import { Injectable } from '@nestjs/common';
import { CampusItemResult } from 'src/api/public/campuses/application/dtos/results/campus-list-result.dto';
import { CollegeItemResult } from 'src/api/public/colleges/application/dtos/results/college-list-result.dto';
import { DepartmentDetailResult } from 'src/api/public/departments/application/dtos/results/department-detail-result.dto';
import { UpsertDepartmentResult } from 'src/api/public/users/application/dtos/results/upsert-department-result.dto';
import { UserProfileResult } from 'src/api/public/users/application/dtos/results/user-profile-result.dto';
import { User } from 'src/api/public/users/domain/entities/users.entity';
import { IUsersRepository } from 'src/api/public/users/infrastructure/users.repository.interface';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: IUsersRepository) {}

  public findOne(userId: string): Promise<User | null> {
    return this.usersRepository.findById(userId);
  }

  public createProfileResult(
    user: User,
    campus: CampusItemResult | null,
    college: CollegeItemResult | null,
    department: DepartmentDetailResult | null,
  ): UserProfileResult {
    return {
      userId: user.id,
      campus: campus
        ? {
            id: campus.id,
            name: campus.name,
          }
        : null,
      college: college
        ? {
            id: college.id,
            name: college.name,
          }
        : null,
      department: department
        ? {
            id: department.id,
            name: department.name,
          }
        : null,
    };
  }

  public async upsert(
    userId: string,
    campusId: number,
    departmentId: number,
  ): Promise<UpsertDepartmentResult> {
    const user = new User();

    user.updateProfile(userId, campusId, departmentId);

    const userResult = await this.usersRepository.save(user);

    return {
      userId: userResult.id,
      campusId: userResult.campusId,
      departmentId: userResult.departmentId,
    };
  }
}
