const express = require('express')
const cors = require('cors')
const path = require('path')
const fs = require('fs')

const app = express()
app.use(cors())
app.use(express.json())
app.use(express.static(__dirname))

const DATA_DIR = path.join(__dirname, 'data')
fs.mkdirSync(DATA_DIR, { recursive: true })

const ok = (res, data) => res.json({ success: true, data })
const fail = (res, msg, code = 400) => res.status(code).json({ success: false, error: msg })

function readJSON(file) {
  const p = path.join(DATA_DIR, file)
  if (!fs.existsSync(p)) return null
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return null }
}
function writeJSON(file, data) {
  fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(data, null, 2))
}

// ── Seed ─────────────────────────────────────────────────────────────────────
function seed() {
  if (readJSON('clients.json')) return
  writeJSON('clients.json', [
    { id: 'galego-barbearia', name: 'Galego Barbearia', segment: 'Barbearia', contact: 'Galego', package: 'starter', monthly_value: 997, stage: 'recorrente', start_date: '2026-05-01', services: ['Instagram'], next_delivery: '2026-06-30', notes: 'Cliente satisfeito, aberto a upsell de tráfego pago' },
    { id: 'coliseu-closefit', name: 'Coliseu Closefit', segment: 'Academia', contact: 'Diretor', package: 'growth', monthly_value: 1997, stage: 'proposta', start_date: null, services: ['Instagram', 'TikTok', 'Meta Ads'], next_delivery: null, notes: 'Aguardando assinatura do contrato' },
    { id: 'odonto-talita', name: 'Odonto Talita', segment: 'Clínica Odontológica', contact: 'Talita', package: 'site', monthly_value: 500, stage: 'recorrente', start_date: '2026-04-15', services: ['Site', 'SEO'], next_delivery: '2026-07-01', notes: 'Site entregue. Mantendo SEO' },
    { id: 'techflow-solutions', name: 'TechFlow Solutions', segment: 'Tecnologia B2B', contact: 'CEO', package: 'premium', monthly_value: 3497, stage: 'lead', start_date: null, services: [], next_delivery: null, notes: 'Reunião de diagnóstico agendada' },
    { id: 'padaria-dona-rosa', name: 'Padaria Dona Rosa', segment: 'Alimentação', contact: 'Rosa', package: 'starter', monthly_value: 997, stage: 'qualificado', start_date: null, services: ['Instagram'], next_delivery: null, notes: 'Enviar proposta esta semana' }
  ])
  writeJSON('mrr_history.json', [
    { month: 'Jan', mrr: 997 }, { month: 'Fev', mrr: 1994 }, { month: 'Mar', mrr: 1994 },
    { month: 'Abr', mrr: 2494 }, { month: 'Mai', mrr: 3491 }, { month: 'Jun', mrr: 3494 }
  ])
  writeJSON('metrics.json', {
    'galego-barbearia': [{ snapshot_date: '2026-06-23', followers: 1240, engagement: 4.2, posts: 12, organic_sessions: 0, notes: 'Mês positivo — crescimento orgânico sólido' }],
    'odonto-talita': [{ snapshot_date: '2026-06-23', followers: 340, engagement: 2.8, posts: 4, organic_sessions: 180, notes: 'SEO trazendo visitas ao site' }]
  })
  writeJSON('alerts.json', [
    { id: 'a1', level: 'warning', client_id: 'coliseu-closefit', client_name: 'Coliseu Closefit', message: 'Contrato em aberto há 7 dias', action: 'Fazer follow-up hoje', resolved: false, created_at: new Date().toISOString() },
    { id: 'a2', level: 'info', client_id: 'padaria-dona-rosa', client_name: 'Padaria Dona Rosa', message: 'Proposta ainda não enviada', action: 'Enviar proposta até sexta', resolved: false, created_at: new Date().toISOString() }
  ])
  console.log('✅ Dados iniciais criados')
}

seed()

// ── Routes ────────────────────────────────────────────────────────────────────

// Dashboard aggregate
app.get('/api/dashboard', (req, res) => {
  const clients = readJSON('clients.json') || []
  const mrr_history = readJSON('mrr_history.json') || []
  const active = clients.filter(c => ['ativo', 'recorrente'].includes(c.stage))
  const pipeline = clients.filter(c => ['lead', 'qualificado', 'proposta', 'negociacao'].includes(c.stage))
  const mrr = active.reduce((s, c) => s + c.monthly_value, 0)
  const avg_ticket = active.length ? Math.round(mrr / active.length) : 0
  const pipeline_value = pipeline.reduce((s, c) => s + c.monthly_value, 0)
  const total_mrr_potential = clients.reduce((s, c) => s + c.monthly_value, 0)
  const prev = mrr_history.length >= 2 ? mrr_history[mrr_history.length - 2].mrr : mrr
  ok(res, {
    mrr, avg_ticket, pipeline_value, total_mrr_potential,
    mrr_growth: prev ? Math.round(((mrr - prev) / prev) * 100) : 0,
    active_count: active.length,
    pipeline_count: pipeline.length,
    total_clients: clients.length,
    mrr_history
  })
})

// Clients
app.get('/api/clients', (req, res) => ok(res, readJSON('clients.json') || []))

app.get('/api/clients/:id', (req, res) => {
  const c = (readJSON('clients.json') || []).find(x => x.id === req.params.id)
  c ? ok(res, c) : fail(res, 'Cliente não encontrado', 404)
})

app.post('/api/clients', (req, res) => {
  const clients = readJSON('clients.json') || []
  const slug = (req.body.name || 'cliente').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
  const client = {
    id: `${slug}-${Date.now()}`,
    name: req.body.name, segment: req.body.segment || '', contact: req.body.contact || '',
    package: req.body.package || 'starter', monthly_value: Number(req.body.monthly_value) || 0,
    stage: req.body.stage || 'lead', start_date: null,
    services: req.body.services || [], next_delivery: null, notes: req.body.notes || ''
  }
  clients.push(client)
  writeJSON('clients.json', clients)
  ok(res, client)
})

app.put('/api/clients/:id', (req, res) => {
  const clients = readJSON('clients.json') || []
  const idx = clients.findIndex(x => x.id === req.params.id)
  if (idx === -1) return fail(res, 'Cliente não encontrado', 404)
  clients[idx] = { ...clients[idx], ...req.body, id: clients[idx].id }
  writeJSON('clients.json', clients)
  ok(res, clients[idx])
})

// Metrics per client (returns array of snapshots)
app.get('/api/metrics/:clientId', (req, res) => {
  const all = readJSON('metrics.json') || {}
  ok(res, all[req.params.clientId] || [])
})

app.post('/api/metrics/:clientId', (req, res) => {
  const all = readJSON('metrics.json') || {}
  if (!all[req.params.clientId]) all[req.params.clientId] = []
  all[req.params.clientId].push({ ...req.body, snapshot_date: new Date().toISOString().split('T')[0] })
  writeJSON('metrics.json', all)
  ok(res, all[req.params.clientId])
})

// Alerts
app.get('/api/alerts', (req, res) => {
  const alerts = (readJSON('alerts.json') || []).filter(a => !a.resolved)
  ok(res, alerts)
})

app.put('/api/alerts/:id/resolve', (req, res) => {
  const alerts = readJSON('alerts.json') || []
  const idx = alerts.findIndex(a => a.id === req.params.id)
  if (idx !== -1) alerts[idx].resolved = true
  writeJSON('alerts.json', alerts)
  ok(res, { resolved: true })
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`\n📊 Agency Dashboard → http://localhost:${PORT}`)
  console.log(`   Clientes: ${(readJSON('clients.json') || []).length}`)
})
