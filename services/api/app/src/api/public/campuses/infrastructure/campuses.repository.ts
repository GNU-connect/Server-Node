import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Campus } from 'src/api/public/campuses/domain/entities/campus.entity';
import { In, Repository } from 'typeorm';

@Injectable()
export class CampusesRepository {
  constructor(
    @InjectRepository(Campus)
    private readonly campusesRepository: Repository<Campus>,
  ) {}

  findAllByIdIn(campusIds: number[]): Promise<Campus[]> {
    return this.campusesRepository.find({
      select: ['id', 'name', 'thumbnailUrl'],
      where: {
        id: In(campusIds),
      },
    });
  }

  findById(campusId: number): Promise<Campus | null> {
    return this.campusesRepository.findOne({
      select: ['id', 'name', 'thumbnailUrl'],
      where: {
        id: campusId,
      },
    });
  }
}
