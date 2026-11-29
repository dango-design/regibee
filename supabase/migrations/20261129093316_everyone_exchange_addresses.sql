-- ============================================================================
-- Mailed gifts when everyone gives everyone (#153)
-- ============================================================================
-- Before this, only a name draw could say "gifts are mailed". Now an
-- everyone-gives-everyone exchange can too. Each guest taking part then
-- gives a shipping address with their RSVP, in event_guests.shipping_address,
-- the column a draw already uses.
--
-- gift_exchanges.address_audience is the host's choice of who sees each
-- guest's address on the invitation:
--   'guests': every guest taking part in the exchange.
--   'givers': only a guest who has reserved a gift from that guest's list.
-- It only matters for an everyone-gives-everyone exchange whose gifts are
-- mailed. In a draw, only the person who draws a guest sees their address,
-- as before. The rule is in src/lib/exchange-addresses.ts.
--
-- Only the server reads gift_exchanges and event_guests, so no access rules
-- change. The invitation's loader decides which addresses leave the server.
--
-- Run it before merging the code. The code only sends the column when a host
-- saves an everyone-gives-everyone exchange with mailed gifts, so the live
-- site keeps working before and after.

alter table public.gift_exchanges
  add column address_audience text not null default 'guests'
    check (address_audience in ('guests', 'givers'));
