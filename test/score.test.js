import {test} from 'node:test'
import assert from 'node:assert/strict'
import {words,align,score,streak,standing,compare} from '../public/score.js'

test('ignores case and punctuation like the training evaluation',()=>{
 assert.deepEqual(words('Hello, World!'),['hello','world'])
 assert.deepEqual(words('Eu quero água.'),['eu','quero','água'])
 assert.deepEqual(words('我想喝水。','zh'),['我','想','喝','水'])
 assert.deepEqual(words(''),[])
})
test('aligns heard words with the phrase',()=>{
 const {errors,ops}=align(['i','want','some','water'],['i','want','sun','water','please'])
 assert.equal(errors,2)
 assert.deepEqual(ops.map(o=>o.type),['ok','ok','sub','ok','extra'])
 assert.deepEqual(align(['a','b','c'],['a','c']).ops.map(o=>o.type),['ok','miss','ok'])
})
test('scores the share of words heard correctly',()=>{
 assert.deepEqual(score('I want water.','i want water'),{score:100,exact:true,ops:score('I want water.','i want water').ops,correct:3,total:3,said:3})
 assert.equal(score('I want some water','I want sun water').score,75)
 assert.equal(score('I want water','').score,0)
 assert.equal(score('Yes','no no no no').score,0,'never below zero')
 assert.equal(score('Good morning!','good morning good morning').score,50,'repeated words lower the score but keep it above zero')
 assert.equal(score('I want water','I water').score,67)
 assert.equal(score('','anything').score,0)
 assert.equal(score('我想喝水','我想喝','zh').score,75)
})
test('counts days in a row',()=>{
 const now=new Date(2026,11,16,12).getTime(),day=86400000
 assert.equal(streak([],now),0)
 assert.equal(streak([now,now-day,now-2*day,now-4*day],now),3)
 assert.equal(streak([now-day,now-2*day],now),2,'today is not over yet')
 assert.equal(streak([now-2*day],now),0)
})
test('summarises practice progress',()=>{
 const now=new Date(2026,11,16,12).getTime()
 const take=(date,stock)=>({date,stock})
 const rows=[{history:[take(now,90),take(now-86400000,80),take(1,40)]},{history:[take(2,50),take(3,60),take(4)]}]
 const s=standing(rows,now)
 assert.equal(s.streak,2)
 assert.equal(s.today,1)
 assert.equal(s.clarity,64)
 assert.equal(s.improvement,40,'last two average 85, first two 45')
 assert.deepEqual([s.start,s.latest,s.window],[45,85,2],'the change is shown as from → to')
 assert.equal(standing([{history:[take(now,50)]}],now).improvement,null)
})
test('compares a new score with earlier recordings of the phrase',()=>{
 assert.deepEqual(compare([],50),{first:true})
 assert.deepEqual(compare([{stock:70},{},{stock:40}],80),{best:70,record:true,since:40})
 assert.deepEqual(compare([{own:90}],80,'own'),{best:90,record:false,since:-10})
})
test('closest saved phrases for what a model heard',async()=>{
 const {closest}=await import('../public/score.js')
 const list=['Я хочу пить.','Доброе утро!','Подойди ко мне.','Я хочу спать.','Доброе утро!']
 assert.deepEqual(closest('я хочу печь',list,2),['Я хочу пить.','Я хочу спать.'])
 assert.equal(closest('Двое утро.',list)[0],'Доброе утро!')
 assert.equal(closest('Двое утро.',list).filter(p=>p==='Доброе утро!').length,1)
 assert.deepEqual(closest('',list),[])
})
