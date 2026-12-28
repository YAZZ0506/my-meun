import { createRoot } from 'react-dom/client'
import App, { Crash } from './App'
import { db } from './lib/db'
import { watchKeyboard } from './lib/screen'
import { startSync } from './lib/sync'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
/** iOS 偶尔会卡在打开本机数据库这一步，重新加载一次就好；总得给个说法，不能一直转 */
const slow = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('手机里的数据一直没有打开')), 15_000))

watchKeyboard()
Promise.race([db.open(), slow]).then(
  () => {
    startSync()
    root.render(<App />)
  },
  (error) => root.render(<Crash error={error} />),
)
