import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Heart, 
  MessageCircle, 
  Share2, 
  Bookmark, 
  MoreHorizontal, 
  Plus, 
  Search, 
  Bell, 
  TrendingUp, 
  Users, 
  Clock,
  ChevronRight,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, collection, query, orderBy, onSnapshot, doc, setDoc, deleteDoc, updateDoc, increment, serverTimestamp, getDoc, limit, where, auth } from '../lib/firebase';
import { Layout } from '../components/Layout';
import ReactMarkdown from 'react-markdown';
import { Button } from '../components/Button';
import { cn } from '../lib/utils';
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

// --- Types ---
interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  title: string;
  content: string;
  image?: string;
  isPrivate?: boolean;
  allowComments?: boolean;
  tags?: string[];
  likesCount: number;
  commentsCount: number;
  createdAt: any;
  isLiked?: boolean;
}

interface Story {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  label: string;
  image: string;
  expiresAt?: any;
  createdAt?: any;
}

const isStoryActive = (story: Story, now: number) => {
  const expiryDate = story.expiresAt?.toDate?.();
  if (expiryDate) {
    return expiryDate.getTime() > now;
  }

  const createdAtDate = story.createdAt?.toDate?.();
  if (createdAtDate) {
    return createdAtDate.getTime() + 24 * 60 * 60 * 1000 > now;
  }

  return true;
};

// --- Components ---

const StoryReel = ({ stories, onStoryClick }: { stories: Story[], onStoryClick: (story: Story) => void }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  return (
    <div className="flex gap-4 overflow-x-auto pb-8 no-scrollbar">
      <div 
        onClick={() => navigate('/story-editor')}
        className="flex-shrink-0 w-32 h-48 rounded-2xl relative overflow-hidden group cursor-pointer border-2 border-primary/10"
      >
        <img 
          src={user?.avatar} 
          alt="Add Story" 
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 opacity-50"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="absolute bottom-3 left-3 flex flex-col items-center">
          <div className="w-8 h-8 rounded-full border-2 border-white overflow-hidden mb-1 bg-white/10 flex items-center justify-center">
            <Plus size={16} className="text-white" />
          </div>
          <span className="text-[10px] text-white font-bold">Add Story</span>
        </div>
      </div>

      {stories.map((story) => (
        <div 
          key={story.id}
          onClick={() => onStoryClick(story)}
          className="flex-shrink-0 w-32 h-48 rounded-2xl relative overflow-hidden group cursor-pointer"
        >
          <img 
            src={story.image} 
            alt={story.label} 
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-3 left-3 flex flex-col items-center">
            <div className="w-8 h-8 rounded-full border-2 border-white overflow-hidden mb-1">
              <img src={story.ownerAvatar} alt={story.ownerName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <span className="text-[10px] text-white font-bold truncate w-24 text-center">{story.label}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

const PostCard = ({ post }: any) => {
  const { user } = useAuth();
  const [isLiked, setIsLiked] = useState(post.isLiked);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsLiked(post.isLiked);
    setLikesCount(post.likesCount);
  }, [post.isLiked, post.likesCount]);

  useEffect(() => {
    if (!showComments) return;

    const q = query(
      collection(db, 'comments'),
      where('postId', '==', post.id),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const commentsList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setComments(commentsList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `posts/${post.id}/comments`);
    });

    return () => unsubscribe();
  }, [showComments, post.id]);

  const handleLike = async () => {
    if (!user) return;
    
    const likeId = `${user.id}_${post.id}`;
    const likeRef = doc(db, 'likes', likeId);
    const postRef = doc(db, 'posts', post.id);

    try {
      if (isLiked) {
        setIsLiked(false);
        setLikesCount(prev => prev - 1);
        await deleteDoc(likeRef);
        await updateDoc(postRef, { likesCount: increment(-1) });
      } else {
        setIsLiked(true);
        setLikesCount(prev => prev + 1);
        await setDoc(likeRef, {
          userId: user.id,
          postId: post.id,
          createdAt: serverTimestamp()
        });
        await updateDoc(postRef, { likesCount: increment(1) });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/like`);
      setIsLiked(post.isLiked);
      setLikesCount(post.likesCount);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newComment.trim() || isSubmitting || post.allowComments === false) return;

    setIsSubmitting(true);
    try {
      const commentRef = doc(collection(db, 'comments'));
      const postRef = doc(db, 'posts', post.id);

      await setDoc(commentRef, {
        userId: user.id,
        userName: user.name,
        userAvatar: user.avatar,
        postId: post.id,
        content: newComment.trim(),
        createdAt: serverTimestamp()
      });

      await updateDoc(postRef, {
        commentsCount: increment(1)
      });

      setNewComment('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/comment`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-surface-container-low border border-outline/10 rounded-2xl overflow-hidden mb-8 group hover:border-primary/20 transition-all p-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full ring-2 ring-primary/10 ring-offset-2 overflow-hidden">
            <img src={post.authorAvatar} alt={post.authorName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div>
            <h4 className="font-headline font-bold text-on-surface leading-none mb-1">{post.authorName}</h4>
            <span className="text-xs text-on-surface-variant font-medium">
              {post.createdAt?.toDate ? post.createdAt.toDate().toLocaleDateString() : 'Just now'}
            </span>
          </div>
        </div>
        <button className="text-outline hover:text-primary transition-colors">
          <MoreHorizontal size={20} />
        </button>
      </div>

      <div className="mb-6">
        <h2 className="text-2xl font-headline font-extrabold text-primary mb-3 leading-tight tracking-tight">
          {post.title}
        </h2>
        <div className="prose prose-sm max-w-none text-on-surface-variant leading-relaxed mb-4">
          <ReactMarkdown>{post.content}</ReactMarkdown>
        </div>
        
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {post.tags.map((tag: string) => (
              <span key={tag} className="px-2 py-0.5 bg-primary/5 text-primary text-[10px] font-bold uppercase tracking-widest rounded-md border border-primary/10">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {post.image && (
          <div className="rounded-lg overflow-hidden h-64 w-full relative group">
            <img 
              src={post.image} 
              alt={post.title} 
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-primary/5 group-hover:bg-transparent transition-colors" />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-6 border-t border-surface-container">
        <div className="flex items-center gap-6">
          <button 
            onClick={handleLike}
            className="flex items-center gap-2 group transition-all"
          >
            <div className={cn(
              "p-2 rounded-full transition-colors",
              isLiked ? "bg-rose-50" : "group-hover:bg-rose-50"
            )}>
              <Heart 
                size={20} 
                className={cn(isLiked ? "text-rose-500" : "text-outline group-hover:text-rose-500")} 
                fill={isLiked ? "currentColor" : "none"} 
              />
            </div>
            <span className={cn(
              "text-sm font-bold transition-colors",
              isLiked ? "text-rose-600" : "text-on-surface-variant group-hover:text-rose-600"
            )}>
              {likesCount}
            </span>
          </button>
          <button 
            onClick={() => setShowComments(!showComments)}
            disabled={post.allowComments === false}
            className="flex items-center gap-2 group transition-all"
          >
            <div className={cn(
              "p-2 rounded-full transition-colors",
              showComments ? "bg-indigo-50" : "group-hover:bg-indigo-50"
            )}>
              <MessageCircle 
                size={20} 
                className={cn(showComments ? "text-indigo-500" : "text-outline group-hover:text-indigo-500")} 
              />
            </div>
            <span className={cn(
              "text-sm font-bold transition-colors",
              showComments ? "text-indigo-600" : "text-on-surface-variant group-hover:text-indigo-600"
            )}>
              {post.allowComments === false ? 'Off' : post.commentsCount}
            </span>
          </button>
        </div>
        <button className="p-2 rounded-full hover:bg-surface-container transition-colors">
          <Share2 size={20} className="text-outline" />
        </button>
      </div>

      <AnimatePresence>
        {showComments && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="pt-6 mt-6 border-t border-surface-container">
              <form onSubmit={handleAddComment} className="flex gap-4 mb-6">
                <div className="h-10 w-10 rounded-full overflow-hidden flex-shrink-0">
                  <img src={user?.avatar} alt={user?.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
                <div className="flex-1 flex gap-2">
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder={post.allowComments === false ? 'Comments are disabled for this article' : 'Write a comment...'}
                    disabled={post.allowComments === false}
                    className="flex-1 bg-surface-container rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                  />
                  <Button 
                    type="submit" 
                    size="sm" 
                    disabled={!newComment.trim() || isSubmitting || post.allowComments === false}
                  >
                    Post
                  </Button>
                </div>
              </form>

              {post.allowComments === false && (
                <div className="mb-6 text-xs font-bold uppercase tracking-widest text-on-surface-variant">Comments are disabled by the author.</div>
              )}

              <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                {comments.map((comment) => (
                  <div key={comment.id} className="flex gap-4">
                    <div className="h-8 w-8 rounded-full overflow-hidden flex-shrink-0">
                      <img src={comment.userAvatar} alt={comment.userName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                    <div className="flex-1 bg-surface-container rounded-2xl px-4 py-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-on-surface">{comment.userName}</span>
                        <span className="text-[10px] text-on-surface-variant">
                          {comment.createdAt?.toDate ? comment.createdAt.toDate().toLocaleDateString() : 'Just now'}
                        </span>
                      </div>
                      <div className="prose prose-sm max-w-none text-sm text-on-surface-variant leading-relaxed">
                        <ReactMarkdown>{comment.content}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ))}
                {comments.length === 0 && (
                  <div className="text-center py-8 text-on-surface-variant opacity-50 italic text-sm">
                    No comments yet. Be the first to share your thoughts!
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const StoryViewer = ({ story, onClose }: { story: Story, onClose: () => void }) => {
  const navigate = useNavigate();
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 md:p-8"
    >
      <button 
        onClick={onClose}
        className="absolute top-6 right-6 text-white/60 hover:text-white transition-colors z-10"
      >
        <X size={32} />
      </button>

      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="relative w-full max-w-md aspect-[9/16] rounded-3xl overflow-hidden shadow-2xl"
      >
        <img 
          src={story.image} 
          alt={story.label} 
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40" />
        
        <div className="absolute top-6 left-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-white/30 overflow-hidden">
            <img src={story.ownerAvatar} alt={story.ownerName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">{story.ownerName}</p>
            <p className="text-white/60 text-[10px] uppercase tracking-widest font-bold">{story.label}</p>
          </div>
        </div>

        <div className="absolute bottom-10 left-0 right-0 flex flex-col items-center gap-4 px-8">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/profile/${story.ownerId}`);
            }}
            className="group flex flex-col items-center gap-3"
          >
            <div className="w-16 h-16 rounded-full border-2 border-white/50 p-1 group-hover:border-white transition-colors overflow-hidden">
              <img 
                src={story.ownerAvatar} 
                alt={story.ownerName} 
                className="w-full h-full rounded-full object-cover group-hover:scale-110 transition-transform"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="text-white font-headline font-bold text-sm tracking-wide opacity-80 group-hover:opacity-100 transition-opacity">
              Explore Profile
            </span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export const DashboardPage = () => {
  const { user } = useAuth();
  const [stories, setStories] = useState<Story[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [now, setNow] = useState(Date.now());
  const [isLoading, setIsLoading] = useState(true);
  const [suggestedWriters, setSuggestedWriters] = useState<any[]>([]);
  const [currentWriterIndex, setCurrentWriterIndex] = useState(0);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [outgoingRequests, setOutgoingRequests] = useState<Set<string>>(new Set());
  const navigate = useNavigate();

  useEffect(() => {
    if (suggestedWriters.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentWriterIndex((prev) => (prev + 1) % suggestedWriters.length);
    }, 120000); // 2 minutes
    return () => clearInterval(interval);
  }, [suggestedWriters.length]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) return;

    // Fetch suggested writers (random users for now)
    const writersQuery = query(collection(db, 'users'), limit(5));
    const unsubscribeWriters = onSnapshot(writersQuery, (snapshot) => {
      const writers = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        .filter(u => u.id !== user.id);
      setSuggestedWriters(writers);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    const outgoingRequestsQuery = query(
      collection(db, 'friendRequests'),
      where('senderId', '==', user.id),
      where('status', '==', 'pending')
    );
    const unsubscribeOutgoing = onSnapshot(outgoingRequestsQuery, (snapshot) => {
      const ids = new Set(snapshot.docs.map((d) => d.data().receiverId));
      setOutgoingRequests(ids);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'friendRequests');
    });

    const friendsQuery = query(collection(db, 'friends'), where('members', 'array-contains', user.id));
    const unsubscribeFriends = onSnapshot(friendsQuery, (snapshot) => {
      const ids = new Set<string>();
      snapshot.docs.forEach((d) => {
        const data = d.data();
        const friendId = data.userA === user.id ? data.userB : data.userA;
        if (friendId) ids.add(friendId);
      });
      setFriendIds(ids);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'friends');
    });

    const blockedByMeQuery = query(collection(db, 'blocks'), where('blockerId', '==', user.id));
    const blockedMeQuery = query(collection(db, 'blocks'), where('blockedId', '==', user.id));

    const blockedByMe = new Set<string>();
    const blockedMe = new Set<string>();
    const syncBlocked = () => setBlockedIds(new Set([...blockedByMe, ...blockedMe]));

    const unsubscribeBlockedByMe = onSnapshot(blockedByMeQuery, (snapshot) => {
      blockedByMe.clear();
      snapshot.docs.forEach((d) => blockedByMe.add(d.data().blockedId));
      syncBlocked();
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'blocks');
    });

    const unsubscribeBlockedMe = onSnapshot(blockedMeQuery, (snapshot) => {
      blockedMe.clear();
      snapshot.docs.forEach((d) => blockedMe.add(d.data().blockerId));
      syncBlocked();
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'blocks');
    });

    const storiesQuery = query(collection(db, 'stories'), orderBy('createdAt', 'desc'));
    const unsubscribeStories = onSnapshot(storiesQuery, (snapshot) => {
      const storyData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Story[];
      setStories(storyData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'stories');
    });

    return () => {
      unsubscribeStories();
      unsubscribeWriters();
      unsubscribeOutgoing();
      unsubscribeFriends();
      unsubscribeBlockedByMe();
      unsubscribeBlockedMe();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;

    setIsLoading(true);

    const allowedAuthors = [
      user.id,
      ...Array.from(friendIds).filter((id) => !blockedIds.has(id)),
    ];

    if (allowedAuthors.length === 0) {
      setPosts([]);
      setIsLoading(false);
      return;
    }

    const postsByAuthor = new Map<string, Post[]>();
    let isDisposed = false;

    const rebuildPosts = async () => {
      const merged = Array.from(postsByAuthor.values()).flat();
      const visible = merged
        .filter((post) => {
          if (post.authorId === user.id) return true;
          return friendIds.has(post.authorId) && !blockedIds.has(post.authorId) && !post.isPrivate;
        })
        .sort((a, b) => {
          const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return bTime - aTime;
        });

      const hydrated = await Promise.all(
        visible.map(async (post) => {
          const likeId = `${user.id}_${post.id}`;
          const likeDoc = await getDoc(doc(db, 'likes', likeId));
          return { ...post, isLiked: likeDoc.exists() };
        })
      );

      if (!isDisposed) {
        setPosts(hydrated);
        setIsLoading(false);
      }
    };

    const unsubscribers = allowedAuthors.map((authorId) => {
      const authorPostsQuery = query(
        collection(db, 'posts'),
        where('authorId', '==', authorId),
        orderBy('createdAt', 'desc')
      );

      return onSnapshot(authorPostsQuery, (snapshot) => {
        const authorPosts = snapshot.docs.map((postDoc) => {
          const postData = postDoc.data();
          return {
            id: postDoc.id,
            authorId: postData.authorId,
            authorName: postData.authorName,
            authorAvatar: postData.authorAvatar,
            title: postData.title,
            content: postData.content,
            image: postData.image,
            tags: postData.tags || [],
            isPrivate: postData.isPrivate || false,
            allowComments: postData.allowComments !== false,
            likesCount: postData.likesCount || 0,
            commentsCount: postData.commentsCount || 0,
            createdAt: postData.createdAt,
          } as Post;
        });

        postsByAuthor.set(authorId, authorPosts);
        rebuildPosts();
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'posts');
      });
    });

    return () => {
      isDisposed = true;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [user, friendIds, blockedIds]);

  useEffect(() => {
    if (!selectedStory) return;

    if (!isStoryActive(selectedStory, now)) {
      setSelectedStory(null);
    }
  }, [now, selectedStory]);

  const visibleStories = stories.filter((story) => isStoryActive(story, now));

  const handleSendInvitation = async (targetId: string) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'friendRequests', `${user.id}_${targetId}`), {
        senderId: user.id,
        receiverId: targetId,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `friendRequests/${user.id}_${targetId}`);
    }
  };

  return (
    <Layout>
      <div className="flex-1 px-4 py-8 xl:mr-80">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
          </div>
        ) : (
          <>
            <StoryReel stories={visibleStories} onStoryClick={setSelectedStory} />
            
            <div className="space-y-8">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {selectedStory && (
          <StoryViewer 
            story={selectedStory} 
            onClose={() => setSelectedStory(null)} 
          />
        )}
      </AnimatePresence>

      <aside className="hidden xl:block fixed right-0 top-0 h-screen w-80 pt-20 px-6 bg-surface-container-low/50">
        <div className="space-y-8">
          <section>
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-headline font-extrabold text-primary">Suggested Writers</h3>
              <button onClick={() => navigate('/friends')} className="text-xs font-bold text-secondary uppercase tracking-widest hover:text-primary transition-colors">View All</button>
            </div>
            <div className="space-y-4">
              <AnimatePresence mode="wait">
                {suggestedWriters.length > 0 && (
                  <motion.div 
                    key={suggestedWriters[currentWriterIndex]?.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex items-center justify-between group bg-surface-container-high/30 p-4 rounded-2xl border border-outline/5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-xl overflow-hidden shadow-md group-hover:-rotate-3 transition-transform">
                        <img 
                          src={suggestedWriters[currentWriterIndex]?.avatar || `https://picsum.photos/seed/${suggestedWriters[currentWriterIndex]?.id}/100`} 
                          alt={suggestedWriters[currentWriterIndex]?.name} 
                          className="w-full h-full object-cover" 
                          referrerPolicy="no-referrer" 
                        />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-on-surface leading-none line-clamp-1">{suggestedWriters[currentWriterIndex]?.name}</p>
                        <p className="text-xs text-on-surface-variant">@{suggestedWriters[currentWriterIndex]?.handle || 'creator'}</p>
                      </div>
                    </div>
                    <Button 
                      variant={friendIds.has(suggestedWriters[currentWriterIndex]?.id) ? "outline" : "primary"} 
                      size="sm" 
                      className="px-3 py-1 text-[10px]"
                      onClick={() => handleSendInvitation(suggestedWriters[currentWriterIndex]?.id)}
                      disabled={
                        friendIds.has(suggestedWriters[currentWriterIndex]?.id) ||
                        outgoingRequests.has(suggestedWriters[currentWriterIndex]?.id) ||
                        blockedIds.has(suggestedWriters[currentWriterIndex]?.id)
                      }
                    >
                      {friendIds.has(suggestedWriters[currentWriterIndex]?.id)
                        ? 'Friend'
                        : outgoingRequests.has(suggestedWriters[currentWriterIndex]?.id)
                        ? 'Invited'
                        : 'Invite'}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          <section>
            <h3 className="font-headline font-extrabold text-primary mb-6">Trending Stories</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 aspect-video rounded-lg overflow-hidden relative group cursor-pointer">
                <img 
                  src="https://picsum.photos/seed/trending/400/225" 
                  alt="Trending" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-primary/20 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <span className="bg-secondary text-[10px] text-white font-bold px-2 py-0.5 rounded uppercase tracking-wider">Tech</span>
                  <p className="text-white text-sm font-bold mt-1 line-clamp-2">The Resurgence of Analog Hardware in 2024</p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </Layout>
  );
};

export default DashboardPage;
