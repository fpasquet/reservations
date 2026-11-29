-- Tarif horaire hors taxes de chaque salle, en centimes (docs/reglement.md, § 3).

alter table room add column hourly_rate integer check (hourly_rate >= 0);

-- Les salles déjà en base reçoivent le tarif du règlement avant que la colonne devienne obligatoire.
update room set hourly_rate = 800 where name in ('Cabine 1', 'Cabine 2');
update room set hourly_rate = 1500 where name = 'Bibliothèque';
update room set hourly_rate = 1800 where name = 'Petit Salon';
update room set hourly_rate = 2000 where name = 'Salle d''Été';
update room set hourly_rate = 2200 where name = 'La Serre';
update room set hourly_rate = 2500 where name = 'Studio';
update room set hourly_rate = 4000 where name = 'Atelier';
update room set hourly_rate = 6000 where name = 'Salon Verrière';

alter table room alter column hourly_rate set not null;
