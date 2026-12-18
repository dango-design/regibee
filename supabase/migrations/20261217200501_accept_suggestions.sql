-- ============================================================================
-- Adding a suggested item to a list
-- ============================================================================
-- "Add to registry" in a list's Suggestions Inbox puts the item on the list
-- and marks the suggestion 'added'. 003_suggestions.sql doesn't allow that
-- status. The item was added, then the status change failed, so the manager
-- saw an error and a second try added the item again.
--
-- 1. suggestions.status allows every status the website and the app know.
--    Nothing writes 'offering' today. They still read it, so it's allowed.
-- 2. accept_suggestion adds the item and marks the suggestion in one step, so
--    either both are saved or neither is.
--
-- The code that's deployed now keeps working with it. Run it BEFORE deploying
-- the code that calls accept_suggestion. It can run more than once. If a row
-- holds a status that isn't listed here, adding the check fails.

alter table public.suggestions
  drop constraint if exists suggestions_status_check,
  add constraint suggestions_status_check
    check (status in ('pending', 'offering', 'added', 'accepted', 'declined'));

-- Adds a suggestion's item to the list it was made for. Returns the new item's
-- id, or null when the suggestion was already added.
--
-- It runs as the person calling it, so the access rules apply: only the list's
-- managers can read the suggestion, change it or add the item. "for update"
-- makes a second call wait for the first, so two taps add one item.
create or replace function public.accept_suggestion(p_suggestion_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_suggestion public.suggestions;
  v_item_id uuid;
begin
  select * into v_suggestion
    from public.suggestions
    where id = p_suggestion_id
    for update;

  if not found then
    raise exception 'Suggestion not found';
  end if;

  if v_suggestion.status = 'added' then
    return null;
  end if;

  insert into public.registry_items (registry_id, title, external_url, price, notes, quantity_needed)
  values (
    v_suggestion.registry_id,
    v_suggestion.title,
    v_suggestion.external_url,
    v_suggestion.price,
    v_suggestion.notes,
    1
  )
  returning id into v_item_id;

  update public.suggestions set status = 'added' where id = p_suggestion_id;

  return v_item_id;
end;
$$;

revoke execute on function public.accept_suggestion(uuid) from public, anon;
grant execute on function public.accept_suggestion(uuid) to authenticated;

-- Tells Supabase's API about the new function.
notify pgrst, 'reload schema';
