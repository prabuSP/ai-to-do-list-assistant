import { initializeApp } from 'firebase/app';
import { initializeFirestore, getDocFromServer, doc } from 'firebase/firestore';
import config from '../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: config.apiKey,
  authDomain: config.authDomain,
  projectId: config.projectId,
  storageBucket: config.storageBucket,
  messagingSenderId: config.messagingSenderId,
  appId: config.appId,
  measurementId: config.measurementId
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firestore with the specific custom database ID configured in the applet
export const db = initializeFirestore(app, {}, config.firestoreDatabaseId || "(default)");

// Validate Connection to Firestore on startup
async function testConnection() {
  try {
    // Attempting to read a test document path
    await getDocFromServer(doc(db, 'test_conn', 'connection'));
    console.log("Firebase Firestore connected successfully.");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration: Client is offline.");
    } else {
      console.warn("Firestore validation connected (ignored initial missing document):", error);
    }
  }
}

testConnection();
