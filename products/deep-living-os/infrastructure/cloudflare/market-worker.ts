import {fetchApprovedSource,type ApprovedSource} from '../../src/treg-gateway';
type Bucket={put(key:string,value:string,options?:{onlyIf:{etagDoesNotMatch:string}}):Promise<unknown|null>};
type Env={MARKET_EVIDENCE:Bucket;TREG_TOKEN?:string;MARKET_ENABLED?:string;APPROVED_SOURCE_JSON?:string};
export default {
 async fetch(){return Response.json({service:'deep-living-market-ingestion',mode:'private scheduled ingestion; no public data API'});},
 async scheduled(_event:unknown,env:Env){
  if(env.MARKET_ENABLED!=='true'||!env.TREG_TOKEN||!env.APPROVED_SOURCE_JSON)return;
  const source=JSON.parse(env.APPROVED_SOURCE_JSON) as ApprovedSource;
  if(!/^[a-zA-Z0-9_-]+$/.test(source.id))throw new Error('Invalid source ID');
  const day=new Date().toISOString().slice(0,10),key='market/'+source.id+'/'+day;
  // Reserve before spending. No automatic retries after an ambiguous paid response.
  const reservation=await env.MARKET_EVIDENCE.put(key+'/claim.json',JSON.stringify({claimedAt:new Date().toISOString()}),{onlyIf:{etagDoesNotMatch:'*'}});
  if(!reservation)return;
  try{const evidence=await fetchApprovedSource(source,env.TREG_TOKEN,true);await env.MARKET_EVIDENCE.put(key+'/evidence.json',JSON.stringify(evidence));}
  catch(e){await env.MARKET_EVIDENCE.put(key+'/error.json',JSON.stringify({at:new Date().toISOString(),status:'manual_review',message:e instanceof Error?e.message:'Unknown provider failure'}));throw e;}
 }
};
