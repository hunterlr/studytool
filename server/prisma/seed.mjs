// 只种版本（editions）等基础数据；课本、单元、课次、词条走导入脚本
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// 按 M0 5.3 表逐行拆开：默认版本 + 可选版本
const EDITIONS = [
  { subject: 'zh', name: '人教部编版', publisher: '人民教育出版社' },

  { subject: 'ma', name: '苏教版', publisher: '江苏凤凰教育出版社' },
  { subject: 'ma', name: '人教版', publisher: '人民教育出版社' },
  { subject: 'ma', name: '北师大版', publisher: '北京师范大学出版社' },
  { subject: 'ma', name: '沪科版', publisher: '上海科学技术出版社' },

  { subject: 'en', name: '人教PEP', publisher: '人民教育出版社' },
  { subject: 'en', name: '沪教版', publisher: '上海教育出版社' },
  { subject: 'en', name: '外研版', publisher: '外语教学与研究出版社' },
  { subject: 'en', name: '人教版', publisher: '人民教育出版社' },
  { subject: 'en', name: '译林版', publisher: '译林出版社' },

  { subject: 'mo', name: '人教部编版', publisher: '人民教育出版社' },
  { subject: 'hi', name: '人教部编版', publisher: '人民教育出版社' },

  { subject: 'ph', name: '沪科版', publisher: '上海科学技术出版社' },
  { subject: 'ph', name: '沪粤版', publisher: '广东教育出版社' },
  { subject: 'ph', name: '人教版', publisher: '人民教育出版社' },

  { subject: 'ch', name: '人教版', publisher: '人民教育出版社' },

  { subject: 'ge', name: '商务星球版', publisher: '星球地图出版社' },
  { subject: 'ge', name: '人教版', publisher: '人民教育出版社' },
  { subject: 'ge', name: '湘教版', publisher: '湖南教育出版社' },

  { subject: 'bi', name: '苏教版', publisher: '江苏凤凰教育出版社' },
  { subject: 'bi', name: '人教版', publisher: '人民教育出版社' },
  { subject: 'bi', name: '北师大版', publisher: '北京师范大学出版社' },
]

async function main() {
  for (const item of EDITIONS) {
    await prisma.edition.upsert({
      where: { subject_name: { subject: item.subject, name: item.name } },
      update: { publisher: item.publisher },
      create: item,
    })
  }
  const total = await prisma.edition.count()
  console.log(`editions 同步完成，共 ${total} 行`)
}

main()
  .catch((err) => {
    console.error('种子失败：', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
