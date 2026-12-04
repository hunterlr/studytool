// M1 手工冒烟：查课次词条、提交一次听写、看记录与错词本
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

const login = await call('/auth/login', { method: 'POST', data: { code: 'dev' } })
const token = login.token

const family = await call('/family', { token })
if (!family) throw new Error('还没有家庭，先跑 smoke-m0.mjs')
const child = family.children[0]
show('当前孩子', { nickname: child.nickname, grade: child.grade, term: child.term })

const books = await call('/content/textbooks?subject=en&grade=7&term=%E4%B8%8A', { token })
const book = books.items[0]
const units = await call(`/content/units?textbookId=${book.id}`, { token })
const lessons = await call(`/content/lessons?textbookId=${book.id}&unitId=${units.items[0].id}`, { token })
const words = await call(`/content/words?lessonId=${lessons.items[0].id}`, { token })
show('课次与词条', {
  book: book.title,
  unit: units.items[0].title,
  lesson: lessons.items[0].title,
  words: words.items.map((w) => w.text),
})

const word = words.items[0]

// 第一次：写错
const wrong = await call('/dictation/finish', {
  method: 'POST',
  token,
  data: {
    childId: child.id,
    subject: 'en',
    textbookId: book.id,
    lessonIds: [lessons.items[0].id],
    mode: 'listen',
    inputMode: 'typing',
    items: [{ wordId: word.id, input: 'helthy' }],
  },
})
show('第一次提交（写错）', wrong)

const sessions = await call(`/dictation/sessions?childId=${child.id}&limit=3`, { token })
show('最近记录', sessions)

const wrongList = await call(`/dictation/wrong-words?childId=${child.id}`, { token })
show('错词本', wrongList)

// 第二次：写对（连续一次，掌握还差一次）
const right = await call('/dictation/finish', {
  method: 'POST',
  token,
  data: {
    childId: child.id,
    subject: 'en',
    textbookId: book.id,
    lessonIds: [lessons.items[0].id],
    mode: 'listen',
    inputMode: 'typing',
    items: [{ wordId: word.id, input: 'Healthy' }],
  },
})
show('第二次提交（写对）', right)

const after = await call(`/dictation/wrong-words?childId=${child.id}`, { token })
show('错词本（一次对后）', after)

console.log('\n冒烟结束')
