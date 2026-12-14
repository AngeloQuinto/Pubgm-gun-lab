import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import * as firebaseAuth from 'firebase/auth';
import type { Auth, Persistence } from 'firebase/auth';

// PUBG Mobile GunLab Firebase Configuration from google-services.json
const firebaseConfig = {
  apiKey: "AIzaSyDOQA_MCb9BosDsSyj17oFev4bOY4tnO3I",
  authDomain: "pubgmgunlab.firebaseapp.com",
  projectId: "pubgmgunlab",
  storageBucket: "pubgmgunlab.firebasestorage.app",
  messagingSenderId: "407813192244",
  appId: "1:407813192244:android:f4184715ad320cccad2861"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);

// Metro resolves firebase/auth's react-native entry at runtime, while TS types target the web entry.
const getRNPersistence = (
  firebaseAuth as unknown as {
    getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
  }
).getReactNativePersistence;

let auth: Auth;
if (Platform.OS === 'web' || !getRNPersistence) {
  auth = firebaseAuth.getAuth(app);
} else {
  try {
    auth = firebaseAuth.initializeAuth(app, {
      persistence: getRNPersistence(AsyncStorage),
    });
  } catch {
    auth = firebaseAuth.getAuth(app);
  }
}

export { auth };
export default app;
