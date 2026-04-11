import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { User, Search, UserPlus, UserMinus, ShieldBan, Check, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  db,
  auth,
  collection,
  query,
  where,
  onSnapshot,
  limit,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from '../lib/firebase';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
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
  };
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
      providerInfo: auth.currentUser?.providerData.map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function pairId(a: string, b: string) {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  handle: string;
}

interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted' | 'rejected';
}

interface FriendEdge {
  id: string;
  userA: string;
  userB: string;
  members: string[];
}

interface BlockEdge {
  id: string;
  blockerId: string;
  blockedId: string;
}

const FriendsPage = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<Set<string>>(new Set());
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'discover' | 'requests' | 'friends' | 'blocked'>('discover');

  useEffect(() => {
    if (!user) return;

    const usersQuery = query(collection(db, 'users'), limit(50));
    const unsubUsers = onSnapshot(
      usersQuery,
      (snapshot) => {
        const allUsers = snapshot.docs
          .map((u) => ({ id: u.id, ...u.data() }))
          .filter((u) => u.id !== user.id) as UserProfile[];
        setUsers(allUsers);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users')
    );

    const friendsQuery = query(collection(db, 'friends'), where('members', 'array-contains', user.id));
    const unsubFriends = onSnapshot(
      friendsQuery,
      (snapshot) => {
        const next = new Set<string>();
        snapshot.docs.forEach((d) => {
          const edge = d.data() as FriendEdge;
          const friendId = edge.userA === user.id ? edge.userB : edge.userA;
          if (friendId) next.add(friendId);
        });
        setFriendIds(next);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friends')
    );

    const incomingQuery = query(
      collection(db, 'friendRequests'),
      where('receiverId', '==', user.id),
      where('status', '==', 'pending')
    );
    const unsubIncoming = onSnapshot(
      incomingQuery,
      (snapshot) => {
        const requests = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as FriendRequest[];
        setIncomingRequests(requests);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests')
    );

    const outgoingQuery = query(
      collection(db, 'friendRequests'),
      where('senderId', '==', user.id),
      where('status', '==', 'pending')
    );
    const unsubOutgoing = onSnapshot(
      outgoingQuery,
      (snapshot) => {
        setOutgoingRequests(new Set(snapshot.docs.map((d) => d.data().receiverId as string)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests')
    );

    const blockedQuery = query(collection(db, 'blocks'), where('blockerId', '==', user.id));
    const unsubBlocked = onSnapshot(
      blockedQuery,
      (snapshot) => {
        setBlockedIds(new Set(snapshot.docs.map((d) => d.data().blockedId as string)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'blocks')
    );

    return () => {
      unsubUsers();
      unsubFriends();
      unsubIncoming();
      unsubOutgoing();
      unsubBlocked();
    };
  }, [user]);

  const userById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.id, u));
    return map;
  }, [users]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredDiscover = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(normalizedSearch) ||
      (u.handle || '').toLowerCase().includes(normalizedSearch);

    return matchesSearch;
  });

  const friendsList = users.filter((u) => friendIds.has(u.id));
  const blockedList = users.filter((u) => blockedIds.has(u.id));

  const sendInvitation = async (targetId: string) => {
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

  const cancelInvitation = async (targetId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'friendRequests', `${user.id}_${targetId}`));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friendRequests/${user.id}_${targetId}`);
    }
  };

  const rejectInvitation = async (senderId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'friendRequests', `${senderId}_${user.id}`));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friendRequests/${senderId}_${user.id}`);
    }
  };

  const acceptInvitation = async (senderId: string) => {
    if (!user) return;

    const friendshipId = pairId(senderId, user.id);
    const requestId = `${senderId}_${user.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'friends', friendshipId), {
        userA: senderId,
        userB: user.id,
        members: [senderId, user.id],
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'friendRequests', requestId));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `friends/${friendshipId}`);
    }
  };

  const removeFriend = async (targetId: string) => {
    if (!user) return;
    const friendshipId = pairId(targetId, user.id);

    try {
      await deleteDoc(doc(db, 'friends', friendshipId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `friends/${friendshipId}`);
    }
  };

  const blockUser = async (targetId: string) => {
    if (!user) return;

    const friendshipId = pairId(targetId, user.id);
    const outReq = `${user.id}_${targetId}`;
    const inReq = `${targetId}_${user.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'blocks', `${user.id}_${targetId}`), {
        blockerId: user.id,
        blockedId: targetId,
        createdAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'friends', friendshipId));
      batch.delete(doc(db, 'friendRequests', outReq));
      batch.delete(doc(db, 'friendRequests', inReq));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `blocks/${user.id}_${targetId}`);
    }
  };

  const unblockUser = async (targetId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'blocks', `${user.id}_${targetId}`));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `blocks/${user.id}_${targetId}`);
    }
  };

  const canInvite = (targetId: string) => {
    return !friendIds.has(targetId) && !outgoingRequests.has(targetId) && !blockedIds.has(targetId);
  };

  return (
    <Layout>
      <div className="max-w-5xl mx-auto pt-24 px-4 pb-20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-4xl font-headline font-black text-primary mb-2">Friends</h1>
            <p className="text-secondary font-bold uppercase tracking-widest text-xs">Invitations, friends and blocks</p>
          </div>

          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-primary transition-colors" size={20} />
            <input
              type="text"
              placeholder="Search by name or @username..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 pr-6 py-3 bg-surface-container-low border border-outline-variant/30 rounded-2xl w-full md:w-96 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all shadow-sm"
            />
          </div>
        </div>

        <div className="flex gap-3 mb-8 overflow-x-auto no-scrollbar pb-2">
          {[
            { id: 'discover', label: 'Discover' },
            { id: 'requests', label: `Requests (${incomingRequests.length})` },
            { id: 'friends', label: `Friends (${friendsList.length})` },
            { id: 'blocked', label: `Blocked (${blockedList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'discover' | 'requests' | 'friends' | 'blocked')}
              className={cn(
                'px-5 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap',
                activeTab === tab.id
                  ? 'bg-primary text-on-primary shadow-lg shadow-primary/20'
                  : 'bg-surface-container-low text-secondary hover:bg-surface-container-high'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'discover' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredDiscover.map((u) => (
              <motion.div
                key={u.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 flex items-center justify-between"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-14 w-14 rounded-2xl overflow-hidden">
                    <img
                      src={u.avatar || `https://picsum.photos/seed/${u.id}/100`}
                      alt={u.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-on-surface truncate">{u.name}</p>
                    <p className="text-xs text-secondary truncate">{u.handle || '@creator'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {friendIds.has(u.id) ? (
                    <Button variant="outline" size="sm" className="px-3" onClick={() => removeFriend(u.id)}>
                      <span className="flex items-center gap-2"><UserMinus size={14} /> Remove</span>
                    </Button>
                  ) : outgoingRequests.has(u.id) ? (
                    <Button variant="outline" size="sm" className="px-3" onClick={() => cancelInvitation(u.id)}>
                      Cancel Request
                    </Button>
                  ) : blockedIds.has(u.id) ? (
                    <Button variant="outline" size="sm" className="px-3" onClick={() => unblockUser(u.id)}>
                      Unblock
                    </Button>
                  ) : (
                    <Button
                      variant={canInvite(u.id) ? 'primary' : 'outline'}
                      size="sm"
                      className="px-3"
                      disabled={!canInvite(u.id)}
                      onClick={() => sendInvitation(u.id)}
                    >
                      <span className="flex items-center gap-2"><UserPlus size={14} /> Invite</span>
                    </Button>
                  )}

                  {!blockedIds.has(u.id) && (
                    <Button variant="outline" size="sm" className="p-2" onClick={() => blockUser(u.id)}>
                      <ShieldBan size={14} />
                    </Button>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-4">
            {incomingRequests.length === 0 && (
              <div className="bg-surface-container-low rounded-3xl p-8 border border-dashed border-outline-variant/40 text-center text-on-surface-variant">
                No pending invitations.
              </div>
            )}

            {incomingRequests.map((request) => {
              const sender = userById.get(request.senderId);
              if (!sender) return null;

              return (
                <div key={request.id} className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 rounded-2xl overflow-hidden">
                      <img src={sender.avatar} alt={sender.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                    <div>
                      <p className="font-bold text-on-surface">{sender.name}</p>
                      <p className="text-xs text-secondary">{sender.handle || '@creator'}</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button variant="primary" size="sm" className="px-3" onClick={() => acceptInvitation(request.senderId)}>
                      <span className="flex items-center gap-2"><Check size={14} /> Accept</span>
                    </Button>
                    <Button variant="outline" size="sm" className="px-3" onClick={() => rejectInvitation(request.senderId)}>
                      <span className="flex items-center gap-2"><X size={14} /> Reject</span>
                    </Button>
                    <Button variant="outline" size="sm" className="p-2" onClick={() => blockUser(request.senderId)}>
                      <ShieldBan size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'friends' && (
          <div className="space-y-4">
            {friendsList.length === 0 && (
              <div className="bg-surface-container-low rounded-3xl p-8 border border-dashed border-outline-variant/40 text-center text-on-surface-variant">
                You do not have friends yet.
              </div>
            )}

            {friendsList
              .filter((u) => {
                if (!normalizedSearch) return true;
                return u.name.toLowerCase().includes(normalizedSearch) || (u.handle || '').toLowerCase().includes(normalizedSearch);
              })
              .map((u) => (
                <div key={u.id} className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="h-14 w-14 rounded-2xl overflow-hidden">
                      <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                    <div>
                      <p className="font-bold text-on-surface">{u.name}</p>
                      <p className="text-xs text-secondary">{u.handle || '@creator'}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="px-3" onClick={() => removeFriend(u.id)}>
                      <span className="flex items-center gap-2"><UserMinus size={14} /> Remove</span>
                    </Button>
                    <Button variant="outline" size="sm" className="px-3" onClick={() => blockUser(u.id)}>
                      <span className="flex items-center gap-2"><ShieldBan size={14} /> Block</span>
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        )}

        {activeTab === 'blocked' && (
          <div className="space-y-4">
            {blockedList.length === 0 && (
              <div className="bg-surface-container-low rounded-3xl p-8 border border-dashed border-outline-variant/40 text-center text-on-surface-variant">
                Nobody is blocked.
              </div>
            )}

            {blockedList.map((u) => (
              <div key={u.id} className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 rounded-2xl overflow-hidden">
                    <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">{u.name}</p>
                    <p className="text-xs text-secondary">{u.handle || '@creator'}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="px-3" onClick={() => unblockUser(u.id)}>
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}

        {users.length === 0 && (
          <div className="mt-8 col-span-full py-20 text-center bg-surface-container-low rounded-3xl border border-dashed border-outline-variant/50">
            <User size={48} className="mx-auto text-secondary/30 mb-4" />
            <h3 className="text-xl font-headline font-bold text-primary mb-2">No users found</h3>
            <p className="text-on-surface-variant">Try again later.</p>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default FriendsPage;
