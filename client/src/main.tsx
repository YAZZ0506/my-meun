import { createRoot } from 'react-dom/client'
import App from './App'
import { db } from './db'
import { startSync } from './sync'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
db.open()
  .then(() => {
    startSync()
    root.render(<App />)
  })
  .catch(() => {
    root.render(
      <main className="empty welcome">
        <p>打不开手机里的菜谱。请检查浏览器的储存空间后重试。</p>
        <button className="btn primary" onClick={() => location.reload()}>
          重新打开
        </button>
      </main>,
    )
  })
