-- Who added each item to a list, so Home can say "Alex added Stand mixer to
-- Kitchen ideas" to the list's other managers (src/lib/home-feed-server.ts).
--
-- A signed-in session's insert always records that session's user: the
-- trigger overwrites whatever the request sent, so nobody can name someone
-- else. The service-role client has no user, so its inserts keep what the
-- server sent, or null. Items added before this migration stay null, and Home
-- leaves them out.
--
-- Adds a column the new code reads. The code works without it (Home just
-- shows no "added" updates), so it can run before or after the deploy.

alter table public.registry_items
  add column if not exists added_by uuid references public.profiles(id) on delete set null;

create or replace function public.set_registry_item_added_by()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.added_by := auth.uid();
    else
      new.added_by := old.added_by;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists registry_items_added_by on public.registry_items;
create trigger registry_items_added_by
  before insert or update of added_by on public.registry_items
  for each row execute function public.set_registry_item_added_by();

-- Home reads a list's newest items.
create index if not exists registry_items_registry_created_idx
  on public.registry_items (registry_id, created_at desc);
