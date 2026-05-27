import { useState, useCallback, useEffect, useRef } from 'react'
import html2canvas from 'html2canvas'
import { fetchCapsules, saveMemo, fetchMemos } from './lib/supabase'
import './App.css'

const DAILY_LIMIT = 3

function App() {
  const [currentScreen, setCurrentScreen] = useState('setup')
  const [showToast, setShowToast] = useState(false)
  const [toastMessage, setToastMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
  const [region, setRegion] = useState('Worldwide')
  const [freshness, setFreshness] = useState('Last 72h')
  const [selectedCategories, setSelectedCategories] = useState([])
  
  const [drawnCapsules, setDrawnCapsules] = useState([])
  const [dailyCount, setDailyCount] = useState(0)
  const [lastDrawDate, setLastDrawDate] = useState('')
  const [currentCapsule, setCurrentCapsule] = useState(null)
  const [isOpening, setIsOpening] = useState(false)
  
  const [memoText, setMemoText] = useState('')
  const [memos, setMemos] = useState([])
  const [showShareSheet, setShowShareSheet] = useState(false)
  const shareCardRef = useRef(null)
  const memoInputRef = useRef(null)

  useEffect(() => {
    const savedSettings = localStorage.getItem('capsuleSettings')
    if (savedSettings) {
      const settings = JSON.parse(savedSettings)
      setRegion(settings.region || 'Worldwide')
      setFreshness(settings.freshness || 'Last 72h')
      setSelectedCategories(settings.categories || [])
    }

    const savedDaily = localStorage.getItem('dailyCapsuleData')
    if (savedDaily) {
      const daily = JSON.parse(savedDaily)
      const today = new Date().toDateString()
      
      if (daily.date === today) {
        setDailyCount(daily.count || 0)
        setLastDrawDate(daily.date)
      } else {
        setDailyCount(0)
        setLastDrawDate(today)
        localStorage.setItem('dailyCapsuleData', JSON.stringify({ count: 0, date: today }))
      }
    } else {
      const today = new Date().toDateString()
      setLastDrawDate(today)
      localStorage.setItem('dailyCapsuleData', JSON.stringify({ count: 0, date: today }))
    }

    loadMemos()
  }, [])

  const loadMemos = useCallback(async () => {
    const loadedMemos = await fetchMemos()
    setMemos(loadedMemos)
  }, [])

  const saveSettings = useCallback(() => {
    localStorage.setItem('capsuleSettings', JSON.stringify({
      region,
      freshness,
      categories: selectedCategories
    }))
    localStorage.setItem('hasOnboarded', 'true')
  }, [region, freshness, selectedCategories])

  const handleRegionChange = useCallback((newRegion) => {
    setRegion(newRegion)
  }, [])

  const handleFreshnessChange = useCallback((newFreshness) => {
    setFreshness(newFreshness)
  }, [])

  const toggleCategory = useCallback((category) => {
    setSelectedCategories(prev => {
      if (prev.includes(category)) {
        return prev.filter(c => c !== category)
      } else if (prev.length < 3) {
        return [...prev, category]
      }
      return prev
    })
  }, [])

  const goToMain = useCallback(() => {
    saveSettings()
    setCurrentScreen('main')
  }, [saveSettings])

  const drawCapsule = useCallback(async () => {
    if (isOpening) return
    if (dailyCount >= DAILY_LIMIT) return

    setIsLoading(true)
    setIsOpening(true)
    setCurrentCapsule(null)
    
    try {
      const capsules = await fetchCapsules({
        region,
        freshness,
        categories: selectedCategories
      })

      if (capsules.length === 0) {
        setToastMessage('아직 이 조건의 캡슐이 없어요 🦦')
        setShowToast(true)
        setTimeout(() => setShowToast(false), 3000)
        setIsOpening(false)
        setIsLoading(false)
        return
      }

      let randomIndex
      let attempts = 0
      const maxAttempts = 10
      
      do {
        randomIndex = Math.floor(Math.random() * capsules.length)
        attempts++
      } while (
        currentCapsule && 
        capsules[randomIndex]?.id === currentCapsule.id && 
        capsules.length > 1 &&
        attempts < maxAttempts
      )
      
      const newCapsule = capsules[randomIndex]
      
      setTimeout(() => {
        setCurrentCapsule(newCapsule)
        setDrawnCapsules(prev => [...prev, newCapsule])
        
        const newCount = dailyCount + 1
        setDailyCount(newCount)
        const today = new Date().toDateString()
        setLastDrawDate(today)
        localStorage.setItem('dailyCapsuleData', JSON.stringify({ count: newCount, date: today }))
        
        setTimeout(() => {
          setIsOpening(false)
          setIsLoading(false)
          setCurrentScreen('detail')
        }, 800)
      }, 800)
    } catch (error) {
      console.error('Error fetching capsules:', error)
      setToastMessage('캡슐을 가져오는데 실패했어요 🦦')
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
      setIsOpening(false)
      setIsLoading(false)
    }
  }, [isOpening, dailyCount, region, freshness, selectedCategories, currentCapsule])

  const goToLog = useCallback(() => {
    setCurrentScreen('log')
  }, [])

  const goToHome = useCallback(() => {
    setCurrentScreen('main')
  }, [])

  const goToFilterSetup = useCallback(() => {
    setCurrentScreen('setup')
  }, [])

  const openShareSheet = useCallback(() => {
    setShowShareSheet(true)
  }, [])

  const closeShareSheet = useCallback(() => {
    setShowShareSheet(false)
  }, [])

  const saveShareCard = useCallback(async () => {
    if (!shareCardRef.current || !currentCapsule) return

    try {
      const canvas = await html2canvas(shareCardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#fdf6ec',
        width: 1080,
        height: 1080
      })

      const link = document.createElement('a')
      const date = new Date().toISOString().slice(0, 10)
      link.download = `capsule-${currentCapsule.category}-${date}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()

      setShowShareSheet(false)
      setToastMessage('카드가 저장됐어요! SNS에 공유해줘 🦦🪨')
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    } catch (error) {
      console.error('Error saving card:', error)
      setToastMessage('카드 저장에 실패했어요 🦦 다시 시도해줘!')
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    }
  }, [currentCapsule])

  const shareToTwitter = useCallback(() => {
    setShowShareSheet(false)
    setToastMessage('Twitter 공유 준비 중이에요 🦦')
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }, [])

  const shareToKakao = useCallback(() => {
    setShowShareSheet(false)
    setToastMessage('Kakao 공유 준비 중이에요 🦦')
    setShowToast(true)
    setTimeout(() => setShowToast(false), 3000)
  }, [])

  const handleSaveMemo = useCallback(async () => {
    if (!memoText.trim() || !currentCapsule) return

    try {
      await saveMemo({
        capsuleId: currentCapsule.id,
        userMemo: memoText.trim()
      })

      await loadMemos()
      setMemoText('')
      if (memoInputRef.current) memoInputRef.current.value = ''
      setToastMessage('오늘의 캡슐로그에 저장됐어요 🦦')
      setShowToast(true)
      setTimeout(() => {
        setShowToast(false)
      }, 3000)
    } catch (error) {
      console.error('Error saving memo:', error)
      setToastMessage('저장에 실패했어요 🦦')
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    }
  }, [memoText, currentCapsule, loadMemos])

  const handleMemoChange = useCallback((e) => {
    setMemoText(e.target.value)
  }, [])

  const getFreshnessLabel = (freshnessValue) => {
    const labels = {
      'Last 24h': '방금 뜨는 흐름',
      'Last 72h': '지금 화제되는 흐름',
      'Last 7 Days': '이번 주 공기'
    }
    return labels[freshnessValue] || freshnessValue
  }

  const FilterSetupScreen = () => (
    <div className="screen-container fade-in">
      <div className="decorations">
        <span className="deco-item" style={{ top: '10%', left: '8%' }}>✨</span>
        <span className="deco-item" style={{ top: '20%', right: '10%' }}>🪨</span>
        <span className="deco-item" style={{ top: '50%', left: '5%' }}>⭐</span>
        <span className="deco-item" style={{ top: '70%', right: '12%' }}>✨</span>
        <span className="deco-item" style={{ top: '85%', left: '15%' }}>🪨</span>
      </div>

      <header className="screen-header">
        <div className="otti-large">🦦</div>
        <h1 className="screen-title">DAILY TREND CAPSULE</h1>
        <p className="screen-subtitle">오늘 세상의 작은 시그널을 모아왔어요</p>
      </header>

      <div className="filter-card">
        <h2 className="filter-section-title">어떤 시그널을 수집할까?</h2>

        <div className="filter-group">
          <label className="filter-label">Region</label>
          <div className="filter-buttons">
            <button
              className={`filter-btn ${region === 'Korea' ? 'active' : ''}`}
              onClick={() => handleRegionChange('Korea')}
            >
              🇰🇷 Korea
            </button>
            <button
              className={`filter-btn ${region === 'Worldwide' ? 'active' : ''}`}
              onClick={() => handleRegionChange('Worldwide')}
            >
              🌏 Worldwide
            </button>
          </div>
        </div>

        <div className="filter-group">
          <label className="filter-label">Freshness</label>
          <div className="filter-buttons">
            <button
              className={`filter-btn ${freshness === 'Last 24h' ? 'active' : ''}`}
              onClick={() => handleFreshnessChange('Last 24h')}
            >
              Last 24h
            </button>
            <button
              className={`filter-btn ${freshness === 'Last 72h' ? 'active' : ''}`}
              onClick={() => handleFreshnessChange('Last 72h')}
            >
              Last 72h
            </button>
            <button
              className={`filter-btn ${freshness === 'Last 7 Days' ? 'active' : ''}`}
              onClick={() => handleFreshnessChange('Last 7 Days')}
            >
              Last 7 Days
            </button>
          </div>
          <p className="freshness-hint">{getFreshnessLabel(freshness)}</p>
        </div>

        <div className="filter-group">
          <label className="filter-label">Category (최대 3개)</label>
          <div className="filter-chips">
            {[
              { key: 'News', emoji: '📰' },
              { key: 'AI', emoji: '🤖' },
              { key: 'Economy', emoji: '📈' },
              { key: 'Marketing', emoji: '📣' },
              { key: 'Culture', emoji: '🎬' },
              { key: 'Career', emoji: '🧠' }
            ].map(({ key, emoji }) => (
              <button
                key={key}
                className={`filter-chip ${selectedCategories.includes(key) ? 'active' : ''}`}
                onClick={() => toggleCategory(key)}
              >
                {emoji} {key}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button className="primary-btn" onClick={goToMain}>
        오늘의 시그널 보러가기 🦦
      </button>

      <p className="setup-hint">설정은 언제든 변경할 수 있어요</p>
    </div>
  )

  const MainScreen = () => {
    const featuredCapsule = currentCapsule
    const canDraw = dailyCount < DAILY_LIMIT

    return (
      <div className="screen-container fade-in">
        <div className="decorations">
          <span className="deco-item" style={{ top: '5%', right: '10%' }}>✨</span>
          <span className="deco-item" style={{ top: '15%', left: '5%' }}>🪨</span>
          <span className="deco-item" style={{ top: '60%', right: '8%' }}>⭐</span>
          <span className="deco-item" style={{ top: '80%', left: '10%' }}>✨</span>
        </div>

        <header className="main-header">
          <div className="header-top">
            <h1 className="main-title">DAILY TREND CAPSULE</h1>
            <button className="settings-btn" onClick={goToFilterSetup}>⚙️</button>
          </div>
          <div className="current-filters">
            <span className="filter-badge">📍 {region}</span>
            <span className="filter-badge">⏰ {getFreshnessLabel(freshness)}</span>
            {selectedCategories.length > 0 && (
              <span className="filter-badge">🏷️ {selectedCategories.join(', ')}</span>
            )}
          </div>
        </header>

        <div className="main-content-area">
          <div className="otti-section">
            <div className="speech-bubble">
              오늘 반짝이는 시그널 하나 주워왔어!
            </div>
            <div className="otti">🦦</div>
          </div>

          <div className={`capsule-machine-container ${isOpening ? 'shaking' : ''}`}>
            <div className="machine-roof"></div>
            <div className="machine-body-wrapper">
              <div className="machine-body">
                <div className="glass-ball">
                  <div className="capsule-stones">
                    <span className="stone" style={{ animationDelay: '0s' }}>🪨</span>
                    <span className="stone" style={{ animationDelay: '0.4s' }}>🪨</span>
                    <span className="stone" style={{ animationDelay: '0.8s' }}>🪨</span>
                    <span className="stone" style={{ animationDelay: '1.2s' }}>🪨</span>
                  </div>
                </div>
              </div>
              <div className="machine-base"></div>
            </div>
          </div>

          <div className="daily-progress">
            <span className="progress-label">오늘의 캡슐</span>
            <div className="progress-bar">
              {[...Array(DAILY_LIMIT)].map((_, i) => (
                <div
                  key={i}
                  className={`progress-dot ${i < dailyCount ? 'filled' : ''}`}
                >
                  {i < dailyCount ? '🪨' : '○'}
                </div>
              ))}
            </div>
            <span className="progress-count">{dailyCount} / {DAILY_LIMIT}</span>
          </div>

          <button
            className={`draw-btn ${isOpening ? 'opening' : ''}`}
            onClick={drawCapsule}
            disabled={!canDraw || isOpening || isLoading}
          >
            {isLoading ? (
              '데이터 로딩 중... 💫'
            ) : !canDraw ? (
              <>
                오늘 Otti가 주운<br />돌멩이는 여기까지야 🦦
              </>
            ) : isOpening ? (
              '캡슐 여는 중... 💫'
            ) : (
              '🪨 캡슐 뽑기'
            )}
          </button>

          {dailyCount === 0 && (
            <p style={{textAlign:'center', color:'#bbb', fontSize:'14px', marginTop:'8px'}}>
              🪨 첫 번째 캡슐을 뽑아봐!
            </p>
          )}

          {drawnCapsules.length > 0 && (
            <div className="recent-capsules">
              <h3 className="recent-title">최근 발견한 시그널</h3>
              <div className="recent-list">
                {drawnCapsules.slice(-3).reverse().map((capsule, idx) => (
                  <div
                    key={`${capsule.id}-${idx}`}
                    className="recent-item"
                    onClick={() => {
                      setCurrentCapsule(capsule)
                      setCurrentScreen('detail')
                    }}
                  >
                    <span className="recent-emoji">{capsule.emoji}</span>
                    <span className="recent-text">{capsule.signal.substring(0, 30)}...</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  const DetailScreen = () => {
    if (!currentCapsule) return null

    return (
      <div className="screen-container fade-in">
        <div className="decorations">
          <span className="deco-item" style={{ top: '5%', left: '10%' }}>✨</span>
          <span className="deco-item" style={{ top: '12%', right: '8%' }}>🪨</span>
        </div>

        <header className="detail-header">
          <button className="back-btn" onClick={goToFilterSetup}>←</button>
          <span className="detail-title">CAPSULE</span>
        </header>

        <div className="detail-content">
          <div className="capsule-detail-badges">
            <span className="detail-badge">📍 {currentCapsule.region}</span>
            <span className="detail-badge">⏰ {currentCapsule.freshness}</span>
            <span className="detail-badge">{currentCapsule.emoji} {currentCapsule.category}</span>
          </div>

          <div className="signal-box">
            <p className="signal-text">{currentCapsule.signal}</p>
          </div>

          <div className="why-box">
            <h3 className="section-title">WHY IT MATTERS</h3>
            <p className="why-content">{currentCapsule.why}</p>
          </div>

          <div className="related-box">
            <h3 className="section-title">RELATED SIGNALS</h3>
            <div className="tags">
              {currentCapsule.related.map((tag, idx) => (
                <span key={idx} className="tag">#{tag}</span>
              ))}
            </div>
          </div>

          <div className="otti-note-box">
            <div className="otti-note-header">
              <span className="otti-note-label">OTTI'S NOTE 🦦</span>
            </div>
            <p className="otti-note-content">"{currentCapsule.ottiNote}"</p>
          </div>
        </div>

        <div className="detail-bottom-buttons">
          <button className="detail-btn-mint" onClick={goToLog}>
            📝 기록하기
          </button>
          <button className="detail-btn-blue" onClick={openShareSheet}>
            📤 공유하기
          </button>
          <button className="detail-btn-cream" onClick={goToHome}>
            🔙 홈으로
          </button>
        </div>
      </div>
    )
  }

  const LogScreen = () => {
    return (
      <div className="screen-container fade-in log-screen">
        <div className="decorations">
          <span className="deco-item" style={{ top: '8%', right: '12%' }}>✨</span>
          <span className="deco-item" style={{ top: '50%', left: '8%' }}>🪨</span>
          <span className="deco-item" style={{ top: '75%', right: '10%' }}>⭐</span>
        </div>

        <header className="log-header">
          <button className="back-btn" onClick={goToHome}>←</button>
          <h2 className="log-title">오늘의 캡슐로그</h2>
        </header>

        {currentCapsule && (
          <div className="capsule-preview">
            <div className="preview-badge">
              {currentCapsule.emoji} {currentCapsule.category}
            </div>
            <p className="preview-signal">{currentCapsule.signal}</p>
          </div>
        )}

        <div className="memo-input-area">
          <textarea
            className="memo-input"
            placeholder="💭 오늘 이 시그널 보고 어떤 생각이 들었어?"
            ref={memoInputRef}
            onChange={handleMemoChange}
          />
          <button
            className="save-btn"
            onClick={handleSaveMemo}
            disabled={!memoText.trim() || !currentCapsule}
          >
            기록하기 🪨
          </button>
        </div>

        {memos.length > 0 && (
          <div className="memos-list">
            <h3 className="memos-title">기록된 캡슐로그</h3>
            {memos.map((memo) => (
              <div key={memo.id} className="memo-card">
                <div className="memo-card-header">
                  <span className="memo-date">{memo.date}</span>
                  <span className="memo-badge">
                    {memo.emoji} {memo.category}
                  </span>
                </div>
                <p className="memo-capsule-text">{memo.signal}</p>
                <div className="memo-divider">🪨</div>
                <p className="memo-content">{memo.content}</p>
              </div>
            ))}
          </div>
        )}

        <div className="fixed-bottom-single">
          <button className="primary-btn full-width" onClick={goToHome}>
            🔙 홈으로
          </button>
        </div>
      </div>
    )
  }

  const OpeningAnimation = () => (
    <div className="opening-overlay">
      <div className="opening-capsule">
        <div className={`capsule-body ${isOpening ? 'shaking' : ''}`}>
          <div className="capsule-cap"></div>
          <div className="capsule-middle"></div>
        </div>
        <div className="sparkles">
          <span className="sparkle">✨</span>
          <span className="sparkle">⭐</span>
          <span className="sparkle">💫</span>
        </div>
      </div>
      <p className="opening-text">캡슐을 열고 있어요...</p>
    </div>
  )

  const ShareSheet = () => {
    if (!showShareSheet || !currentCapsule) return null

    return (
      <>
        <div className="share-overlay" onClick={closeShareSheet}></div>
        <div className="share-sheet">
          <div className="share-sheet-header">
            <h3 className="share-sheet-title">이 시그널 공유하기 🦦</h3>
            <button className="share-sheet-close" onClick={closeShareSheet}>✕</button>
          </div>

          <div className="share-card-preview">
            <div className="preview-emoji">{currentCapsule.emoji}</div>
            <div className="preview-badge-small">{currentCapsule.category}</div>
            <p className="preview-signal-text">{currentCapsule.signal}</p>
          </div>

          <div className="share-buttons">
            <button className="share-action-btn" onClick={saveShareCard}>
              <span className="share-action-icon">📸</span>
              <span className="share-action-label">카드 이미지 저장</span>
            </button>
            <button className="share-action-btn" onClick={shareToTwitter}>
              <span className="share-action-icon">🐦</span>
              <span className="share-action-label">X (Twitter)</span>
            </button>
            <button className="share-action-btn" onClick={shareToKakao}>
              <span className="share-action-icon">💬</span>
              <span className="share-action-label">KakaoTalk</span>
            </button>
          </div>
        </div>
      </>
    )
  }

  const ShareCard = () => (
    <div
      ref={shareCardRef}
      className="share-card-hidden"
    >
      <div className="share-card-container">
        <div className="share-card-header">
          <h1 className="share-card-title">DAILY TREND CAPSULE</h1>
          <div className="share-card-otti">🦦</div>
        </div>

        {currentCapsule && (
          <>
            <div className="share-card-content">
              <div className="share-card-badge">
                {currentCapsule.emoji} {currentCapsule.category}
              </div>
              <p className="share-card-signal">{currentCapsule.signal}</p>
            </div>

            <div className="share-card-footer">
              <p className="share-card-otti-note">"{currentCapsule.ottiNote}"</p>
              <div className="share-card-deco">🪨✨🪨</div>
            </div>

            <div className="share-card-watermark">
              daily-trend-capsule.app
            </div>
          </>
        )}
      </div>
    </div>
  )

  return (
    <div className="app">
      {currentScreen === 'setup' && <FilterSetupScreen />}
      {currentScreen === 'main' && <MainScreen />}
      {currentScreen === 'detail' && <DetailScreen />}
      {currentScreen === 'log' && <LogScreen />}

      {isOpening && <OpeningAnimation />}
      {showShareSheet && <ShareSheet />}
      <ShareCard />

      {showToast && (
        <div className="toast">
          {toastMessage}
        </div>
      )}
    </div>
  )
}

export default App
