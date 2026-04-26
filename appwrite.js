import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  limit,
  query,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBA-4KyxLoL5aKyB0l3LdZv-nnpua5bnkY",
  authDomain: "bal-sanskar-77627.firebaseapp.com",
  projectId: "bal-sanskar-77627",
  storageBucket: "bal-sanskar-77627.firebasestorage.app",
  messagingSenderId: "1080348388809",
  appId: "1:1080348388809:web:10714d003b5fb11b5a4c18",
};

const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
const app = hasFirebaseConfig ? initializeApp(firebaseConfig) : null;
const db = app ? getFirestore(app) : null;

function toDocShape(snapshot) {
  return { $id: snapshot.id, ...snapshot.data() };
}

export function isBackendReady() {
  return Boolean(db);
}

function normalizeError(error, fallbackMessage) {
  const message = error?.message || fallbackMessage;
  return { ok: false, error: message };
}

export async function listStudentsRemote() {
  try {
    if (!db) return { ok: true, data: [] };
    const snap = await getDocs(query(collection(db, "students"), limit(5000)));
    return { ok: true, data: snap.docs.map(toDocShape) };
  } catch (error) {
    return normalizeError(error, "Failed to fetch students.");
  }
}

export async function createStudentRemote(payload) {
  try {
    const ref = await addDoc(collection(db, "students"), payload);
    return { ok: true, data: { $id: ref.id, ...payload } };
  } catch (error) {
    return normalizeError(error, "Failed to create student.");
  }
}

export async function updateStudentRemote(studentId, payload) {
  try {
    await updateDoc(doc(db, "students", studentId), payload);
    return { ok: true, data: { $id: studentId, ...payload } };
  } catch (error) {
    return normalizeError(error, "Failed to update student.");
  }
}

export async function deleteStudentRemote(studentId) {
  try {
    await deleteDoc(doc(db, "students", studentId));
    return { ok: true };
  } catch (error) {
    return normalizeError(error, "Failed to delete student.");
  }
}

export async function listAttendanceRemote(date = null) {
  try {
    const col = collection(db, "attendance");
    const q = date ? query(col, where("date", "==", date), limit(5000)) : query(col, limit(5000));
    const snap = await getDocs(q);
    return { ok: true, data: snap.docs.map(toDocShape) };
  } catch (error) {
    return normalizeError(error, "Failed to fetch attendance.");
  }
}

export async function upsertAttendanceRemote(studentId, date, present) {
  try {
    const q = query(
      collection(db, "attendance"),
      where("studentId", "==", studentId),
      where("date", "==", date),
      limit(1)
    );
    const snap = await getDocs(q);

    if (!snap.empty) {
      const existing = snap.docs[0];
      await updateDoc(doc(db, "attendance", existing.id), { present });
      return { ok: true, data: { $id: existing.id, studentId, date, present } };
    }

    const created = await addDoc(collection(db, "attendance"), { studentId, date, present });
    return { ok: true, data: { $id: created.id, studentId, date, present } };
  } catch (error) {
    return normalizeError(error, "Failed to save attendance.");
  }
}

export async function listTokensRemote() {
  try {
    const snap = await getDocs(query(collection(db, "tokens"), limit(5000)));
    return { ok: true, data: snap.docs.map(toDocShape) };
  } catch (error) {
    return normalizeError(error, "Failed to fetch tokens.");
  }
}

export async function upsertTokenRemote(studentId, totalTokens) {
  try {
    const q = query(collection(db, "tokens"), where("studentId", "==", studentId), limit(1));
    const snap = await getDocs(q);

    if (!snap.empty) {
      const existing = snap.docs[0];
      await updateDoc(doc(db, "tokens", existing.id), { totalTokens });
      return { ok: true, data: { $id: existing.id, studentId, totalTokens } };
    }

    const created = await addDoc(collection(db, "tokens"), { studentId, totalTokens });
    return { ok: true, data: { $id: created.id, studentId, totalTokens } };
  } catch (error) {
    return normalizeError(error, "Failed to save tokens.");
  }
}
