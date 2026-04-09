import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Send, Image as ImageIcon, X, Sparkles, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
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

const StoryEditorPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [label, setLabel] = useState('');
  const [image, setImage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !image) return;

    setIsSubmitting(true);
    try {
      // Stories expire in 24 hours
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      await addDoc(collection(db, 'stories'), {
        ownerId: user.id,
        ownerName: user.name,
        ownerAvatar: user.avatar,
        label: label || 'New Story',
        image: image,
        expiresAt: Timestamp.fromDate(expiresAt),
        createdAt: serverTimestamp(),
      });
      navigate('/');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'stories');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-2xl mx-auto pt-24 px-4 pb-20">
        <div className="flex items-center justify-between mb-10">
          <div>
            <h1 className="text-4xl font-headline font-black text-primary mb-2">New Story</h1>
            <p className="text-secondary font-bold uppercase tracking-widest text-xs">Share a moment that lasts 24 hours</p>
          </div>
          <Button 
            variant="primary" 
            size="sm" 
            className="px-8 shadow-lg shadow-primary/20"
            onClick={handleSubmit}
            disabled={isSubmitting || !image}
          >
            {isSubmitting ? 'Sharing...' : <span className="flex items-center gap-2"><Send size={18} /> Share</span>}
          </Button>
        </div>

        <div className="space-y-8">
          {/* Image Preview / Input */}
          <div className="relative aspect-[9/16] max-w-sm mx-auto bg-surface-container-low rounded-[2.5rem] overflow-hidden border-4 border-outline-variant/30 shadow-2xl group">
            {image ? (
              <>
                <img src={image} alt="Story Preview" className="w-full h-full object-cover" />
                <button 
                  onClick={() => setImage('')}
                  className="absolute top-6 right-6 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                >
                  <X size={20} />
                </button>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center mb-6 text-primary group-hover:scale-110 transition-transform duration-500">
                  <ImageIcon size={40} />
                </div>
                <h3 className="text-xl font-headline font-bold text-primary mb-2">Add a Photo</h3>
                <p className="text-on-surface-variant text-sm mb-8">Stories are all about visuals. Paste an image URL below to get started.</p>
                <div className="w-full space-y-4">
                  <input 
                    type="text" 
                    placeholder="Paste image URL..."
                    className="w-full bg-surface-container-high border-none rounded-2xl py-4 px-6 focus:ring-2 focus:ring-primary/20 transition-all text-sm"
                    onChange={(e) => setImage(e.target.value)}
                  />
                  <p className="text-[10px] text-secondary font-bold uppercase tracking-widest">Or try a placeholder</p>
                  <div className="flex gap-2 justify-center">
                    {['nature', 'city', 'tech'].map(seed => (
                      <button 
                        key={seed}
                        onClick={() => setImage(`https://picsum.photos/seed/${seed}/1080/1920`)}
                        className="px-3 py-1 bg-primary/5 hover:bg-primary/10 text-primary text-[10px] font-bold rounded-full transition-colors"
                      >
                        {seed}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Label Overlay */}
            {image && (
              <div className="absolute bottom-12 left-6 right-6">
                <input 
                  type="text"
                  placeholder="Add a short caption..."
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full bg-black/40 backdrop-blur-md border-2 border-white/20 rounded-2xl py-4 px-6 text-white placeholder:text-white/60 focus:ring-2 focus:ring-white/40 transition-all text-center font-bold"
                  maxLength={30}
                />
              </div>
            )}
          </div>

          <div className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 flex items-center gap-4">
            <div className="p-3 bg-secondary/10 text-secondary rounded-2xl">
              <Clock size={24} />
            </div>
            <div>
              <h4 className="font-headline font-bold text-primary">24-Hour Moment</h4>
              <p className="text-sm text-on-surface-variant">This story will automatically disappear from your friends' reels after 24 hours.</p>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default StoryEditorPage;
