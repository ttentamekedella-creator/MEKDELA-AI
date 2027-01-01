import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  getReactNativePersistence
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyBVqvrlrO30L9G2vINCP18aLHV64V8Devo",
  authDomain: "mekdela-ai.firebaseapp.com",
  databaseURL: "https://mekdela-ai-default-rtdb.firebaseio.com",
  projectId: "mekdela-ai",
  storageBucket: "mekdela-ai.firebasestorage.app",
  messagingSenderId: "569243326914",
  appId: "1:569243326914:web:036fa8b7a64c93dca8de5b",
  measurementId: "G-JR4Q1C0PCL"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

let auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} catch (error) {
  auth = getAuth(app);
}

const database = getDatabase(app);

export { app, auth, database };
