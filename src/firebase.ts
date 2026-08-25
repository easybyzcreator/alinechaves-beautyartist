// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { initializeFirestore, getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCk2rnfUWejlwdrx9Rkl_jy89naIFXtFcg",
  authDomain: "aline-chaves-hair-la.firebaseapp.com",
  projectId: "aline-chaves-hair-la",
  storageBucket: "aline-chaves-hair-la.firebasestorage.app",
  messagingSenderId: "997016373650",
  appId: "1:997016373650:web:3ff85a02c175a71422194b",
  measurementId: "G-T26G1HRQL5"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true
});
export const auth = getAuth(app);
export const analytics = getAnalytics(app);
