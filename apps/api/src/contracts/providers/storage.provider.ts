import { Injectable } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface StorageProvider {
  saveBuffer(relativeKey: string, data: Buffer): Promise<string>;
  readBuffer(relativeKey: string): Promise<Buffer>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir = path.resolve(process.cwd(), 'storage');

  async saveBuffer(relativeKey: string, data: Buffer): Promise<string> {
    const safeKey = relativeKey.replace(/^\/+/, '');
    const fullPath = path.join(this.baseDir, safeKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, data);
    return safeKey;
  }

  async readBuffer(relativeKey: string): Promise<Buffer> {
    const safeKey = relativeKey.replace(/^\/+/, '');
    const fullPath = path.join(this.baseDir, safeKey);
    return fs.readFile(fullPath);
  }
}
