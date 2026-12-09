import ErrorState from './ErrorState';
import useRetryCountdown from '../hooks/useRetryCountdown';
import { errorMessage } from '../services/ApiService';

export default function RequestError({ error, onRetry, style }) {
  const left = useRetryCountdown(error);
  return (
    <ErrorState
      message={errorMessage(error)}
      onRetry={onRetry}
      retryLabel={left ? `Coba lagi (${left})` : 'Coba lagi'}
      retryDisabled={left > 0}
      style={style}
    />
  );
}
