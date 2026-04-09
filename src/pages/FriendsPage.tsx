import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User, Search, UserPlus, UserMinus, MessageSquare, MoreVertical, ShieldCheck, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../lib/firebase';
import { collection, query, where, onSnapshot, orderBy, limit, doc, setDoc, deleteDoc, serverTimestamp, increment, writeBatch } from 'firebase/firestore';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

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

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  handle: string;
  followersCount: number;
  followingCount: number;
  isFollowing?: boolean;
}

const FriendsPage = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'following' | 'followers'>('all');

  useEffect(() => {
    if (!user) return;

    // Fetch all users (limited for demo)
    const usersQuery = query(collection(db, 'users'), limit(20));
    const unsubscribeUsers = onSnapshot(usersQuery, (snapshot) => {
      const usersData = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(u => u.id !== user.id) as UserProfile[];
      setUsers(usersData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    // Fetch current user's following list
    const followingQuery = query(collection(db, 'follows'), where('followerId', '==', user.id));
    const unsubscribeFollowing = onSnapshot(followingQuery, (snapshot) => {
      const followingIds = new Set(snapshot.docs.map(doc => doc.data().followingId));
      setFollowing(followingIds);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'follows');
    });

    return () => {
      unsubscribeUsers();
      unsubscribeFollowing();
    };
  }, [user]);

  const handleFollow = async (targetId: string) => {
    if (!user) return;

    const followId = `${user.id}_${targetId}`;
    const followRef = doc(db, 'follows', followId);
    const isFollowing = following.has(targetId);

    try {
      const batch = writeBatch(db);
      
      if (isFollowing) {
        batch.delete(followRef);
        batch.update(doc(db, 'users', user.id), { followingCount: increment(-1) });
        batch.update(doc(db, 'users', targetId), { followersCount: increment(-1) });
      } else {
        batch.set(followRef, {
          followerId: user.id,
          followingId: targetId,
          createdAt: serverTimestamp()
        });
        batch.update(doc(db, 'users', user.id), { followingCount: increment(1) });
        batch.update(doc(db, 'users', targetId), { followersCount: increment(1) });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${targetId}/follow`);
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         u.handle?.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (activeTab === 'following') return matchesSearch && following.has(u.id);
    return matchesSearch;
  });

  return (
    <Layout>
      <div className="max-w-4xl mx-auto pt-24 px-4 pb-20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-4xl font-headline font-black text-primary mb-2">Community</h1>
            <p className="text-secondary font-bold uppercase tracking-widest text-xs">Discover and connect with storytellers</p>
          </div>
          
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-primary transition-colors" size={20} />
            <input 
              type="text"
              placeholder="Search creators..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 pr-6 py-3 bg-surface-container-low border border-outline-variant/30 rounded-2xl w-full md:w-80 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 mb-8 overflow-x-auto no-scrollbar pb-2">
          {[
            { id: 'all', label: 'All Creators' },
            { id: 'following', label: 'Following' },
            { id: 'followers', label: 'Followers' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "px-6 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                activeTab === tab.id 
                  ? "bg-primary text-on-primary shadow-lg shadow-primary/20" 
                  : "bg-surface-container-low text-secondary hover:bg-surface-container-high"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Users Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredUsers.length > 0 ? (
            filteredUsers.map((u) => (
              <motion.div
                key={u.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 hover:shadow-xl transition-all duration-500 flex items-center justify-between group"
              >
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <div className="h-16 w-16 rounded-2xl overflow-hidden shadow-md group-hover:-rotate-3 transition-transform duration-500">
                      <img 
                        src={u.avatar || `https://picsum.photos/seed/${u.id}/100`} 
                        alt={u.name} 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    {u.followersCount > 10 && (
                      <div className="absolute -top-2 -right-2 bg-secondary text-white p-1 rounded-lg shadow-lg">
                        <Star size={12} fill="white" />
                      </div>
                    )}
                  </div>
                  
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-bold text-on-surface leading-none">{u.name}</h3>
                      <ShieldCheck size={14} className="text-primary" />
                    </div>
                    <p className="text-xs text-secondary font-medium mb-2">@{u.handle || u.name.toLowerCase().replace(/\s/g, '_')}</p>
                    <div className="flex gap-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                      <span>{u.followersCount || 0} Followers</span>
                      <span>{u.followingCount || 0} Following</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button 
                    variant={following.has(u.id) ? "outline" : "primary"}
                    size="sm"
                    className="px-4 py-2 min-w-[100px]"
                    onClick={() => handleFollow(u.id)}
                  >
                    {following.has(u.id) ? (
                      <span className="flex items-center gap-2"><UserMinus size={16} /> Unfollow</span>
                    ) : (
                      <span className="flex items-center gap-2"><UserPlus size={16} /> Follow</span>
                    )}
                  </Button>
                  <Button variant="outline" size="sm" className="p-2">
                    <MessageSquare size={16} />
                  </Button>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full py-20 text-center bg-surface-container-low rounded-3xl border border-dashed border-outline-variant/50">
              <User size={48} className="mx-auto text-secondary/30 mb-4" />
              <h3 className="text-xl font-headline font-bold text-primary mb-2">No creators found</h3>
              <p className="text-on-surface-variant">Try searching for someone else or check back later.</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default FriendsPage;
