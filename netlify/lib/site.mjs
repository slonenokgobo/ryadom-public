// Set these in the hosting provider's function environment, for production only.
const verifier=value=>/^[a-f0-9]{64}$/.test(value||'')?value:undefined
export const verifiers={
 owner:verifier(process.env.RYADOM_OWNER_HASH),
 worker:verifier(process.env.RYADOM_WORKER_HASH)
}
export function scope(request,name){
 return new URL(request.url).hostname===process.env.RYADOM_HOST?name:'sandbox-'+name
}
