// SHA-256 verifiers only. Production compute keys live in Modal Secrets.
export const verifiers={
  dispatcher: "2c2ad1ac9fe6211a2a78b75a28f7bcfc65addaf490f29224b557df2b358fbfa0",
  cloudWorker: "6d0099d9c9dc58c0d0124f3e2d619c0f7156175d913590e8821ce1ce8d63aeb2",
  trainer: "eaad6d4079798c91d190d0ecbb0ce09d20831aa465324508d3e10b57b87c5520",
  "owner": "be6918fb11ff37551bf0bb1240169a4d986c644bf5f7391911381672ca55356e",
  "worker": "f3dce6bb57cd29aaa5e905ed6148a00ce12a80e762b570fa15296169d9c8a910"
}
export function scope(request,name){
 return new URL(request.url).hostname==='ryadom-voice-pilot.netlify.app'?name:'sandbox-'+name
}
