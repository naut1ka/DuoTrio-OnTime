import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import HomeScreen from '../screens/home/HomeScreen';
import PredictionDetailScreen from '../screens/home/PredictionDetailScreen';
import ActiveTripScreen from '../screens/home/ActiveTripScreen';
import PlanTripScreen from '../screens/plan/PlanTripScreen';
import PlaceSearchScreen from '../screens/plan/PlaceSearchScreen';
import TripOptionsScreen from '../screens/plan/TripOptionsScreen';
import WalkToStopScreen from '../screens/plan/WalkToStopScreen';
import MyTripsScreen from '../screens/trips/MyTripsScreen';
import TripFormScreen from '../screens/trips/TripFormScreen';
import FavoritesScreen from '../screens/trips/FavoritesScreen';
import EditPlaceScreen from '../screens/trips/EditPlaceScreen';
import MapPickerScreen from '../screens/trips/MapPickerScreen';
import ReportScreen from '../screens/report/ReportScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import SettingsScreen from '../screens/profile/SettingsScreen';
import OverdueTripGate from '../components/OverdueTripGate';
import { colors, fonts, stackScreenOptions } from '../theme';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const TripsStack = createNativeStackNavigator();
const ReportStack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();

const tripFormTitle = ({ route }) => ({
  title: route.params && route.params.plan ? 'Ubah Rute Rutin' : 'Tambah Rute Rutin',
});

const placeTitle = ({ route }) => ({
  title: route.params && route.params.place ? 'Ubah Tempat' : 'Tambah Tempat',
});

function HomeNavigator() {
  return (
    <HomeStack.Navigator screenOptions={stackScreenOptions}>
      <HomeStack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
      <HomeStack.Screen name="PredictionDetail" component={PredictionDetailScreen} options={{ title: 'Detail Prediksi' }} />
      <HomeStack.Screen name="ActiveTrip" component={ActiveTripScreen} options={{ title: 'Perjalanan Aktif' }} />
      <HomeStack.Screen name="PlanTrip" component={PlanTripScreen} options={{ title: 'Jelajah Tempat' }} />
      <HomeStack.Screen name="PlaceSearch" component={PlaceSearchScreen} options={{ title: 'Pilih Destinasi' }} />
      <HomeStack.Screen name="TripOptions" component={TripOptionsScreen} options={{ title: 'Hasil' }} />
      <HomeStack.Screen name="WalkToStop" component={WalkToStopScreen} options={{ title: 'Jalan ke Halte' }} />
      <HomeStack.Screen name="TripForm" component={TripFormScreen} options={tripFormTitle} />
      <HomeStack.Screen name="MapPicker" component={MapPickerScreen} options={{ title: 'Pilih di Peta' }} />
      <HomeStack.Screen name="Favorites" component={FavoritesScreen} options={{ title: 'Tempat Favorit' }} />
      <HomeStack.Screen name="EditPlace" component={EditPlaceScreen} options={placeTitle} />
    </HomeStack.Navigator>
  );
}

function TripsNavigator() {
  return (
    <TripsStack.Navigator screenOptions={stackScreenOptions}>
      <TripsStack.Screen name="MyTrips" component={MyTripsScreen} options={{ headerShown: false }} />
      <TripsStack.Screen name="TripForm" component={TripFormScreen} options={tripFormTitle} />
      <TripsStack.Screen name="MapPicker" component={MapPickerScreen} options={{ title: 'Pilih di Peta' }} />
      <TripsStack.Screen name="PlaceSearch" component={PlaceSearchScreen} options={{ title: 'Cari Tempat Wisata' }} />
      <TripsStack.Screen name="TripOptions" component={TripOptionsScreen} options={{ title: 'Opsi Bus' }} />
      <TripsStack.Screen name="WalkToStop" component={WalkToStopScreen} options={{ title: 'Jalan ke Halte' }} />
      <TripsStack.Screen name="Favorites" component={FavoritesScreen} options={{ title: 'Tempat Favorit' }} />
      <TripsStack.Screen name="EditPlace" component={EditPlaceScreen} options={placeTitle} />
    </TripsStack.Navigator>
  );
}

function ReportNavigator() {
  return (
    <ReportStack.Navigator screenOptions={stackScreenOptions}>
      <ReportStack.Screen name="Report" component={ReportScreen} options={{ headerShown: false }} />
      <ReportStack.Screen name="MapPicker" component={MapPickerScreen} options={{ title: 'Pilih di Peta' }} />
      <ReportStack.Screen name="Favorites" component={FavoritesScreen} options={{ title: 'Tempat Favorit' }} />
      <ReportStack.Screen name="EditPlace" component={EditPlaceScreen} options={placeTitle} />
    </ReportStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator screenOptions={stackScreenOptions}>
      <ProfileStack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />
      <ProfileStack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Pengaturan' }} />
      <ProfileStack.Screen name="Favorites" component={FavoritesScreen} options={{ title: 'Tempat Favorit' }} />
      <ProfileStack.Screen name="EditPlace" component={EditPlaceScreen} options={placeTitle} />
      <ProfileStack.Screen name="MapPicker" component={MapPickerScreen} options={{ title: 'Pilih di Peta' }} />
    </ProfileStack.Navigator>
  );
}

const ICONS = {
  BerandaTab: ['time-outline', 'time-outline'],
  PerjalananTab: ['map-outline', 'map-outline'],
  LaporTab: ['warning-outline', 'warning-outline'],
  ProfilTab: ['person-circle-outline', 'person-circle-outline'],
};

function TabIcon({ routeName, focused, color, size }) {
  const [active, inactive] = ICONS[routeName] || ['ellipse', 'ellipse-outline'];
  return (
    <View style={styles.iconWrap}>
      <View style={[styles.indicator, focused && styles.indicatorActive]} />
      <Ionicons name={focused ? active : inactive} size={size} color={color} />
    </View>
  );
}

export default function AppTabs() {
  return (
    <OverdueTripGate>
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.label,
        tabBarIcon: (props) => <TabIcon routeName={route.name} {...props} />,
      })}
    >
      <Tab.Screen name="BerandaTab" component={HomeNavigator} options={{ title: 'Beranda' }} />
      <Tab.Screen name="PerjalananTab" component={TripsNavigator} options={{ title: 'Rute Rutin' }} />
      <Tab.Screen name="LaporTab" component={ReportNavigator} options={{ title: 'Lapor' }} />
      <Tab.Screen name="ProfilTab" component={ProfileNavigator} options={{ title: 'Profil' }} />
    </Tab.Navigator>
    </OverdueTripGate>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
  label: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicator: {
    position: 'absolute',
    top: -7,
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
  },
  indicatorActive: {
    backgroundColor: colors.primary,
  },
});
