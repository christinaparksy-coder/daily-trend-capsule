﻿﻿﻿﻿﻿﻿﻿﻿﻿import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

const CATEGORY_ALIASES = {
  Economy: 'Stocks & Economy',
  Marketing: 'Marketing Trends'
}

function expandCategories(categories) {
  if (!categories || categories.length === 0) return []

  return [...new Set(
    categories.flatMap((category) => {
      const alias = CATEGORY_ALIASES[category]
      return alias ? [category, alias] : [category]
    })
  )]
}

function getFreshnessStartDate(freshness) {
  const now = Date.now()

  if (freshness === 'Last 24h') {
    return new Date(now - 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  }

  if (freshness === 'Last 72h') {
    return new Date(now - 72 * 60 * 60 * 1000).toISOString().split('T')[0]
  }

  return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
}

function getCapsuleTitle(capsule) {
  return capsule.capsule_title || capsule.signal_title || 'Untitled signal'
}

function getCapsuleSummary(capsule) {
  return capsule.capsule_summary || capsule.raw_input || ''
}

function getCapsuleKeywords(capsule) {
  return capsule.keywords || capsule.related_signals || []
}

export async function createInstagramCapsule({
  instagramUrl,
  sourceAccount,
  postDate,
  pastedCaptionOrText,
  optionalNotes
}) {
  const response = await fetch('/api/generate-capsule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instagram_url: instagramUrl,
      source_account: sourceAccount,
      post_date: postDate,
      pasted_caption_or_text: pastedCaptionOrText,
      optional_notes: optionalNotes
    })
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || '캡슐 생성에 실패했습니다.')
  }

  return data
}

export async function fetchCapsules({ region, freshness, categories }) {
  const buildQuery = (useFreshnessColumn) => {
    let query = supabase
      .from('capsules')
      .select('*')
      .order('created_at', { ascending: false })

    if (region && region !== 'Worldwide') {
      query = query.eq('region', region)
    }

    if (freshness) {
      query = useFreshnessColumn
        ? query.eq('freshness', freshness)
        : query.gte('date', getFreshnessStartDate(freshness))
    }

    const categoryFilters = expandCategories(categories)
    if (categoryFilters.length > 0) {
      query = query.in('category', categoryFilters)
    }

    return query
  }

  let data
  let error

  ;({ data, error } = await buildQuery(true))

  if (error?.code === '42703') {
    ;({ data, error } = await buildQuery(false))
  }

  if (error) {
    console.error('Error fetching capsules:', error)
    return []
  }

  return (data || []).map(capsule => ({
    id: capsule.id,
    category: capsule.category,
    emoji: getCategoryEmoji(capsule.category),
    signal: getCapsuleTitle(capsule),
    summary: getCapsuleSummary(capsule),
    why: capsule.why_it_matters,
    related: getCapsuleKeywords(capsule),
    ottiNote: getOttiNote(capsule.category),
    region: capsule.region,
    freshness: capsule.freshness || freshness,
    date: capsule.published_date || capsule.date,
    sourceUrl: capsule.source_url,
    sourceAccount: capsule.source_account
  }))
}

export async function saveMemo({ capsuleId, userMemo }) {
  const { data, error } = await supabase
    .from('logs')
    .insert([
      {
        capsule_id: capsuleId,
        user_memo: userMemo
      }
    ])
    .select()

  if (error) {
    console.error('Error saving memo:', error)
    return null
  }

  return data
}

export async function fetchMemos() {
  const { data, error } = await supabase
    .from('logs')
    .select(`
      *,
      capsules (
        category,
        signal_title,
        capsule_title
      )
    `)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching memos:', error)
    return []
  }

  return data.map(log => ({
    id: log.id,
    date: new Date(log.created_at).toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    capsuleId: log.capsule_id,
    category: log.capsules?.category || 'UNKNOWN',
    emoji: getCategoryEmoji(log.capsules?.category),
    signal: log.capsules?.capsule_title || log.capsules?.signal_title || 'Signal not found',
    content: log.user_memo || log.memo
  }))
}

function getCategoryEmoji(category) {
  const emojiMap = {
    News: '📰',
    AI: '🤖',
    Economy: '📈',
    'Stocks & Economy': '📈',
    Marketing: '📣',
    'Marketing Trends': '📣',
    Business: '💼',
    Culture: '🎬',
    Career: '🧠',
    'Internet Trends': '🌐'
  }
  return emojiMap[category] || '💡'
}

function getOttiNote(category) {
  const notes = {
    News: '뉴스는 속도보다 맥락을 읽을 때 더 쓸모 있어요.',
    AI: 'AI가 바꾸는 건 도구보다 일하는 방식일 때가 많아요.',
    Economy: '숫자 뒤에 있는 소비와 일의 변화를 같이 보면 좋아요.',
    'Stocks & Economy': '숫자 뒤에 있는 소비와 일의 변화를 같이 보면 좋아요.',
    Marketing: '사람들이 무엇에 반응하는지가 다음 기획의 힌트가 돼요.',
    'Marketing Trends': '사람들이 무엇에 반응하는지가 다음 기획의 힌트가 돼요.',
    Business: '비즈니스 변화는 작아 보여도 시장의 기준을 바꿀 수 있어요.',
    Culture: '문화 신호는 사람들의 취향과 욕망이 움직이는 방향을 보여줘요.',
    Career: '커리어 트렌드는 내가 어떤 역량을 준비할지 알려주는 신호예요.',
    'Internet Trends': '인터넷 밈과 반응은 대중의 감각이 어디로 가는지 보여줘요.'
  }
  return notes[category] || '오늘의 신호를 내 일의 언어로 바꿔보세요.'
}
