import { College } from 'src/api/public/colleges/domain/entities/college.entity';

export abstract class ICollegesRepository {
  abstract findById(collegeId: number): Promise<College | null>;

  abstract findAll(page: number, limit: number): Promise<[College[], number]>;
}
