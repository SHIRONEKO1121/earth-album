import { db, storage } from '../firebase';
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  query,
  orderBy
} from 'firebase/firestore';
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from 'firebase/storage';

const COLLECTION_NAME = 'photos';

export interface StoredPhoto {
  id?: string;
  locationId: string;
  url: string;
  note: string;
  timestamp: number;
  storagePath?: string; // To track exact path for deletion
}

export const initDB = async (): Promise<void> => {
  // Firebase doesn't need explicit local init like IndexedDB
  return Promise.resolve();
};

export const savePhoto = async (photoData: { locationId: string; file: File; note: string }): Promise<StoredPhoto> => {
  const timestamp = Date.now();
  const storagePath = `photos/${timestamp}_${photoData.file.name}`;
  const storageRef = ref(storage, storagePath);

  // 1. Upload to Firebase Storage
  const snapshot = await uploadBytes(storageRef, photoData.file);
  const url = await getDownloadURL(snapshot.ref);

  // 2. Save metadata to Firestore
  const docRef = await addDoc(collection(db, COLLECTION_NAME), {
    locationId: photoData.locationId,
    url,
    note: photoData.note,
    timestamp,
    storagePath
  });

  return {
    id: docRef.id,
    locationId: photoData.locationId,
    url,
    note: photoData.note,
    timestamp,
    storagePath
  };
};

export const deletePhoto = async (id: string, storagePath: string): Promise<void> => {
  // 1. Delete from Firestore
  await deleteDoc(doc(db, COLLECTION_NAME, id));

  // 2. Delete from Storage
  const storageRef = ref(storage, storagePath);
  await deleteObject(storageRef);
};

export const getAllPhotos = async (): Promise<StoredPhoto[]> => {
  try {
    const colRef = collection(db, COLLECTION_NAME);
    console.log(`📡 Querying Firestore collection: "${COLLECTION_NAME}"...`);
    const q = query(colRef);
    const querySnapshot = await getDocs(q);

    console.log(`📥 Firestore response received. Docs count: ${querySnapshot.size}`);

    const results = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as StoredPhoto));

    // Sort in-memory
    return results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  } catch (error: any) {
    console.error('🔥 Firestore Get Error:', error);
    throw error;
  }
};
