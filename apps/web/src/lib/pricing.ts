// Tarifs des salles (docs/reglement.md, § 3) : montants hors taxes, en centimes.

const NBSP = '\u00a0';

const amountFormat = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** « 25,00 € », « 1 200,00 € » ; espaces insécables fixées ici, Intl n'utilise pas la même partout. */
export function formatPrice(cents: number): string {
  return `${amountFormat.format(cents / 100).replace(/\s/g, NBSP)}${NBSP}€`;
}

/** « 25,00 € HT / h » */
export function hourlyRateLabel(cents: number): string {
  return `${formatPrice(cents)} HT / h`;
}

/** Coût hors taxes d'un créneau, en centimes : le tarif horaire au prorata de la durée (des quarts d'heure). */
export function bookingCost(hourlyRate: number, minutes: number): number {
  return Math.round((hourlyRate * minutes) / 60);
}
