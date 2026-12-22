import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Department } from 'src/api/public/departments/domain/entities/department.entity';
import { Repository } from 'typeorm';
import { IDepartmentsRepository } from 'src/api/public/departments/infrastructure/departments.repository.interface';

@Injectable()
export class DepartmentsRepository implements IDepartmentsRepository {
  constructor(
    @InjectRepository(Department)
    private readonly departmentsRepository: Repository<Department>,
  ) {}

  findById(departmentId: number): Promise<Department | null> {
    return this.departmentsRepository.findOneBy({
      id: departmentId,
    });
  }

  findByCollegeId(collegeId: number, page: number, limit: number): Promise<[Department[], number]> {
    return this.departmentsRepository.findAndCount({
      where: {
        collegeId,
      },
      order: {
        name: 'ASC',
      },
      take: limit,
      skip: limit * (page - 1),
    });
  }
}
