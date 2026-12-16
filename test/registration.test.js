import {test} from 'node:test'
import assert from 'node:assert/strict'
import {register} from '../netlify/lib/registration.mjs'
import {username,labels} from '../public/username.js'
import {packs} from '../public/packs.js'
test('handles are normalized across languages and checked on the server',async()=>{
 for(const lang in packs)assert.equal(labels[lang].length,3)
 assert.equal(username('  Ｍaria_12 '),'maria_12')
 assert.equal(username('INÊS'),'inês')
 for(const invalid of ['','xx','a'.repeat(25),'a/b','a.b','-abc','<script>','%','a b','a\u202eb']){
  assert.equal((await register({},'id',invalid)).status,422)
 }
})
test('concurrent registrations of the same handle have one winner and retries are safe',async()=>{
 const names=new Map()
 const store={
  async set(key,value,options){
   assert.equal(options.onlyIfNew,true)
   if(names.has(key))return {modified:false}
   names.set(key,value)
   return {modified:true}
  },
  async get(key){return names.get(key)}
 }
 const claim=(user,name)=>register(store,user,encodeURIComponent(name))
 const results=await Promise.all([claim('first','María'),claim('second','MARÍA')])
 assert.equal(decodeURIComponent(results[0].name),'maría')
 assert.equal(results[1].status,409)
 assert.equal((await claim('first','maría')).name,results[0].name)
 assert.equal((await claim('second','maría')).status,409)
 assert.equal(names.size,1)
})
