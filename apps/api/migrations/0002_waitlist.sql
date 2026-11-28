-- Liste d'attente : un membre attend qu'un créneau déjà pris se libère.

create table waitlist_entry (
  id serial primary key,
  room_id integer not null references room (id),
  member_id integer not null references member (id),
  -- Ce que deviendra la réservation si le membre confirme
  title text not null,
  attendees smallint check (attendees > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- Le créneau s'est libéré : le membre a 30 minutes pour confirmer
  offered_at timestamptz,
  -- L'offre n'a pas été confirmée à temps
  expired_at timestamptz,
  withdrawn_at timestamptz,
  -- La réservation créée à la confirmation
  booking_id integer references booking (id),
  check (ends_at > starts_at)
);

create index waitlist_entry_room_starts_at on waitlist_entry (room_id, starts_at);
create index waitlist_entry_member on waitlist_entry (member_id);
