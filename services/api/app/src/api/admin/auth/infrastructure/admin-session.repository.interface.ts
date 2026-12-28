import { AdminSession } from 'src/api/admin/auth/domain/entities/admin-session.entity';

export abstract class IAdminSessionRepository {
  abstract create(adminUserId: number, tokenHash: string, expiresAt: Date): Promise<void>;

  abstract findByTokenHash(tokenHash: string): Promise<AdminSession | null>;

  abstract extend(id: number, expiresAt: Date): Promise<void>;

  abstract deleteById(id: number): Promise<void>;

  abstract deleteByTokenHash(tokenHash: string): Promise<void>;

  abstract deleteByAdminUserIdAndExpiresAtLessThanEqual(
    adminUserId: number,
    now: Date,
  ): Promise<void>;
}
