-- Liste d'attente : un membre attend qu'un créneau déjà pris se libère.

create table waitlist_entry (
  id serial primary key,
  room_id integer not null references room (id),
  member_id integer not null references member (id),
  title text not null,
  attendees smallint check (attendees > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- waiting : en attente ; offered : le créneau s'est libéré, le membre a jusqu'à offer_expires_at pour confirmer ;
  -- confirmed, expired, withdrawn : l'inscription est close (closed_at).
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'confirmed', 'expired', 'withdrawn')),
  offered_at timestamptz,
  offer_expires_at timestamptz,
  closed_at timestamptz,
  -- La réservation créée à la confirmation.
  booking_id integer references booking (id),
  check (ends_at > starts_at),
  check (status <> 'offered' or (offered_at is not null and offer_expires_at is not null))
);

create index waitlist_entry_open on waitlist_entry (starts_at) where status in ('waiting', 'offered');
create index waitlist_entry_member_starts_at on waitlist_entry (member_id, starts_at);
