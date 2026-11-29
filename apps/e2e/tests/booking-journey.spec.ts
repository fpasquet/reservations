import type { Page } from '@playwright/test';
import { expect, type Member, parisInstant, test, tomorrow } from './fixtures';

async function signIn(page: Page, member: Member) {
  await page.goto('/');
  await page.getByLabel('Connecté en tant que').selectOption({ label: member.fullName });
}

/** Du planning d'aujourd'hui (FAKE_NOW) à celui de demain, par le bouton « Jour suivant ». */
async function openTomorrowPlanning(page: Page) {
  await page.getByRole('button', { name: 'Jour suivant' }).click();
  await expect(page).toHaveURL(`/?date=${tomorrow}`);
}

test('réserver un créneau libre depuis le planning, le retrouver dans « Mes réservations », puis l’annuler', async ({
  page,
  data,
}) => {
  const room = await data.room();
  const member = await data.member('Camille');
  const title = 'Point d’équipe';

  await signIn(page, member);
  await openTomorrowPlanning(page);

  await page.getByRole('button', { name: `Réserver ${room.name} à 10h00`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Réserver une salle' });
  await expect(dialog.getByLabel('Salle')).toHaveValue(String(room.id));
  await expect(dialog.getByLabel('Début')).toHaveValue(String(10 * 60));
  await expect(dialog.getByLabel('Fin')).toHaveValue(String(11 * 60));
  await dialog.getByLabel('Titre').fill(title);
  await dialog.getByRole('button', { name: 'Réserver', exact: true }).click();

  await expect(page.getByRole('status')).toContainText('Salle réservée');
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('gridcell', { name: `${title}, réservé par ${member.fullName}, de 10h00 – 11h00` }),
  ).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: 'Mes réservations' })
    .click();
  await expect(page.getByRole('heading', { name: 'Mes réservations', level: 1 })).toBeVisible();
  const booking = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) });
  await expect(booking).toContainText(`10h00 – 11h00 · ${room.name}`);

  await booking.getByRole('button', { name: `Annuler la réservation « ${title} »` }).click();
  const confirm = page.getByRole('dialog', { name: 'Annuler cette réservation ?' });
  await confirm.getByRole('button', { name: 'Annuler la réservation', exact: true }).click();

  await expect(page.getByRole('status')).toContainText('Réservation annulée');
  await expect(booking.getByText('Annulée', { exact: true })).toBeVisible();
  await expect(booking.getByRole('button', { name: /Annuler/ })).toHaveCount(0);
});

test('une réservation refusée parce que la salle est déjà prise affiche le message en français', async ({
  page,
  data,
}) => {
  const room = await data.room();
  const member = await data.member('Camille');
  const other = await data.member('Louis');

  await signIn(page, member);
  await openTomorrowPlanning(page);
  const slot = page.getByRole('button', { name: `Réserver ${room.name} à 10h00`, exact: true });
  await expect(slot).toBeVisible();

  // Un autre membre prend la salle pendant que le planning est affiché : le créneau semble encore libre.
  await data.booking({
    room,
    member: other,
    title: 'Entretien',
    startsAt: parisInstant(tomorrow, '10:30'),
    endsAt: parisInstant(tomorrow, '11:30'),
  });

  await slot.click();
  const dialog = page.getByRole('dialog', { name: 'Réserver une salle' });
  await dialog.getByLabel('Titre').fill('Rendez-vous client');
  await dialog.getByRole('button', { name: 'Réserver', exact: true }).click();

  await expect(dialog.getByRole('alert')).toHaveText('La salle est déjà réservée sur une partie de ce créneau.');
  await expect(dialog).toBeVisible();
});
