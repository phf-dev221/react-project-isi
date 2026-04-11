import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User, Settings, Grid, Heart, Bookmark, Edit2, MapPin, Link as LinkIcon, Calendar, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../lib/firebase';
import { collection, query, where, onSnapshot, orderBy, doc, deleteDoc } from 'firebase/firestore';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';
import { useNavigate } from 'react-router-dom';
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

interface Post {
  id: string;
  authorId: string;
  title: string;
  content: string;
  image?: string;
  isPrivate?: boolean;
  likesCount: number;
  createdAt: any;
}

const ProfilePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<Post[]>([]);
  const [activeTab, setActiveTab] = useState<'posts' | 'likes' | 'bookmarks'>('posts');
  const [stats, setStats] = useState({ posts: 0, followers: 0, following: 0 });

  useEffect(() => {
    if (!user) return;

    // Fetch user's posts
    const postsQuery = query(
      collection(db, 'posts'),
      where('authorId', '==', user.id),
      orderBy('createdAt', 'desc')
    );

    const unsubscribePosts = onSnapshot(postsQuery, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Post[];
      setPosts(postsData);
      setStats(prev => ({ ...prev, posts: postsData.length }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    });

    // Fetch followers/following counts (simplified for now)
    const userDocRef = doc(db, 'users', user.id);
    const unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setStats(prev => ({
          ...prev,
          followers: data.followersCount || 0,
          following: data.followingCount || 0
        }));
      }
    });

    return () => {
      unsubscribePosts();
      unsubscribeUser();
    };
  }, [user]);

  const handleDeletePost = async (postId: string) => {
    const confirmed = window.confirm('Delete this article? This action cannot be undone.');
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
    }
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto pt-24 px-4 pb-20">
        {/* Profile Header */}
        <div className="bg-surface-container-low rounded-3xl p-8 shadow-sm border border-outline-variant/30 mb-8">
          <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
            <div className="relative group">
              <div className="h-32 w-32 rounded-3xl overflow-hidden shadow-xl ring-4 ring-primary/10 group-hover:scale-105 transition-transform duration-500">
                <img 
                  src={user?.avatar || 'https://picsum.photos/seed/user/200'} 
                  alt={user?.name || 'User'} 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <button 
                onClick={() => navigate('/profile/edit')}
                className="absolute -bottom-2 -right-2 p-2 bg-primary text-on-primary rounded-xl shadow-lg hover:scale-110 transition-transform"
              >
                <Edit2 size={16} />
              </button>
            </div>

            <div className="flex-1 text-center md:text-left">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div>
                  <h1 className="text-3xl font-headline font-black text-primary">{user?.name}</h1>
                  <p className="text-secondary font-bold">{user?.handle}</p>
                </div>
                <div className="flex gap-3 justify-center md:justify-start">
                  <Button 
                    variant="primary" 
                    size="sm" 
                    className="px-6"
                    onClick={() => navigate('/profile/edit')}
                  >
                    Edit Profile
                  </Button>
                  <Button variant="outline" size="sm" className="p-2">
                    <Settings size={20} />
                  </Button>
                </div>
              </div>

              <div className="flex justify-center md:justify-start gap-8 mb-6">
                <div className="text-center md:text-left">
                  <p className="text-xl font-black text-primary">{stats.posts}</p>
                  <p className="text-xs font-bold text-secondary uppercase tracking-widest">Posts</p>
                </div>
                <div className="text-center md:text-left">
                  <p className="text-xl font-black text-primary">{stats.followers}</p>
                  <p className="text-xs font-bold text-secondary uppercase tracking-widest">Followers</p>
                </div>
                <div className="text-center md:text-left">
                  <p className="text-xl font-black text-primary">{stats.following}</p>
                  <p className="text-xs font-bold text-secondary uppercase tracking-widest">Following</p>
                </div>
              </div>

              <p className="text-on-surface-variant max-w-lg mb-6 leading-relaxed">
                {user?.bio || "No biography yet. Tell the world who you are!"}
              </p>

              <div className="flex flex-wrap justify-center md:justify-start gap-4 text-sm text-secondary font-medium">
                <div className="flex items-center gap-1.5">
                  <MapPin size={16} />
                  <span>San Francisco, CA</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <LinkIcon size={16} />
                  <a href="#" className="hover:text-primary transition-colors">portfolio.design</a>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar size={16} />
                  <span>Joined March 2024</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-outline-variant/30 mb-8 overflow-x-auto no-scrollbar">
          {[
            { id: 'posts', label: 'Posts', icon: Grid },
            { id: 'likes', label: 'Likes', icon: Heart },
            { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-8 py-4 text-sm font-bold uppercase tracking-widest transition-all relative whitespace-nowrap",
                activeTab === tab.id ? "text-primary" : "text-secondary hover:text-primary/70"
              )}
            >
              <tab.icon size={18} />
              {tab.label}
              {activeTab === tab.id && (
                <motion.div 
                  layoutId="activeTab"
                  className="absolute bottom-0 left-0 right-0 h-1 bg-primary rounded-full"
                />
              )}
            </button>
          ))}
        </div>

        {/* Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {posts.length > 0 ? (
            posts.map((post) => (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="group bg-surface-container-low rounded-2xl overflow-hidden border border-outline-variant/30 hover:shadow-xl transition-all duration-500 cursor-pointer"
              >
                <div className="aspect-square relative overflow-hidden">
                  <img 
                    src={post.image || `https://picsum.photos/seed/${post.id}/400`} 
                    alt={post.title} 
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-primary/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-6">
                    <div className="flex items-center gap-2 text-white font-black">
                      <Heart size={24} fill="white" />
                      <span>{post.likesCount}</span>
                    </div>
                  </div>
                  <div className="absolute top-3 left-3 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest bg-black/60 text-white">
                    {post.isPrivate ? 'Private' : 'Public'}
                  </div>
                  <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/editor/${post.id}`);
                      }}
                      className="p-2 rounded-lg bg-black/60 text-white hover:bg-black/80"
                      aria-label="Edit post"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeletePost(post.id);
                      }}
                      className="p-2 rounded-lg bg-rose-600/80 text-white hover:bg-rose-600"
                      aria-label="Delete post"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full py-20 text-center">
              <div className="h-20 w-20 bg-surface-container-high rounded-3xl flex items-center justify-center mx-auto mb-4 text-secondary">
                <Grid size={40} />
              </div>
              <h3 className="text-xl font-headline font-bold text-primary mb-2">No posts yet</h3>
              <p className="text-on-surface-variant">When you share stories, they'll appear here.</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default ProfilePage;
