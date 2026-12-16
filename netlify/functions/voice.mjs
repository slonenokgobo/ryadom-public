import {sendModal} from '../lib/modal.mjs'
import {scope,verifiers} from '../lib/site.mjs'
import {getStore} from '@netlify/blobs'
import {voice} from '../lib/voice.mjs'
export const config={path:'/api/voice',rateLimit:{windowLimit:180,windowSize:60,aggregateBy:['ip']}}
export default function handle(req){
 const store=name=>getStore({name:scope(req,name),consistency:'strong'})
 const production=scope(req,'voice')==='voice'
 return voice(req,store('voice-features-v2'),store('encrypted-profiles-v1'),{
  ...verifiers,worker:production?verifiers.cloudWorker:verifiers.worker
 },production?sendModal:null)
}
