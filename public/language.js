// Russian only: the page is written in Russian, and packs.ru holds the strings code looks up by number.
import {packs} from './packs.js'
export const lang='ru'
export const t=i=>packs.ru[i]
export const phrases=packs.ru.slice(102)
export function voiceFor(voices){
 const matches=voices.filter(v=>v.localService&&v.lang.split(/[-_]/)[0].toLowerCase()==='ru')
 return matches.find(v=>navigator.languages.includes(v.lang))||matches[0]
}
export function setup(change){
 document.getElementById('record').textContent=t(10)
 change()
}
