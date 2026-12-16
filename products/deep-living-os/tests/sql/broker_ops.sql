\set ON_ERROR_STOP on
-- Runs after existing security fixtures.
insert into auth.users(id) values ('44444444-4444-4444-8444-444444444444');
insert into public.memberships(org_id,user_id,role) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','agent');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
set role authenticated;
select public.dl_activate_case('dddddddd-dddd-4ddd-8ddd-dddddddddddd','venta');
select public.dl_assign_reviewer('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','Verificación de prueba');
select public.dl_create_contract('dddddddd-dddd-4ddd-8ddd-dddddddddddd','promesa','Borrador de prueba sin efectos jurídicos');
do $$begin
 if (select count(*) from public.dl_case_controls)<>14 then raise exception 'Checklist incorrecto';end if;
 begin perform public.dl_confirm_control('dddddddd-dddd-4ddd-8ddd-dddddddddddd','identidad','Referencia de evidencia');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%abogado designado%' then raise;end if;end;
 begin perform public.dl_create_contract('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','promesa','Borrador de prueba sin efectos jurídicos');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%Sin autorización%' then raise;end if;end;
end$$;
select public.dl_confirm_control('dddddddd-dddd-4ddd-8ddd-dddddddddddd','autorizacion','Encargo firmado de prueba');
reset role;
update public.tasks set status='hecha' where deal_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd' and blocking;
set role authenticated;
do $$begin
 begin perform public.advance_deal('dddddddd-dddd-4ddd-8ddd-dddddddddddd',2,'Avance de prueba');raise exception 'UNEXPECTED';exception when others then if sqlerrm not like '%controles del expediente%' then raise;end if;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
set role authenticated;
select public.dl_confirm_control('dddddddd-dddd-4ddd-8ddd-dddddddddddd','identidad','Identidad revisada de prueba');
select public.dl_review_contract((select id from public.dl_contract_versions where version=1),'approved','Revisión ficticia para regresión');
select public.advance_deal('dddddddd-dddd-4ddd-8ddd-dddddddddddd',2,'Avance de prueba');
reset role;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
set role authenticated;
do $$begin if (select count(*) from public.dl_case_controls)<>0 or (select count(*) from public.dl_contract_versions)<>0 or (select count(*) from public.dl_contract_reviews)<>0 then raise exception 'Fuga entre organizaciones';end if;end$$;
reset role;
select 'PASS Broker OS RLS and gates' as result;
