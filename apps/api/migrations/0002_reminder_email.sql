-- Rappels envoyés la veille : un seul e-mail par membre et par journée de réservations.

create table reminder_email (
  member_id integer not null references member (id),
  -- Journée (heure de Paris) dont les réservations sont rappelées
  booking_date date not null,
  sent_at timestamptz not null default now(),
  primary key (member_id, booking_date)
);
