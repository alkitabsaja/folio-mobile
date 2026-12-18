import { NavigationBar } from 'expo-navigation-bar';
import { Platform } from 'react-native';

// SDK 56 is edge-to-edge only, so the navigation bar background can no longer be set.
export function setAndroidNavigationBar(colorScheme: 'light' | 'dark') {
  if (Platform.OS !== 'android') return;
  NavigationBar.setStyle(colorScheme === 'dark' ? 'light' : 'dark');
}
