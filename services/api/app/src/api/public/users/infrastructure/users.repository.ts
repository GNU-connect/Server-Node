import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from 'src/api/public/users/domain/entities/users.entity';
import { IUsersRepository } from 'src/api/public/users/infrastructure/users.repository.interface';

@Injectable()
export class UsersRepository implements IUsersRepository {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  save(user: Partial<User>): Promise<User> {
    return this.usersRepository.save(user);
  }

  findById(userId: string): Promise<User | null> {
    return this.usersRepository.findOneBy({
      id: userId,
    });
  }
}
