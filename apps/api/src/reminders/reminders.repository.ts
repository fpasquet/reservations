export const REMINDERS_REPOSITORY = Symbol('REMINDERS_REPOSITORY');

/** Le registre des rappels envoyés : il garantit un seul e-mail par membre et par journée. */
export interface RemindersRepository {
  /** Réserve l'envoi du rappel de cette journée (YYYY-MM-DD) ; faux s'il est déjà envoyé ou en cours. */
  claim(memberId: number, date: string, at: Date): Promise<boolean>;
  /** Libère une réservation d'envoi qui a échoué, pour réessayer plus tard. */
  release(memberId: number, date: string): Promise<void>;
}
