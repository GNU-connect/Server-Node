import { DietTime } from 'src/api/public/cafeterias/application/utils/time';
import { CafeteriaDiet } from 'src/api/public/cafeterias/domain/entities/cafeteria-diet.entity';

export abstract class ICafeteriaDietsRepository {
  abstract findByCafeteriaIdAndDateAndTime(
    cafeteriaId: number,
    date: Date,
    time: DietTime,
  ): Promise<CafeteriaDiet[]>;
}
