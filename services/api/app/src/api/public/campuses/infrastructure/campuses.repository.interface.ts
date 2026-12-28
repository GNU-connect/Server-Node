import { Campus } from 'src/api/public/campuses/domain/entities/campus.entity';

export abstract class ICampusesRepository {
  abstract findAllByIdIn(campusIds: number[]): Promise<Campus[]>;

  abstract findById(campusId: number): Promise<Campus | null>;
}
