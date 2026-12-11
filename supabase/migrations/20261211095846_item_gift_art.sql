-- The picture an item shows when it has no photo, when its owner picked one
-- (src/lib/gift-art.ts). Null means no pick: the picture is guessed from the
-- item's name and category each time it's shown, so this only holds a choice
-- someone made.
--
-- The value is one of the keys in gift-art.ts. The check only keeps it short
-- and plain; the code ignores a key it doesn't know, so a picture can be
-- taken out of gift-art.ts later without changing saved rows.
--
-- Adds a column the new code writes. Run it before merging: saving a picked
-- picture fails until it's there. Reading works either way.

alter table public.registry_items
  add column if not exists gift_art text
    constraint registry_items_gift_art_check check (gift_art is null or gift_art ~ '^[a-z]{1,30}$');
