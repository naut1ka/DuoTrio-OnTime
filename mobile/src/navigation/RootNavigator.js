import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import LoadingState from '../components/LoadingState';
import AppTabs from './AppTabs';
import { navigationTheme, stackScreenOptions } from '../theme';

const AuthStack = createNativeStackNavigator();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={stackScreenOptions}>
      <AuthStack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      <AuthStack.Screen name="Register" component={RegisterScreen} options={{ title: 'Daftar' }} />
    </AuthStack.Navigator>
  );
}

export default function RootNavigator() {
  const { token, ready } = useAuth();
  if (!ready) return <LoadingState message="Menyiapkan OnTime…" style={{ flex: 1 }} />;
  return (
    <NavigationContainer theme={navigationTheme}>
      {token ? <AppTabs /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
