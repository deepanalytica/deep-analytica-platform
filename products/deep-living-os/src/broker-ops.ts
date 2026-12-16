import {matchDemand,type Deal,type Demand,type Property} from './core';
export type Kind='venta'|'arriendo';
export type Control={key:string;stage:number;label:string;owner:string};
const sale=[
 ['autorizacion','Encargo de corretaje formalizado','Corredor'],['identidad','Identidad y facultades revisadas','Abogado'],
 ['dominio','Dominio vigente y antecedentes registrales','Abogado'],['precio','Informe de precio y estrategia aprobado','Corredor'],
 ['publicacion','Autorización y ficha comercial','Propietario'],['visitas','Registro de consultas y visitas','Corredor'],
 ['oferta','Oferta y condiciones aceptadas por las partes','Partes'],
 ['promesa','Promesa revisada y formalizada o excepción documentada','Abogado'],
 ['titulos','Estudio de títulos y observaciones resueltas','Abogado'],['financiamiento','Financiamiento y condiciones verificadas','Corredor'],['escritura','Escritura pública formalizada','Abogado'],
 ['inscripcion','Inscripción y condiciones de pago verificadas','Abogado'],
 ['entrega','Acta y entrega','Partes'],['honorarios','Liquidación de honorarios','Corredor']
] as const;
const stages=[1,1,2,2,2,3,4,5,6,6,6,7,8,8];
const rent=[
 [1,'encargo','Encargo y facultades de arrendamiento','Corredor'],[2,'antecedentes','Antecedentes de inmueble y renta','Corredor'],[2,'publicacion','Ficha y autorización de publicación','Propietario'],[3,'visitas','Visitas y postulaciones','Corredor'],[4,'postulante','Evaluación autorizada y selección humana','Propietario'],[5,'contrato','Contrato de arriendo revisado','Abogado'],[6,'firma','Contrato formalizado y pagos acordados','Partes'],[7,'inventario','Inventario y coordinación de entrega','Corredor'],[8,'entrega','Acta, llaves y garantías registradas','Partes'],[8,'honorarios','Liquidación de honorarios','Corredor']
] as const;
export const stageNames=(kind:Kind)=>kind==='venta'?['Acuerdo inicial','Preparación','Comercialización','Oferta','Promesa','Escritura','Inscripción y pagos','Entrega']:['Encargo','Preparación','Comercialización','Selección','Contrato','Firma y pagos','Inventario','Entrega'];
export function controls(kind:Kind):Control[]{return kind==='venta'?sale.map(([key,label,owner],i)=>({key,stage:stages[i],label,owner})):rent.map(([stage,key,label,owner])=>({key,stage,label,owner}));}
export type ControlRecord={control_key:string;stage:number;label:string;owner_label:string;status:'pending'|'confirmed';evidence:string|null;confirmed_by:string|null;confirmed_at:string|null};
export function gate(stage:number,rows:ControlRecord[]){const required=rows.filter(x=>x.stage<=stage);const pending=required.filter(x=>x.status!=='confirmed');return {ready:required.length>0&&pending.length===0,pending,confirmed:required.length-pending.length,total:required.length};}
export const contractKinds=['encargo','exclusividad','colaboracion','oferta','promesa','arriendo','administracion','acta','anexo'] as const;
export type ContractKind=typeof contractKinds[number];
export const contractLabels:Record<ContractKind,string>={encargo:'Encargo de corretaje',exclusividad:'Acuerdo de exclusividad',colaboracion:'Colaboración entre corredores',oferta:'Oferta de compraventa',promesa:'Promesa de compraventa',arriendo:'Contrato de arriendo',administracion:'Administración',acta:'Acta de entrega',anexo:'Anexo'};
export function prepareDraft(kind:ContractKind,deal:Deal,property:Property|undefined,parties:string,conditions:string){if(!parties.trim()||!conditions.trim())throw new Error('Indica partes y condiciones declaradas.');return ['BORRADOR DE TRABAJO — NO FIRMAR',contractLabels[kind], 'Operación: '+deal.title,'Inmueble declarado: '+(property?property.address+', '+property.commune:'[individualización pendiente]'),'Monto referencial CLP: '+deal.price,'Partes y representación (por comprobar): '+parties.trim(),'Condiciones declaradas: '+conditions.trim(),'Pendiente de revisión profesional: identificación, facultades, antecedentes, cláusulas aplicables, obligaciones, plazos, formalidades y mecanismo de firma.','Este esquema no es una plantilla jurídica aprobada ni sustituye asesoría legal.'].join('\n\n');}
export function radar(demands:Demand[],properties:Property[]){return demands.filter(d=>d.status!=='cerrada').map(d=>{const matches=matchDemand(d,properties);return {id:d.id,commune:d.commune,client:d.client_name,budget:d.budget_max,count:matches.length,best:matches[0]?.property.title??null};}).sort((a,b)=>a.count-b.count);}
