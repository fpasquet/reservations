-- Deux réservations non annulées d'une même salle ne se chevauchent pas : la base le garantit, même quand deux
-- demandes arrivent en même temps. L'intervalle '[)' laisse commencer une réservation à l'heure où la précédente finit.

create extension if not exists btree_gist;

alter table booking
  add constraint booking_room_no_overlap
  exclude using gist (room_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
  where (cancelled_at is null);
