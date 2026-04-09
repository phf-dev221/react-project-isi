import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth, googleProvider, signInWithPopup, signOut, onAuthStateChanged, db, doc, getDoc, setDoc, serverTimestamp, onSnapshot, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from '../lib/firebase';

interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  handle: string;
  bio: string;
}

interface AuthContextType {
  user: User | null;
  registerWithEmail: (params: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    handle?: string;
  }) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let unsubscribeUserDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          const userDocRef = doc(db, 'users', firebaseUser.uid);
          
          // Initial check/creation
          const userDoc = await getDoc(userDocRef);
          if (!userDoc.exists()) {
            const newUser = {
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || 'Anonymous',
              email: firebaseUser.email || '',
              handle: `@${(firebaseUser.displayName || 'user').toLowerCase().replace(/\s/g, '_')}_${firebaseUser.uid.slice(0, 4)}`,
              avatar: firebaseUser.photoURL || `https://picsum.photos/seed/${firebaseUser.uid}/100`,
              followersCount: 0,
              followingCount: 0,
              role: 'user',
              createdAt: serverTimestamp(),
            };
            await setDoc(userDocRef, newUser);
          }

          // Listen for real-time updates
          unsubscribeUserDoc = onSnapshot(userDocRef, (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              setUser({
                id: data.uid,
                name: data.name,
                email: data.email,
                avatar: data.avatar,
                handle: data.handle,
                bio: data.bio || ''
              });
            }
            setIsLoading(false);
          }, (err) => {
            console.error('User doc snapshot error:', err);
            setIsLoading(false);
          });

        } else {
          setUser(null);
          if (unsubscribeUserDoc) unsubscribeUserDoc();
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Auth state change error:', error);
        setIsLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeUserDoc) unsubscribeUserDoc();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const registerWithEmail = async ({ firstName, lastName, email, password, handle }: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    handle?: string;
  }) => {
    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const fullName = `${cleanFirstName} ${cleanLastName}`.trim();

    const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const uid = userCredential.user.uid;

    if (fullName) {
      await updateProfile(userCredential.user, { displayName: fullName });
    }

    const fallbackHandleBase = `${cleanFirstName}_${cleanLastName}`
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^_+|_+$/g, '');
    const cleanHandle = (handle || fallbackHandleBase || `user_${uid.slice(0, 6)}`)
      .replace(/^@+/, '')
      .toLowerCase();

    await setDoc(doc(db, 'users', uid), {
      uid,
      name: fullName || 'Anonymous',
      email: email.trim(),
      handle: `@${cleanHandle}`,
      avatar: `https://picsum.photos/seed/${uid}/100`,
      bio: '',
      followersCount: 0,
      followingCount: 0,
      role: 'user',
      createdAt: serverTimestamp(),
    });
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider value={{ user, registerWithEmail, loginWithEmail, loginWithGoogle, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
