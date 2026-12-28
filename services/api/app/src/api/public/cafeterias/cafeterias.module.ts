import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CafeteriaMessageFactory } from 'src/api/public/cafeterias/presentation/cafeteria-message.factory';
import { CafeteriaDietsRepository } from 'src/api/public/cafeterias/infrastructure/cafeteria-diets.repository';
import { ICafeteriaDietsRepository } from 'src/api/public/cafeterias/infrastructure/cafeteria-diets.repository.interface';
import { CafeteriasRepository } from 'src/api/public/cafeterias/infrastructure/cafeterias.repository';
import { ICafeteriasRepository } from 'src/api/public/cafeterias/infrastructure/cafeterias.repository.interface';
import { CafeteriaDiet } from 'src/api/public/cafeterias/domain/entities/cafeteria-diet.entity';
import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';
import { CampusesModule } from 'src/api/public/campuses/campuses.module';
import { CampusMessageFactory } from 'src/api/public/campuses/presentation/campus-message.factory';
import { CafeteriasNativeController } from 'src/api/public/cafeterias/presentation/cafeterias-native.controller';
import { CafeteriasKakaoController } from 'src/api/public/cafeterias/presentation/cafeterias-kakao.controller';
import { CafeteriasService } from 'src/api/public/cafeterias/application/cafeterias.service';

@Module({
  imports: [CampusesModule, TypeOrmModule.forFeature([Cafeteria, CafeteriaDiet])],
  controllers: [CafeteriasKakaoController, CafeteriasNativeController],
  providers: [
    CafeteriasService,
    { provide: ICafeteriasRepository, useClass: CafeteriasRepository },
    { provide: ICafeteriaDietsRepository, useClass: CafeteriaDietsRepository },
    CafeteriaMessageFactory,
    CampusMessageFactory,
  ],
  exports: [CafeteriasService],
})
export class CafeteriasModule {}
