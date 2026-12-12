import { strings, type Lang } from './strings'
import { content, home } from './content'
import { config as c, limit } from './config'
import type { Bus, Role } from './types'
const main = document.querySelector('main')!
let lang: Lang = navigator.language.startsWith('uk') ? 'uk' : 'en'
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
/** Read motion preference at run start. */
export function reduceMotion() {
  return reduced
}
function button(selector: string, fn: () => void) {
  main.querySelector<HTMLButtonElement>(selector)!.onclick = fn
}
function help() {
  const s = strings[lang]
  return matchMedia('(pointer:coarse)').matches ? s.touch : s.help
}
/** Role selection. */
export function menu(start: (role: Role) => void, error = false) {
  const s = strings[lang]
  document.documentElement.lang = lang
  document.title = s.first + ' ' + s.second + s.dot + s.name
  main.innerHTML = `
    <header><b><i></i>${content.themes.get(home.theme).name[lang]}</b><button id="lang">${s.language}</button></header>
    <section><h1>${s.first} <em>${s.second}</em></h1>
    <strong>${error ? s.error : s.name}</strong></section>
    <footer><div class="buttons"><button id="runner">${s.runner}</button>
    <button id="chaser">${s.chaser}</button></div>
    <p>${help()}</p><label><input type="checkbox" ${reduced ? 'checked' : ''}>${s.reduce}</label></footer>`
  button('#lang', () => {
    lang = lang === 'uk' ? 'en' : 'uk'
    menu(start, error)
  })
  main.querySelector('input')!.onchange = (e) => {
    reduced = (e.target as HTMLInputElement).checked
  }
  for (const role of ['runner', 'chaser'] as const) button('#' + role, () => start(role))
}
/** Display counters without replacing the canvas or intercepting swipes. */
export function hud(bus: Bus, role: Role) {
  const s = strings[lang]
  main.innerHTML = `<aside><div><b>${role === 'runner' ? s.runnerRole : s.chaserRole}</b>
    <b id="time"></b><b id="score"></b></div>
    <div><span>${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><small>${help()}</small>`
  const meter = main.querySelector('meter')!
  const time = main.querySelector('#time')!,
    score = main.querySelector('#score')!,
    gap = main.querySelector('#gap')!
  bus.on('distanceChanged', (e) => {
    time.textContent = Math.ceil((limit - e.tick) / c.hz) + s.s
    score.textContent = Math.floor(e.metres) + s.m + s.coin + e.coins
    meter.value = 1 - Math.min(1, e.gap / (c.lead * 1.5))
    gap.textContent = e.gap.toFixed(1) + s.m
  })
  bus.on('runEnded', () => {
    main.querySelector('small')!.textContent = s.saving
  })
}
/** End screen after saving. */
export function result(
  role: Role,
  winner: Role,
  coins: number,
  metres: number,
  depth: number,
  saved: boolean,
  retry: () => void,
  back: () => void,
) {
  const s = strings[lang]
  main.innerHTML = `<article><strong>${s.chain} ${depth}</strong>
    <h2>${role === winner ? s.win : s.loss}</h2><p>${winner === 'runner' ? s.escaped : s.tagged}</p>
    <p>${Math.floor(metres)} ${s.m}${s.sep}${s.coins} ${coins}</p>
    <div class="buttons"><button id="retry">${s.retry}</button>
    <button id="back">${s.menu}</button></div><p>${saved ? s.saved : s.error}</p></article>`
  button('#retry', retry)
  button('#back', back)
}
