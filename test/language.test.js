import {test} from 'node:test'
import assert from 'node:assert/strict'
import {packs} from '../public/packs.js'
import {suggest,names} from '../public/region.js'
const codes=Object.keys(packs)
test('every language has controls and 100 distinct phrases',()=>{
 assert.equal(codes.length,17)
 for(const [code,pack] of Object.entries(packs)){
  assert(names[code]);assert.equal(pack.length,202)
  assert(pack.every(x=>x.trim()))
  assert.equal(new Set(pack.slice(102)).size,100,code)
 }
})
test('country, multilingual region and browser fallback',()=>{
 for(const [region,browser,expected] of [['CA','fr-CA','fr'],['CH','it-CH','it'],['BR','en-US','pt'],['KR','ru','ko'],['US','es-MX','es'],['JP','en','ja'],['IN','hi','hi'],[null,'nb-NO','no'],['ZZ','xx','en']])
 assert.equal(suggest(region,[browser],codes),expected)
})
