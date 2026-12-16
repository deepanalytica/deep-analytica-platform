import {useCallback,useEffect,useMemo,useState,type FormEvent,type ReactNode} from 'react';
import {Activity,ArrowRight,ArrowUpRight,BarChart3,BookOpen,Building2,Check,ChevronRight,Clock3,Compass,Download,FileCheck2,FileText,FolderClosed,GitBranch,Globe2,Home,LayoutDashboard,LockKeyhole,LogOut,MapPin,Menu,Network,Plus,Receipt,RefreshCw,Search,ShieldAlert,ShieldCheck,Upload,UsersRound,Wallet,X,type LucideIcon} from 'lucide-react';
import {STAGES,dealStages,commission,matchDemand,mayAdvance,parseNeed,pesos,priorities,type Deal,type Demand,type DealEvent,type Property,type Task} from './core';
import {demoDeals,demoDemands,demoEvents,demoProperties,demoTasks} from './demo';
import {makePrecheck} from './evidence';
import {buildPrecheckReport,safeReportFilename} from './reports';
import PublicSite from './PublicSite';
import DecisionIntelligence from './DecisionIntelligence';
import BusinessLocation from './BusinessLocation';
import BrokerOperations from './BrokerOperations';
import OperationPulse,{type OperationFlow} from './OperationPulse';
import {addParticipant,addRow,advance,configured,db,loadWorkspace,provisionOrganization,sendMagicLink,taskDone,uploadDocument,type Workspace} from './backend';
import './styles.css';

type Tab='brokerops'|'command'|'business'|'decision'|'intelligence'|'match'|'properties'|'deals'|'verify'|'track'|'network'|'finance'|'evidence';
type FormKind='property'|'demand'|'deal'|'task'|'contact'|'exchange'|'fee'|'participant'|null;
type Notice={kind:'ok'|'error';message:string};
const MENU:{key:Tab;label:string;icon:LucideIcon;group:string}[]=[
 {key:'command',label:'Centro de mando',icon:LayoutDashboard,group:'OPERACIONES'},
 {key:'deals',label:'Operaciones',icon:GitBranch,group:'OPERACIONES'},
 {key:'brokerops',label:'Expedientes y contratos',icon:FileCheck2,group:'OPERACIONES'},
 {key:'verify',label:'PreCheck',icon:ShieldCheck,group:'OPERACIONES'},
 {key:'track',label:'Mi Operación',icon:Activity,group:'OPERACIONES'},
 {key:'match',label:'Búsqueda y demandas',icon:Search,group:'COMERCIAL'},
 {key:'properties',label:'Propiedades',icon:Building2,group:'COMERCIAL'},
 {key:'network',label:'Colaboraciones',icon:Network,group:'COMERCIAL'},
 {key:'intelligence',label:'Intelligence',icon:Compass,group:'INTELIGENCIA'},
 {key:'decision',label:'Decision Intelligence',icon:BarChart3,group:'INTELIGENCIA'},
 {key:'business',label:'Ubicación para negocios',icon:MapPin,group:'INTELIGENCIA'},
 {key:'evidence',label:'Fuentes y evidencia',icon:BookOpen,group:'INTELIGENCIA'},
 {key:'finance',label:'Comisiones',icon:Wallet,group:'GESTIÓN'}
];
const liveInitial:Workspace={membership:null,properties:[],demands:[],deals:[],tasks:[],events:[],contacts:[],fees:[],documents:[],exchanges:[],studies:[]};
const demoInitial:Workspace={membership:{org_id:'demo',role:'admin'},properties:demoProperties,demands:demoDemands,deals:demoDeals,tasks:demoTasks,events:demoEvents,contacts:[{id:'C-1',name:'Cliente de ejemplo',kind:'comprador'}],fees:[{id:'F-1',deal_id:'O-301',rate:2,add_vat:true,due_milestone:'promesa',state:'pactada'}],documents:[],exchanges:[{id:'N-1',partner_name:'Corredor de ejemplo',details:'Solicitud de vivienda de tres dormitorios en Curicó',status:'propuesta'}],studies:[]};
const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'demo-'+Date.now().toString(36);
const formatDate=(v?:string|null)=>v?new Date(v).toLocaleDateString('es-CL',{day:'2-digit',month:'short',year:'numeric'}):'Sin fecha';
const numeric=(v:FormDataEntryValue|null)=>Number(v||0);
function IconTile({icon:Icon,tone='blue'}:{icon:LucideIcon;tone?:'blue'|'mint'|'amber'|'slate'}){return <span className={'icon-tile '+tone}><Icon size={19} strokeWidth={1.8}/></span>}
function Metric({label,value,sub,icon}:{label:string;value:string|number;sub:string;icon:LucideIcon}){return <div className="metric"><div className="metric-top"><span>{label}</span><IconTile icon={icon} tone="slate"/></div><strong>{value}</strong><small>{sub}</small></div>}
function Pill({children,tone='slate'}:{children:ReactNode;tone?:'mint'|'amber'|'red'|'slate'|'blue'}){return <span className={'pill '+tone}>{children}</span>}
function SectionTitle({eyebrow,title,subtitle,actions}:{eyebrow?:string;title:string;subtitle?:string;actions?:ReactNode}){return <div className="section-title"><div><span className="eyebrow">{eyebrow||'DEEP LIVING OS'}</span><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>{actions&&<div className="section-actions">{actions}</div>}</div>}
function Empty({title,description}:{title:string;description:string}){return <div className="empty"><FolderClosed size={28}/><strong>{title}</strong><span>{description}</span></div>}
function Box({children,heading,action}:{children:ReactNode;heading?:string;action?:ReactNode}){return <section className="panel">{heading&&<div className="panel-heading"><h2>{heading}</h2>{action}</div>}{children}</section>}
function StageBar({stage}:{stage:number}){return <div className="stage-bars" aria-label={'Etapa '+stage+' de 8'}>{STAGES.map(s=><span key={s.id} className={s.id<=stage?'done':''}/>)}</div>}
function PrintReport({report}:{report:ReturnType<typeof buildPrecheckReport>|null}){
 if(!report)return <article className="print-report"><h2>Deep Living · PreCheck</h2><p>Selecciona una propiedad para preparar la revisión.</p></article>;
 return <article className="print-report"><h2>Deep Living · PreCheck preliminar</h2><p><strong>Estado:</strong> sin verificaciones externas. El documento no constituye tasación ni certificación jurídica, técnica, comercial o de seguridad.</p><dl><dt>Propiedad</dt><dd>{report.property.name}</dd><dt>Ubicación declarada</dt><dd>{report.property.address}, {report.property.commune}</dd><dt>Precio declarado</dt><dd>{pesos(report.property.price_clp)}</dd><dt>Uso propuesto</dt><dd>{report.purpose}</dd><dt>Presupuesto indicado</dt><dd>{pesos(report.budget_clp)}</dd><dt>Versión</dt><dd>{report.schema_version} · {formatDate(report.issued_at)}</dd></dl><h3>Estado por criterio</h3><ul>{report.findings.map(f=><li key={f.key}><strong>{f.label}:</strong> {f.status==='desconocido'?'Sin verificar':f.status==='cumple'?'Cumple según datos declarados':'No cumple según datos declarados'}. {f.explanation}</li>)}</ul><h3>Antecedentes por obtener</h3><ul>{report.required_followups.map(f=><li key={f}>{f}</li>)}</ul><h3>Alcance y fuente</h3><p>{report.declaration}</p><p>Datos de inventario facilitados por el usuario. No se han realizado consultas externas de tránsito, seguridad, amenazas, normativa, títulos ni disponibilidad real.</p><p>Deep Living · Informe preliminar de demostración · {new Date(report.issued_at).toLocaleString('es-CL')}</p></article>;
}
export default function App(){
 const [tab,setTab]=useState<Tab>('command');
 const [publicView,setPublicView]=useState(new URLSearchParams(window.location.search).get('app')!=='1');
 const [workspace,setWorkspace]=useState<Workspace>(configured?liveInitial:demoInitial);
 const [user,setUser]=useState<string|null>(null);
 const [userId,setUserId]=useState('');
 const [authLoading,setAuthLoading]=useState(configured);
 const [workspaceLoaded,setWorkspaceLoaded]=useState(!configured);
 const [loadError,setLoadError]=useState('');
 const [orgName,setOrgName]=useState('');
 const [loading,setLoading]=useState(false);
 const [email,setEmail]=useState('');
 const [linkSent,setLinkSent]=useState(false);
 const [notice,setNotice]=useState<Notice|null>(null);
 const [operationFlow,setOperationFlow]=useState<OperationFlow|null>(null);
 const [navOpen,setNavOpen]=useState(false);
 const [formKind,setFormKind]=useState<FormKind>(null);
 const [selectedDeal,setSelectedDeal]=useState('');
 const [selectedProperty,setSelectedProperty]=useState('');
 const [selectedDemand,setSelectedDemand]=useState('');
 const [needText,setNeedText]=useState('Busco casa en Curicó hasta 120 millones, 3 dormitorios con estacionamiento');
 const [budget,setBudget]=useState('250000');
 const [purpose,setPurpose]=useState('oficina contable');
 const [confirmNext,setConfirmNext]=useState('');
 const [file,setFile]=useState<File|null>(null);
 const [docTitle,setDocTitle]=useState('');
 const [rate,setRate]=useState('2');
 const [withVat,setWithVat]=useState(true);
 const [searchText,setSearchText]=useState('');
 const orgId=workspace.membership?.org_id||null;
 const isDemo=!configured;
 const isParticipant=configured&&Boolean(user)&&!orgId&&workspace.deals.length>0;
 const isUnassigned=configured&&Boolean(user)&&!orgId&&workspace.deals.length===0;
 const deals=workspace.deals;
 const chosenDeal=deals.find(d=>d.id===selectedDeal)||deals[0];
 const chosenProperty=workspace.properties.find(p=>p.id===selectedProperty)||workspace.properties[0];
 const chosenDemand=workspace.demands.find(d=>d.id===selectedDemand)||workspace.demands[0];
 const precheck=useMemo(()=>chosenProperty?makePrecheck(chosenProperty,purpose,Number(budget)):null,[chosenProperty,purpose,budget]);
 const report=useMemo(()=>chosenProperty?buildPrecheckReport(chosenProperty,purpose,Number(budget)):null,[chosenProperty,purpose,budget]);
 const notify=(message:string,kind:'ok'|'error'='ok')=>setNotice({message,kind});
 const refresh=useCallback(async(silent=false)=>{
  if(!configured)return;
  if(!silent)setOperationFlow({kind:'consulta',phase:'preparando',title:'Preparando consulta'});
  setLoading(true);setLoadError('');
  try{
   if(!silent)setOperationFlow({kind:'consulta',phase:'ejecutando',title:'Consultando datos del espacio'});
   setWorkspace(await loadWorkspace());
   if(!silent)setOperationFlow({kind:'consulta',phase:'completado',title:'Espacio sincronizado'});
  }catch(e){
   const msg=e instanceof Error?e.message:'Error al cargar datos';
   setLoadError(msg);notify(msg,'error');
   if(!silent)setOperationFlow({kind:'consulta',phase:'error',title:'Fallo de sincronización'});
   if(silent)throw e;
  }finally{setLoading(false);setWorkspaceLoaded(true);}
 },[]);
 useEffect(()=>{
  if(!db)return;
  let alive=true;
  db.auth.getUser().then(({data})=>{if(alive){setUser(data.user?.email||null);setUserId(data.user?.id||'');setAuthLoading(false);}});
  const {data}=db.auth.onAuthStateChange((_event,session)=>{if(alive){setUser(session?.user.email||null);setUserId(session?.user.id||'');}});
  return()=>{alive=false;data.subscription.unsubscribe();};
 },[]);
 useEffect(()=>{if(user)void refresh();},[user,refresh]);
 useEffect(()=>{if(isParticipant&&tab!=='track')setTab('track');},[isParticipant,tab]);
 const nav=(to:Tab)=>{setTab(to);setNavOpen(false);window.scrollTo({top:0,behavior:'smooth'});};
 const mutation=async(action:()=>Promise<void>,demoAction:()=>void)=>{
  const kind=isDemo?'demo':'escritura';
  const title=formKind?'Actualizando '+formKind:'Actualizando operación';
  setOperationFlow({kind,phase:'preparando',title});
  try{
   setOperationFlow({kind,phase:'ejecutando',title});
   if(isDemo){
    demoAction();
    setOperationFlow({kind:'demo',phase:'completado',title:'Ejemplo actualizado (temporal)'});
    notify('Cambio de demostración: se perderá al recargar.');
   }else{
    await action();
    setOperationFlow({kind:'escritura',phase:'sincronizando',title:'Sincronizando registros'});
    await refresh(true);
    setOperationFlow({kind:'escritura',phase:'completado',title:'Registro confirmado'});
    notify('Cambio guardado y confirmado.');
   }
   setFormKind(null);
  }catch(e){
   setOperationFlow({kind,phase:'error',title:'No se confirmó la actualización'});
   notify(e instanceof Error?e.message:'No fue posible completar la acción','error');
  }
 };
 const add=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(!formKind)return;
  const fd=new FormData(e.currentTarget),s=(name:string)=>String(fd.get(name)||'').trim();
  const nowId=uid();
  if(formKind==='property'){
   const item:Property={id:nowId,title:s('title'),address:s('address'),commune:s('commune'),price:numeric(fd.get('price')),bedrooms:numeric(fd.get('bedrooms')),bathrooms:numeric(fd.get('bathrooms')),parking:fd.get('parking')==='on',property_type:s('property_type') as Property['property_type'],operation_type:s('operation_type') as Property['operation_type'],status:'disponible'};
   await mutation(()=>addRow('properties',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,properties:[item,...w.properties]})));
  }else if(formKind==='demand'){
   const item:Demand={id:nowId,client_name:s('client_name'),commune:s('commune'),budget_max:numeric(fd.get('budget_max')),bedrooms_min:numeric(fd.get('bedrooms_min')),parking_required:fd.get('parking_required')==='on',property_type:s('property_type')||undefined,operation_type:s('operation_type') as Demand['operation_type'],status:'buscando'};
   await mutation(()=>addRow('demands',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,demands:[item,...w.demands]})));
  }else if(formKind==='deal'){
   const item:Deal={id:nowId,title:s('title'),price:numeric(fd.get('price')),stage:1,property_id:s('property_id')||null};
   await mutation(()=>addRow('deals',(({id,...rest})=>rest)(item),orgId!),()=>{setWorkspace(w=>({...w,deals:[item,...w.deals]}));setSelectedDeal(nowId);});
  }else if(formKind==='task'){
   const item:Task={id:nowId,deal_id:s('deal_id'),title:s('title'),due_at:s('due_at')?new Date(s('due_at')+'T12:00:00').toISOString():null,status:'pendiente',responsible_label:s('responsible_label')||null,blocking:fd.get('blocking')==='on',visibility:s('visibility') as 'interno'|'cliente'};
   await mutation(()=>addRow('tasks',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,tasks:[item,...w.tasks]})));
  }else if(formKind==='contact'){
   const item={id:nowId,name:s('name'),email:s('email'),phone:s('phone'),kind:s('kind')};
   await mutation(()=>addRow('contacts',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,contacts:[item,...w.contacts]})));
  }else if(formKind==='exchange'){
   const item={id:nowId,partner_name:s('partner_name'),details:s('details'),status:'propuesta',demand_id:s('demand_id')||undefined};
   await mutation(()=>addRow('exchange_requests',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,exchanges:[item,...w.exchanges]})));
  }else if(formKind==='participant'){
   await mutation(()=>addParticipant(s('deal_id'),s('user_id'),s('relation') as 'propietario'|'comprador'),()=>{});
  }else if(formKind==='fee'){
   const item={id:nowId,deal_id:s('deal_id'),rate:numeric(fd.get('rate')),add_vat:fd.get('vat')==='on',due_milestone:s('due_milestone'),state:'propuesta',notes:s('notes')};
   await mutation(()=>addRow('fees',(({id,...rest})=>rest)(item),orgId!),()=>setWorkspace(w=>({...w,fees:[item,...w.fees]})));
  }
 };
 const done=(task:Task)=>mutation(()=>taskDone(task.id),()=>setWorkspace(w=>({...w,tasks:w.tasks.map(t=>t.id===task.id?{...t,status:'hecha'}:t)})));
 const nextStage=()=>{
  if(!chosenDeal)return;
  const check=mayAdvance(chosenDeal.stage,chosenDeal.stage+1,workspace.tasks,chosenDeal.id);
  if(!check.ok){notify(check.reason,'error');return;}
  if(confirmNext.trim().length<8){notify('Escribe una explicación de al menos ocho caracteres.','error');return;}
  const newStage=chosenDeal.stage+1;
  void mutation(()=>advance(chosenDeal.id,newStage,confirmNext),()=>{
   const item:DealEvent={id:uid(),deal_id:chosenDeal.id,summary:confirmNext,stage:newStage,visibility:'cliente',created_at:new Date().toISOString()};
   setWorkspace(w=>({...w,deals:w.deals.map(d=>d.id===chosenDeal.id?{...d,stage:newStage}:d),events:[item,...w.events]}));
  });
  setConfirmNext('');
 };
 const alerts=useMemo(()=>priorities(deals,workspace.tasks),[deals,workspace.tasks]);
 const needParsed=useMemo(()=>parseNeed(needText),[needText]);
 const suggested=useMemo(()=>chosenDemand?matchDemand(chosenDemand,workspace.properties):[],[chosenDemand,workspace.properties]);
 const pending=workspace.tasks.filter(t=>t.status==='pendiente');
 const currentTitle=MENU.find(m=>m.key===tab)?.label||'Centro de mando';
 const showForm=(kind:FormKind)=>setFormKind(kind);

 if(publicView)return <PublicSite onEnter={()=>setPublicView(false)}/>;
 if(authLoading)return <div className="center-screen"><div className="brand-symbol">D</div><h2>Preparando Deep Living OS</h2></div>;
 if(configured&&user&&!workspaceLoaded)return <div className="center-screen"><div className="brand-symbol">D</div><h2>Preparando tu espacio privado</h2></div>;
 if(configured&&user&&loadError)return <div className="center-screen"><div className="brand-symbol">!</div><h2>No pudimos cargar tu espacio</h2><p className="inline-error">{loadError}</p><button className="btn primary" onClick={()=>void refresh()}>Reintentar conexión</button><button className="btn quiet" onClick={()=>void db?.auth.signOut()}>Cerrar sesión</button></div>;
 if(isUnassigned&&!loading)return <main className="login-page"><div className="login-visual"><span className="brand-mark">D<span>.</span></span><span className="eyebrow">DEEP LIVING PRO</span><h1>Gestiona cada propiedad y cada operación con claridad.</h1><p>Organiza tu corredora, asigna responsables y comparte avances verificables con tus clientes.</p></div><form className="login-card" onSubmit={async e=>{e.preventDefault();try{await provisionOrganization(orgName);await refresh();notify('Tu espacio está preparado.');}catch(x){notify(x instanceof Error?x.message:'No fue posible crear tu corredora','error');}}}><IconTile icon={Building2}/><h2>Prepara tu espacio</h2><p>Si un corredor debe darte acceso a su operación, pídele una invitación. Si eres corredor, crea tu organización.</p><label>Nombre de tu corredora<input required minLength={3} maxLength={90} value={orgName} onChange={e=>setOrgName(e.target.value)} placeholder="Ej. Corretajes del Maule"/></label><button className="btn primary" type="submit">Crear organización <ArrowRight size={17}/></button><p className="fineprint">Esta herramienta está en etapa piloto y no sustituye verificación legal ni revisión de títulos.</p>{notice&&<p className={notice.kind==='error'?'inline-error':'inline-success'}>{notice.message}</p>}<button className="btn quiet" type="button" onClick={()=>void db?.auth.signOut()}>Cerrar sesión</button></form></main>;
 if(configured&&!user)return <main className="login-page"><div className="login-visual"><span className="brand-mark">D<span>.</span></span><span className="eyebrow">DEEP LIVING OS</span><h1>Un mejor negocio empieza con mejores decisiones.</h1><p>Inteligencia territorial, operaciones trazables y un entorno seguro para cada participante.</p></div><form className="login-card" onSubmit={async e=>{e.preventDefault();try{await sendMagicLink(email);setLinkSent(true);}catch(x){notify(x instanceof Error?x.message:'No fue posible enviar el enlace','error');}}}><IconTile icon={LockKeyhole}/><h2>Ingresa a tu espacio</h2><p>Te enviaremos un enlace de acceso al correo registrado.</p><label>Correo electrónico<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="tu@correo.cl"/></label><button className="btn primary" type="submit">Enviar enlace seguro <ArrowRight size={17}/></button>{linkSent&&<p className="inline-success">Revisa tu correo. El acceso dependerá de los permisos asignados.</p>}{notice&&<p className="inline-error">{notice.message}</p>}</form></main>;

 return <div className="app-shell">
  <aside className={'sidebar '+(navOpen?'opened':'')} aria-label="Navegación principal">
   <div className="sidebar-brand"><span className="brand-mark">D<span>.</span></span><div><strong>DEEP LIVING</strong><small>INTELLIGENCE OS</small></div><button className="mobile-close" aria-label="Cerrar menú" onClick={()=>setNavOpen(false)}><X size={18}/></button></div>
   <div className="org-card"><span className="org-avatar"><Building2 size={19}/></span><div><strong>{isDemo?'Espacio de demostración':isParticipant?'Mi operación':'Mi corredora'}</strong><span>{isDemo?'Datos ficticios':isParticipant?'Acceso restringido':'Espacio privado'}</span></div><ChevronRight size={16}/></div>
   <nav className="nav-list">{MENU.filter(m=>!isParticipant||m.key==='track').map((item,i,items)=><div key={item.key}>{(i===0||item.group!==items[i-1].group)&&<div className="nav-group">{item.group}</div>}<button aria-current={tab===item.key?'page':undefined} className={'nav-item '+(tab===item.key?'active':'')} onClick={()=>nav(item.key)}><item.icon size={19} strokeWidth={1.8}/><span>{item.label}</span>{tab===item.key&&<span className="nav-dot"/>}</button></div>)}</nav>
   <div className="sidebar-foot"><div className="support"><ShieldCheck size={18}/><div><strong>Evidencia antes que promesas</strong><span>Reglas · fuentes · supervisión</span></div></div><span className="version">VERSIÓN PILOTO · v0.1</span></div>
  </aside>
  {navOpen&&<button className="nav-backdrop" aria-label="Cerrar navegación" onClick={()=>setNavOpen(false)}/>}
  <div className="main-area">
   <header className="topbar"><div className="topbar-left"><button className="hamburger icon-button" aria-label="Abrir navegación" onClick={()=>setNavOpen(true)}><Menu size={22}/></button><span className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{currentTitle}</strong></span></div><div className="topbar-right"><OperationPulse flow={operationFlow}/><button className="topbar-link" onClick={()=>setPublicView(true)}><Globe2 size={15}/> Vista pública</button><span className={'mode '+(isDemo?'mode-demo':'mode-live')}>{isDemo?'DEMO SIN PERSISTENCIA':'CONECTADO · ACCESO PRIVADO'}</span>{!isDemo&&<button className="icon-button" title="Actualizar" onClick={()=>void refresh()}><RefreshCw size={17}/></button>}{!isDemo&&<button className="icon-button" title="Cerrar sesión" onClick={()=>void db?.auth.signOut()}><LogOut size={17}/></button>}<span className="user-circle">{isParticipant?'C':'DL'}</span></div></header>
   <main className="content">
    {notice&&<div role="status" className={'notice '+notice.kind}><span>{notice.message}</span><button aria-label="Cerrar mensaje" onClick={()=>setNotice(null)}><X size={17}/></button></div>}
    {loading&&<p className="subtle">Actualizando datos...</p>}
    {isDemo&&<div className="demo-banner"><ShieldAlert size={18}/><span><strong>Entorno de demostración.</strong> Nombres, inventario, operaciones y alertas son ficticios. Los cambios desaparecen al recargar. No ingreses información privada.</span></div>}
    {isParticipant&&tab==='track'&&<div className="demo-banner"><LockKeyhole size={18}/>Solo verás hitos y tareas publicados para las operaciones en las que participas.</div>}

    {tab==='command'&&!isParticipant&&<>
     <SectionTitle eyebrow="BUENAS DECISIONES, TODOS LOS DÍAS" title="Centro de anticipación" subtitle="Prioridades, oportunidades y obstáculos. Un solo lugar para decidir qué sigue." actions={<button className="btn primary" onClick={()=>showForm('deal')}><Plus size={17}/>Nueva operación</button>}/>
     <div className="metrics"><Metric label="Propiedades" value={workspace.properties.length} sub="Inventario registrado" icon={Home}/><Metric label="Demandas" value={workspace.demands.length} sub="Búsquedas de clientes" icon={Search}/><Metric label="Operaciones" value={deals.length} sub="Expedientes abiertos" icon={GitBranch}/><Metric label="Pendientes" value={pending.length} sub="Tareas por resolver" icon={Clock3}/></div>
     <div className="dashboard-grid">
      <Box heading="Atención prioritaria" action={<span className="panel-caption">{alerts.length} observaciones</span>}>{alerts.length?alerts.slice(0,6).map((a,i)=><button key={i} className="alert-row" onClick={()=>{setSelectedDeal(a.dealId);nav('deals')}}><span className={'alert-dot '+(a.level==='alta'?'red':'amber')}/><div><strong>{a.title}</strong><small>{a.detail}</small></div><ArrowUpRight size={18}/></button>):<Empty title="Sin alertas pendientes" description="Las alertas aparecen al registrar tareas bloqueantes o vencidas."/>}</Box>
      <Box heading="Pulso de la cartera">{deals.length?deals.slice(0,5).map(d=><button key={d.id} className="deal-mini" onClick={()=>{setSelectedDeal(d.id);nav('deals')}}><span className="mini-symbol"><Building2 size={19}/></span><div><strong>{d.title}</strong><small>Etapa {d.stage}/8 · {dealStages(d)[d.stage-1]?.name}</small><StageBar stage={d.stage}/></div><ChevronRight size={17}/></button>):<Empty title="Sin operaciones" description="Crea un expediente para empezar a ordenar tu negocio."/>}</Box>
     </div>
     <div className="dual-cta"><div><span className="eyebrow">OPORTUNIDAD COMERCIAL</span><h2>¿Un cliente busca algo que no tienes?</h2><p>Registra la necesidad, encuentra coincidencias verificadas y transforma búsquedas sin resolver en oportunidades de captación.</p><button className="btn secondary" onClick={()=>nav('match')}>Buscar coincidencias <ArrowRight size={16}/></button></div><div className="cta-decoration"><Search size={67} strokeWidth={1}/></div></div>
    </>}

    {tab==='properties'&&!isParticipant&&<>
     <SectionTitle eyebrow="INVENTARIO" title="Propiedades" subtitle="Un registro de inmuebles con disponibilidad y características declaradas." actions={<button className="btn primary" onClick={()=>showForm('property')}><Plus size={17}/>Nueva propiedad</button>}/>
     <div className="toolbar"><label className="search-field"><Search size={17}/><input value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Buscar propiedad o comuna"/></label><span className="count">{workspace.properties.length} registros</span></div>
     <div className="property-grid">{workspace.properties.filter(p=>(p.title+' '+p.commune).toLowerCase().includes(searchText.toLowerCase())).map(p=><button key={p.id} className="property-card" onClick={()=>{setSelectedProperty(p.id);nav('intelligence')}}><div className="property-art"><Building2 size={34} strokeWidth={1}/><span className="property-code">{isDemo?'EJEMPLO':'CARTERA'}</span></div><div className="property-body"><div className="property-head"><Pill tone={p.status==='disponible'?'mint':'slate'}>{p.status}</Pill><small>{p.operation_type}</small></div><strong>{p.title}</strong><span><MapPin size={14}/>{p.address}</span><div className="property-foot"><b>{pesos(p.price)}</b><small>{p.bedrooms} dorm. · {p.bathrooms} baños</small></div></div></button>)}</div>
     {!workspace.properties.length&&<Empty title="Todavía no hay propiedades" description="Registra tu primer inmueble y comienza a analizar sus antecedentes."/>}
    </>}

    {tab==='match'&&!isParticipant&&<>
     <SectionTitle eyebrow="DEMANDA ANTES QUE INVENTARIO" title="Búsqueda inteligente" subtitle="Primero comprende qué necesita el cliente. Después aplica requisitos duros y preferencias." actions={<button className="btn primary" onClick={()=>showForm('demand')}><Plus size={17}/>Registrar demanda</button>}/>
     <div className="two-col"><Box heading="Interpretar una solicitud"><label className="field-label">¿Qué te pidió el cliente?<textarea rows={4} value={needText} onChange={e=>setNeedText(e.target.value)} placeholder="Busco casa de 3 dormitorios..."/></label><div className="parsed"><strong>Campos detectados · Revisar antes de guardar</strong><div className="chips">{Object.entries(needParsed).filter(([,v])=>v!==undefined&&v!==false).map(([k,v])=><span className="chip" key={k}>{k.replaceAll('_',' ')}: {typeof v==='number'?v.toLocaleString('es-CL'):String(v)}</span>)}</div></div><button className="btn secondary" onClick={()=>{setFormKind('demand');notify('Confirma los criterios detectados antes de registrar la necesidad.')}}>Crear demanda revisada <ArrowRight size={16}/></button></Box>
      <Box heading="Demandas registradas">{workspace.demands.length?workspace.demands.map(d=><button key={d.id} className={'demand-row '+(chosenDemand?.id===d.id?'chosen':'')} onClick={()=>setSelectedDemand(d.id)}><span className="mini-symbol"><UsersRound size={18}/></span><span><strong>{d.client_name}</strong><small>{d.commune} · Hasta {pesos(d.budget_max)}</small></span><ChevronRight size={17}/></button>):<Empty title="Sin búsquedas" description="Registra un cliente y sus requisitos."/>}</Box></div>
     <Box heading={'Coincidencias verificadas por filtros · '+(chosenDemand?.client_name||'Sin selección')} action={<Pill tone={suggested.length?'mint':'amber'}>{suggested.length} coincidencias</Pill>}>{chosenDemand&&suggested.length?suggested.map(x=><div className="match-row" key={x.property.id}><div><strong>{x.property.title}</strong><small>{x.property.commune} · {x.property.bedrooms} dormitorios · {x.property.parking?'Estacionamiento':'Sin estacionamiento'}</small></div><div className="match-value"><b>{pesos(x.property.price)}</b><Pill tone="mint">Cumple filtros</Pill></div></div>):<Empty title="Sin coincidencias confirmadas" description="La ausencia de resultados en tu cartera no significa que la propiedad no exista. Puedes activar captación o colaboración."/>}<p className="fineprint">Las propiedades en demostración son ficticias. La coincidencia no equivale a disponibilidad verificada con terceros ni aprobación crediticia.</p></Box>
    </>}

    {tab==='deals'&&!isParticipant&&<>
     <SectionTitle eyebrow="CONTROL DE OPERACIONES" title="Cada negocio, paso a paso" subtitle="Avances con responsable, tareas y registro histórico. No se permite omitir etapas." actions={<><button className="btn secondary" onClick={()=>showForm('participant')}><UsersRound size={16}/>Dar acceso</button><button className="btn primary" onClick={()=>showForm('deal')}><Plus size={17}/>Nueva operación</button></>}/>
     <div className="two-col asym"><Box heading="Operaciones">{deals.length?deals.map(d=><button key={d.id} className={'demand-row '+(chosenDeal?.id===d.id?'chosen':'')} onClick={()=>setSelectedDeal(d.id)}><IconTile icon={Building2} tone="slate"/><span><strong>{d.title}</strong><small>Etapa {d.stage}/8 · {dealStages(d)[d.stage-1]?.name}</small></span><ChevronRight size={17}/></button>):<Empty title="Sin expedientes" description="Abre una operación con su propia secuencia de hitos."/>}</Box>
     <div className="stack">{chosenDeal&&<><Box heading="Estado de la operación"><div className="stage-head"><span className="eyebrow">PROGRESO CONTRACTUAL Y OPERACIONAL</span><Pill tone="blue">Etapa {chosenDeal.stage} de 8</Pill></div><StageBar stage={chosenDeal.stage}/><h2 className="stage-name">{dealStages(chosenDeal)[chosenDeal.stage-1].name}</h2><p>{dealStages(chosenDeal)[chosenDeal.stage-1].explanation}</p><div className="next-step"><ArrowRight size={18}/><div><strong>¿Qué falta ahora?</strong><p>{dealStages(chosenDeal)[chosenDeal.stage-1].next}</p></div></div><label className="field-label">Resumen del avance (se comparte con participantes)<textarea value={confirmNext} onChange={e=>setConfirmNext(e.target.value)} rows={2} placeholder="Explica qué se completó y qué cambió..."/></label><button className="btn primary" disabled={chosenDeal.stage>=8} onClick={nextStage}>Confirmar siguiente etapa <ArrowRight size={16}/></button><p className="fineprint">Avanzar modifica un estado contractual-operativo. Verifica documentación y aprobaciones humanas antes de confirmar.</p></Box><Box heading="Pendientes del expediente" action={<button className="text-button" onClick={()=>showForm('task')}><Plus size={15}/>Tarea</button>}>{workspace.tasks.filter(t=>t.deal_id===chosenDeal.id).map(t=><div className="task-row" key={t.id}><button className={'task-check '+(t.status==='hecha'?'completed':'')} aria-label={'Completar '+t.title} disabled={t.status==='hecha'} onClick={()=>void done(t)}>{t.status==='hecha'&&<Check size={14}/>}</button><div><strong className={t.status==='hecha'?'line-through':''}>{t.title}</strong><small>{t.responsible_label?'Responsable: '+t.responsible_label+' · ':''}{t.blocking?'Bloquea avance · ':''}{t.due_at?'Vence '+formatDate(t.due_at):'Sin fecha'} · {t.visibility==='cliente'?'Visible al cliente':'Interno'}</small></div></div>)}{!workspace.tasks.some(t=>t.deal_id===chosenDeal.id)&&<Empty title="Sin tareas asociadas" description="Crea controles y responsables para este expediente."/>}</Box></>}</div></div>
     {chosenDeal&&<Box heading="Historial verificable de eventos">{workspace.events.filter(e=>e.deal_id===chosenDeal.id).sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(e=><div className="timeline-event" key={e.id}><span className="timeline-point"/><div><strong>{e.summary}</strong><small>{formatDate(e.created_at)} · Etapa {e.stage} · {e.visibility==='cliente'?'Cliente':'Interno'}</small></div></div>)}{!workspace.events.some(e=>e.deal_id===chosenDeal.id)&&<Empty title="Todavía sin eventos" description="Los cambios de etapa auditados aparecerán aquí."/>}</Box>}
    </>}

    {tab==='verify'&&!isParticipant&&<>
     <SectionTitle eyebrow="PREVENCIÓN EN VEZ DE SORPRESAS" title="PreCheck inmobiliario" subtitle="Revisa antecedentes antes de captar, negociar o prometer. Esta herramienta no sustituye un estudio jurídico o técnico."/>
     <div className="two-col"><Box heading="Puntos de control orientativos">{[{title:'Identidad y facultades',text:'Titulares, representación y autorización de comercialización.'},{title:'Situación registral',text:'Dominio, hipotecas, gravámenes, prohibiciones y antecedentes aplicables.'},{title:'Propiedad y normativa',text:'Individualización, recepción, destino y condiciones urbanísticas cuando correspondan.'},{title:'Oferta y financiamiento',text:'Precio, forma de pago, condiciones, fechas y documentos.'},{title:'Promesa y honorarios',text:'Revisión jurídica, cláusulas, aprobaciones, montos y hito de comisión.'},{title:'Amenazas territoriales',text:'Consultar fuentes apropiadas y derivar señales sensibles a especialistas.'}].map((c,i)=><div className="control" key={c.title}><span>{String(i+1).padStart(2,'0')}</span><div><strong>{c.title}</strong><p>{c.text}</p></div><Pill tone="amber">Revisar</Pill></div>)}</Box><div className="stack"><Box heading="Expediente seleccionado"><select className="select" value={chosenDeal?.id||''} onChange={e=>setSelectedDeal(e.target.value)}>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select><div className="evidence-summary"><FileCheck2 size={22}/><div><strong>{workspace.documents.filter(d=>d.deal_id===chosenDeal?.id).length} documentos registrados</strong><small>Un archivo existente no implica revisión ni validez del contenido.</small></div></div>{workspace.documents.filter(d=>d.deal_id===chosenDeal?.id).map(d=><div key={d.id} className="task-row"><FileText size={19}/><div><strong>{d.title}</strong><small>{d.verification} · {d.visibility}</small></div></div>)}<label className="field-label">Título del documento<input value={docTitle} onChange={e=>setDocTitle(e.target.value)} placeholder="Certificado, promesa, autorización..."/></label><label className="upload"><Upload size={18}/><span>{file?.name||'Selecciona PDF o imagen (hasta 10 MB)'}</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="btn secondary" disabled={!configured||!orgId||!chosenDeal||!file||!docTitle.trim()} onClick={async()=>{try{await uploadDocument(orgId!,chosenDeal!.id,file!,docTitle,'interno');notify('Documento privado registrado. Pendiente de verificación.');setFile(null);setDocTitle('');await refresh();}catch(e){notify(e instanceof Error?e.message:'No se pudo subir','error');}}}>Adjuntar documento privado</button>{isDemo&&<p className="fineprint">Adjuntos deshabilitados en demostración. Requieren autenticación, bucket privado y revisión de permisos.</p>}</Box><div className="compliance"><ShieldCheck size={22}/><div><strong>La IA no certifica saneamiento de títulos.</strong><span>PASS, REVIEW o BLOCK dependen de reglas y revisión humana competente, no de una respuesta generativa.</span></div></div></div></div>
    </>}

    {tab==='track'&&<>
     <SectionTitle eyebrow="MI DEEP LIVING" title="Seguimiento de mi operación" subtitle="Qué ocurrió, dónde estamos, quién debe actuar y qué falta para continuar."/>
     {deals.length>1&&<label className="field-label" style={{maxWidth:450}}>Selecciona tu operación<select value={chosenDeal?.id||''} onChange={e=>setSelectedDeal(e.target.value)}>{deals.map(d=><option value={d.id} key={d.id}>{d.title}</option>)}</select></label>}
     {isParticipant&&<div className="id-panel"><LockKeyhole size={18}/><span>Identificador personal para que tu corredor te asigne un expediente: <strong>{userId}</strong>. Comparte únicamente con tu corredor autorizado.</span></div>}
     {chosenDeal?<div className="tracking"><div className="tracking-hero"><div><span className="eyebrow">ESTADO ACTUAL</span><h2>{chosenDeal.title}</h2><p>Estamos en la etapa {chosenDeal.stage} de 8: {dealStages(chosenDeal)[chosenDeal.stage-1].name}.</p></div><Pill tone="mint">{chosenDeal.closed_at?'Cierre registrado':'En seguimiento'}</Pill></div><StageBar stage={chosenDeal.stage}/><div className="track-steps">{dealStages(chosenDeal).map(s=><div key={s.id} className={'track-step '+(s.id===chosenDeal.stage?'current':s.id<chosenDeal.stage?'past':'future')}><span className="track-num">{s.id<chosenDeal.stage?<Check size={16}/>:s.id}</span><div><strong>{s.name}</strong><p>{s.explanation}</p>{s.id===chosenDeal.stage&&<span className="next-caption">Siguiente paso: {s.next}</span>}</div></div>)}</div><div className="two-col"><Box heading="Lo que falta">{workspace.tasks.filter(t=>t.deal_id===chosenDeal.id&&t.visibility==='cliente'&&t.status==='pendiente').map(t=><div className="task-row" key={t.id}><Clock3 size={18}/><div><strong>{t.title}</strong><small>{t.responsible_label?'Responsable: '+t.responsible_label+' · ':''}{t.due_at?'Plazo: '+formatDate(t.due_at):'Plazo por confirmar'}</small></div></div>)}{!workspace.tasks.some(t=>t.deal_id===chosenDeal.id&&t.visibility==='cliente'&&t.status==='pendiente')&&<Empty title="No hay tareas publicadas" description="Tu corredor informará si necesitas realizar alguna acción."/>}</Box><Box heading="Movimientos comunicados">{workspace.events.filter(e=>e.deal_id===chosenDeal.id&&e.visibility==='cliente').sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(e=><div className="timeline-event" key={e.id}><span className="timeline-point"/><div><strong>{e.summary}</strong><small>{formatDate(e.created_at)}</small></div></div>)}{!workspace.events.some(e=>e.deal_id===chosenDeal.id&&e.visibility==='cliente')&&<Empty title="Sin novedades" description="Los hitos comunicados aparecerán aquí."/>}</Box></div><Box heading="Honorarios que constan en el expediente">{workspace.fees.filter(f=>f.deal_id===chosenDeal.id).map(f=><div className="fee-row" key={f.id}><div><strong>{f.rate}% · {f.due_milestone==='promesa'?'Pago pactado al firmar promesa':f.due_milestone==='escritura'?'Pago pactado al firmar escritura':'Otro hito pactado'}</strong><small>Estado registrado: {f.state}. Confirmar contrato, responsable y condiciones.</small></div><strong>{pesos(commission(chosenDeal.price,f.rate,f.add_vat).total)}</strong></div>)}{!workspace.fees.some(f=>f.deal_id===chosenDeal.id)&&<p className="fineprint">No existe un acuerdo económico publicado para tu rol. Solicita al corredor los términos firmados.</p>}</Box><div className="compliance"><Receipt size={22}/><div><strong>Honorarios claros, antes de firmar.</strong><span>El monto, el responsable, la fecha y los efectos del incumplimiento deben constar en un acuerdo específico. Una propuesta no equivale a aceptación. Este seguimiento no reemplaza su aceptación contractual.</span></div></div></div>:<Empty title="Sin operaciones asignadas" description={isParticipant?'Solicita al corredor tu incorporación autorizada al expediente.':'Crea una operación para mostrar el seguimiento.'}/>}
    </>}

    {tab==='network'&&!isParticipant&&<>
     <SectionTitle eyebrow="NEGOCIOS EN COLABORACIÓN" title="Red de corredores" subtitle="Solicitudes y acuerdos registrados. No se comparten automáticamente clientes ni inventario." actions={<button className="btn primary" onClick={()=>showForm('exchange')}><Plus size={16}/>Nueva solicitud</button>}/>
     <div className="network-banner"><Network size={28}/><div><strong>Canjes responsables, relaciones protegidas.</strong><p>Antes de compartir un contacto o un inmueble, acuerden representación, autorización, contacto directo y reparto de honorarios. El módulo actual registra solicitudes privadas: no existe un marketplace nacional conectado.</p></div></div><Box heading="Solicitudes de colaboración">{workspace.exchanges.length?workspace.exchanges.map(e=><div className="match-row" key={e.id}><div><strong>{e.partner_name}</strong><small>{e.details}</small></div><Pill tone="amber">{e.status}</Pill></div>):<Empty title="Aún no hay acuerdos" description="Registra solicitudes con colaboradores de confianza."/>}</Box>
    </>}

    {tab==='decision'&&!isParticipant&&<DecisionIntelligence properties={workspace.properties}/>}

    {tab==='business'&&!isParticipant&&<BusinessLocation/>}
    {tab==='brokerops'&&!isParticipant&&<BrokerOperations workspace={workspace} isDemo={isDemo} userId={userId} refreshWorkspace={()=>refresh(true)}/>}

    {tab==='intelligence'&&!isParticipant&&<>
     <SectionTitle eyebrow="INTELIGENCIA PARA DECIDIR" title="¿Esta ubicación me conviene?" subtitle="Compara alternativas con las características que conocemos. Los datos no disponibles se declaran, nunca se inventan."/>
     <div className="two-col"><Box heading="Tu decisión"><label className="field-label">¿Para qué utilizarás el inmueble?<select value={purpose} onChange={e=>setPurpose(e.target.value)}><option value="oficina contable">Oficina de contabilidad</option><option value="local de comida">Local de comida</option><option value="consulta de salud">Consulta de salud</option><option value="vivienda familiar">Vivienda familiar</option><option value="inversión">Inversión inmobiliaria</option></select></label><label className="field-label">Presupuesto máximo (CLP)<input type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)}/></label><label className="field-label">Analizar propiedad<select value={chosenProperty?.id||''} onChange={e=>setSelectedProperty(e.target.value)}>{workspace.properties.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><div className="source-warning"><ShieldAlert size={18}/><p>Evaluación preliminar basada solo en características aportadas. Falta conectividad, flujos horarios, uso permitido, seguridad, información registral y amenazas oficiales.</p></div></Box>
     <Box heading="Ficha preliminar">{chosenProperty?<><div className="detail-identity"><IconTile icon={MapPin}/><div><strong>{chosenProperty.title}</strong><span>{chosenProperty.address}</span></div></div><div className="facts-grid"><div><span>Precio indicado</span><strong>{pesos(chosenProperty.price)}</strong></div><div><span>Presupuesto</span><strong>{pesos(Number(budget))}</strong></div><div><span>Dormitorios</span><strong>{chosenProperty.bedrooms}</strong></div><div><span>Estacionamiento</span><strong>{chosenProperty.parking?'Sí, declarado':'No declarado'}</strong></div></div><div className="assessment"><Pill tone={chosenProperty.price<=Number(budget)?'mint':'red'}>{chosenProperty.price<=Number(budget)?'Dentro del presupuesto':'Supera el presupuesto'}</Pill><p>Para <strong>{purpose}</strong>, confirmar primero la factibilidad del uso y los costos totales. No hay datos para concluir que este sector será más rentable, seguro o concurrido.</p></div>{precheck&&<div className="coverage"><strong>Comprobación de antecedentes</strong><span>{precheck.declaredCount} datos declarados · {precheck.verifiedCount} verificaciones externas · {precheck.missingCount} criterios sin verificar</span>{precheck.findings.map(f=><div className="coverage-row" key={f.key}><span>{f.label}</span><Pill tone={f.status==='cumple'?'mint':f.status==='no_cumple'?'red':'amber'}>{f.status==='desconocido'?'Sin verificar':f.status==='cumple'?'Cumple':'No cumple'}</Pill></div>)}<p className="fineprint">{precheck.recommendation}</p></div>}<div className="report-actions"><button className="btn secondary" onClick={()=>window.print()}><Download size={16}/>Imprimir informe preliminar</button><button className="btn quiet" disabled={!report} onClick={()=>{if(!report)return;const b=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=safeReportFilename(report);a.click();setTimeout(()=>URL.revokeObjectURL(u),1200);}}><Download size={16}/>Exportar evidencia JSON</button></div></>:<Empty title="Sin propiedad seleccionada" description="Registra un inmueble para empezar una comparación."/>}</Box></div>
     <Box heading="Comparar alternativas de tu cartera"><div className="table-scroll"><table className="data-table"><thead><tr><th>Alternativa</th><th>Comuna</th><th>Operación</th><th>Precio</th><th>Presupuesto</th><th>Antecedentes por verificar</th></tr></thead><tbody>{workspace.properties.map(p=><tr key={p.id}><td><strong>{p.title}</strong></td><td>{p.commune}</td><td>{p.operation_type}</td><td>{pesos(p.price)}</td><td><Pill tone={p.price<=Number(budget)?'mint':'amber'}>{p.price<=Number(budget)?'Cumple':'Supera'}</Pill></td><td>Normativa · Servicios · Documentos · Entorno</td></tr>)}</tbody></table></div></Box>
     <div className="plans">{[{name:'Esencial',price:'$9.990',detail:'Una ubicación; información pública y alcance declarado.'},{name:'Compara',price:'$24.990',detail:'Hasta tres alternativas; criterios según actividad.'},{name:'Decisión',price:'$49.900',detail:'Mayor profundidad y revisión supervisada delimitada.'}].map((p,i)=><div className={'plan '+(i===1?'featured':'')} key={p.name}><small>INFORME {p.name.toUpperCase()}</small><h3>{p.price}</h3><p>{p.detail}</p><Pill tone="amber">Aún no disponible para compra</Pill></div>)}</div>
     <PrintReport report={report}/>
    </>}

    {tab==='evidence'&&!isParticipant&&<>
     <SectionTitle eyebrow="FUENTES Y CONTROL DE CALIDAD" title="Evidencia antes que promesas" subtitle="Los informes comerciales solo pueden apoyarse en fuentes autorizadas y datos adecuados para cada escala."/>
     <div className="sources">{[{name:'INE · Censo 2024',focus:'Población, hogares y viviendas',status:'Por integrar',url:'https://censo2024.ine.gob.cl/resultados/'},{name:'OpenStreetMap',focus:'Calles, puntos de interés y servicios',status:'Por integrar',url:'https://www.openstreetmap.org/copyright'},{name:'MINSAL · Datos geográficos',focus:'Establecimientos de salud',status:'Por integrar',url:'https://www.minsal.cl/ide-minsal-geoportal-descarga-de-datos/'},{name:'SENAPRED',focus:'Mapas de amenazas y metodologías',status:'Revisión técnica',url:'https://senapred.cl/mapas-de-amenaza/'},{name:'DGA',focus:'Caudales e hidrometeorología',status:'Revisión técnica',url:'https://dga.mop.gob.cl/'},{name:'SERNAGEOMIN',focus:'Geología y remociones en masa',status:'Revisión técnica',url:'https://portalgeomin.sernageomin.cl/'},{name:'Google Places / Routes',focus:'Consulta bajo demanda, sujeto a licencia y facturación',status:'Requiere credenciales',url:'https://developers.google.com/maps/documentation/places/web-service/overview'}].map(item=><a className="source-card" href={item.url} key={item.name} target="_blank" rel="noreferrer"><span className="source-icon"><Globe2 size={20}/></span><div><strong>{item.name}</strong><small>{item.focus}</small></div><Pill tone="amber">{item.status}</Pill><ArrowUpRight size={17}/></a>)}</div><div className="compliance"><ShieldCheck size={23}/><div><strong>Regla de confianza del producto</strong><span>Un mapa que no registra inundaciones no demuestra que un predio esté libre de inundaciones. Los indicadores indirectos no se presentarán como mediciones reales. No hay indexación automática de portales de terceros sin autorización.</span></div></div>
    </>}

    {tab==='finance'&&!isParticipant&&<>
     <SectionTitle eyebrow="HONORARIOS Y CONDICIONES" title="Comisiones, sin sorpresas" subtitle="La obligación de pago depende del contrato: se informa y acuerda antes de avanzar." actions={<button className="btn primary" onClick={()=>showForm('fee')}><Plus size={16}/>Registrar acuerdo</button>}/>
     <div className="two-col"><Box heading="Simulación informativa"><label className="field-label">Tasa de comisión (%)<input type="number" min="0" max="100" step=".1" value={rate} onChange={e=>setRate(e.target.value)}/></label><label className="toggle"><input type="checkbox" checked={withVat} onChange={e=>setWithVat(e.target.checked)}/>Incluir IVA del 19% en la simulación</label><label className="field-label">Operación<select value={chosenDeal?.id||''} onChange={e=>setSelectedDeal(e.target.value)}>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>{chosenDeal&&<><div className="fees-total"><small>Honorarios simulados</small><strong>{pesos(commission(chosenDeal.price,Number(rate),withVat).total)}</strong><span>Base {pesos(commission(chosenDeal.price,Number(rate),withVat).net)} + IVA {pesos(commission(chosenDeal.price,Number(rate),withVat).vat)}</span></div><p className="fineprint">La tasa y los impuestos son configurables. Esta simulación no constituye acuerdo firmado, cobro exigible ni asesoría tributaria.</p></>}</Box><Box heading="Acuerdos registrados">{workspace.fees.length?workspace.fees.map(f=><div className="fee-row" key={f.id}><div><strong>{deals.find(d=>d.id===f.deal_id)?.title||'Operación'}</strong><small>{f.rate}% · {f.due_milestone==='promesa'?'Firma de promesa':f.due_milestone==='escritura'?'Firma de escritura':'Otro hito pactado'} · {f.state}</small></div><strong>{pesos(commission(deals.find(d=>d.id===f.deal_id)?.price||0,f.rate,f.add_vat).total)}</strong></div>):<Empty title="Sin acuerdos económicos" description="Registra el honorario y su hito conforme al contrato."/>}</Box></div>
    </>}
   </main>
   <footer className="footer"><span>© {new Date().getFullYear()} Deep Living · Datos, evidencia y decisiones</span><span>Versión piloto · No sustituye asesoría profesional</span></footer>
  </div>
  {formKind&&<div className="modal-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setFormKind(null)}}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header><div><span className="eyebrow">REGISTRO OPERACIONAL</span><h2 id="modal-title">{({property:'Nueva propiedad',demand:'Nueva búsqueda',deal:'Nueva operación',task:'Nueva tarea',contact:'Nuevo contacto',exchange:'Nueva colaboración',fee:'Propuesta de honorarios',participant:'Acceso de participante'} as Record<NonNullable<FormKind>,string>)[formKind]}</h2></div><button className="icon-button" aria-label="Cerrar" onClick={()=>setFormKind(null)}><X size={20}/></button></header><form onSubmit={e=>void add(e)} className="form-grid">
   {formKind==='property'&&<><Field label="Nombre de la propiedad" name="title" required/><Field label="Dirección o referencia" name="address" required/><Field label="Comuna" name="commune" required/><Field label="Precio CLP" name="price" type="number" min="0" required/><Field label="Dormitorios" name="bedrooms" type="number" min="0" defaultValue="0" required/><Field label="Baños" name="bathrooms" type="number" min="0" defaultValue="0" required/><SelectField name="property_type" label="Tipo de inmueble" options={['casa','departamento','oficina','local','terreno']}/><SelectField name="operation_type" label="Operación" options={['venta','arriendo']}/><label className="check-field"><input type="checkbox" name="parking"/> Tiene estacionamiento</label></>}
   {formKind==='demand'&&<><Field label="Nombre del cliente" name="client_name" required/><Field label="Comuna" name="commune" required defaultValue={needParsed.commune||''}/><Field label="Presupuesto máximo CLP" name="budget_max" type="number" min="1" defaultValue={needParsed.budget_max||''} required/><Field label="Dormitorios mínimos" name="bedrooms_min" type="number" min="0" defaultValue={needParsed.bedrooms_min||0} required/><SelectField name="property_type" label="Tipo de inmueble" options={['','casa','departamento','oficina','local','terreno']} defaultValue={needParsed.property_type||''}/><SelectField name="operation_type" label="Operación" options={['venta','arriendo']} defaultValue={needParsed.operation_type||'venta'}/><label className="check-field"><input type="checkbox" name="parking_required" defaultChecked={needParsed.parking_required}/> Requiere estacionamiento</label></>}
   {formKind==='deal'&&<><Field label="Nombre de la operación" name="title" required/><Field label="Precio CLP" name="price" type="number" min="0" required/><label className="field-label">Propiedad asociada<select name="property_id"><option value="">Sin asociar aún</option>{workspace.properties.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label></>}
   {formKind==='task'&&<><label className="field-label">Operación<select name="deal_id" required defaultValue={chosenDeal?.id}>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label><Field name="title" label="Tarea o verificación" required/><Field name="responsible_label" label="Responsable (nombre o rol)" required/><Field name="due_at" label="Fecha límite" type="date"/><SelectField name="visibility" label="Visibilidad" options={['interno','cliente']}/><label className="check-field"><input type="checkbox" name="blocking" defaultChecked/> Impide avanzar si sigue pendiente</label></>}
   {formKind==='contact'&&<><Field name="name" label="Nombre" required/><Field name="email" label="Correo" type="email"/><Field name="phone" label="Teléfono"/><SelectField name="kind" label="Relación" options={['cliente','comprador','propietario','colaborador']}/></>}
   {formKind==='exchange'&&<><Field name="partner_name" label="Corredor o empresa colaboradora" required/><Field name="details" label="Necesidad / acuerdo propuesto" required/><label className="field-label">Demanda asociada<select name="demand_id"><option value="">Sin asociar</option>{workspace.demands.map(d=><option key={d.id} value={d.id}>{d.client_name} — {d.commune}</option>)}</select></label></>}
   {formKind==='participant'&&<><label className="field-label">Operación<select name="deal_id" required>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label><Field name="user_id" label="Identificador UUID del usuario autenticado" required/><SelectField name="relation" label="Participación" options={['propietario','comprador']}/><p className="fineprint">El participante debe iniciar sesión primero y comunicar su UUID. Sólo un administrador autorizado puede asignarlo. La asignación permite consultar hitos de esta operación.</p></>}
   {formKind==='fee'&&<><label className="field-label">Operación<select name="deal_id" required>{deals.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label><Field name="rate" label="Comisión pactada (%)" type="number" step=".1" min="0" max="100" defaultValue="2" required/><SelectField name="due_milestone" label="Hito de pago" options={['promesa','escritura','otro']}/><label className="check-field"><input type="checkbox" name="vat" defaultChecked/> Calcular IVA</label><Field name="notes" label="Condiciones y excepciones acordadas"/></>}
   <div className="form-actions"><button className="btn quiet" type="button" onClick={()=>setFormKind(null)}>Cancelar</button><button className="btn primary" type="submit">Guardar {isDemo?'ejemplo':'registro'} <Check size={16}/></button></div>
  </form></div></div>}
 </div>;
}
function Field({label,name,type='text',required=false,min,max,step,defaultValue}:{label:string;name:string;type?:string;required?:boolean;min?:string;max?:string;step?:string;defaultValue?:string|number}){return <label className="field-label">{label}<input name={name} type={type} required={required} min={min} max={max} step={step} defaultValue={defaultValue}/></label>}
function SelectField({name,label,options,defaultValue}:{name:string;label:string;options:string[];defaultValue?:string}){return <label className="field-label">{label}<select name={name} defaultValue={defaultValue}>{options.map(o=><option value={o} key={o}>{o||'Sin preferencia'}</option>)}</select></label>}
