// M0 手工冒烟：建家庭、加两个孩子、改教材版本、查权益，并把结果打成可粘的证据
const BASE = process.env.API_BASE || 'http://127.0.0.1:3000/api/v1'

async function call(path, { method = 'GET', data, token } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(body)}`)
  return body.data
}

function show(title, data) {
  console.log(`\n=== ${title} ===`)
  console.log(JSON.stringify(data, null, 2))
}

async function tokenOf() {
  const data = await call('/auth/login', { method: 'POST', data: { code: 'dev' } })
  return data.token
}

const token = await tokenOf()

let family = await call('/family', { token })
show('登录后 GET /family（还没有家庭时应为 null）', family)

const editionList = await call('/content/editions', { token })
const pick = (subject, name) => editionList.items.find((e) => e.subject === subject && e.name === name)?.id

if (!family) {
  family = await call('/family', { method: 'POST', data: {}, token })
  show('POST /family 建家庭', family)
} else {
  console.log('\n家庭已存在，跳过创建，只做读取校验')
}

let children = family.children || []

if (!children.length) {
  const elder = await call('/children', {
    method: 'POST',
    token,
    data: {
      nickname: '老大',
      grade: 7,
      term: '上',
      // 先用一个没导入内容的版本，稍后再改成已收录的
      textbooks: { 英语: pick('en', '人教版'), 语文: pick('zh', '人教部编版') },
    },
  })
  show('POST /children 老大（七年级，英语先选人教版）', elder)

  const younger = await call('/children', {
    method: 'POST',
    token,
    data: {
      nickname: '老二',
      grade: 4,
      term: '上',
      textbooks: { 语文: pick('zh', '人教部编版'), 数学: pick('ma', '苏教版') },
    },
  })
  show('POST /children 老二（四年级）', younger)

  family = await call('/family', { token })
  children = family.children
  show('GET /family（两个孩子）', { children: family.children.map((c) => ({ nickname: c.nickname, grade: c.grade, enrollYear: c.enrollYear, textbooks: c.textbooks })) })
}

const elder = children.find((c) => c.nickname === '老大') || children[0]

const available = await call('/content/available-editions?grade=7&term=%E4%B8%8A', { token })
show('GET /content/available-editions?grade=7&term=上（只列已导入内容的版本）', available)

const updated = await call('/children', {
  method: 'POST',
  token,
  data: {
    id: elder.id,
    nickname: elder.nickname,
    grade: elder.grade,
    term: elder.term,
    textbooks: { ...elder.textbooks, 英语: pick('en', '外研版') },
  },
})
show('POST /children 把老大的英语改成外研版', updated.child)

const textbooks = await call('/content/textbooks?subject=en&grade=7&term=%E4%B8%8A', { token })
show('GET /content/textbooks?subject=en&grade=7&term=上', textbooks)

const ent = await call('/entitlement', { token })
show('GET /entitlement', ent)

console.log('\n冒烟结束')
