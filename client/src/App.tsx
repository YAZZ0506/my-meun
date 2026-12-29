import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  Component,
  type ComponentType,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Redirect, Route, Switch, useLocation } from 'wouter'
import { Mascot } from './art/Art'
import { TAB_PATHS, TabBar } from './components/TabBar'
import { TimerDock } from './components/TimerDock'
import { pinToast, Toaster } from './components/Toast'
import { HomeContext, Missing, useHome } from './components/ui'
import { messageOf } from './lib/api'
import { cx } from './lib/cx'
import { db } from './lib/db'
import { indexKitchen, today } from './lib/kitchen'
import { setOffline } from './lib/offline'
import { useMe } from './lib/prefs'
import { useSync } from './lib/sync'
import CookMode from './pages/CookMode'
import MealDetail from './pages/MealDetail'
import MealEditor from './pages/MealEditor'
import MealImport from './pages/MealImport'
import Menu from './pages/Menu'
import RecipeDetail from './pages/RecipeDetail'
import RecipeEditor from './pages/RecipeEditor'
import Recipes from './pages/Recipes'
import Table from './pages/Table'
import Us from './pages/Us'
import { Unlock, Who } from './pages/Welcome'

const TAB_PAGES: Record<string, ComponentType> = { '/': Table, '/recipes': Recipes, '/menu': Menu, '/us': Us }

/** 打开过的标签页一直留着，只是藏起来：切回来时搜的词、选的分类都在 */
function TabPages({ path }: { path: string }) {
  const [opened, setOpened] = useState<string[]>([])
  if (path in TAB_PAGES && !opened.includes(path)) setOpened([...opened, path])
  return opened.map((p) => {
    const Page = TAB_PAGES[p]
    return (
      <Activity key={p} mode={p === path ? 'visible' : 'hidden'}>
        <Page />
      </Activity>
    )
  })
}

/** 标签页记住各自滚到哪儿了；其他页面每次从顶部开始 */
function useScrollMemory(path: string) {
  const saved = useRef<Record<string, number>>({})
  const current = useRef(path)
  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    const onScroll = () => {
      saved.current[current.current] = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useLayoutEffect(() => {
    current.current = path
    window.scrollTo(0, TAB_PATHS.includes(path) ? (saved.current[path] ?? 0) : 0)
  }, [path])
}

function Pages() {
  const { k } = useHome()
  const [path] = useLocation()
  const isTab = TAB_PATHS.includes(path)
  const cooking = path.endsWith('/cook')
  useScrollMemory(path)
  return (
    <div
      className={cx(
        'mx-auto min-h-dvh px-4',
        isTab ? 'max-w-[560px] pb-[calc(78px+env(safe-area-inset-bottom))] md:max-w-[960px]' : 'max-w-[560px]',
      )}
    >
      <TabPages path={path} />
      {!isTab && (
        <Switch key={path}>
          <Route path="/meals/new">
            <MealEditor />
          </Route>
          <Route path="/meals/import">
            <MealImport />
          </Route>
          <Route path="/meals/:id/edit">
            {({ id }) => {
              const meal = k.meals.get(id)
              return meal ? <MealEditor meal={meal} /> : <Missing back="/" />
            }}
          </Route>
          <Route path="/meals/:id">
            {({ id }) => {
              const meal = k.meals.get(id)
              return meal ? <MealDetail meal={meal} /> : <Missing back="/" />
            }}
          </Route>
          <Route path="/recipes/new">
            <RecipeEditor />
          </Route>
          <Route path="/recipes/:id/edit">
            {({ id }) => {
              const recipe = k.recipes.get(id)
              return recipe ? <RecipeEditor recipe={recipe} /> : <Missing back="/recipes" />
            }}
          </Route>
          <Route path="/recipes/:id/cook">
            {({ id }) => {
              const recipe = k.recipes.get(id)
              return recipe ? <CookMode recipe={recipe} /> : <Missing back="/recipes" />
            }}
          </Route>
          <Route path="/recipes/:id">
            {({ id }) => {
              const recipe = k.recipes.get(id)
              return recipe ? <RecipeDetail recipe={recipe} /> : <Missing back="/recipes" />
            }}
          </Route>
          {/* 第一版的地址，可能还留在桌面图标或书签里 */}
          <Route path="/me">
            <Redirect to="/us" replace />
          </Route>
          <Route>
            <Redirect to="/" replace />
          </Route>
        </Switch>
      )}
      {isTab && <TabBar />}
      {!cooking && <TimerDock raised={isTab} />}
    </div>
  )
}

function Splash() {
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 text-[14px] text-mute">
      <span className="flex">
        <Mascot avatar="cat-orange" size={56} hat className="anim-bob" />
        <Mascot avatar="dog-shiba" size={56} hat className="anim-bob [animation-delay:.5s]" />
      </span>
      正在打开厨房…
    </div>
  )
}

/** 今天是哪天；App 一直开着或者从后台回来时，过了零点会更新 */
function useDay() {
  const [day, setDay] = useState(today)
  useEffect(() => {
    const check = () => setDay(today())
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}

function Kitchen() {
  const { phase } = useSync()
  const me = useMe()
  const rows = useLiveQuery(() => db.docs.where('deleted').equals(0).toArray())
  const k = useMemo(() => rows && indexKitchen(rows), [rows])
  const day = useDay()
  // 换了日子也要重建一次，「今天」「昨天」和当天菜单才会跟着变
  const home = useMemo(
    () => k && me && { k, me, day, duo: { left: k.avatars['m-miao'], right: k.avatars['m-wang'] } },
    [k, me, day],
  )
  const frame = (page: ReactNode) => <div className="mx-auto max-w-[560px] px-4">{page}</div>
  if (phase === 'locked' || (!me && (phase === 'offline' || phase === 'error'))) return frame(<Unlock />)
  if (!k || (!me && phase !== 'idle')) return <Splash />
  if (!home) return frame(<Who k={k} />)
  return (
    <HomeContext.Provider value={home}>
      <Pages />
    </HomeContext.Provider>
  )
}

const UPDATE_CHECK_MS = 3600_000

/** 主屏幕 App 常常一直在后台，浏览器不会自己去看有没有新版本，回到前台时看一眼 */
function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError: (error) => setOffline('failed', messageOf(error)),
    onRegisteredSW(_url, registration) {
      void navigator.serviceWorker.ready.then(() => setOffline('ready'))
      let checkedAt = Date.now()
      document.addEventListener('visibilitychange', () => {
        if (!registration || document.visibilityState !== 'visible' || Date.now() - checkedAt < UPDATE_CHECK_MS) return
        checkedAt = Date.now()
        registration.update().catch(() => {})
      })
    },
  })
  useEffect(() => {
    if (needRefresh) pinToast('厨房有新版本', { label: '刷新', run: () => void updateServiceWorker(true) })
  }, [needRefresh, updateServiceWorker])
  return null
}

/** 出错时至少有个说明和出路，不会只剩一片空白 */
export function Crash({ error }: { error: unknown }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col items-center justify-center px-8 text-center">
      <Mascot avatar="dog-shiba" size={84} mood="sad" />
      <h1 className="mt-3 text-[18px] font-semibold">厨房出了点状况</h1>
      <p className="mt-1 text-[14px] text-mute">记过的都还在这部手机里，重新打开试试</p>
      <button type="button" onClick={() => window.location.assign('/')} className="btn btn-main mt-5">
        重新打开
      </button>
      <p className="mt-6 text-[12px] break-all text-mute">{error instanceof Error ? error.message : String(error)}</p>
    </main>
  )
}
class Safe extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null }
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  render() {
    return this.state.error ? <Crash error={this.state.error} /> : this.props.children
  }
}

export default function App() {
  return (
    <Safe>
      <Kitchen />
      <Toaster />
      <UpdatePrompt />
    </Safe>
  )
}
