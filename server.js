import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import { MethodManager } from './opt/uncor/manager.js'
import { solveMKR } from './mechanik/sde/dif.js'
import { solveMKE } from './mechanik/sde/element.js'
import { solveAnalytical } from './mechanik/sde/analytic.js'
import { Conditions as SdeConditions } from './mechanik/sde/cond.js'
import { solveScheme } from './mechanik/compute/scheme.js'
import { solveHeatAnalytical } from './mechanik/compute/analytic.js'
/**
 * @typedef {{coords:number[], func:string, method:'grad' | 'fast' | 'gauss' | 'fletcher'}} UnConExtrBody
 */

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = 8000

const views = path.join(__dirname, 'views')

app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    const ms = Date.now() - start
    console.log(`${res.statusCode} ${req.method} ${req.originalUrl} — ${ms}ms`)
  })
  next()
})

app.use(express.static(path.join(__dirname, 'public')))
app.use('/vendor/katex', express.static(path.join(__dirname, 'node_modules/katex/dist')))
app.get('/vendor/chart.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js'))
})
app.use(express.json())


app.get('/', (req, res) => {
  res.sendFile(path.join(views,'index.html'))
})

app.get('/opt/unextr',(req,res)=>{
  res.sendFile(path.join(views,'opt','num_one.html'))
})


app.get('/api/time', (req, res) => {
  res.json({ now: new Date().toISOString() })
})

app.post('/api/opt/unconextr', (req, res) => {
  const { func, coords, method } = req.body || {}

  if (typeof func !== 'string' || func.trim() === '') {
    return res.status(400).json({ error: 'Поле func должно быть непустой строкой' })
  }

  let start
  if (Array.isArray(coords)) {
    start = coords
  } else if (coords && typeof coords === 'object' && coords.x !== undefined && coords.y !== undefined && coords.z !== undefined
  ) {
    start = [coords.x, coords.y, coords.z]
  } else {
    return res.status(400).json({ 
      error: 'Поле coords должно быть массивом [x1, x2, x3] или объектом {x, y, z}' 
    })
  }

  if (start.length === 0 || start.some(v => typeof v !== 'number' || Number.isNaN(v))) {
    return res.status(400).json({ error: 'Все координаты в coords должны быть числами' })
  }

  const validMethods = ['grad', 'fast', 'gauss', 'fletcher']
  if (!validMethods.includes(method)) {
    return res.status(400).json({ 
      error: `Неизвестный метод. Допустимые: ${validMethods.join(', ')}` 
    })
  }

  try {
    const Solver = new MethodManager(func, start, method).Solver
    
    if (!Solver) {
      return res.status(500).json({ error: 'Не удалось инициализировать метод оптимизации' })
    }

    return res.json({
      answer: Solver.answer,
      historyIter: Solver.historyPoints,
      conv: Solver.historyConv,
    })
  } catch (e) {
    console.error('Ошибка при решении:', e)
    return res.status(500).json({ error: e.message || 'Внутренняя ошибка сервера' })
  }
})
app.get('/mechanick/mkrOrmke', (req, res) => {
  res.sendFile(path.join(views, 'mechanic', 'num_one.html'))
})

app.post('/api/mechanick/sde', async (req, res) => {
  const {method, step} = req.body || {}
  const interval = SdeConditions.end - SdeConditions.start
  if (!Number.isFinite(step) || step <= 0 || step > interval || Math.round(interval / step) > 10000) {
    return res.status(400).json({ error: 'Укажите положительный шаг не больше длины отрезка, до 10000 элементов' })
  }

  try {
    let result

    switch (method) {
      case 'mkr':
        result = solveMKR(step)
        break
      case 'mke':
        result = solveMKE(step)
        break
      default:
        return res.status(400).json({
          error:`Error ${method}`
        })
    }

    const analytical = await solveAnalytical(result.X)
    const absolute = result.Y.map((value, i) => Math.abs(value - analytical.valuesAtNodes[i]))
    res.json({
      data: { ...result, analytical, errors: { absolute, maxAbsolute: Math.max(...absolute) } }
    })
  }catch(error){
    res.status(500).json({
      error: 'Ошибка при вычислении', 
      details: error.message 
    })
  }
})

app.get('/mechanick/scheme', (req, res) => {
  res.sendFile(path.join(views, 'mechanic', 'num_two.html'))
})

app.post('/api/mechanic/scheme', async (req, res) => {
  const {stepX, stepT } = req.body || {}
  if (![stepX, stepT].every(v => Number.isInteger(v) && v >= 1 && v <= 2000)
      || (stepX + 1) * (stepT + 1) > 250000) {
    return res.status(400).json({ error: 'Укажите целые n и m от 1 до 2000, до 250000 узлов сетки' })
  }

  try {
    let result = solveScheme(stepX,stepT)
    const analytical = await solveHeatAnalytical(result.x, result.t)
    const maxByLayer = result.u.map((row, k) =>
      row.reduce((max, value, i) => Math.max(max, Math.abs(value - analytical.u[k][i])), 0))

    res.json({
      data: { ...result, analytical, errors: { maxByLayer, maxAbsolute: Math.max(...maxByLayer) } },
    })

  }catch(error) {
    res.status(500).json({
      error: 'Ошибка при вычислении', 
      details: error.message 
    })
  }
})

app.listen(PORT, () => {
  console.log(`RUN SERVER http://localhost:${PORT}`)
})


