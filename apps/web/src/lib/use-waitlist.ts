'use client';

import { useCallback, useEffect } from 'react';
import { getMemberWaitlist } from './api';
import { useResource } from './use-resource';

const CHANGE_EVENT = 'reservations:waitlist-change';
// Une offre dure 30 minutes : vérifier chaque minute suffit pour prévenir le membre à temps.
const REFRESH_MS = 60_000;

/** Prévient les autres vues (en-tête, Mes réservations) qu'une inscription a changé. */
export function announceWaitlistChange(): void {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Les inscriptions du membre sur liste d'attente, rechargées chaque minute et à chaque changement. */
export function useMemberWaitlist(memberId: number | null) {
  const waitlist = useResource(memberId === null ? null : `waitlist:${memberId}`, () =>
    getMemberWaitlist(memberId ?? 0),
  );
  const { reload } = waitlist;

  useEffect(() => {
    if (memberId === null) return;
    const timer = setInterval(reload, REFRESH_MS);
    window.addEventListener(CHANGE_EVENT, reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener(CHANGE_EVENT, reload);
    };
  }, [memberId, reload]);

  const refresh = useCallback(() => announceWaitlistChange(), []);
  return { ...waitlist, refresh };
}
