import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Campus } from 'src/api/public/campuses/domain/entities/campus.entity';
import { In, Repository } from 'typeorm';
import { ICampusesRepository } from 'src/api/public/campuses/infrastructure/campuses.repository.interface';

@Injectable()
export class CampusesRepository implements ICampusesRepository {
  constructor(
    @InjectRepository(Campus)
    private readonly campusesRepository: Repository<Campus>,
  ) {}

  findAllByIdIn(campusIds: number[]): Promise<Campus[]> {
    return this.campusesRepository.find({
      where: {
        id: In(campusIds),
      },
    });
  }

  findById(campusId: number): Promise<Campus | null> {
    return this.campusesRepository.findOneBy({
      id: campusId,
    });
  }
}
