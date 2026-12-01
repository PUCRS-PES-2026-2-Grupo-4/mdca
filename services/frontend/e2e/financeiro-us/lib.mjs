import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Screenshots, downloads e arquivos de anexo gerados vão para SAIDA (padrão: ./saida, fora do git).
export const SP = process.env.SAIDA ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'saida')
export const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const EXE = process.env.CHROMIUM_PATH ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`
fs.mkdirSync(`${SP}/shots`, { recursive: true })
fs.mkdirSync(`${SP}/downloads`, { recursive: true })

export async function abrir(modulo = 'financeiro') {
  const browser = await chromium.launch({ executablePath: fs.existsSync(EXE) ? EXE : undefined })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  const page = await context.newPage()
  const log = []
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(`[console.${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => log.push(`[pageerror] ${e.message}`))
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) log.push(`[http ${r.status()}] ${r.request().method()} ${r.url()}`) })
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' })
  await page.getByPlaceholder('usuario@empresa.com').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
  await page.locator('input[type=password]').fill(process.env.E2E_SENHA ?? 'change-me-admin')
  await page.getByText(modulo === 'gestao' ? 'Projetos' : 'Financeira', { exact: true }).click()
  await page.getByRole('button', { name: 'Acessar' }).click()
  await page.waitForURL(new RegExp(`/${modulo}`))
  await page.waitForTimeout(1500)
  const hoje = await api(page, 'GET', '/api/financeiro/today')
  HOJE = hoje.status === 200 ? JSON.parse(hoje.body).today : new Date().toISOString().slice(0, 10)
  return { browser, context, page, log }
}

// Datas relativas ao "hoje" do servidor (GET /today): os cenários valem em qualquer dia.
export let HOJE
const utc = (iso) => new Date(`${iso}T00:00:00Z`)
/** hoje + n dias, em ISO. */
export const dia = (n) => new Date(utc(HOJE).getTime() + n * 86400000).toISOString().slice(0, 10)
/** Mês de hoje + n, como aaaa-mm. */
export const mes = (n) => {
  const d = utc(HOJE)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 7)
}
/** Último dia do mês aaaa-mm, em ISO. */
export const fimDoMes = (m) => {
  const [a, mm] = m.split('-').map(Number)
  return new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10)
}
/** ISO → dd/mm/aaaa. */
export const br = (iso) => iso.split('-').reverse().join('/')
/** Número → "R$ 1.234,56", como a UI formata. */
export const moeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v).replace(/\u00a0/g, ' ')

export async function shot(page, name) {
  await page.screenshot({ path: `${SP}/shots/${name}.png`, fullPage: true })
}

export async function texto(page) {
  return (await page.locator('main').first().innerText()).replace(/\u00a0/g, ' ').replace(/\n{2,}/g, '\n')
}

export async function api(page, method, path, body) {
  return page.evaluate(async ({ method, path, body }) => {
    const sess = JSON.parse(localStorage.getItem('mdca:sessao') || '{}'); const token = sess.accessToken ?? sess.access_token ?? sess.token ?? Object.values(sess).find((v) => typeof v === 'string' && v.split('.').length === 3)
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined })
    const t = await r.text()
    return { status: r.status, body: t.slice(0, 4000) }
  }, { method, path, body })
}
