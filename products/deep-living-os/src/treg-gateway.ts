/** Server-only adapter. A registry entry is not a grant of data rights. */
export type ApprovedSource={id:string;endpoint:string;query:Record<string,string>;licenseRef:string;purpose:'market-aggregate';maxResponseBytes:number};
export async function fetchApprovedSource(source:ApprovedSource,token:string,enabled:boolean,fetcher:typeof fetch=fetch){
 if(!enabled||!token||source.purpose!=='market-aggregate'||source.licenseRef.trim().length<8)throw new Error('Source not authorized');
 if(!/^[a-zA-Z0-9._-]+$/.test(source.endpoint)||!(/^[a-zA-Z0-9_-]+$/.test(source.id))||!Number.isInteger(source.maxResponseBytes)||source.maxResponseBytes<1||source.maxResponseBytes>2_000_000)throw new Error('Invalid source policy');
 const url=new URL('https://treg.to/call/'+source.endpoint);for(const [key,value] of Object.entries(source.query))url.searchParams.set(key,value);
 const res=await fetcher(url,{method:'GET',headers:{'X-Treg-Token':token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw new Error('Provider HTTP '+res.status+'; no automatic paid retry');
 if(!res.body)throw new Error('Empty response');
 const reader=res.body.getReader(),decoder=new TextDecoder();let size=0,body='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>source.maxResponseBytes){await reader.cancel();throw new Error('Response too large');}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{reader.releaseLock();}
 const payload:unknown=JSON.parse(body);
 return {sourceId:source.id,endpoint:source.endpoint,licenseRef:source.licenseRef,retrievedAt:new Date().toISOString(),status:'unverified' as const,payload};
}
