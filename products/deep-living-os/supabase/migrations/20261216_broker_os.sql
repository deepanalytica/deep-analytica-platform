-- Additive migration. Existing eight-stage deals are not silently converted.
alter table public.deals add column case_kind text check(case_kind in ('venta','arriendo')), add column closed_at timestamptz;
create table public.dl_case_controls (
 org_id uuid not null, deal_id uuid not null, control_key text not null, stage int not null check(stage between 1 and 8),
 label text not null, owner_label text not null, status text not null default 'pending' check(status in ('pending','confirmed')),
 evidence text, confirmed_by uuid references auth.users(id), confirmed_at timestamptz,
 primary key(deal_id,control_key), foreign key(deal_id,org_id) references public.deals(id,org_id)
);
create table public.dl_case_profiles (
 deal_id uuid primary key, org_id uuid not null, kind text not null check(kind in ('venta','arriendo')),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 foreign key(deal_id,org_id) references public.deals(id,org_id)
);
create table public.dl_legal_reviewers (
 org_id uuid not null references public.organizations(id), user_id uuid not null references auth.users(id),
 assigned_by uuid not null references auth.users(id), credential_reference text not null, created_at timestamptz not null default now(),
 primary key(org_id,user_id)
);
create table public.dl_contract_versions (
 id uuid primary key default gen_random_uuid(), org_id uuid not null, deal_id uuid not null,
 kind text not null check(kind in ('encargo','exclusividad','colaboracion','oferta','promesa','arriendo','administracion','acta','anexo')),
 version int not null check(version>0), body text not null check(length(body) between 20 and 100000),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 unique(deal_id,kind,version), foreign key(deal_id,org_id) references public.deals(id,org_id)
);
create table public.dl_contract_reviews (
 version_id uuid primary key references public.dl_contract_versions(id),
 reviewer_id uuid not null references auth.users(id), decision text not null check(decision in ('approved','changes_requested')),
 notes text not null check(length(trim(notes))>=8), reviewed_at timestamptz not null default now()
);
alter table public.dl_case_controls enable row level security;
alter table public.dl_case_profiles enable row level security;
alter table public.dl_legal_reviewers enable row level security;
alter table public.dl_contract_versions enable row level security;
alter table public.dl_contract_reviews enable row level security;
create policy dl_controls_read on public.dl_case_controls for select to authenticated using(public.is_member(org_id));
create policy dl_profiles_read on public.dl_case_profiles for select to authenticated using(public.is_member(org_id));
create policy dl_reviewers_read on public.dl_legal_reviewers for select to authenticated using(public.is_admin(org_id) or user_id=auth.uid());
create policy dl_versions_read on public.dl_contract_versions for select to authenticated using(public.is_member(org_id));
create policy dl_reviews_read on public.dl_contract_reviews for select to authenticated using(exists(select 1 from public.dl_contract_versions v where v.id=version_id and public.is_member(v.org_id)));
revoke all on public.dl_case_controls,public.dl_case_profiles,public.dl_legal_reviewers,public.dl_contract_versions,public.dl_contract_reviews from anon,authenticated;
grant select on public.dl_case_controls,public.dl_case_profiles,public.dl_legal_reviewers,public.dl_contract_versions,public.dl_contract_reviews to authenticated;
create function public.dl_activate_case(p_deal uuid,p_kind text) returns void language plpgsql security definer set search_path='' as $$
declare o uuid; s int; expected text;
begin
 select d.org_id,d.stage,p.operation_type into o,s,expected from public.deals d left join public.properties p on p.id=d.property_id where d.id=p_deal for update of d;
 if o is null or not public.is_member(o) then raise exception 'Sin autorización';end if;
 if s<>1 then raise exception 'Activación únicamente en etapa inicial; migrar expedientes existentes bajo revisión';end if;
 if p_kind not in ('venta','arriendo') or (expected is not null and expected<>p_kind) then raise exception 'Tipo incompatible';end if;
 insert into public.dl_case_profiles(deal_id,org_id,kind,created_by) values(p_deal,o,p_kind,auth.uid());
 update public.deals set case_kind=p_kind where id=p_deal;
 if p_kind='venta' then
 insert into public.dl_case_controls(org_id,deal_id,control_key,stage,label,owner_label)
 select o,p_deal,k,n,l,r from (values
 ('autorizacion',1,'Encargo de corretaje formalizado','Corredor'),('identidad',1,'Identidad y facultades revisadas','Abogado'),
 ('dominio',2,'Dominio vigente y antecedentes registrales','Abogado'),('precio',2,'Informe de precio y estrategia aprobado','Corredor'),('publicacion',2,'Autorización y ficha comercial','Propietario'),
 ('visitas',3,'Registro de consultas y visitas','Corredor'),('oferta',4,'Oferta y condiciones aceptadas por las partes','Partes'),
 ('promesa',5,'Promesa revisada y formalizada o excepción documentada','Abogado'),('titulos',6,'Estudio de títulos y observaciones resueltas','Abogado'),
 ('financiamiento',6,'Financiamiento y condiciones verificadas','Corredor'),('escritura',6,'Escritura pública formalizada','Abogado'),
 ('inscripcion',7,'Inscripción y condiciones de pago verificadas','Abogado'),('entrega',8,'Acta y entrega','Partes'),('honorarios',8,'Liquidación de honorarios','Corredor')) v(k,n,l,r);
 else
 insert into public.dl_case_controls(org_id,deal_id,control_key,stage,label,owner_label)
 select o,p_deal,k,n,l,r from (values
 ('encargo',1,'Encargo y facultades de arrendamiento','Corredor'),('antecedentes',2,'Antecedentes de inmueble y renta','Corredor'),('publicacion',2,'Ficha y autorización de publicación','Propietario'),
 ('visitas',3,'Visitas y postulaciones','Corredor'),('postulante',4,'Evaluación autorizada y selección humana','Propietario'),
 ('contrato',5,'Contrato de arriendo revisado','Abogado'),('firma',6,'Contrato formalizado y pagos acordados','Partes'),
 ('inventario',7,'Inventario y coordinación de entrega','Corredor'),('entrega',8,'Acta, llaves y garantías registradas','Partes'),('honorarios',8,'Liquidación de honorarios','Corredor')) v(k,n,l,r);
 end if;
 insert into public.deal_events(org_id,deal_id,stage,summary,visibility,actor) values(o,p_deal,s,'Expediente de control activado: '||p_kind,'interno',auth.uid());
end;$$;
create function public.dl_assign_reviewer(p_org uuid,p_user uuid,p_reference text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin(p_org) or length(trim(coalesce(p_reference,'')))<8 then raise exception 'Administrador y referencia de verificación requeridos';end if;
 if not exists(select 1 from public.memberships where org_id=p_org and user_id=p_user) then raise exception 'El revisor debe ser miembro autorizado de la oficina';end if;
 insert into public.dl_legal_reviewers(org_id,user_id,assigned_by,credential_reference) values(p_org,p_user,auth.uid(),trim(p_reference))
 on conflict(org_id,user_id) do update set assigned_by=excluded.assigned_by,credential_reference=excluded.credential_reference;
end;$$;
create function public.dl_confirm_control(p_deal uuid,p_key text,p_evidence text) returns void language plpgsql security definer set search_path='' as $$
declare o uuid;s int;r text;g int;
begin
 select org_id,stage into o,s from public.deals where id=p_deal for update;
 if o is null or not public.is_member(o) then raise exception 'Sin autorización';end if;
 select owner_label,stage into r,g from public.dl_case_controls where deal_id=p_deal and control_key=p_key and status='pending';
 if not found or g>s then raise exception 'Control inexistente, futuro o ya confirmado';end if;
 if length(trim(coalesce(p_evidence,'')))<12 then raise exception 'Identifica evidencia y responsable';end if;
 if r='Abogado' and not exists(select 1 from public.dl_legal_reviewers where org_id=o and user_id=auth.uid()) then raise exception 'Revisión reservada al abogado designado';end if;
 update public.dl_case_controls set status='confirmed',evidence=trim(p_evidence),confirmed_by=auth.uid(),confirmed_at=now() where deal_id=p_deal and control_key=p_key;
 insert into public.deal_events(org_id,deal_id,stage,summary,visibility,actor) values(o,p_deal,s,'Control confirmado: '||p_key,'interno',auth.uid());
end;$$;
create function public.dl_guard_case_advance() returns trigger language plpgsql set search_path='' as $$
begin
 if new.stage>old.stage and exists(select 1 from public.dl_case_controls where deal_id=old.id and stage<=old.stage and status<>'confirmed') then
 raise exception 'Completa los controles del expediente antes de avanzar';end if;
 return new;
end;$$;
create trigger dl_case_advance before update of stage on public.deals for each row execute function public.dl_guard_case_advance();
create function public.dl_create_contract(p_deal uuid,p_kind text,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare o uuid;n int;v uuid;
begin
 select org_id into o from public.deals where id=p_deal for update;
 if o is null or not public.is_member(o) then raise exception 'Sin autorización';end if;
 select coalesce(max(version),0)+1 into n from public.dl_contract_versions where deal_id=p_deal and kind=p_kind;
 insert into public.dl_contract_versions(org_id,deal_id,kind,version,body,created_by) values(o,p_deal,p_kind,n,p_body,auth.uid()) returning id into v;
 return v;
end;$$;
create function public.dl_review_contract(p_version uuid,p_decision text,p_notes text) returns void language plpgsql security definer set search_path='' as $$
declare o uuid;d uuid;k text;n int;a uuid;
begin
 select org_id,deal_id,kind,version,created_by into o,d,k,n,a from public.dl_contract_versions where id=p_version;
 if o is null or not public.is_member(o) or not exists(select 1 from public.dl_legal_reviewers where org_id=o and user_id=auth.uid()) then raise exception 'Revisor jurídico no autorizado';end if;
 if a=auth.uid() then raise exception 'El autor no puede aprobar su propia versión';end if;
 perform 1 from public.deals where id=d for update;
 if exists(select 1 from public.dl_contract_versions where deal_id=d and kind=k and version>n) then raise exception 'Versión sustituida';end if;
 insert into public.dl_contract_reviews(version_id,reviewer_id,decision,notes) values(p_version,auth.uid(),p_decision,trim(p_notes));
end;$$;
revoke all on function public.dl_activate_case(uuid,text),public.dl_assign_reviewer(uuid,uuid,text),public.dl_confirm_control(uuid,text,text),public.dl_create_contract(uuid,text,text),public.dl_review_contract(uuid,text,text) from public,anon;
grant execute on function public.dl_activate_case(uuid,text),public.dl_assign_reviewer(uuid,uuid,text),public.dl_confirm_control(uuid,text,text),public.dl_create_contract(uuid,text,text),public.dl_review_contract(uuid,text,text) to authenticated;

create function public.dl_close_case(p_deal uuid,p_summary text) returns void language plpgsql security definer set search_path='' as $$
declare o uuid;s int;c timestamptz;
begin
 select org_id,stage,closed_at into o,s,c from public.deals where id=p_deal for update;
 if o is null or not public.is_member(o) then raise exception 'Sin autorización';end if;
 if s<>8 or c is not null or not exists(select 1 from public.dl_case_profiles where deal_id=p_deal) then raise exception 'Expediente no disponible para cierre';end if;
 if length(trim(coalesce(p_summary,'')))<12 or exists(select 1 from public.dl_case_controls where deal_id=p_deal and status<>'confirmed') or exists(select 1 from public.tasks where deal_id=p_deal and blocking and status<>'hecha') then raise exception 'Controles, tareas o constancia de cierre pendientes';end if;
 update public.deals set closed_at=now(),updated_at=now() where id=p_deal;
 insert into public.deal_events(org_id,deal_id,stage,summary,visibility,actor) values(o,p_deal,8,'Cierre registrado: '||trim(p_summary),'interno',auth.uid());
end;$$;
revoke all on function public.dl_close_case(uuid,text) from public,anon;
grant execute on function public.dl_close_case(uuid,text) to authenticated;
