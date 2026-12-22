import { Department } from 'src/api/public/departments/domain/entities/department.entity';

export abstract class IDepartmentsRepository {
  abstract findById(departmentId: number): Promise<Department | null>;

  abstract findByCollegeId(
    collegeId: number,
    page: number,
    limit: number,
  ): Promise<[Department[], number]>;
}
