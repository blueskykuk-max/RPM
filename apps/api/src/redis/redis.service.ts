import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

interface MemoryEntry {
  value: string;
  expiresAt: number | null;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: Redis | null = null;
  private memoryStore = new Map<string, MemoryEntry>();
  private useMemory: boolean;

  constructor() {
    this.useMemory =
      process.env.USE_IN_MEMORY_STORE === 'true' ||
      process.env.REDIS_FALLBACK_MEMORY === 'true' ||
      process.env.NODE_ENV === 'test';

    if (!this.useMemory) {
      const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
      this.client = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      });
      this.client.on('error', () => {
        // Fallback silently if Redis is unreachable in local dev
        this.useMemory = true;
      });
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  private cleanupExpired(key: string) {
    const entry = this.memoryStore.get(key);
    if (entry && entry.expiresAt !== null && Date.now() > entry.expiresAt) {
      this.memoryStore.delete(key);
    }
  }

  async get(key: string): Promise<string | null> {
    if (!this.useMemory && this.client) {
      try {
        return await this.client.get(key);
      } catch {
        this.useMemory = true;
      }
    }
    this.cleanupExpired(key);
    return this.memoryStore.get(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.useMemory && this.client) {
      try {
        if (ttlSeconds) {
          await this.client.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch {
        this.useMemory = true;
      }
    }
    this.memoryStore.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    if (!this.useMemory && this.client) {
      try {
        await this.client.del(key);
        return;
      } catch {
        this.useMemory = true;
      }
    }
    this.memoryStore.delete(key);
  }

  async ttl(key: string): Promise<number> {
    if (!this.useMemory && this.client) {
      try {
        return await this.client.ttl(key);
      } catch {
        this.useMemory = true;
      }
    }
    this.cleanupExpired(key);
    const entry = this.memoryStore.get(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
  }

  /** 테스트용 만료/초기화 헬퍼 */
  clearMemoryStore() {
    this.memoryStore.clear();
  }
}
