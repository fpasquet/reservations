import type { Metadata } from 'next';
import { MyBookings } from '@/components/my-bookings/my-bookings';
import { parseCancelLink } from '@/lib/bookings';

export const metadata: Metadata = { title: 'Mes réservations' };

export default async function MyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string | string[]; cancel?: string | string[] }>;
}) {
  // Le lien d'annulation du rappel par e-mail ouvre directement la confirmation.
  return <MyBookings cancelLink={parseCancelLink(await searchParams)} />;
}
