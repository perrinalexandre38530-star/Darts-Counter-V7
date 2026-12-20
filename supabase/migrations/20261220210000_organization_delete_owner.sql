-- Suppression définitive d'une organisation, réservée au propriétaire actif.
-- Les tables collectives liées sont supprimées par leurs FK ON DELETE CASCADE.
begin;
create or replace function public.ms_org_delete_organization(p_org_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_me uuid := auth.uid();
  v_owner uuid;
begin
  if v_me is null then raise exception 'AUTH_REQUIRED'; end if;
  select owner_id into v_owner from public.ms_organizations
  where id = p_org_id for update;
  if not found then raise exception 'ORGANIZATION_NOT_FOUND'; end if;
  if v_owner <> v_me or not public.ms_org_has_role(p_org_id, array['owner']) then
    raise exception 'OWNER_ONLY';
  end if;
  delete from public.ms_organizations where id = p_org_id and owner_id = v_me;
  return found;
end;
$$;
revoke all on function public.ms_org_delete_organization(uuid) from public, anon;
grant execute on function public.ms_org_delete_organization(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
