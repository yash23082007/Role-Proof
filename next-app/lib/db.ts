// Prisma client singleton for database connections
declare global {
  var prisma: any
}

let prisma: any = global.prisma

if (!prisma) {
  try {
    const { PrismaClient } = require("@prisma/client")
    prisma = new PrismaClient()
    if (process.env.NODE_ENV !== "production") {
      global.prisma = prisma
    }
  } catch (e) {
    prisma = null
    console.error("Failed to initialize Prisma client:", e)
  }
}

export const db = prisma