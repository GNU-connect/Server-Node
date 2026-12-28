import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';

export abstract class ICafeteriasRepository {
  abstract findById(cafeteriaId: number): Promise<Cafeteria | null>;

  abstract findByCampusId(campusId: number): Promise<Cafeteria[]>;
}
