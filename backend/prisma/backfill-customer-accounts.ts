/**
 * Gives every customer that has no panel login one (username = mobile number, random password nobody knows).
 * The customer sets a real password through "forgot password" on the login page. Safe to run repeatedly.
 *
 *   npm run db:backfill-customers
 */
import { randomBytes } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const role = await prisma.role.findUnique({ where: { name: 'customer' } })
  if (!role) throw new Error('نقش «customer» وجود ندارد؛ ابتدا npm run db:seed را اجرا کنید')

  const customers = await prisma.customer.findMany({ where: { userId: null }, orderBy: { createdAt: 'asc' } })
  let created = 0
  const skipped: string[] = []

  for (const customer of customers) {
    const email = `${customer.phone}@customer.local`
    const taken = await prisma.user.findFirst({ where: { OR: [{ username: customer.phone }, { email }] }, select: { id: true } })
    if (taken) {
      skipped.push(`${customer.name} (${customer.phone})`)
      continue
    }
    const user = await prisma.user.create({
      data: {
        username: customer.phone,
        email,
        fullName: customer.name,
        phone: customer.phone,
        passwordHash: await bcrypt.hash(randomBytes(24).toString('base64url'), 12),
        isActive: customer.isActive,
        roles: { create: [{ roleId: role.id }] },
      },
    })
    await prisma.customer.update({ where: { id: customer.id }, data: { userId: user.id } })
    created++
  }

  console.log(`حساب کاربری ساخته شد: ${created} از ${customers.length}`)
  if (skipped.length > 0) console.log(`نام کاربری تکراری (رد شد):\n - ${skipped.join('\n - ')}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
