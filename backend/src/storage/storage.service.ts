import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { LocalStorageProvider, type StorageProvider } from './storage.provider'

/** Picks the storage provider configured with STORAGE_DRIVER (default: local disk). */
@Injectable()
export class StorageService implements StorageProvider {
  private readonly provider: StorageProvider

  constructor(config: ConfigService) {
    const driver = config.get<string>('STORAGE_DRIVER') ?? 'local'
    switch (driver) {
      case 'local':
        this.provider = new LocalStorageProvider(config.get<string>('UPLOAD_DIR') ?? './uploads')
        break
      default:
        throw new Error(`Unsupported STORAGE_DRIVER "${driver}"`)
    }
  }

  get driver() {
    return this.provider.driver
  }

  save(data: Buffer, options: { originalName: string }) {
    return this.provider.save(data, options)
  }

  read(storedName: string) {
    return this.provider.read(storedName)
  }

  delete(storedName: string) {
    return this.provider.delete(storedName)
  }
}
