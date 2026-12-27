import { IconBook2, IconPlus, IconToolsKitchen2 } from '@tabler/icons-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Link, Redirect, Route, Switch, useLocation } from 'wouter'
import type { Person } from '../../shared/model'
import { db } from './db'
import { Diary, MealDetail } from './Diary'
import { Household, Unlock, useStatus, Who } from './Household'
import { indexKitchen } from './kitchen'
import { MealEditor } from './MealEditor'
import { RecipeEditor } from './RecipeEditor'
import { RecipeDetails, Recipes } from './Recipes'
import { useSync } from './sync'
import { Avatar, HomeContext, Missing, Toast, useHome } from './ui'

function Header() {
  const { k, me } = useHome()
  const { phase, pending, label } = useStatus()
  return (
    <header className="brand-header">
      <Link href="/" className="brand">
        <img src="/kitchen.svg" alt="" />
        喵汪厨房
      </Link>
      <Link className="profile" href="/me" aria-label={`我的厨房，${k.names[me]}，${label}`}>
        <span className={`dot ${phase === 'idle' && !pending ? 'ok' : ''}`} />
        {label}
        <Avatar id={me} size={37} />
      </Link>
    </header>
  )
}

function Navigation({ path }: { path: string }) {
  return (
    <nav className="tabs" aria-label="厨房">
      <Link href="/" aria-current={path === '/' ? 'page' : undefined}>
        <IconBook2 />
        菜谱
      </Link>
      <Link className="btn primary" href="/meals/new">
        <IconPlus size={21} />
        记一顿
      </Link>
      <Link href="/meals" aria-current={path === '/meals' ? 'page' : undefined}>
        <IconToolsKitchen2 />
        餐桌
      </Link>
    </nav>
  )
}

function Pages() {
  const { k } = useHome()
  const [path] = useLocation()
  const tabs = path === '/' || path === '/meals'
  const scroll = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    window.scrollTo(0, tabs ? (scroll.current.get(path) ?? 0) : 0)
    const remember = () => scroll.current.set(path, window.scrollY)
    if (tabs) window.addEventListener('scroll', remember)
    return () => window.removeEventListener('scroll', remember)
  }, [path, tabs])
  return (
    <div className={`shell ${tabs ? 'tab-page' : ''}`}>
      {tabs && <Header />}
      <Activity mode={path === '/' ? 'visible' : 'hidden'}>
        <Recipes />
      </Activity>
      <Activity mode={path === '/meals' ? 'visible' : 'hidden'}>
        <Diary />
      </Activity>
      {tabs ? (
        <Navigation path={path} />
      ) : (
        <Switch key={path}>
          <Route path="/me" component={Household} />
          <Route path="/recipes/new">
            <RecipeEditor />
          </Route>
          <Route path="/recipes/:id/edit">
            {({ id }) => {
              const recipe = k.recipes.get(id)
              return recipe ? <RecipeEditor recipe={recipe} /> : <Missing />
            }}
          </Route>
          <Route path="/recipes/:id">
            {({ id }) => {
              const recipe = k.recipes.get(id)
              return recipe ? <RecipeDetails recipe={recipe} /> : <Missing />
            }}
          </Route>
          <Route path="/meals/new">
            <MealEditor />
          </Route>
          <Route path="/meals/:id/edit">
            {({ id }) => {
              const meal = k.meals.get(id)
              return meal ? <MealEditor meal={meal} /> : <Missing back="/meals" />
            }}
          </Route>
          <Route path="/meals/:id">
            {({ id }) => {
              const meal = k.meals.get(id)
              return meal ? <MealDetail meal={meal} /> : <Missing back="/meals" />
            }}
          </Route>
          <Route>
            <Redirect to="/" replace />
          </Route>
        </Switch>
      )}
    </div>
  )
}

const meKey = 'miaowang-kitchen.me'

function Kitchen() {
  const { phase } = useSync()
  const [me, set] = useState(() => localStorage.getItem(meKey) as Person | null)
  const rows = useLiveQuery(() => db.docs.where('deleted').equals(0).toArray())
  const k = useMemo(() => rows && indexKitchen(rows), [rows])
  function choose(id: Person) {
    localStorage.setItem(meKey, id)
    set(id)
  }
  if (phase === 'locked' || (!me && (phase === 'offline' || phase === 'error'))) return <Unlock />
  if (!k || (!me && (phase === 'checking' || phase === 'syncing')))
    return (
      <div className="loading" role="status">
        正在打开厨房…
      </div>
    )
  if (!me) return <Who names={k.names} choose={choose} />
  return (
    <HomeContext.Provider value={{ k, me, choose }}>
      <Pages />
    </HomeContext.Provider>
  )
}

export default function App() {
  const {
    needRefresh: [refresh],
    updateServiceWorker,
  } = useRegisterSW()
  return (
    <>
      <Kitchen />
      <Toast />
      {refresh && (
        <button className="toast" onClick={() => void updateServiceWorker(true)}>
          有新版本，点此刷新
        </button>
      )}
    </>
  )
}
