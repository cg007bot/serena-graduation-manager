-- Extensão segura da gestão da Graduação da Serena
-- Executar no SQL Editor do Supabase depois do schema inicial.
create or replace function public.admin_upsert_guest(p_id uuid, p_name text, p_table_id integer)
returns public.guests
language plpgsql
security definer
set search_path = ''
as $$
declare v_guest public.guests;
begin
  if not public.has_app_role('admin') then
    raise exception 'Acesso reservado aos administradores';
  end if;
  if p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 120 then
    raise exception 'Nome inválido';
  end if;
  if p_table_id is null or p_table_id < 1 or p_table_id > 8 then
    raise exception 'Mesa inválida';
  end if;
  if p_id is null then
    insert into public.guests(name, table_id, arrived, updated_at)
    values (trim(p_name), p_table_id, false, now())
    returning * into v_guest;
  else
    update public.guests
       set name = trim(p_name), table_id = p_table_id, updated_at = now()
     where id = p_id
     returning * into v_guest;
    if not found then raise exception 'Convidado não encontrado'; end if;
  end if;
  return v_guest;
end;
$$;

create or replace function public.admin_delete_guest(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_app_role('admin') then
    raise exception 'Acesso reservado aos administradores';
  end if;
  delete from public.guests where id = p_id;
  return found;
end;
$$;

revoke all on function public.admin_upsert_guest(uuid,text,integer) from public, anon;
revoke all on function public.admin_delete_guest(uuid) from public, anon;
grant execute on function public.admin_upsert_guest(uuid,text,integer) to authenticated;
grant execute on function public.admin_delete_guest(uuid) to authenticated;
