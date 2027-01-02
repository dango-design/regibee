---
paths:
  - "src/lib/event-photos*"
  - "src/lib/upload-event-photo.ts"
  - "src/lib/actions/event-photos.ts"
  - "src/app/api/event-photos/**"
  - "src/components/event-photos*"
  - "e2e/event-photos*"
  - "supabase/migrations/*_event_photos.sql"
---

# Event photos

## Event photos

- An event can have a photo album (`events.allow_photos`). `createEvent` turns it on for new events, except a meal train. Events from before it have it off. A host turns it on or off on Settings. Off hides the photos and keeps them.
- Guests on their own link (not a request to join) and hosts add photos and see everyone's, with the name of whoever added each. Nobody on the plain link sees them, or that there are any. Anyone holding a guest's link can, as with comments.
- Brian chose on 2027-01-02 that photos show right away, with no approval by the host.
- Guests can add photos from the day of the event, in its own time zone, or any time when it has no date (`albumOpenToGuests`). Before that a guest sees no section, unless a host already added a photo (`guestSeesAlbum`). Hosts can add them any time. On a cancelled event, nobody can add any.
- Everyone can remove their own photos. A host who can manage guests can add photos and remove anyone's. Other co-hosts only look. Hosts can remove photos with the album off or the event cancelled.
- Photos follow the comments' rules on blocks and suspended accounts (`hiddenWriters`, `commentsBySuspended`). If the blocks can't be read, the album doesn't show.
- The `event-albums` bucket is private, with no access rules, unlike the other photo buckets. Only the server reads and writes it (`src/lib/event-photos-server.ts`). The page gets signed links that work for 4 hours (`PHOTO_LINK_SECONDS`). Don't make it public, and don't send a photo's path to the page.
- Adding a photo is a route (`POST /api/event-photos`), since a server action takes 1 MB. The browser shrinks it to 1600 pixels first. The server makes it again with sharp, which drops its location and other details whatever was sent, makes the 400 pixel one for the grid, and checks it for nudity before storing either. A browser that can't draw a photo refuses it, rather than send the original.
- Limits: 30 photos for each guest and 500 for each event (`MAX_PHOTOS_PER_GUEST`, `MAX_PHOTOS_PER_EVENT`). They don't count toward an account's photo limit (`can_upload_photo`).
- The files are `<event id>/<photo id>.jpg` and `<event id>/<photo id>-small.jpg`. Deleting the event or its owner's account deletes them (`deleteEventAlbum`, `emptyFolder`). Taking a guest off the list keeps their photos, under their name.
- The nightly backup leaves the album photos out. Each night's copy is a full one, kept about 40 times over, and downloading every album every night would use up Supabase's monthly downloads. So a deleted photo can't be brought back. The rows in `event_photos` are backed up.
- Adding a photo emails and pushes nobody.
- On the invitation the album comes after the sections the host orders and before group gifts. It isn't one of `INVITATION_SECTIONS`, so the host can't move it.
- The phone app doesn't show albums yet. Its event page leaves the tab out, and the invitation's data has `album` for when it does.
