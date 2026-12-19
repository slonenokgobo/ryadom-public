import {test} from 'node:test'
import assert from 'node:assert/strict'
import {packs} from '../public/packs.js'
import * as locales from '../public/studio-locales.js'
import {labels} from '../public/username.js'
test('the app is Russian only, with its controls and 100 distinct practice phrases',()=>{
 assert.deepEqual(Object.keys(packs),['ru'])
 assert.equal(packs.ru.length,202)
 assert(packs.ru.every(x=>x.trim()))
 assert.equal(new Set(packs.ru.slice(102)).size,100)
 for(const table of [...Object.values(locales),labels])assert.deepEqual(Object.keys(table),['ru'])
})
