/* global process */
function freshnessToScore(freshness) {
  if (freshness === 'Last 24h') return 100
  if (freshness === 'Last 72h') return 75
  if (freshness === 'Last 7 Days') return 50
  return 50
}

function sanitizeCategory(category) {
  const allowed = [
    'News',
    'AI',
    'Stocks & Economy',
    'Marketing Trends',
    'Business',
    'Career',
    'Culture',
    'Internet Trends'
  ]
  return allowed.includes(category) ? category : 'Internet Trends'
}

function sanitizeRegion(region) {
  return ['Korea', 'Worldwide'].includes(region) ? region : 'Worldwide'
}

function sanitizeFreshness(freshness) {
  return ['Last 24h', 'Last 72h', 'Last 7 Days'].includes(freshness)
    ? freshness
    : 'Last 7 Days'
}

function buildPrompt(input) {
  return `
너는 2030 직장인을 위한 트렌드 에디터입니다.
Instagram 포스트 링크, 캡션/본문/스크린샷 텍스트, 사용자의 메모를 참고해 Daily Trend Capsule 앱에 들어갈 짧은 기사형 signal capsule을 만드세요.

중요:
- Instagram 링크 하나가 곧 캡슐 하나라는 뜻이 아닙니다.
- 아래 텍스트 안에 담긴 핵심 트렌드 1개를 추출하세요.
- 단순 요약이 아니라 "그래서 이게 왜 트렌드인지"가 보여야 합니다.
- Instagram 자동 크롤링을 했다고 가정하지 말고, 제공된 입력값만 근거로 삼으세요.
- 과장하거나 사실을 지어내지 마세요.
- 출처는 Instagram 링크로 보존하세요.

출력은 반드시 아래 JSON 형식으로만 해주세요. 마크다운, 설명 문장, 코드블록은 금지입니다.

{
  "capsule_title": "",
  "capsule_summary": "",
  "why_it_matters": "",
  "related_keywords": [],
  "category": "",
  "region": "",
  "freshness": "",
  "source_title": "",
  "source_url": "",
  "source_account": "",
  "published_date": ""
}

카테고리:
News, AI, Stocks & Economy, Marketing Trends, Business, Career, Culture, Internet Trends

region:
Korea, Worldwide

freshness:
Last 24h, Last 72h, Last 7 Days

톤:
- 2030 직장인이 회의 전에 30초 안에 읽을 수 있게
- 기사체보다 쉽고
- 인스타 카드뉴스보다 신뢰감 있게
- 단순 요약이 아니라 "그래서 이게 왜 트렌드인지"가 보여야 함
- 과장 금지

입력값:
- instagram_url: ${input.instagram_url}
- source_account: ${input.source_account || '없음'}
- post_date: ${input.post_date}
- optional_notes: ${input.optional_notes || '없음'}
- pasted_caption_or_text:
${input.pasted_caption_or_text}
`
}

async function callOpenAI(input) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: '너는 신중한 트렌드 에디터입니다. 제공된 Instagram 입력값만 근거로 삼고, 마크다운 없이 유효한 JSON만 반환하세요.'
        },
        { role: 'user', content: buildPrompt(input) }
      ]
    })
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`OpenAI 요청 실패: ${errorText}`)
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error('OpenAI 응답이 비어 있습니다.')
  }

  const parsed = JSON.parse(content)

  if (!parsed.capsule_title || !parsed.capsule_summary || !parsed.why_it_matters) {
    throw new Error('OpenAI 응답 JSON 형식이 올바르지 않습니다.')
  }

  return {
    capsule_title: parsed.capsule_title,
    capsule_summary: parsed.capsule_summary,
    why_it_matters: parsed.why_it_matters,
    related_keywords: Array.isArray(parsed.related_keywords)
      ? parsed.related_keywords.slice(0, 5)
      : [],
    category: sanitizeCategory(parsed.category),
    region: sanitizeRegion(parsed.region),
    freshness: sanitizeFreshness(parsed.freshness),
    source_title: parsed.source_title || `${input.source_account || 'Instagram'} post`,
    source_url: parsed.source_url || input.instagram_url,
    source_account: parsed.source_account || input.source_account || '',
    published_date: parsed.published_date || input.post_date
  }
}

async function insertCapsule(capsule, input) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase 서버 환경변수가 없습니다.')
  }

  const row = {
    date: capsule.published_date,
    category: capsule.category,
    region: capsule.region,
    signal_title: capsule.capsule_title,
    why_it_matters: capsule.why_it_matters,
    related_signals: capsule.related_keywords,
    raw_input: input.pasted_caption_or_text,
    source_url: capsule.source_url,
    source_account: capsule.source_account,
    source_type: 'instagram',
    source_title: capsule.source_title,
    optional_notes: input.optional_notes || null,
    published_date: capsule.published_date,
    capsule_title: capsule.capsule_title,
    capsule_summary: capsule.capsule_summary,
    freshness: capsule.freshness,
    freshness_score: freshnessToScore(capsule.freshness),
    keywords: capsule.related_keywords
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/capsules`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify(row)
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Supabase 저장 실패: ${errorText}`)
  }

  const rows = await response.json()
  return rows[0]
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'POST 요청만 지원합니다.' })
  }

  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: 'OPENAI_API_KEY가 설정되지 않았습니다.' })
    }

    const input = {
      instagram_url: req.body?.instagram_url?.trim(),
      source_account: req.body?.source_account?.trim() || '',
      post_date: req.body?.post_date,
      pasted_caption_or_text: req.body?.pasted_caption_or_text?.trim(),
      optional_notes: req.body?.optional_notes?.trim() || ''
    }

    if (!input.instagram_url || !input.post_date || !input.pasted_caption_or_text) {
      return res.status(400).json({
        error: 'instagram_url, post_date, pasted_caption_or_text는 필수입니다.'
      })
    }

    const generated = await callOpenAI(input)
    const capsule = await insertCapsule(generated, input)

    return res.status(200).json({ generated, capsule })
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : '캡슐 생성에 실패했습니다.'
    })
  }
}

