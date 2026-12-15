import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import TextField from '../../components/TextField';
import PrimaryButton from '../../components/PrimaryButton';
import ApiService, { errorMessage } from '../../services/ApiService';
import {
  defaultIntegrationUrl,
  getStoredIntegrationUrl,
  normalizeIntegrationUrl,
  resetIntegrationUrl,
  saveIntegrationUrl,
} from '../../services/integrationUrl';
import { colors, fonts, spacing } from '../../theme';

export default function SettingsScreen() {
  const [input, setInput] = useState('');
  const [active, setActive] = useState({ url: '', stored: false });
  const [error, setError] = useState(null);
  const [check, setCheck] = useState({ status: 'idle', message: null });
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const checkId = useRef(0);

  useEffect(() => {
    let alive = true;
    getStoredIntegrationUrl().then((stored) => {
      if (!alive) return;
      const url = stored || defaultIntegrationUrl();
      setActive({ url, stored: Boolean(stored) });
      setInput(url);
    });
    return () => {
      alive = false;
    };
  }, []);

  const changeInput = (text) => {
    setInput(text);
    setError(null);
    setNotice(null);
    checkId.current += 1;
    setCheck({ status: 'idle', message: null });
  };

  const testConnection = async () => {
    const { url, error: invalid } = normalizeIntegrationUrl(input);
    setError(invalid);
    setNotice(null);
    if (!url) return;
    const id = ++checkId.current;
    setCheck({ status: 'checking', message: null });
    try {
      const result = await ApiService.testIntegration(url);
      if (id !== checkId.current) return;
      setCheck(
        result.ok
          ? { status: 'ok', message: `OK, terhubung ke ${url}/health` }
          : { status: 'fail', message: 'Gagal: server menjawab, tetapi status health bukan ok.' },
      );
    } catch (e) {
      if (id !== checkId.current) return;
      setCheck({ status: 'fail', message: `Gagal: ${errorMessage(e)}` });
    }
  };

  const save = async () => {
    setSaving(true);
    const { url, error: invalid } = await saveIntegrationUrl(input);
    setSaving(false);
    setError(invalid);
    if (!url) return;
    setInput(url);
    setActive({ url, stored: true });
    setNotice('URL layanan integrasi tersimpan.');
  };

  const restoreDefault = async () => {
    const url = await resetIntegrationUrl();
    checkId.current += 1;
    setInput(url);
    setError(null);
    setCheck({ status: 'idle', message: null });
    setActive({ url, stored: false });
    setNotice(url ? 'Kembali memakai URL default dari .env.' : 'URL default kosong. Isi URL layanan integrasi lalu simpan.');
  };

  return (
    <Screen>
      <Card style={styles.block}>
        <Text style={styles.label}>Sedang dipakai</Text>
        <Text style={styles.value}>{active.url || 'Belum diatur'}</Text>
        <Text style={styles.small}>{active.stored ? 'Dari Pengaturan' : 'Default dari .env'}</Text>
      </Card>

      <TextField
        label="URL layanan integrasi"
        value={input}
        onChangeText={changeInput}
        placeholder="https://contoh.trycloudflare.com/api"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        error={error}
        hint="Wajib https://. Akhiran /health dibuang dan /api ditambahkan otomatis."
      />

      {check.message ? (
        <Text style={[styles.check, check.status === 'ok' ? styles.ok : styles.fail]}>{check.message}</Text>
      ) : null}
      {notice ? <Text style={[styles.check, styles.ok]}>{notice}</Text> : null}

      <View style={styles.buttons}>
        <PrimaryButton
          title="Tes koneksi"
          icon="pulse-outline"
          variant="secondary"
          onPress={testConnection}
          loading={check.status === 'checking'}
        />
        <PrimaryButton title="Simpan" icon="save-outline" onPress={save} loading={saving} />
        <PrimaryButton title="Kembalikan default" icon="refresh-outline" variant="secondary" onPress={restoreDefault} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.textSecondary,
  },
  value: {
    marginTop: spacing.xs,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    color: colors.text,
  },
  small: {
    marginTop: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  check: {
    marginBottom: spacing.md,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
  },
  ok: {
    color: colors.info,
  },
  fail: {
    color: colors.danger,
  },
  buttons: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
});
