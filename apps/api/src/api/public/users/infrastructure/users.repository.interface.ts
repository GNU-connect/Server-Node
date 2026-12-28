import { User } from 'src/api/public/users/domain/entities/users.entity';

export abstract class IUsersRepository {
  abstract save(user: Partial<User>): Promise<User>;

  abstract findById(userId: string): Promise<User | null>;
}
