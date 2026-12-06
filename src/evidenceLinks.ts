export type EvidenceKind='plan'|'video'
export function normalizeEvidenceUrl(input:string,kind:EvidenceKind):string|null{
 try{
  const u=new URL(input.trim())
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null
  const host=u.hostname,path=u.pathname
  if(kind==='video'){
   let id:string|null=null
   if(host==='youtu.be')id=/^\/([A-Za-z0-9_-]{11})\/?$/.exec(path)?.[1]??null
   else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(host)){
    if(path==='/watch')id=u.searchParams.get('v')
    else id=/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/.exec(path)?.[1]??null
   }
   return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null
  }
  let id:string|null=null
  if(host==='drive.google.com'){
   id=/^\/file\/d\/([A-Za-z0-9_-]{10,150})(?:\/(?:view|preview|edit))?\/?$/.exec(path)?.[1]??null
   if(path==='/open')id=u.searchParams.get('id')
   if(id&&/^[A-Za-z0-9_-]{10,150}$/.test(id))return 'https://drive.google.com/file/d/'+id+'/view'
  }
  if(host==='docs.google.com'){
   id=/^\/document\/d\/([A-Za-z0-9_-]{10,150})(?:\/(?:edit|view|preview))?\/?$/.exec(path)?.[1]??null
   if(id)return 'https://docs.google.com/document/d/'+id+'/edit'
  }
  return null
 }catch{return null}
}
export function youtubeAt(url:string,seconds:number):string|null{
 const canonical=normalizeEvidenceUrl(url,'video')
 return canonical&&Number.isInteger(seconds)&&seconds>=0?canonical+'&t='+seconds+'s':null
}
