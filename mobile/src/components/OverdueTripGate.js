import { useEffect, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, View } from 'react-native';
import OverdueTripPrompt from './OverdueTripPrompt';
import ApiService from '../services/ApiService';
import { isTripOverdue } from '../utils/tripLimit';
import { colors, spacing } from '../theme';

export default function OverdueTripGate({ children }) {
  const [trip, setTrip] = useState(null);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      let confirmed = null;
      try {
        confirmed = await ApiService.getConfirmedActiveTrip();
      } catch {
        confirmed = null;
      }
      if (alive && isTripOverdue(confirmed)) setTrip(confirmed);
    };
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return (
    <>
      {children}
      <Modal visible={Boolean(trip)} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={styles.backdrop}>
          <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
            {trip ? <OverdueTripPrompt trip={trip} onResolved={() => setTrip(null)} style={styles.prompt} /> : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(46, 33, 22, 0.55)',
  },
  center: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  prompt: {
    backgroundColor: colors.surface,
  },
});
