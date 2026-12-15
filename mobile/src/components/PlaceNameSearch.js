import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Card from './Card';
import Chip from './Chip';
import TextField from './TextField';
import LoadingState from './LoadingState';
import { SEARCH_ERROR, searchPlaceByName } from '../services/placeSearch';
import { colors, fonts, spacing, type } from '../theme';

export const SEARCH_DEBOUNCE_MS = 700;
export const SEARCH_MIN_CHARS = 3;

export default function PlaceNameSearch({ onPick, testID = 'place-name-search', style }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ status: 'idle', results: [], error: null });
  const requestId = useRef(0);
  const timer = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const search = async (text) => {
    const id = ++requestId.current;
    setState({ status: 'loading', results: [], error: null });
    try {
      const results = await searchPlaceByName(text);
      if (!mounted.current || id !== requestId.current) return;
      setState({ status: 'ready', results, error: null });
    } catch (e) {
      if (!mounted.current || id !== requestId.current) return;
      setState({ status: 'error', results: [], error: (e && e.message) || SEARCH_ERROR });
    }
  };

  const changeQuery = (text) => {
    setQuery(text);
    clearTimeout(timer.current);
    requestId.current += 1;
    const trimmed = text.trim();
    if (trimmed.length < SEARCH_MIN_CHARS) {
      setState({ status: 'idle', results: [], error: null });
      return;
    }
    setState({ status: 'waiting', results: [], error: null });
    timer.current = setTimeout(() => search(trimmed), SEARCH_DEBOUNCE_MS);
  };

  const pick = (result) => {
    clearTimeout(timer.current);
    requestId.current += 1;
    setQuery(result.name);
    setState({ status: 'idle', results: [], error: null });
    onPick(result);
  };

  return (
    <View style={[styles.wrap, style]} testID={testID}>
      <TextField
        label="Cari nama tempat"
        value={query}
        onChangeText={changeQuery}
        placeholder="Contoh: PVJ"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={() => {
          const trimmed = query.trim();
          if (trimmed.length >= SEARCH_MIN_CHARS) {
            clearTimeout(timer.current);
            search(trimmed);
          }
        }}
        hint="Hasil dari OpenStreetMap, diutamakan sekitar Bandung"
        style={styles.field}
      />
      {state.status === 'loading' ? <LoadingState message="Mencari tempat…" style={styles.loading} /> : null}
      {state.status === 'error' ? (
        <View style={styles.errorRow}>
          <Text style={styles.error}>{state.error}</Text>
          <Chip label="Coba lagi" icon="refresh-outline" onPress={() => search(query.trim())} />
        </View>
      ) : null}
      {state.status === 'ready' && state.results.length === 0 ? (
        <Text style={styles.empty}>Tidak ada tempat bernama “{query.trim()}”.</Text>
      ) : null}
      {state.status === 'ready' && state.results.length ? (
        <Card style={styles.results}>
          {state.results.map((result, i) => (
            <Pressable
              key={result.id}
              onPress={() => pick(result)}
              accessibilityRole="button"
              accessibilityLabel={`Pilih ${result.name}`}
              style={({ pressed }) => [styles.result, i > 0 && styles.divider, pressed && styles.pressed]}
            >
              <Ionicons name="location-outline" size={20} color={colors.primary} />
              <View style={styles.resultText}>
                <Text style={styles.resultName}>{result.name}</Text>
                {result.address ? <Text style={type.small} numberOfLines={2}>{result.address}</Text> : null}
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
  },
  field: {
    marginBottom: spacing.sm,
  },
  loading: {
    paddingVertical: spacing.md,
  },
  errorRow: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  error: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.danger,
  },
  empty: {
    ...type.small,
  },
  results: {
    paddingVertical: spacing.xs,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pressed: {
    opacity: 0.6,
  },
  resultText: {
    flex: 1,
  },
  resultName: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.text,
  },
});
