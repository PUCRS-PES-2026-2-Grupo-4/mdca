import { abrir, api } from './lib.mjs'
const { browser, page } = await abrir('financeiro')
console.log(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mdca:sessao')))))
for (const p of process.argv.slice(2)) { const [m, path, body] = p.split(' '); console.log(`\n### ${m} ${path}`); console.log(JSON.stringify(await api(page, m, path, body ? JSON.parse(body) : undefined))) }
await browser.close()
