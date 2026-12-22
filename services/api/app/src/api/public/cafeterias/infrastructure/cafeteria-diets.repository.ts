import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DietTime } from 'src/api/public/cafeterias/application/utils/time';
import { CafeteriaDiet } from 'src/api/public/cafeterias/domain/entities/cafeteria-diet.entity';
import { Repository } from 'typeorm';
import { ICafeteriaDietsRepository } from 'src/api/public/cafeterias/infrastructure/cafeteria-diets.repository.interface';

@Injectable()
export class CafeteriaDietsRepository implements ICafeteriaDietsRepository {
  constructor(
    @InjectRepository(CafeteriaDiet)
    private readonly cafeteriaDietRepository: Repository<CafeteriaDiet>,
  ) {}

  findByCafeteriaIdAndDateAndTime(
    cafeteriaId: number,
    date: Date,
    time: DietTime,
  ): Promise<CafeteriaDiet[]> {
    return this.cafeteriaDietRepository.find({
      where: {
        cafeteriaId,
        date,
        time,
      },
    });
  }
}
