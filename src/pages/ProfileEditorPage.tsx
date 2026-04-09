import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Camera, Save, X, User as UserIcon, AtSign, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';
import { useNavigate } from 'react-router-dom';

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const ProfileEditorPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setHandle(user.handle);
      setBio(user.bio || '');
      setAvatar(user.avatar);
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsSubmitting(true);
    try {
      const userDocRef = doc(db, 'users', user.id);
      await updateDoc(userDocRef, {
        name,
        handle,
        bio,
        avatar
      });
      navigate('/profile');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.id}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-2xl mx-auto pt-24 px-4 pb-20">
        <div className="flex items-center justify-between mb-10">
          <div>
            <h1 className="text-4xl font-headline font-black text-primary mb-2">Edit Profile</h1>
            <p className="text-secondary font-bold uppercase tracking-widest text-xs">Update your digital identity</p>
          </div>
          <div className="flex gap-3">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => navigate('/profile')}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button 
              variant="primary" 
              size="sm" 
              className="px-8 shadow-lg shadow-primary/20"
              onClick={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving...' : <span className="flex items-center gap-2"><Save size={18} /> Save</span>}
            </Button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Avatar Section */}
          <div className="flex flex-col items-center gap-6 p-8 bg-surface-container-low rounded-[2.5rem] border border-outline-variant/30 shadow-sm">
            <div className="relative group">
              <div className="h-32 w-32 rounded-3xl overflow-hidden shadow-xl ring-4 ring-primary/10 group-hover:scale-105 transition-transform duration-500">
                <img 
                  src={avatar || 'https://picsum.photos/seed/user/200'} 
                  alt="Avatar Preview" 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-3xl cursor-pointer">
                <Camera className="text-white" size={32} />
              </div>
            </div>
            <div className="w-full">
              <label className="block text-[10px] font-bold text-secondary uppercase tracking-widest mb-2 ml-1">Avatar URL</label>
              <input 
                type="text" 
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
                placeholder="Paste image URL..."
                className="w-full bg-surface-container-high border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary/20 transition-all text-sm"
              />
            </div>
          </div>

          {/* Basic Info Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-[10px] font-bold text-secondary uppercase tracking-widest mb-2 ml-1">
                <UserIcon size={14} /> Full Name
              </label>
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary/20 transition-all text-sm font-bold text-primary"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-[10px] font-bold text-secondary uppercase tracking-widest mb-2 ml-1">
                <AtSign size={14} /> Handle
              </label>
              <input 
                type="text" 
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@username"
                className="w-full bg-surface-container-low border border-outline-variant/30 rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary/20 transition-all text-sm font-bold text-primary"
                required
              />
            </div>
          </div>

          {/* Bio Section */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[10px] font-bold text-secondary uppercase tracking-widest mb-2 ml-1">
              <FileText size={14} /> Biography
            </label>
            <textarea 
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell us your story..."
              rows={4}
              className="w-full bg-surface-container-low border border-outline-variant/30 rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary/20 transition-all text-sm leading-relaxed text-on-surface-variant"
              maxLength={500}
            />
            <div className="flex justify-end">
              <span className="text-[10px] font-bold text-outline uppercase tracking-widest">
                {bio.length} / 500
              </span>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
};

export default ProfileEditorPage;
