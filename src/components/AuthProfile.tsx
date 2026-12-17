/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { LogIn, LogOut, User as UserIcon, ShieldCheck } from 'lucide-react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
  doc,
  setDoc,
  getDoc,
  db,
} from '../services/firebase';

interface AuthProfileProps {
  onUserChanged?: (user: User | null) => void;
  className?: string;
}

export const AuthProfile: React.FC<AuthProfileProps> = ({ onUserChanged, className = '' }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setIsLoading(false);
      if (onUserChanged) onUserChanged(user);

      if (user) {
        // Sync profile to Firestore
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              userId: user.uid,
              email: user.email || '',
              displayName: user.displayName || 'Anonymous User',
              photoURL: user.photoURL || '',
              honorific: 'aapni',
              voiceName: 'Fenrir',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }
        } catch (e) {
          console.warn('[AuthProfile] Firestore sync warning:', e);
        }
      }
    });

    return () => unsubscribe();
  }, [onUserChanged]);

  const handleSignIn = async () => {
    try {
      setIsLoading(true);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('[AuthProfile] Google Sign In error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('[AuthProfile] Sign Out error:', err);
    }
  };

  if (isLoading) {
    return (
      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0a0e14] border border-[#00d4ff]/20 text-[10px] font-mono text-slate-400 min-h-[32px] ${className}`}>
        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
        <span>SYNCING...</span>
      </div>
    );
  }

  if (currentUser) {
    return (
      <div className={`flex items-center gap-2 px-2 py-1 rounded-full bg-[#0b1320] border border-[#00d4ff]/30 text-xs font-mono text-slate-200 min-h-[32px] shadow-sm ${className}`}>
        {currentUser.photoURL ? (
          <img
            src={currentUser.photoURL}
            alt={currentUser.displayName || 'User'}
            className="w-5 h-5 rounded-full border border-[#00f0ff]/50 object-cover"
          />
        ) : (
          <div className="w-5 h-5 rounded-full bg-cyan-900 flex items-center justify-center text-[10px] text-cyan-300 font-bold border border-cyan-500/40">
            {currentUser.displayName ? currentUser.displayName[0].toUpperCase() : <UserIcon className="w-3 h-3" />}
          </div>
        )}
        <span className="max-w-[80px] sm:max-w-[120px] truncate text-[11px] text-slate-200 font-medium">
          {currentUser.displayName || currentUser.email || 'User'}
        </span>
        <button
          onClick={handleSignOut}
          title="সাইন আউট"
          aria-label="Google অ্যাকাউন্ট সাইন আউট"
          className="text-slate-400 hover:text-rose-400 transition-colors p-1 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={handleSignIn}
      aria-label="Google দিয়ে সাইন ইন করুন"
      title="Google দিয়ে সাইন ইন করুন"
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0a0e14] hover:bg-[#111a28] border border-[#00d4ff]/40 text-[#00f0ff] hover:text-white text-[11px] font-mono transition-all cursor-pointer min-h-[32px] shadow-[0_0_10px_rgba(0,212,255,0.15)] ${className}`}
    >
      <LogIn className="w-3.5 h-3.5 text-[#00f0ff]" />
      <span className="tracking-wide">Google Login</span>
    </button>
  );
};
