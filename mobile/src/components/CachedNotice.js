import NoticeBanner from './NoticeBanner';
import useRetryCountdown from '../hooks/useRetryCountdown';
import { errorMessage } from '../services/ApiService';
import { formatClock, formatDateShort } from '../utils/time';

export default function CachedNotice({ result, onRetry, style }) {
  const left = useRetryCountdown(result && result.error);
  if (!result || !result.cached) return null;
  return (
    <NoticeBanner
      icon="archive-outline"
      title={`Data tersimpan · ${formatDateShort(result.savedAt)}, ${formatClock(result.savedAt)} WIB`}
      message={`Gagal memperbarui. ${errorMessage(result.error)}`}
      actionLabel={left ? `Coba lagi (${left})` : 'Coba lagi'}
      actionDisabled={left > 0}
      onAction={onRetry}
      style={style}
    />
  );
}
