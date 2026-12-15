import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Screen from '../../components/Screen';
import Card from '../../components/Card';
import PrimaryButton from '../../components/PrimaryButton';
import { useAuth } from '../../context/AuthContext';
import ApiService, { errorMessage } from '../../services/ApiService';
import { APP_VERSION, BASE_URL } from '../../config';
import { colors, fonts, radius, spacing } from '../../theme';

export default function ProfileScreen({ navigation }) {
  const { email, signOut } = useAuth();
  const [server, setServer] = useState({ state: 'checking' });
  const [signingOut, setSigningOut] = useState(false);

  const checkServer = useCallback(async () => {
    setServer({ state: 'checking' });
    try {
      const data = await ApiService.health();
      setServer({ state: data && data.status === 'ok' ? 'ok' : 'down', message: data && data.status !== 'ok' ? 'Status tidak dikenal' : null });
    } catch (e) {
      setServer({ state: 'down', message: errorMessage(e) });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      checkServer();
    }, [checkServer]),
  );

  const confirmSignOut = () => {
    Alert.alert('Keluar dari OnTime?', 'Kamu perlu masuk lagi untuk melihat rute rutinmu.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await signOut();
        },
      },
    ]);
  };

  const initial = email ? email[0].toUpperCase() : '?';

  return (
    <Screen
      topInset
      title="Profil"
      action={(
        <Pressable
          onPress={() => navigation.navigate('Settings')}
          accessibilityRole="button"
          accessibilityLabel="Buka Pengaturan"
          hitSlop={12}
          style={({ pressed }) => [styles.headerIcon, pressed && styles.headerIconPressed]}
        >
          <Ionicons name="settings-outline" size={26} color={colors.primary} />
        </Pressable>
      )}
    >
      <Card style={styles.userCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.small}>Masuk sebagai</Text>
          <Text style={styles.email} numberOfLines={1}>{email || 'Pengguna OnTime'}</Text>
        </View>
      </Card>

      <Card style={styles.menu}>
        <MenuRow icon="star-outline" label="Tempat Favorit" onPress={() => navigation.navigate('Favorites')} />
        <View style={styles.sep} />
        <MenuRow icon="settings-outline" label="Pengaturan" onPress={() => navigation.navigate('Settings')} />
        <View style={styles.sep} />
        <MenuRow
          icon={server.state === 'ok' ? 'cloud-done-outline' : server.state === 'down' ? 'cloud-offline-outline' : 'cloud-outline'}
          label="Status server"
          value={server.state === 'ok' ? 'Terhubung' : server.state === 'down' ? 'Tidak terhubung' : 'Memeriksa…'}
          valueColor={server.state === 'ok' ? colors.info : server.state === 'down' ? colors.danger : colors.textSecondary}
          onPress={checkServer}
        />
        {server.state === 'down' && server.message ? <Text style={styles.serverMsg}>{server.message}</Text> : null}
        <View style={styles.sep} />
        <MenuRow icon="information-circle-outline" label="Versi aplikasi" value={APP_VERSION} />
      </Card>

      <Text style={styles.baseUrl}>{BASE_URL}</Text>

      <PrimaryButton title="Keluar" icon="log-out-outline" variant="danger" onPress={confirmSignOut} loading={signingOut} style={styles.logout} />
    </Screen>
  );
}

function MenuRow({ icon, label, value, valueColor, onPress }) {
  const content = (
    <View style={styles.row}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? <Text style={[styles.rowValue, valueColor && { color: valueColor }]}>{value}</Text> : null}
      {onPress && !value ? <Ionicons name="chevron-forward-outline" size={20} color={colors.textSecondary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.7 }}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.lg,
  },
  avatarText: {
    fontFamily: fonts.serif,
    fontSize: 26,
    color: colors.onPrimary,
  },
  flex: {
    flex: 1,
  },
  small: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.textSecondary,
  },
  email: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    color: colors.text,
  },
  menu: {
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
  },
  rowLabel: {
    flex: 1,
    marginLeft: spacing.md,
    fontFamily: fonts.sansMedium,
    fontSize: 17,
    color: colors.text,
  },
  rowValue: {
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.textSecondary,
  },
  sep: {
    height: 1,
    backgroundColor: colors.border,
  },
  serverMsg: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.danger,
    marginBottom: spacing.sm,
    marginLeft: 34,
  },
  baseUrl: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.placeholder,
    textAlign: 'center',
  },
  logout: {
    marginTop: spacing.xl,
  },
  headerIcon: {
    padding: spacing.xs,
  },
  headerIconPressed: {
    opacity: 0.6,
  },
});
