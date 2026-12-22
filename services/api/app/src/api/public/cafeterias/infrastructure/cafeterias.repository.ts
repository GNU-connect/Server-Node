import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';
import { Repository } from 'typeorm';
import { ICafeteriasRepository } from 'src/api/public/cafeterias/infrastructure/cafeterias.repository.interface';

@Injectable()
export class CafeteriasRepository implements ICafeteriasRepository {
  constructor(
    @InjectRepository(Cafeteria)
    private readonly cafeteriaRepository: Repository<Cafeteria>,
  ) {}

  findById(cafeteriaId: number): Promise<Cafeteria | null> {
    return this.cafeteriaRepository.findOneBy({
      id: cafeteriaId,
    });
  }

  findByCampusId(campusId: number): Promise<Cafeteria[]> {
    return this.cafeteriaRepository.find({
      where: {
        campusId,
      },
      order: {
        name: 'ASC',
      },
    });
  }
}
