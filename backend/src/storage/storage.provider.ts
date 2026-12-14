import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import path from 'path'

/**
 * Storage abstraction. To move files to a dedicated file server (S3, FTP, ...)
 * implement this interface and return it from `StorageService`.
 */
export interface StorageProvider {
  readonly driver: string
  save(data: Buffer, options: { originalName: string }): Promise<{ storedName: string }>
  read(storedName: string): Promise<Buffer>
  delete(storedName: string): Promise<void>
}

export class LocalStorageProvider implements StorageProvider {
  readonly driver = 'local'

  constructor(private readonly uploadDir: string) {}

  private get dir() {
    return path.resolve(process.cwd(), this.uploadDir)
  }

  private resolve(storedName: string) {
    // basename() prevents path traversal
    return path.join(this.dir, path.basename(storedName))
  }

  async save(data: Buffer, { originalName }: { originalName: string }) {
    await fs.mkdir(this.dir, { recursive: true })
    const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '')
    const storedName = `${randomUUID()}${ext}`
    await fs.writeFile(this.resolve(storedName), data)
    return { storedName }
  }

  async read(storedName: string) {
    return fs.readFile(this.resolve(storedName))
  }

  async delete(storedName: string) {
    await fs.rm(this.resolve(storedName), { force: true })
  }
}
