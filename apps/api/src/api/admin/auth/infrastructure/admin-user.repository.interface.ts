import { AdminUser } from 'src/api/admin/auth/domain/entities/admin-user.entity';

export abstract class IAdminUserRepository {
  abstract findByEmail(email: string): Promise<AdminUser | null>;

  /**
   * 한 번의 UPDATE로 올린다. 동시 요청이 와도 횟수가 유실되지 않는다.
   * 이미 잠긴 계정이면 아무것도 올리지 않고 null을 돌려준다. 아니면 올라간 값을 돌려준다.
   */
  abstract incrementFailedLogins(id: number, now: Date): Promise<number | null>;

  abstract lock(id: number, until: Date): Promise<void>;

  /** 잠겨 있지 않을 때만 실패 기록을 지운다. 그 사이 잠겼다면 false. */
  abstract clearFailuresIfUnlocked(id: number, now: Date): Promise<boolean>;
}
