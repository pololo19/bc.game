import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const rows = await prisma.bonusCode.findMany({ orderBy: { createdAt: 'desc' } })
  console.log(
    rows.map((row) => ({
      code: row.code,
      amount: row.amount.toString(),
      maxUses: row.maxUses,
      note: row.note,
    })),
  )
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
