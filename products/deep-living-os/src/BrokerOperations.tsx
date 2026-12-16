import {useEffect,useState,useRef} from 'react';
import {db,type Workspace} from './backend';
import {controls,stageNames,gate,prepareDraft,contractKinds,contractLabels,radar,type Kind,type ContractKind,type ControlRecord} from './broker-ops';
import {pesos} from './core';
import './broker-ops.css';
type Version={id:string;kind:ContractKind;version:number;body:string;created_by:string};
type Review={version_id:string;decision:string;notes:string};
export default function BrokerOperations({workspace,isDemo,userId,refreshWorkspace}:{workspace:Workspace;isDemo:boolean;userId:string;refreshWorkspace:()=>Promise<void>}){
 const [selected,setSelected]=useState('');
 const deal=workspace.deals.find(d=>d.id===selected)||workspace.deals[0];
 const prop=workspace.properties.find(p=>p.id===deal?.property_id);
 const [kind,setKind]=useState<Kind>('venta'),[profile,setProfile]=useState<Kind|null>(null);
 const [rows,setRows]=useState<ControlRecord[]>([]),[versions,setVersions]=useState<Version[]>([]),[reviews,setReviews]=useState<Review[]>([]);
 const [contractKind,setContractKind]=useState<ContractKind>('encargo'),[parties,setParties]=useState(''),[conditions,setConditions]=useState(''),[body,setBody]=useState('');
 const [reference,setReference]=useState(''),[reviewNotes,setReviewNotes]=useState(''),[reviewer,setReviewer]=useState(''),[credential,setCredential]=useState('');
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[canReview,setCanReview]=useState(false);
 const org=workspace.membership?.org_id;
 const loadSequence=useRef(0);
 async function load(id:string){
  if(!db||isDemo)return;
  const sequence=++loadSequence.current;
  const [p,c,v,r,u]=await Promise.all([db.from('dl_case_profiles').select('kind').eq('deal_id',id).maybeSingle(),db.from('dl_case_controls').select('*').eq('deal_id',id).order('stage'),db.from('dl_contract_versions').select('*').eq('deal_id',id).order('version',{ascending:false}),db.from('dl_contract_reviews').select('*'),db.from('dl_legal_reviewers').select('user_id').eq('org_id',org!).eq('user_id',userId).maybeSingle()]);
  if(sequence!==loadSequence.current)return;
  const err=[p,c,v,r,u].find(x=>x.error)?.error;if(err)throw new Error(err.message);
  setProfile(p.data?.kind??null);setRows(c.data??[]);setVersions(v.data??[]);setReviews(r.data??[]);setCanReview(Boolean(u.data));
 }
 useEffect(()=>{let active=true;setRows([]);setVersions([]);setReviews([]);setProfile(null);setBody('');setReference('');setParties('');setConditions('');setReviewNotes('');setNotice('');setLoaded(false);setCanReview(false);setKind(prop?.operation_type??'venta');
 if(deal){if(isDemo)setLoaded(true);else void load(deal.id).then(()=>{if(active)setLoaded(true)}).catch(e=>{if(active)setNotice('No se pudo cargar: '+e.message)});}
 return()=>{active=false;loadSequence.current++};},[deal?.id,org,userId,isDemo]);
 async function rpc(name:string,args:Record<string,unknown>){if(!db||isDemo)throw new Error('Acción reservada a un backend configurado');const {error}=await db.rpc(name,args);if(error)throw new Error(error.message);}
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setNotice('');try{await fn();if(!isDemo&&deal){await load(deal.id);await refreshWorkspace();}setNotice(isDemo?'Cambio temporal de demostración.':'Operación confirmada por el servidor.');}catch(e){setNotice(e instanceof Error?e.message:'No se confirmó la operación');}finally{setBusy(false)}}
 const current=gate(deal?.stage??1,rows),latest=versions.find(v=>v.kind===contractKind),review=latest&&reviews.find(r=>r.version_id===latest.id);
 const insights=radar(workspace.demands,workspace.properties);
 return <div className="dl-ops">
 <div className="section-title"><div><span className="eyebrow">DEEP LIVING · BROKER OS</span><h1>Expedientes y contratos</h1><p>Control por etapa, evidencia, revisión y oportunidades de tu cartera.</p></div></div>
 {isDemo&&<div className="demo-banner">Demostración temporal. No se guardan documentos ni se valida jurídicamente ningún contrato.</div>}
 {notice&&<div role="status" className="dl-ops-notice">{notice}</div>}
 {!deal?<section className="panel"><h2>No hay operaciones</h2><p>Crea una operación en el menú Operaciones para comenzar.</p></section>:<>
 <section className="panel dl-ops-section"><label className="field-label">Expediente<select disabled={busy} value={deal.id} onChange={e=>setSelected(e.target.value)}>{workspace.deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
 <p>{prop?.address??'Inmueble por individualizar'} · {pesos(deal.price)}</p>
 {!loaded?<p>Expediente no disponible hasta confirmar su carga.</p>:!profile?<><h2>Activar control estructurado</h2><label className="field-label">Tipo de operación<select value={kind} disabled={Boolean(prop)||busy} onChange={e=>setKind(e.target.value as Kind)}><option value="venta">Compraventa</option><option value="arriendo">Arriendo</option></select></label><p>Activa controles obligatorios en una operación inicial. No altera expedientes anteriores.</p><button className="btn primary" disabled={busy||deal.stage!==1} onClick={()=>void run(async()=>{if(isDemo){setProfile(kind);setRows(controls(kind).map(c=>({control_key:c.key,stage:c.stage,label:c.label,owner_label:c.owner,status:'pending',evidence:null,confirmed_by:null,confirmed_at:null})));}else await rpc('dl_activate_case',{p_deal:deal.id,p_kind:kind});})}>Activar expediente</button></>:<>
 <h2>Etapa {deal.stage} · {stageNames(profile)[deal.stage-1]}</h2><p>{current.confirmed} de {current.total} controles hasta esta etapa. {current.ready?'Controles satisfechos; verifica tareas adicionales.':'Pendientes: '+current.pending.length}</p>
 <div className="dl-ops-stages">{stageNames(profile).map((name,i)=><span key={name} className={i+1===deal.stage?'current':''}>{i+1}. {name}</span>)}</div>
 <label className="field-label">Referencia de evidencia (documento, fecha, responsable)<textarea value={reference} onChange={e=>setReference(e.target.value)} /></label>
 {rows.filter(c=>c.stage<=deal.stage).map(c=><div className="dl-ops-row" key={c.control_key}><div><strong>{c.label}</strong><small>{c.owner_label} · {c.status==='confirmed'?'Confirmado':'Pendiente'}</small>{c.evidence&&<p>{c.evidence}</p>}</div>{c.status==='pending'&&<button className="btn secondary" disabled={busy||reference.trim().length<12||(c.owner_label==='Abogado'&&!canReview&&!isDemo)} onClick={()=>void run(async()=>{if(isDemo)setRows(x=>x.map(a=>a.control_key===c.control_key?{...a,status:'confirmed',evidence:reference,confirmed_by:'demo',confirmed_at:new Date().toISOString()}:a));else await rpc('dl_confirm_control',{p_deal:deal.id,p_key:c.control_key,p_evidence:reference});setReference('');})}>Registrar evidencia</button>}</div>)}
 {deal.stage===8&&<div>{deal.closed_at?<strong>Cierre registrado.</strong>:<button className="btn primary" disabled={isDemo||busy||!current.ready||reference.trim().length<12||workspace.tasks.some(t=>t.deal_id===deal.id&&t.blocking&&t.status!=='hecha')} onClick={()=>void run(()=>rpc('dl_close_case',{p_deal:deal.id,p_summary:reference}))}>Confirmar cierre con constancia</button>}</div>}
 <p>Los controles de abogado requieren un revisor designado. La evidencia de las partes se registra como constancia, no como firma.</p></>}
 </section>
 <section className="panel dl-ops-section"><h2>Documentos de la operación</h2>{workspace.documents.filter(d=>d.deal_id===deal.id).map(d=><div className="dl-ops-row" key={d.id}><strong>{d.title}</strong><small>{d.verification} · {d.visibility}</small></div>)}<p>Los archivos se incorporan desde Operaciones. Recibido no significa verificado.</p></section>
 <section className="panel dl-ops-section"><h2>Preparación contractual</h2><p>Genera un esquema editable, no un contrato listo para firmar. Solo una versión específica puede recibir revisión profesional.</p>
 <label className="field-label">Tipo de documento<select value={contractKind} onChange={e=>{setContractKind(e.target.value as ContractKind);setBody('');}}>{contractKinds.map(k=><option key={k} value={k}>{contractLabels[k]}</option>)}</select></label>
 <label className="field-label">Partes y representación declarada<input value={parties} onChange={e=>setParties(e.target.value)}/></label>
 <label className="field-label">Condiciones y plazos declarados<textarea value={conditions} onChange={e=>setConditions(e.target.value)}/></label>
 <button className="btn secondary" disabled={!parties.trim()||!conditions.trim()||busy} onClick={()=>setBody(prepareDraft(contractKind,deal,prop,parties,conditions))}>Preparar borrador</button>
 {latest&&<button className="btn secondary" disabled={busy} onClick={()=>setBody(latest.body)}>Editar última versión como nueva</button>}
 <label className="field-label">Texto del borrador<textarea rows={12} value={body} onChange={e=>setBody(e.target.value)}/></label>
 <button className="btn primary" disabled={busy||!loaded||body.trim().length<20||body.length>100000} onClick={()=>void run(async()=>{if(isDemo)setVersions(v=>[{id:crypto.randomUUID(),kind:contractKind,version:(latest?.version??0)+1,body,created_by:'demo'},...v]);else await rpc('dl_create_contract',{p_deal:deal.id,p_kind:contractKind,p_body:body});setBody('');})}>Guardar nueva versión</button>
 {latest&&<><h3>Versión vigente: {latest.version}</h3><p>{review?review.decision==='approved'?'Aprobación registrada para esta versión (no es firma).':'Cambios solicitados':'Sin revisión profesional'}</p>{review&&<p>{review.notes}</p>}<pre className="dl-ops-contract">{latest.body}</pre><button className="btn secondary" onClick={()=>{const url=URL.createObjectURL(new Blob([latest.body],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='borrador-'+contractKind+'-v'+latest.version+'.txt';a.click();URL.revokeObjectURL(url);}}>Descargar texto de versión</button>
 {!review&&canReview&&latest.created_by!==userId&&<><label className="field-label">Observaciones del revisor<textarea value={reviewNotes} onChange={e=>setReviewNotes(e.target.value)}/></label>{['approved','changes_requested'].map(d=><button key={d} className="btn secondary" disabled={busy||reviewNotes.trim().length<8} onClick={()=>void run(async()=>{await rpc('dl_review_contract',{p_version:latest.id,p_decision:d,p_notes:reviewNotes});setReviewNotes('');})}>{d==='approved'?'Registrar aprobación':'Solicitar cambios'}</button>)}</>}
 <details><summary>Historial de versiones</summary>{versions.filter(v=>v.kind===contractKind).map(v=><details key={v.id}><summary>Versión {v.version} · {reviews.find(r=>r.version_id===v.id)?.decision??'sin revisión'}</summary><pre className="dl-ops-contract">{v.body}</pre></details>)}</details></>}
 </section>
 {workspace.membership?.role==='admin'&&!isDemo&&<section className="panel dl-ops-section"><h2>Designación jurídica</h2><p>El administrador debe comprobar previamente la identidad y habilitación profesional. Deep Living no verifica credenciales por sí solo. El abogado debe ser miembro autorizado.</p><label className="field-label">UUID del usuario<input value={reviewer} onChange={e=>setReviewer(e.target.value)}/></label><label className="field-label">Referencia de comprobación<input value={credential} onChange={e=>setCredential(e.target.value)}/></label><button className="btn secondary" disabled={busy||credential.trim().length<8||!reviewer.trim()} onClick={()=>void run(()=>rpc('dl_assign_reviewer',{p_org:org,p_user:reviewer,p_reference:credential}))}>Designar revisor</button></section>}
 </>}
 <section className="panel dl-ops-section"><h2>Radar de demanda interna</h2><p>Se calcula con el inventario y demandas de esta oficina. No representa el mercado nacional ni una predicción.</p>{insights.length===0?<p>No hay demandas registradas.</p>:insights.map(i=><div className="dl-ops-row" key={i.id}><div><strong>{i.client} · {i.commune}</strong><small>{pesos(i.budget)} · {i.count} coincidencias de cartera</small></div><span>{i.count?i.best:'Explorar captación compatible'}</span></div>)}</section>
 </div>;
}
