import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';

export type QuoteStatus = 'pendente' | 'em_analise' | 'orcado' | 'concluido' | 'cancelado';

export interface SavedQuote {
  id: string;
  userId: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  category: string;
  categoryName: string;
  product: string;
  quantity: string;
  paper: string;
  finishing: string;
  hasArtwork: 'sim' | 'preciso' | 'ajuste';
  observations?: string;
  status: QuoteStatus;
  adminNotes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NewQuoteInput {
  clientName: string;
  clientPhone: string;
  category: string;
  categoryName: string;
  product: string;
  quantity: string;
  paper: string;
  finishing: string;
  hasArtwork: 'sim' | 'preciso' | 'ajuste';
  observations?: string;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  quotes: SavedQuote[];
  quotesLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  saveQuote: (input: NewQuoteInput) => Promise<string | null>;
  cancelQuote: (quoteId: string) => Promise<void>;
  updateQuoteAdmin: (quoteId: string, status: QuoteStatus, adminNotes: string) => Promise<void>;
}

const ADMIN_EMAIL = 'Syferott@gmail.com';

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

function isValidUid(uid: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(uid);
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [quotes, setQuotes] = useState<SavedQuote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sync verified user profile to /users/{uid} and determine admin state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthError(null);

      if (currentUser && currentUser.emailVerified && isValidUid(currentUser.uid)) {
        const bootstrappedAdmin = currentUser.email === ADMIN_EMAIL;
        let adminDocExists = false;

        try {
          const adminRef = doc(db, 'admins', currentUser.uid);
          const adminSnap = await getDoc(adminRef);
          adminDocExists = adminSnap.exists();
        } catch {
          adminDocExists = false;
        }

        const adminActive = bootstrappedAdmin || adminDocExists;
        setIsAdmin(adminActive);

        const userPath = `users/${currentUser.uid}`;
        const userRef = doc(db, 'users', currentUser.uid);
        const safeName = (currentUser.displayName || currentUser.email?.split('@')[0] || 'Cliente')
          .trim()
          .slice(0, 120);
        const safeEmail = (currentUser.email || '').trim().slice(0, 254);

        try {
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const profilePayload: Record<string, unknown> = {
              uid: currentUser.uid,
              displayName: safeName,
              email: safeEmail,
              role: bootstrappedAdmin ? 'admin' : 'customer',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (currentUser.photoURL) {
              profilePayload.photoURL = currentUser.photoURL.slice(0, 500);
            }
            await setDoc(userRef, profilePayload);
          } else {
            const updatePayload: Record<string, unknown> = {
              displayName: safeName,
              email: safeEmail,
              updatedAt: serverTimestamp(),
            };
            if (currentUser.photoURL) {
              updatePayload.photoURL = currentUser.photoURL.slice(0, 500);
            }
            await updateDoc(userRef, updatePayload);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, userPath);
        }
      } else {
        setIsAdmin(false);
        setQuotes([]);
      }

      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  // Real-time listener on /quotes only when auth is ready and verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setQuotes([]);
      setQuotesLoading(false);
      return;
    }

    setQuotesLoading(true);
    const quotesCol = collection(db, 'quotes');
    const q = isAdmin ? query(quotesCol) : query(quotesCol, where('userId', '==', user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: SavedQuote[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            userId: String(data.userId || ''),
            clientName: String(data.clientName || ''),
            clientPhone: String(data.clientPhone || ''),
            clientEmail: data.clientEmail ? String(data.clientEmail) : undefined,
            category: String(data.category || ''),
            categoryName: String(data.categoryName || ''),
            product: String(data.product || ''),
            quantity: String(data.quantity || ''),
            paper: String(data.paper || ''),
            finishing: String(data.finishing || ''),
            hasArtwork: (data.hasArtwork as SavedQuote['hasArtwork']) || 'sim',
            observations: data.observations ? String(data.observations) : undefined,
            status: (data.status as QuoteStatus) || 'pendente',
            adminNotes: data.adminNotes ? String(data.adminNotes) : undefined,
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });

        items.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });

        setQuotes(items);
        setQuotesLoading(false);
      },
      (error) => {
        setQuotesLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'quotes');
      }
    );

    return () => unsubscribe();
  }, [authReady, user, isAdmin]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Falha ao autenticar com o Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Não foi possível entrar com o Google. Verifique se os pop-ups estão liberados.');
      }
      return null;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const saveQuote = useCallback(
    async (input: NewQuoteInput): Promise<string | null> => {
      if (!user || !user.emailVerified || !isValidUid(user.uid)) {
        return null;
      }

      const cleanName = input.clientName.trim().slice(0, 120);
      const cleanPhone = input.clientPhone.trim().slice(0, 30);
      if (!cleanName || cleanPhone.length < 8) {
        return null;
      }

      const payload: Record<string, unknown> = {
        userId: user.uid,
        clientName: cleanName,
        clientPhone: cleanPhone,
        category: input.category.trim().slice(0, 60) || 'offset',
        categoryName: input.categoryName.trim().slice(0, 80) || 'Gráfica Offset',
        product: input.product.trim().slice(0, 150) || 'Material Gráfico',
        quantity: input.quantity.trim().slice(0, 60) || '1000',
        paper: input.paper.trim().slice(0, 120) || 'Couché 300g',
        finishing: input.finishing.trim().slice(0, 120) || 'Corte reto simples',
        hasArtwork: input.hasArtwork,
        status: 'pendente',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (user.email) {
        payload.clientEmail = user.email.trim().slice(0, 254);
      }

      const cleanObs = input.observations?.trim().slice(0, 1000);
      if (cleanObs) {
        payload.observations = cleanObs;
      }

      try {
        const docRef = await addDoc(collection(db, 'quotes'), payload);
        return docRef.id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'quotes');
      }
    },
    [user]
  );

  const cancelQuote = useCallback(
    async (quoteId: string) => {
      if (!user || !user.emailVerified || !isValidUid(quoteId)) return;
      const path = `quotes/${quoteId}`;
      try {
        await updateDoc(doc(db, 'quotes', quoteId), {
          status: 'cancelado',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateQuoteAdmin = useCallback(
    async (quoteId: string, status: QuoteStatus, adminNotes: string) => {
      if (!user || !user.emailVerified || !isAdmin || !isValidUid(quoteId)) return;
      const path = `quotes/${quoteId}`;
      try {
        await updateDoc(doc(db, 'quotes', quoteId), {
          status,
          adminNotes: adminNotes.trim().slice(0, 500),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        quotes,
        quotesLoading,
        authError,
        signInWithGoogle,
        signOutUser,
        saveQuote,
        cancelQuote,
        updateQuoteAdmin,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase deve ser usado dentro de FirebaseProvider');
  }
  return ctx;
}
