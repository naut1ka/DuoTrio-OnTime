import OverdueTripPrompt from './OverdueTripPrompt';
import useActiveTrip from '../hooks/useActiveTrip';

export default function OverdueTripBanner({ onResolved }) {
  const { trip, now, overdue } = useActiveTrip();
  if (!trip || !overdue) return null;
  return <OverdueTripPrompt key={trip.id} trip={trip} now={now} onResolved={onResolved} />;
}
