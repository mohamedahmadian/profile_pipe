import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { FilesService } from '../files/files.service'
import { PrismaService } from '../prisma/prisma.service'
import { productGroupInclude, toProductGroupDto } from './catalog.mapper'
import { ProductGroupDto } from './dto/catalog.dto'

@Injectable()
export class ProductGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  /** Without `page` returns every group (pickers); with `page` a paged result. */
  async list(rawQuery: RawQuery) {
    if (!wantsPaging(rawQuery)) {
      const groups = await this.prisma.productGroup.findMany({ include: productGroupInclude, orderBy: { name: 'asc' } })
      return groups.map(toProductGroupDto)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.ProductGroupWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {}
    const orderBy = resolveOrderBy<Prisma.ProductGroupOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        productCount: (dir) => ({ products: { _count: dir } }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, groups] = await this.prisma.$transaction([
      this.prisma.productGroup.count({ where }),
      this.prisma.productGroup.findMany({ where, include: productGroupInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(groups.map(toProductGroupDto), total, query)
  }

  async create(dto: ProductGroupDto, audit: AuditFn) {
    await this.assertFileExists(dto.imageFileId)
    const group = await this.prisma.productGroup.create({ data: this.toData(dto), include: productGroupInclude })
    audit({ summary: `ایجاد گروه کالا «${group.name}»`, entityId: group.id })
    return toProductGroupDto(group)
  }

  async update(id: string, dto: ProductGroupDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش گروه کالا «${existing.name}»` })
    await this.assertFileExists(dto.imageFileId)
    const group = await this.prisma.productGroup.update({ where: { id }, data: this.toData(dto), include: productGroupInclude })
    // A replaced or removed picture is no longer needed.
    if (existing.imageFileId && existing.imageFileId !== group.imageFileId) await this.files.remove(existing.imageFileId)
    return toProductGroupDto(group)
  }

  async remove(id: string, audit: AuditFn) {
    const group = await this.findOrThrow(id)
    audit({ summary: `حذف گروه کالا «${group.name}»` })
    if (group._count.products > 0) {
      throw new ApiException(409, 'این گروه دارای کالا است؛ ابتدا کالاهای آن را حذف یا به گروه دیگری منتقل کنید')
    }
    await this.prisma.productGroup.delete({ where: { id } })
    if (group.imageFileId) await this.files.remove(group.imageFileId)
  }

  private toData(dto: ProductGroupDto) {
    return { name: dto.name, imageFileId: dto.imageFileId ?? null, isActive: dto.isActive }
  }

  private async assertFileExists(fileId: string | null | undefined) {
    if (fileId && !(await this.prisma.fileRecord.findUnique({ where: { id: fileId } }))) {
      throw ApiException.validation({ imageFileId: 'تصویر انتخاب‌شده وجود ندارد' })
    }
  }

  private async findOrThrow(id: string) {
    const group = await this.prisma.productGroup.findUnique({ where: { id }, include: productGroupInclude })
    if (!group) throw new ApiException(404, 'گروه کالا یافت نشد')
    return group
  }
}
